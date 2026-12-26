// The crawler's client and the browser's proxy against small local servers.
import assert from 'node:assert/strict';
import http from 'node:http';
import { after, before, test } from 'node:test';
import { USER_AGENT, createFetcher } from '../src/fetcher.mjs';
import { startGuardProxy } from '../src/proxy.mjs';
import { openBrowser, renderPage } from '../src/render.mjs';

let server;
let base;
const seen = [];
const open = { allowLoopback: true, allowAnyPort: true, minIntervalMs: 0 };

before(async () => {
  server = http.createServer((req, res) => {
    seen.push({ url: req.url, ua: req.headers['user-agent'], at: Date.now() });
    if (req.url === '/to-lan') return res.writeHead(302, { location: 'http://192.168.1.1/' }).end();
    if (req.url === '/to-file') return res.writeHead(302, { location: 'file:///etc/passwd' }).end();
    if (req.url === '/loop') return res.writeHead(302, { location: '/loop' }).end();
    if (req.url === '/hop') return res.writeHead(301, { location: '/ok' }).end();
    if (req.url === '/slow') return;
    if (req.url === '/big') return res.end('x'.repeat(200_000));
    res.writeHead(200, { 'content-type': 'text/html' }).end('<h1>ok</h1>');
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  base = `http://127.0.0.1:${server.address().port}`;
});
after(() => {
  server.closeAllConnections();
  server.close();
});

test('loopback is refused unless a test asks for it', async () => {
  const n = seen.length;
  const r = await createFetcher({ minIntervalMs: 0, allowAnyPort: true }).fetch(base + '/ok');
  assert.equal(r.error.code, 'blocked_address');
  assert.equal(seen.length, n);
});
test('the user agent names the tool', async () => {
  const r = await createFetcher(open).fetch(base + '/ok');
  assert.equal(r.status, 200);
  assert.equal(seen.at(-1).ua, USER_AGENT);
  assert.match(USER_AGENT, /SiteAuditBot/);
});
test('redirects are followed and recorded', async () => {
  const r = await createFetcher(open).fetch(base + '/hop');
  assert.equal(r.finalUrl, base + '/ok');
  assert.equal(r.redirects.length, 1);
});
test('a redirect to the LAN is refused', async () => assert.equal((await createFetcher(open).fetch(base + '/to-lan')).error.code, 'blocked_address'));
test('a redirect to a file is refused', async () => assert.equal((await createFetcher(open).fetch(base + '/to-file')).error.code, 'bad_scheme'));
test('redirect loops end', async () => assert.equal((await createFetcher(open).fetch(base + '/loop')).error.code, 'too_many_redirects'));
test('a silent server times out', async () => assert.equal((await createFetcher({ ...open, timeoutMs: 300 }).fetch(base + '/slow')).error.code, 'timeout'));
test('large pages are cut off', async () => assert.equal((await createFetcher({ ...open, maxBytes: 1000 }).fetch(base + '/big')).truncated, true));
test('requests are at least the interval apart, one second by default', async () => {
  const f = createFetcher({ allowLoopback: true, allowAnyPort: true });
  const n = seen.length;
  await Promise.all([f.fetch(base + '/ok'), f.fetch(base + '/ok')]);
  assert.ok(seen[n + 1].at - seen[n].at >= 950, `${seen[n + 1].at - seen[n].at} ms`);
});

test('the proxy refuses loopback for http and for tunnels', async () => {
  const proxy = await startGuardProxy({ allowAnyPort: true });
  const n = seen.length;
  const { port } = new URL(proxy.url);
  const status = await new Promise((r) => http.get({ host: '127.0.0.1', port, path: base + '/ok' }, (res) => (res.resume(), r(res.statusCode))));
  assert.equal(status, 403);
  const tunnel = await new Promise((r) => http.request({ host: '127.0.0.1', port, method: 'CONNECT', path: base.slice(7) }).on('connect', (res, s) => (s.destroy(), r(res.statusCode))).end());
  assert.equal(tunnel, 403);
  assert.equal(seen.length, n);
  await proxy.close();
});

test('a page cannot make the audit browser reach the server it runs on', async () => {
  const session = await openBrowser({ allowAnyPort: true });
  const n = seen.length;
  const body = `<h1>x</h1><img src="${base}/img"><script>fetch('${base}/fetch').catch(()=>{}); const f=document.createElement('iframe'); f.src='${base}/frame'; document.body.append(f)</script>`;
  const r = await renderPage(session, { finalUrl: 'http://site.example/', status: 200, headers: { 'content-type': 'text/html' }, body });
  assert.equal(r.data.h1s[0].text, 'x');
  await new Promise((res) => setTimeout(res, 300));
  assert.equal(seen.length, n);
  assert.ok(session.proxy.stats.refused >= 1);
  await session.close();
});
