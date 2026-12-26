// The web app, for both containers. The real app keeps every audit and sits behind Cloudflare
// Access; the demo (demo: true) adds sample audits, caps per visitor, and a 24 hour sweep.
// One audit runs at a time; the rest wait in a short queue.
import { createHash, randomBytes } from 'node:crypto';
import { existsSync, readFileSync, rmSync } from 'node:fs';
import http from 'node:http';
import { basename, join } from 'node:path';
import { auditSite } from './audit.mjs';
import { GuardError, candidateUrls } from './guard.mjs';
import { measure } from './measure.mjs';
import { makePdf } from './pdf.mjs';
import { WriterError, writeProposal } from './proposal.mjs';
import { ID_RE } from './store.mjs';
import { auditCsv, auditPage, homePage, hostOf, messagePage, pagesPage, progressPage, proposalPage } from './views.mjs';

const PUBLIC = new URL('../public/', import.meta.url);
const ASSETS = { 'style.css': 'text/css; charset=utf-8', 'app.js': 'text/javascript; charset=utf-8', 'score-math.js': 'text/javascript; charset=utf-8', 'schibsted-grotesk-latin-wght-normal.woff2': 'font/woff2' };
const HOUR = 3_600_000;
const CSP = "default-src 'none'; style-src 'self' 'unsafe-inline'; img-src 'self'; font-src 'self'; script-src 'self'; connect-src 'self'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'";

/** At most `per` events an hour for each key and `total` for everyone. Returns take(key) and give back. */
export function hourlyCap({ per, total, now = () => Date.now() }) {
  let events = [];
  return {
    check(key) {
      events = events.filter((e) => now() - e.at < HOUR);
      if (events.filter((e) => e.key === key).length >= per) return 'visitor';
      if (events.length >= total) return 'total';
      return null;
    },
    take(key) {
      const e = { key, at: now() };
      events.push(e);
      return () => (events = events.filter((x) => x !== e));
    },
  };
}

export function loadSamples(dir) {
  const file = join(dir, 'samples.json');
  return existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')).map((s) => ({ ...s, sample: true, status: 'done', input: s.name })) : [];
}

export function createApp({
  store,
  chatFor, // (visitorKey) => { model, chat }
  demo = false,
  samplesDir = null,
  publicHosts = [],
  who = null, // access check for the real app; null only in the demo and in tests
  caps = { per: 5, total: 40 },
  maxQueue = demo ? 5 : 20,
  maxRows = demo ? 150 : Infinity,
  keepMs = 24 * HOUR,
  auditLimitMs = 240_000,
  runAudit = auditSite,
  auditOptions = {},
  pdf = makePdf,
  log = (m) => console.log(`${new Date().toISOString()} ${m}`),
}) {
  const samples = demo && samplesDir ? loadSamples(samplesDir) : [];
  const salt = randomBytes(16);
  const auditCap = hourlyCap(caps);
  const pdfCap = hourlyCap({ per: 20, total: 120 });
  const live = new Map(); // id -> { step, detail, proposalStep }
  const queue = [];
  let running = null;
  let pdfTurn = Promise.resolve();
  let writeTurn = Promise.resolve();
  let closed = false;

  const banner = demo ? 'Public demo. The writing runs on a small local model, with a few requests per visitor an hour. The real app uses a bigger one.' : '';
  const opts = { banner };
  const allowedHosts = new Set(publicHosts.map((h) => h.toLowerCase()));
  const find = (id) => samples.find((s) => s.id === id) ?? store.get(String(id ?? ''));
  const shotsFor = (row) => (row.sample ? join(samplesDir, row.id) : store.shotsDir(row.id));
  const visitorOf = (req) => {
    const ip = req.headers['cf-connecting-ip'] || String(req.headers['x-forwarded-for'] ?? '').split(',')[0].trim() || req.socket.remoteAddress || '';
    return createHash('sha256').update(salt).update(String(ip)).digest('hex').slice(0, 24);
  };

  async function pump() {
    if (running || closed) return;
    const id = queue.shift();
    if (!id) return;
    running = id;
    const row = store.get(id);
    const ctl = new AbortController();
    const timer = setTimeout(() => ctl.abort(new Error('time limit')), auditLimitMs);
    try {
      store.update(id, { status: 'running' });
      live.set(id, { step: 'home', detail: 'Fetching the home page' });
      const result = await runAudit(row.input, { ...auditOptions, measure, signal: ctl.signal, shotsDir: store.shotsDir(id), onStep: (step, detail) => live.set(id, { step, detail }) });
      if (result.blocked) {
        store.update(id, { status: 'failed', error: result.blocked.text });
        return log(`audit stopped: ${result.blocked.kind} ${result.blocked.status ?? ''}`);
      }
      store.update(id, { status: 'done', result });
      log(`audit done in ${result.ms} ms, ${result.pages.length} pages, ${result.findings.length} findings`);
    } catch (err) {
      const error = err instanceof GuardError ? err.message : ctl.signal.aborted ? 'The site was too slow to audit within the time limit.' : 'The audit could not finish. Try again in a minute.';
      if (!closed) store.update(id, { status: 'failed', error });
      rmSync(store.shotsDir(id), { recursive: true, force: true });
      log(`audit failed: ${err instanceof GuardError ? err.code : err.message.split('\n')[0]}`);
    } finally {
      clearTimeout(timer);
      live.delete(id);
      running = null;
      setImmediate(pump);
    }
  }

  function write(row, visitor) {
    store.update(row.id, { proposalStatus: 'running', proposalError: null });
    live.set(row.id, { proposalStep: 'Writing the proposal' });
    writeTurn = writeTurn.then(async () => {
      try {
        const { model, chat } = chatFor(visitor);
        const p = await writeProposal(row.result, chat, { business: hostOf(row.result.url), onStep: (_, d) => live.set(row.id, { proposalStep: d }) });
        const { draft, ...keep } = p;
        store.update(row.id, { proposal: { ...keep, model }, proposalStatus: null });
        log(`proposal by ${model} in ${p.ms} ms, ${p.stats.unsupportedBefore} of ${p.stats.sentences} sentences refused, flagged ${p.flagged}`);
      } catch (err) {
        store.update(row.id, { proposalStatus: null, proposalError: err instanceof WriterError ? err.message : 'The proposal could not be written. Try again.' });
        log(`proposal failed: ${err.message.split('\n')[0]}`);
      } finally {
        live.delete(row.id);
      }
    });
  }

  function send(res, status, body, type = 'text/html; charset=utf-8', headers = {}) {
    res.writeHead(status, { 'content-type': type, 'cache-control': 'no-store', 'content-security-policy': CSP, 'x-content-type-options': 'nosniff', 'referrer-policy': 'same-origin', 'x-robots-tag': 'noindex', ...headers });
    res.end(body);
  }
  const go = (res, to) => send(res, 303, '', 'text/plain', { location: to });
  const message = (res, status, title, text) => send(res, status, messagePage(title, text, opts));
  const home = (res, extra = {}, status = 200) => send(res, status, homePage({ ...opts, demo, samples, audits: demo ? [] : store.list(), ...extra }));

  async function form(req) {
    if (!/^application\/x-www-form-urlencoded\b/i.test(req.headers['content-type'] ?? '')) return null;
    let body = '';
    for await (const c of req) {
      body += c;
      if (body.length > 10_000) return null;
    }
    return new URLSearchParams(body);
  }
  /** Posts must come from this site's own pages. */
  function sameOrigin(req) {
    const site = req.headers['sec-fetch-site'];
    if (site && site !== 'same-origin') return false;
    try {
      const o = new URL(req.headers.origin);
      return o.host.toLowerCase() === String(req.headers.host).toLowerCase() || allowedHosts.has(o.host.toLowerCase());
    } catch {
      return false;
    }
  }

  async function handle(req, res) {
    const url = new URL(req.url, 'http://app');
    const path = url.pathname.slice(1);
    if (path === 'health') return send(res, 200, 'ok', 'text/plain');
    const host = String(req.headers.host ?? '').toLowerCase();
    if (allowedHosts.size && !allowedHosts.has(host) && !/^127\.0\.0\.1(:\d+)?$/.test(host)) return message(res, 421, 'Wrong address', 'This app does not answer on that host name.');
    if (who && !(await who(req.headers))) return message(res, 401, 'Sign in first', 'This app is only open through Cloudflare Access.');

    if (req.method === 'GET' || req.method === 'HEAD') {
      if (ASSETS[path]) return send(res, 200, readFileSync(new URL(path, PUBLIC)), ASSETS[path], { 'cache-control': 'public, max-age=3600' });
      if (path === '') return home(res);
      const row = ['audit', 'proposal', 'pages', 'api/audit', 'shot', 'pdf', 'csv'].includes(path) ? find(url.searchParams.get('id')) : null;
      if (!row) return message(res, 404, 'Not found', demo ? 'That audit does not exist, or it was deleted after 24 hours.' : 'That audit does not exist.');
      const l = live.get(row.id) ?? {};
      const ahead = queue.indexOf(row.id) + 1;
      if (path === 'audit') {
        if (row.status === 'failed') return message(res, 200, 'That audit did not work', row.error);
        if (row.status !== 'done') return send(res, 200, progressPage({ ...row, step: l.step }, ahead, opts));
        return send(res, 200, auditPage({ ...row, proposalStep: l.proposalStep }, opts));
      }
      if (path === 'api/audit') return send(res, 200, JSON.stringify({ status: row.status, step: l.step ?? null, detail: l.detail ?? null, ahead, proposal: row.proposalStatus ?? (row.proposal ? 'done' : null), proposalStep: l.proposalStep ?? null }), 'application/json');
      if (row.status !== 'done') return message(res, 409, 'Not ready yet', 'This audit is still running.');
      if (path === 'proposal') return send(res, 200, proposalPage({ ...row, proposalStep: l.proposalStep }, opts));
      if (path === 'pages') return send(res, 200, pagesPage(row, opts));
      if (path === 'shot') {
        const name = basename(String(url.searchParams.get('f') ?? ''));
        const file = join(shotsFor(row), name);
        if (!/^[\w-]+\.(png|jpg)$/.test(name) || !existsSync(file)) return message(res, 404, 'Not found', 'No such screenshot.');
        return send(res, 200, readFileSync(file), name.endsWith('.jpg') ? 'image/jpeg' : 'image/png', { 'cache-control': 'private, max-age=3600' });
      }
      const slug = (row.name ?? hostOf(row.result.url)).toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 60);
      if (path === 'csv') {
        const what = url.searchParams.get('what') === 'pages' ? 'pages' : 'findings';
        return send(res, 200, auditCsv(row.result, what), 'text/csv; charset=utf-8', { 'content-disposition': `attachment; filename="site-audit-${slug}-${what}.csv"` });
      }
      const visitor = visitorOf(req);
      if (demo && pdfCap.check(visitor)) return message(res, 429, 'Too many PDFs', 'Please try again within the hour.');
      if (demo) pdfCap.take(visitor);
      const job = pdfTurn.then(() => pdf(row, shotsFor(row)));
      pdfTurn = job.catch(() => {});
      const file = `site-audit-${slug}.pdf`;
      return send(res, 200, Buffer.from(await job), 'application/pdf', { 'content-disposition': `attachment; filename="${file}"` });
    }

    if (req.method !== 'POST') return message(res, 405, 'Not allowed', 'That is not something this page does.');
    if (!sameOrigin(req)) return message(res, 403, 'Refused', 'That request came from another site.');
    const data = await form(req);
    if (!data) return message(res, 400, 'Refused', 'That request could not be read.');
    const visitor = visitorOf(req);

    if (path === 'start') {
      const input = String(data.get('url') ?? '').trim();
      try {
        candidateUrls(input, auditOptions);
      } catch (err) {
        return home(res, { error: err.message, value: input.slice(0, 2000) }, 400);
      }
      const full = queue.length >= maxQueue;
      const capped = demo ? auditCap.check(visitor) : null;
      if (full || capped) {
        const error = full ? 'Several audits are already waiting. Please try again in a few minutes, or open a sample below.' : capped === 'visitor' ? `You have used this demo's ${caps.per} audits for this hour. The samples still work.` : 'The demo has done all the audits it is allowed this hour. The samples still work.';
        return home(res, { error, value: input }, 429);
      }
      if (demo) auditCap.take(visitor);
      const id = store.create({ input, visitor: demo ? visitor : null });
      queue.push(id);
      pump();
      return go(res, `audit?id=${id}`);
    }
    const row = ID_RE.test(data.get('id') ?? '') ? store.get(data.get('id')) : null; // samples cannot be changed
    if (!row) return message(res, 404, 'Not found', 'That audit does not exist.');
    if (path === 'proposal') {
      if (row.status !== 'done') return message(res, 409, 'Not ready yet', 'This audit is still running.');
      if (row.proposalStatus !== 'running') write(row, visitor);
      return go(res, `proposal?id=${row.id}`);
    }
    if (path === 'delete' && !demo) {
      if (row.id === running || row.proposalStatus === 'running') return message(res, 409, 'Still working', 'Wait for it to finish, then delete it.');
      const at = queue.indexOf(row.id);
      if (at >= 0) queue.splice(at, 1);
      store.remove(row.id);
      return go(res, './');
    }
    return message(res, 404, 'Not found', 'There is nothing here.');
  }

  const server = http.createServer((req, res) => {
    handle(req, res).catch((err) => {
      log(`error: ${err.stack?.split('\n').slice(0, 2).join(' ')}`);
      if (!res.headersSent) message(res, 500, 'Something went wrong', 'Please try again.');
      else res.end();
    });
  });
  server.requestTimeout = 30_000;
  const sweep = () => {
    const n = store.sweep({ maxAgeMs: keepMs, maxRows });
    if (n) log(`deleted ${n} expired audits`);
  };
  const timer = demo ? setInterval(sweep, 10 * 60_000).unref() : null;
  return { server, sweep, close: () => { closed = true; clearInterval(timer); server.closeAllConnections(); return new Promise((r) => server.close(r)); } };
}
