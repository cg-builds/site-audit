// Serves the made up fixture sites on 127.0.0.1, one port each. Certificates come from a small
// certificate authority made with openssl in a temporary folder each time; the eval trusts that
// authority only for its own run. One site gets a self signed certificate, one a certificate
// that runs out in 10 days, one no https at all, and one no server (a closed port).
//
// Run it by hand with: node fixtures/server.mjs   (prints one address per site)
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import http from 'node:http';
import https from 'node:https';
import net from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { SITES, buildSite } from './sites.mjs';

function makeCerts() {
  const dir = mkdtempSync(join(tmpdir(), 'site-audit-ca-'));
  const run = (...args) => execFileSync('openssl', args, { cwd: dir, stdio: 'pipe' });
  try {
    run('req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-keyout', 'ca.key', '-out', 'ca.pem', '-days', '30', '-subj', '/CN=Site Audit Fixture CA');
    writeFileSync(join(dir, 'san.ext'), 'subjectAltName=IP:127.0.0.1,DNS:localhost\nextendedKeyUsage=serverAuth\n');
    const issue = (name, days) => {
      run('req', '-newkey', 'rsa:2048', '-nodes', '-keyout', `${name}.key`, '-out', `${name}.csr`, '-subj', '/CN=127.0.0.1');
      run('x509', '-req', '-in', `${name}.csr`, '-CA', 'ca.pem', '-CAkey', 'ca.key', '-CAcreateserial', '-out', `${name}.pem`, '-days', String(days), '-extfile', 'san.ext');
    };
    issue('good', 200);
    issue('expiring', 10);
    run('req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-keyout', 'self.key', '-out', 'self.pem', '-days', '200', '-subj', '/CN=127.0.0.1', '-addext', 'subjectAltName=IP:127.0.0.1');
    const read = (n) => ({ key: readFileSync(join(dir, `${n}.key`)), cert: readFileSync(join(dir, `${n}.pem`)) });
    return { ca: readFileSync(join(dir, 'ca.pem'), 'utf8'), good: read('good'), expiring: read('expiring'), self: read('self') };
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

const listen = (server) => new Promise((r) => server.listen(0, '127.0.0.1', () => r(server.address().port)));
const closedPort = async () => {
  const s = net.createServer();
  const p = await listen(s);
  await new Promise((r) => s.close(r));
  return p;
};

/** Start every site. Returns { ca, urls: { slug: startUrl }, httpUrls, hits: { slug: [path] }, close }. */
export async function startFixtures() {
  const certs = makeCerts();
  const urls = {};
  const hits = {};
  const servers = [];
  const httpUrls = {}; // the plain http address of the sites that have one
  for (const site of SITES) {
    hits[site.slug] = [];
    if (site.special === 'down') {
      urls[site.slug] = `https://127.0.0.1:${await closedPort()}/`;
      continue;
    }
    const files = new Map();
    const handler = (req, res) => {
      const path = decodeURIComponent(new URL(req.url, 'http://x').pathname);
      hits[site.slug].push(path);
      if (site.redirectTo) {
        res.writeHead(301, { location: urls[site.redirectTo] });
        return res.end();
      }
      const f = files.get(path) ?? files.get(path.replace(/\/$/, '')) ?? { status: 404, type: 'text/html; charset=utf-8', body: '<!doctype html><html lang="en"><head><title>Page not found</title></head><body><h1>Page not found</h1></body></html>' };
      const answer = () => {
        res.writeHead(f.status, { 'content-type': f.type, ...(f.location ? { location: f.location } : {}) });
        res.end(req.method === 'HEAD' ? undefined : f.wide && !/Mobile/.test(req.headers['user-agent'] ?? '') ? f.wide : site.scriptTo ? f.body.replace('AWAY', urls[site.scriptTo]) : f.body); // the other site may start later
      };
      if (site.slowMs && /html/.test(f.type)) setTimeout(answer, site.slowMs);
      else answer();
    };
    const pair = site.tls === 'self-signed' ? certs.self : site.tls === 'expiring' ? certs.expiring : certs.good;
    const server = site.tls === 'none' ? http.createServer(handler) : https.createServer(pair, handler);
    const port = await listen(server);
    servers.push(server);
    urls[site.slug] = `${site.tls === 'none' ? 'http' : 'https'}://127.0.0.1:${port}/`;
    for (const [k, v] of buildSite(site, { startUrl: urls[site.slug] })) files.set(k, v);
    if (site.httpTwin) {
      const twin = http.createServer((req, res) => {
        if (site.httpTwin === 'open') return handler(req, res);
        res.writeHead(301, { location: new URL(req.url, urls[site.slug]).href });
        res.end();
      });
      httpUrls[site.slug] = `http://127.0.0.1:${await listen(twin)}/`;
      servers.push(twin);
    }
  }
  return {
    ca: certs.ca,
    urls,
    httpUrls,
    hits,
    close: () => Promise.all(servers.map((s) => new Promise((r) => { s.closeAllConnections?.(); s.close(r); }))),
  };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const f = await startFixtures();
  for (const [slug, url] of Object.entries(f.urls)) console.log(`${slug.padEnd(28)} ${url}`);
  console.log('Ctrl+C to stop.');
}
