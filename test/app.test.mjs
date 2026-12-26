import assert from 'node:assert/strict';
import { generateKeyPairSync, sign } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { accessChecker } from '../src/access.mjs';
import { createApp, hourlyCap, loadSamples } from '../src/app.mjs';
import { makePdf, pdfHtml } from '../src/pdf.mjs';
import { openStore } from '../src/store.mjs';

const root = mkdtempSync(join(tmpdir(), 'site-audit-app-'));
const SAMPLES = new URL('../samples', import.meta.url).pathname;
const samples = loadSamples(SAMPLES);
const closers = [];
after(async () => {
  for (const c of closers) await c();
  rmSync(root, { recursive: true, force: true });
});
let n = 0;
async function start(over = {}) {
  const dir = join(root, String(++n));
  const store = openStore(dir);
  const app = createApp({
    store,
    samplesDir: SAMPLES,
    log: () => {},
    runAudit: async (input, o) => {
      mkdirSync(o.shotsDir, { recursive: true });
      writeFileSync(join(o.shotsDir, 'home.png'), 'png');
      return { ...samples[0].result, url: `https://${input}/` };
    },
    chatFor: () => ({ model: 'fake', chat: async () => { throw new Error('unused'); } }),
    ...over,
  });
  await new Promise((r) => app.server.listen(0, '127.0.0.1', r));
  const base = `http://127.0.0.1:${app.server.address().port}`;
  closers.push(async () => {
    await app.close();
    store.close();
  });
  const post = (path, body, headers = {}) => fetch(`${base}/${path}`, { method: 'POST', redirect: 'manual', headers: { origin: base, 'content-type': 'application/x-www-form-urlencoded', ...headers }, body: new URLSearchParams(body) });
  const done = async (id) => {
    for (let i = 0; i < 100; i++) {
      const a = await (await fetch(`${base}/api/audit?id=${id}`)).json();
      if (['done', 'failed'].includes(a.status) && a.proposal !== 'running') return a;
      await new Promise((r) => setTimeout(r, 20));
    }
    throw new Error('never finished');
  };
  const run = async (url, headers) => (await post('start', { url }, headers)).headers.get('location')?.match(/id=(\w+)/)?.[1];
  return { app, store, base, post, done, run, get: (p, headers) => fetch(`${base}/${p}`, { headers }) };
}

test('an audit is queued, run, saved and shown', async () => {
  const a = await start();
  const id = await a.run('shop.example.com');
  await a.done(id);
  const html = await (await a.get(`audit?id=${id}`)).text();
  assert.match(html, /shop\.example\.com/);
  assert.match(html, /out of 100/);
  assert.match(await (await a.get('')).text(), new RegExp(id));
  assert.equal((await a.get(`shot?id=${id}&f=home.png`)).headers.get('content-type'), 'image/png');
});
test('addresses the guard refuses never reach the queue', async () => {
  const a = await start();
  for (const url of ['localhost', 'http://192.168.1.10/', 'file:///etc/passwd', '']) {
    const r = await a.post('start', { url });
    assert.equal(r.status, 400, url);
  }
  assert.equal(a.store.count(), 0);
});
test('posts from other sites are refused', async () => {
  const a = await start();
  assert.equal((await a.post('start', { url: 'example.com' }, { origin: 'https://evil.example' })).status, 403);
  assert.equal((await a.post('start', { url: 'example.com' }, { 'sec-fetch-site': 'cross-site' })).status, 403);
  assert.equal(a.store.count(), 0);
});
test('one audit runs at a time and the rest wait', async () => {
  let active = 0;
  let most = 0;
  const a = await start({ runAudit: async () => {
    most = Math.max(most, ++active);
    await new Promise((r) => setTimeout(r, 30));
    active--;
    return samples[0].result;
  } });
  const ids = [];
  for (const u of ['a.example.com', 'b.example.com', 'c.example.com']) ids.push(await a.run(u));
  assert.match(await (await a.get(`audit?id=${ids[2]}`)).text(), /Waiting for/);
  for (const id of ids) await a.done(id);
  assert.equal(most, 1);
});
test('an audit that hangs is stopped, and the next one runs', async () => {
  let first = true;
  const a = await start({ auditLimitMs: 50, runAudit: (_, { signal }) => {
    if (!first) return Promise.resolve(samples[0].result);
    first = false;
    return new Promise((_, no) => signal.addEventListener('abort', () => no(new Error('closed'))));
  } });
  const one = await a.run('slow.example.com');
  const two = await a.run('fast.example.com');
  assert.equal((await a.done(one)).status, 'failed');
  assert.equal((await a.done(two)).status, 'done');
});
test('text from the audited site is escaped', async () => {
  const evil = structuredClone(samples[0].result);
  evil.findings[0].detail = '<script>alert(1)</script>';
  evil.findings[0].evidence.snippet = '"><img src=x onerror=alert(1)>';
  const a = await start({ runAudit: async () => evil });
  const id = await a.run('x.example.com');
  await a.done(id);
  const html = await (await a.get(`audit?id=${id}`)).text();
  assert.ok(!html.includes('<script>alert') && !html.includes('<img src=x'));
});
test('screenshots cannot be used to read other files', async () => {
  const a = await start();
  const id = await a.run('x.example.com');
  await a.done(id);
  for (const f of ['../../audits.sqlite', '..%2f..%2faudits.sqlite', '/etc/passwd', 'x.txt']) assert.equal((await a.get(`shot?id=${id}&f=${f}`)).status, 404);
});
test('a proposal is written, and a writer failure is shown without losing the audit', async () => {
  const f = samples[0].result.findings;
  const draft = { wrong: [{ text: 'Customers cannot tap your phone number to call you.', cites: ['F1'] }], fixes: f.map((x) => ({ text: x.fix, cites: [x.id] })), get: [{ text: 'Customers can tap your phone number.', cites: ['F1'] }] };
  let fail = true;
  const a = await start({ chatFor: () => ({ model: 'fake', chat: async () => {
    if (fail) throw new (await import('../src/proposal.mjs')).WriterError('The PC may be asleep.', 503);
    return draft;
  } }) });
  const id = await a.run('x.example.com');
  await a.done(id);
  await a.post('proposal', { id });
  await a.done(id);
  assert.match(await (await a.get(`proposal?id=${id}`)).text(), /The PC may be asleep/);
  fail = false;
  await a.post('proposal', { id });
  await a.done(id);
  assert.match(await (await a.get(`proposal?id=${id}`)).text(), /What you get/);
});
test('delete removes the audit and its screenshots', async () => {
  const a = await start();
  const id = await a.run('x.example.com');
  await a.done(id);
  await a.post('delete', { id });
  assert.equal((await a.get(`audit?id=${id}`)).status, 404);
  assert.equal(existsSync(a.store.shotsDir(id)), false);
});

test('demo: samples are ready, other visitors are not listed, nothing can be deleted', async () => {
  const a = await start({ demo: true });
  const id = await a.run('private.example.com');
  await a.done(id);
  const html = await (await a.get('')).text();
  assert.ok(!html.includes('private.example.com'));
  for (const s of samples) {
    assert.ok(html.includes(s.name));
    const letter = await (await a.get(`proposal?id=${s.id}`)).text();
    assert.match(letter, /What I would fix/);
    const page = await (await a.get(`audit?id=${s.id}`)).text();
    for (const [, src] of (page + letter).matchAll(/<img src="([^"]+)"/g)) assert.equal((await a.get(src.replaceAll('&amp;', '&'))).status, 200);
  }
  assert.equal((await a.post('delete', { id })).status, 404);
  assert.equal((await a.post('proposal', { id: samples[0].id })).status, 404);
});
test('demo: 5 audits an hour for each visitor', async () => {
  const a = await start({ demo: true, maxQueue: 100 });
  const me = { 'cf-connecting-ip': '198.51.100.7' };
  for (let i = 0; i < 5; i++) assert.equal((await a.post('start', { url: 'example.com' }, me)).status, 303);
  assert.equal((await a.post('start', { url: 'example.com' }, me)).status, 429);
  assert.equal((await a.post('start', { url: 'example.com' }, { 'cf-connecting-ip': '198.51.100.8' })).status, 303);
});
test('demo: a full queue says so', async () => {
  const a = await start({ demo: true, maxQueue: 1, runAudit: () => new Promise((r) => setTimeout(() => r(samples[0].result), 200)) });
  const hit = (i) => a.post('start', { url: 'example.com' }, { 'cf-connecting-ip': `198.51.100.${i}` });
  assert.equal((await hit(1)).status, 303);
  assert.equal((await hit(2)).status, 303);
  assert.equal((await hit(3)).status, 429);
  await new Promise((r) => setTimeout(r, 500));
});
test('caps count one hour back', () => {
  let t = 0;
  const cap = hourlyCap({ per: 2, total: 3, now: () => t });
  cap.take('a');
  cap.take('a');
  assert.equal(cap.check('a'), 'visitor');
  cap.take('b');
  assert.equal(cap.check('c'), 'total');
  t = 3_600_001;
  assert.equal(cap.check('a'), null);
});
test('visitor audits go after 24 hours, with their screenshots', () => {
  const store = openStore(join(root, 'sweep'));
  const now = Date.now();
  const old = store.create({ input: 'old', now: now - 25 * 3_600_000 });
  const fresh = store.create({ input: 'new', now: now - 23 * 3_600_000 });
  for (const id of [old, fresh]) {
    store.update(id, { status: 'done' });
    mkdirSync(store.shotsDir(id));
  }
  assert.equal(store.sweep({ maxAgeMs: 24 * 3_600_000 }), 1);
  assert.equal(store.get(old), undefined);
  assert.equal(existsSync(store.shotsDir(old)), false);
  assert.ok(store.get(fresh));
  store.close();
});
test('an audit cut off by a restart is marked failed', () => {
  const dir = join(root, 'restart');
  let store = openStore(dir);
  const id = store.create({ input: 'x' });
  store.close();
  store = openStore(dir);
  assert.equal(store.get(id).status, 'failed');
  store.close();
});

test('the real app opens only with a valid Access token for this team and application', async () => {
  const { publicKey, privateKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
  const other = generateKeyPairSync('rsa', { modulusLength: 2048 });
  const token = (claims = {}, key = privateKey, alg = 'RS256') => {
    const enc = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
    const body = `${enc({ alg, kid: 'k1' })}.${enc({ iss: 'https://team.cloudflareaccess.com', aud: ['app1'], exp: Date.now() / 1000 + 60, email: 'me@site.test', ...claims })}`;
    return `${body}.${sign('RSA-SHA256', Buffer.from(body), key).toString('base64url')}`;
  };
  const dir = join(root, 'access');
  mkdirSync(dir);
  const who = accessChecker({ team: 'team', dataDir: dir, fetchImpl: async () => new Response(JSON.stringify({ keys: [{ ...publicKey.export({ format: 'jwk' }), kid: 'k1' }] })) });
  const a = await start({ who });
  const status = async (t) => (await a.get('', t ? { 'cf-access-jwt-assertion': t } : {})).status;
  assert.equal(await status(), 401);
  assert.equal(await status(token({}, other.privateKey)), 401);
  assert.equal(await status(token({ iss: 'https://evil.cloudflareaccess.com' })), 401);
  assert.equal(await status(token({ exp: 1 })), 401);
  assert.equal(await status(token({}, privateKey, 'none')), 401);
  assert.equal(await status(token()), 200);
  assert.equal(await status(token({ aud: ['app2'] })), 401); // the first valid token pinned app1
  assert.equal((await a.post('start', { url: 'example.com' })).status, 401);
  assert.equal((await a.get('health')).status, 200);
});
test('an unknown host name is refused', async () => {
  const a = await start({ publicHosts: ['audit.site.test'] });
  const http = await import('node:http');
  const status = await new Promise((r) => http.get(a.base, { headers: { host: 'evil.test' } }, (res) => (res.resume(), r(res.statusCode))));
  assert.equal(status, 421);
});

test('the PDF: the proposal is one page, the evidence follows', async () => {
  for (const s of samples) {
    const pdf = Buffer.from(await makePdf(s, join(SAMPLES, s.id)));
    assert.equal(pdf.subarray(0, 5).toString(), '%PDF-');
    const alone = Buffer.from(await makePdf({ ...s, result: { ...s.result, findings: [], notChecked: [], measured: null } }, join(SAMPLES, s.id)));
    // With no findings to print, only the heading of the evidence is left for page 2.
    assert.equal(alone.toString('latin1').match(/\/Type\s*\/Page\b(?!s)/g).length, 2, s.name);
    assert.ok(!pdfHtml(s, join(SAMPLES, s.id)).includes('$'), 'no prices');
  }
});
test('no prices anywhere in the samples', () => {
  const text = readFileSync(join(SAMPLES, 'samples.json'), 'utf8');
  assert.ok(!/\$\s?\d/.test(text));
});
test('the form works in a real browser, end to end', async () => {
  const a = await start({ demo: true });
  const { chromium } = await import('playwright');
  const b = await chromium.launch();
  try {
    const p = await b.newPage();
    await p.goto(a.base);
    await p.fill('#url', 'shop.example.com');
    await p.click('text=Audit the site');
    await p.waitForSelector('.sheet', { timeout: 10_000 });
    assert.match(await p.textContent('.site'), /shop\.example\.com/);
    // One finding shows at a time, and choosing another swaps it.
    assert.equal(await p.locator('.one:visible').count(), 1);
    await p.click('.item >> nth=1');
    assert.equal(await p.getAttribute('.one:visible', 'id'), 'F2');
    // Ticking a fix changes the score, and unticking brings it back.
    const score = await p.textContent('.score b');
    await p.check('.try input >> nth=0');
    assert.ok(Number(await p.textContent('.score b')) > Number(score));
    await p.uncheck('.try input >> nth=0');
    assert.equal(await p.textContent('.score b'), score);
  } finally {
    await b.close();
  }
});
test('a blocked audit shows the reason and offers no score or proposal', async () => {
  const a = await start({ runAudit: async () => ({ blocked: { kind: 'blocked', status: 403, text: 'acme.test blocked the audit (HTTP 403).' }, score: null, findings: [], pages: [] }) });
  const id = new URL((await a.post('start', { url: 'example.com' })).headers.get('location'), a.base).searchParams.get('id');
  await new Promise((r) => setTimeout(r, 100));
  const page = await (await a.get(`audit?id=${id}`)).text();
  assert.match(page, /blocked the audit \(HTTP 403\)/);
  assert.doesNotMatch(page, /out of 100/);
  assert.equal((await a.post('proposal', { id })).status, 409);
  assert.equal((await a.get('')).status, 200);
});
test('the page list and the spreadsheets, with formulas from other sites defused', async () => {
  const base = samples[0].result;
  const url = 'https://shop.example.com/';
  const page = { url, status: 200, ms: 120, title: '=HYPERLINK("x")', description: 'd', h1: 'h', words: 9, linkedFrom: 0, noindex: false, unlinked: true };
  const a = await start({ runAudit: async () => ({ ...base, url, pages: [page], findings: [{ ...base.findings[0], evidence: { ...base.findings[0].evidence, url, items: undefined } }] }) });
  const id = await a.run('shop.example.com');
  await a.done(id);
  const html = await (await a.get(`pages?id=${id}`)).text();
  assert.match(html, /Pages we read/);
  assert.match(html, /only in the sitemap/);
  const res = await a.get(`csv?id=${id}&what=pages`);
  assert.match(res.headers.get('content-disposition'), /shop-example-com-pages\.csv/);
  const text = await res.text();
  assert.ok(text.includes(`"'=HYPERLINK(""x"")"`), text);
  assert.ok(text.includes(base.findings[0].id));
  assert.match(await (await a.get(`csv?id=${id}`)).text(), new RegExp(base.findings[0].check.replace('.', '\\.')));
});
