// The crawler's HTTP client. Every request goes through the guard (src/guard.mjs), waits its turn
// so the audit sends at most one request a second, gives up after 15 seconds, sends an honest user
// agent that names the tool, and follows at most 5 redirects, checking each hop again.
//
// It never throws: network errors, refusals and timeouts come back in `error`, so a dead site is
// a finding, not a crash. TLS problems are recorded (not fatal) so the audit can report them.
import http from 'node:http';
import https from 'node:https';
import { rootCertificates } from 'node:tls';
import zlib from 'node:zlib';
import { checkUrl, guardedLookup } from './guard.mjs';

export const BOT_NAME = 'SiteAuditBot/0.1';
// Many builders send phones a page of their own, so the crawler says it is a phone, like the browser
// that draws the pages. The tool's name stays in it. A site that refuses it is reported as blocked;
// the audit never tries again under another name.
export const USER_AGENT = `Mozilla/5.0 (Linux; Android 14; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Mobile Safari/537.36 ${BOT_NAME}`;
export const ROBOTS_TOKEN = 'siteauditbot';

const DAY = 86_400_000;

export function createFetcher({
  userAgent = USER_AGENT,
  minIntervalMs = 1000,
  timeoutMs = 15_000,
  maxBytes = 3 * 1024 * 1024,
  maxRedirects = 5,
  allowLoopback = false,
  allowAnyPort = false,
  extraCa = null,
  now = () => Date.now(),
} = {}) {
  const guardOpts = { allowLoopback, allowAnyPort };
  const lookup = guardedLookup({ allowLoopback });
  const ca = extraCa ? [...rootCertificates, extraCa] : undefined;
  let nextSlot = 0;
  let count = 0;

  async function waitTurn() {
    const t = Date.now();
    const at = Math.max(t, nextSlot);
    nextSlot = at + minIntervalMs;
    if (at > t) await new Promise((r) => setTimeout(r, at - t));
  }

  function once(url, method) {
    return new Promise((resolve) => {
      const started = Date.now();
      const lib = url.protocol === 'https:' ? https : http;
      const req = lib.request(url, {
        method,
        lookup,
        agent: false,
        rejectUnauthorized: false, // checked below, so a bad certificate is a finding and not a dead end
        ca,
        servername: url.protocol === 'https:' && !/^[\d.]+$|:/.test(url.hostname) ? url.hostname : undefined,
        headers: {
          'User-Agent': userAgent,
          Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.5',
          'Accept-Encoding': 'gzip, deflate, br',
          'Accept-Language': 'en-US,en;q=0.8',
        },
      });
      let done = false;
      const finish = (out) => {
        if (done) return;
        done = true;
        clearTimeout(timer);
        resolve({ ms: Date.now() - started, ...out });
      };
      const timer = setTimeout(() => {
        finish({ error: { code: 'timeout', message: `No answer within ${timeoutMs / 1000} seconds.` } });
        req.destroy();
      }, timeoutMs);
      req.on('error', (err) => finish({ error: { code: err.code || 'network', message: err.message } }));
      req.on('response', (res) => {
        let tls = null;
        if (url.protocol === 'https:') {
          const sock = res.socket;
          const cert = sock.getPeerCertificate?.() ?? {};
          const validTo = cert.valid_to ? new Date(cert.valid_to) : null;
          tls = {
            authorized: Boolean(sock.authorized),
            error: sock.authorized ? null : String(sock.authorizationError || 'UNKNOWN'),
            validTo: validTo ? validTo.toISOString() : null,
            daysLeft: validTo ? Math.floor((validTo.getTime() - now()) / DAY) : null,
            issuer: cert.issuer?.O || cert.issuer?.CN || null,
          };
        }
        const chunks = [];
        let size = 0;
        let stream = res;
        const enc = String(res.headers['content-encoding'] || '').toLowerCase();
        if (method !== 'HEAD') {
          if (enc === 'gzip' || enc === 'x-gzip') stream = res.pipe(zlib.createGunzip());
          else if (enc === 'deflate') stream = res.pipe(zlib.createInflate());
          else if (enc === 'br') stream = res.pipe(zlib.createBrotliDecompress());
        }
        stream.on('data', (c) => {
          size += c.length;
          if (size > maxBytes) {
            res.destroy();
            return finish({ status: res.statusCode, headers: res.headers, tls, body: Buffer.concat(chunks).toString('utf8'), truncated: true });
          }
          chunks.push(c);
        });
        stream.on('end', () => finish({ status: res.statusCode, headers: res.headers, tls, body: Buffer.concat(chunks).toString('utf8') }));
        stream.on('error', (err) => finish({ status: res.statusCode, headers: res.headers, tls, body: Buffer.concat(chunks).toString('utf8'), error: { code: err.code || 'decode', message: err.message } }));
      });
      req.end();
    });
  }

  /**
   * GET (or HEAD) a URL, following redirects. Result:
   * { url, finalUrl, status, headers, body, redirects: [{ url, status, location }], tls, error, ms }
   * where tls describes the final hop and firstTls the first https hop.
   */
  async function fetchUrl(input, { method = 'GET' } = {}) {
    const redirects = [];
    let firstTls = null;
    let current;
    try {
      current = checkUrl(input, guardOpts);
    } catch (err) {
      return { url: String(input), finalUrl: String(input), redirects, error: { code: err.code || 'bad_url', message: err.message } };
    }
    const startUrl = current.href;
    let total = 0;
    for (let hop = 0; ; hop++) {
      await waitTurn();
      count++;
      const r = await once(current, method);
      total += r.ms;
      if (r.tls && !firstTls) firstTls = r.tls;
      const loc = r.headers?.location;
      if (!r.error && r.status >= 300 && r.status < 400 && loc) {
        let next;
        try {
          next = new URL(loc, current);
        } catch {
          return { ...r, url: startUrl, finalUrl: current.href, redirects, firstTls, ms: total, error: { code: 'bad_redirect', message: `Redirect to an unreadable address: ${loc}` } };
        }
        redirects.push({ url: current.href, status: r.status, location: next.href });
        if (hop + 1 > maxRedirects) return { ...r, url: startUrl, finalUrl: current.href, redirects, firstTls, ms: total, error: { code: 'too_many_redirects', message: `More than ${maxRedirects} redirects.` } };
        try {
          current = checkUrl(next.href, guardOpts);
        } catch (err) {
          return { url: startUrl, finalUrl: next.href, status: r.status, headers: r.headers, redirects, firstTls, ms: total, error: { code: err.code, message: err.message } };
        }
        continue;
      }
      return { ...r, url: startUrl, finalUrl: current.href, redirects, firstTls, ms: total };
    }
  }

  return { fetch: fetchUrl, get requests() { return count; }, guardOpts };
}
