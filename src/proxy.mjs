// A small forward proxy on 127.0.0.1 that the headless browser (Playwright and Lighthouse) must use
// for every request, loopback included (Chromium runs with --proxy-bypass-list=<-loopback>). Each
// connection is checked by the same guard as the crawler and then opened to the checked address,
// so a page cannot make the server's browser reach localhost, the LAN or Docker networks.
import http from 'node:http';
import net from 'node:net';
import { checkUrl, resolveSafe } from './guard.mjs';

const IDLE_MS = 20_000;

export async function startGuardProxy({ allowLoopback = false, allowAnyPort = false, maxConnections = 64, log = () => {} } = {}) {
  const opts = { allowLoopback, allowAnyPort };
  const stats = { allowed: 0, refused: 0, refusedHosts: [] };
  let open = 0;

  function refuse(host, reason) {
    stats.refused++;
    if (stats.refusedHosts.length < 50) stats.refusedHosts.push(host);
    log(`proxy refused ${host}: ${reason}`);
  }

  const server = http.createServer(async (req, res) => {
    // Plain http requests arrive with an absolute URL.
    let target;
    try {
      target = checkUrl(req.url, opts);
      const { address } = await resolveSafe(target.hostname.replace(/^\[|\]$/g, ''), opts);
      stats.allowed++;
      const up = http.request({
        host: address,
        port: target.port || 80,
        method: req.method,
        path: target.pathname + target.search,
        headers: { ...req.headers, host: target.host, 'proxy-connection': undefined },
        timeout: IDLE_MS,
      });
      up.on('response', (r) => {
        res.writeHead(r.statusCode, r.headers);
        r.pipe(res);
      });
      up.on('timeout', () => up.destroy());
      up.on('error', () => {
        if (!res.headersSent) res.writeHead(502);
        res.end();
      });
      req.pipe(up);
    } catch (err) {
      refuse(target?.host ?? req.url, err.message);
      res.writeHead(403, { 'content-type': 'text/plain' });
      res.end('refused by site audit guard');
    }
  });

  server.on('connect', async (req, clientSocket, head) => {
    const hostPort = String(req.url);
    clientSocket.on('error', () => {});
    if (open >= maxConnections) {
      clientSocket.end('HTTP/1.1 503 Busy\r\n\r\n');
      return;
    }
    let target;
    try {
      target = checkUrl(`https://${hostPort}/`, opts);
      const { address } = await resolveSafe(target.hostname.replace(/^\[|\]$/g, ''), opts);
      stats.allowed++;
      open++;
      const upstream = net.connect({ host: address, port: Number(target.port || 443) }, () => {
        clientSocket.write('HTTP/1.1 200 Connection Established\r\n\r\n');
        if (head?.length) upstream.write(head);
        upstream.pipe(clientSocket);
        clientSocket.pipe(upstream);
      });
      const close = () => {
        upstream.destroy();
        clientSocket.destroy();
      };
      upstream.setTimeout(IDLE_MS, close);
      upstream.on('error', close);
      upstream.on('close', () => {
        open--;
        clientSocket.destroy();
      });
    } catch (err) {
      refuse(hostPort, err.message);
      clientSocket.end('HTTP/1.1 403 Forbidden\r\n\r\n');
    }
  });

  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const { port } = server.address();
  return {
    url: `http://127.0.0.1:${port}`,
    port,
    stats,
    close: () => new Promise((r) => { server.closeAllConnections?.(); server.close(() => r()); }),
  };
}

/** Chromium flags that send every request, loopback included, through the guard proxy. */
export function proxyArgs(proxyUrl) {
  return [
    `--proxy-server=${proxyUrl}`,
    '--proxy-bypass-list=<-loopback>',
    '--force-webrtc-ip-handling-policy=disable_non_proxied_udp',
    '--disable-quic',
  ];
}
