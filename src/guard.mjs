// Safety guard for every request the audit makes: the crawler's own requests and, through
// src/proxy.mjs, every request the headless browser makes while it renders a page.
//
// - Only http and https URLs, no user name or password in the URL, at most 2000 characters.
// - Only ports 80, 443, 8080 and 8443.
// - The host is resolved here and refused when any address it resolves to is loopback, private
//   (LAN), link local, carrier grade NAT, Docker's 172.16.0.0/12, multicast, reserved or a
//   documentation range, for IPv4 and IPv6 (IPv4 mapped and NAT64 addresses are unwrapped).
// - The connection then goes to the address that was checked, so a second DNS answer cannot
//   swap in a private address (DNS rebinding). Every redirect hop is checked again.
//
// The fixture eval and the tests serve their made up sites on 127.0.0.1, so they pass
// { allowLoopback: true, allowAnyPort: true }. Nothing in the app or the demo sets those.
import { lookup as dnsLookup } from 'node:dns';
import { BlockList, isIP } from 'node:net';

export class GuardError extends Error {
  constructor(code, message) {
    super(message);
    this.name = 'GuardError';
    this.code = code;
  }
}

const PORTS = new Set([80, 443, 8080, 8443]);
const MAX_URL = 2000;

const blocked = new BlockList();
for (const [net, bits] of [
  ['0.0.0.0', 8], ['10.0.0.0', 8], ['100.64.0.0', 10], ['127.0.0.0', 8], ['169.254.0.0', 16],
  ['172.16.0.0', 12], ['192.0.0.0', 24], ['192.0.2.0', 24], ['192.88.99.0', 24], ['192.168.0.0', 16],
  ['198.18.0.0', 15], ['198.51.100.0', 24], ['203.0.113.0', 24], ['224.0.0.0', 4], ['240.0.0.0', 4],
]) blocked.addSubnet(net, bits, 'ipv4');
for (const [net, bits] of [
  ['::', 128], ['::1', 128], ['fc00::', 7], ['fe80::', 10], ['fec0::', 10], ['ff00::', 8],
  ['100::', 64], ['2001:db8::', 32], ['2001::', 32], ['2001:10::', 28], ['3fff::', 20],
]) blocked.addSubnet(net, bits, 'ipv6');

const BAD_NAMES = /(^|\.)(localhost|local|internal|lan|home|corp|intranet|home\.arpa|localdomain)$/i;

// The IPv4 address hidden inside an IPv6 one (mapped, compatible, NAT64, 6to4), or null.
function embeddedV4(ip) {
  const s = ip.toLowerCase();
  let m = s.match(/^(?:::ffff:|::|64:ff9b::)(\d+\.\d+\.\d+\.\d+)$/);
  if (m) return m[1];
  m = s.match(/^(?:::ffff:|64:ff9b::)([0-9a-f]{1,4}):([0-9a-f]{1,4})$/);
  if (m) {
    const a = parseInt(m[1], 16);
    const b = parseInt(m[2], 16);
    return `${a >> 8}.${a & 255}.${b >> 8}.${b & 255}`;
  }
  m = s.match(/^2002:([0-9a-f]{1,4}):([0-9a-f]{1,4}):/);
  if (m) {
    const a = parseInt(m[1], 16);
    const b = parseInt(m[2], 16);
    return `${a >> 8}.${a & 255}.${b >> 8}.${b & 255}`;
  }
  return null;
}

export function isLoopback(ip) {
  const v4 = isIP(ip) === 6 ? embeddedV4(ip) : ip;
  if (v4 && isIP(v4) === 4) return v4.startsWith('127.');
  return ip === '::1';
}

/** True when the audit must never connect to this address. */
export function isBlockedIp(ip, { allowLoopback = false } = {}) {
  const fam = isIP(ip);
  if (!fam) return true;
  if (allowLoopback && isLoopback(ip)) return false;
  if (fam === 4) return blocked.check(ip, 'ipv4');
  const v4 = embeddedV4(ip);
  if (v4 && isIP(v4) === 4) return blocked.check(v4, 'ipv4');
  return blocked.check(ip, 'ipv6');
}

/** Parse and check a URL's shape (scheme, credentials, port, host name). Returns a URL. */
export function checkUrl(input, { allowAnyPort = false, allowLoopback = false } = {}) {
  if (typeof input !== 'string' && !(input instanceof URL)) throw new GuardError('bad_url', 'That is not a web address.');
  const raw = String(input).trim();
  if (raw.length > MAX_URL) throw new GuardError('bad_url', 'That web address is too long.');
  let u;
  try {
    u = new URL(raw);
  } catch {
    throw new GuardError('bad_url', 'That is not a web address.');
  }
  if (u.protocol !== 'http:' && u.protocol !== 'https:') throw new GuardError('bad_scheme', 'Only http and https addresses can be audited.');
  if (u.username || u.password) throw new GuardError('bad_url', 'Addresses with a user name or password are refused.');
  const port = Number(u.port || (u.protocol === 'https:' ? 443 : 80));
  if (!allowAnyPort && !PORTS.has(port)) throw new GuardError('bad_port', `Port ${port} is refused; only 80, 443, 8080 and 8443 are allowed.`);
  const host = u.hostname.replace(/^\[|\]$/g, '');
  if (!host) throw new GuardError('bad_url', 'That address has no host name.');
  if (isIP(host)) {
    if (isBlockedIp(host, { allowLoopback })) throw new GuardError('blocked_address', 'That address is on a private, local or reserved network and is refused.');
  } else {
    if (BAD_NAMES.test(host) && !(allowLoopback && host === 'localhost')) throw new GuardError('blocked_address', 'Local network names are refused.');
    if (!host.includes('.')) throw new GuardError('bad_url', 'That host name has no domain.');
  }
  return u;
}

/**
 * A dns.lookup replacement for http.request and net.connect: resolves every address and refuses
 * the host when any of them is blocked, then hands back the first one. The connection uses the
 * address checked here.
 */
export function guardedLookup({ allowLoopback = false, resolver = dnsLookup } = {}) {
  return function lookup(hostname, options, callback) {
    if (typeof options === 'function') {
      callback = options;
      options = {};
    }
    const host = String(hostname).replace(/^\[|\]$/g, '');
    resolver(host, { all: true, verbatim: true }, (err, addresses) => {
      if (err) return callback(err);
      const list = Array.isArray(addresses) ? addresses : [{ address: addresses, family: isIP(addresses) }];
      if (!list.length) return callback(new GuardError('no_address', `${host} has no address.`));
      const bad = list.find((a) => isBlockedIp(a.address, { allowLoopback }));
      if (bad) return callback(new GuardError('blocked_address', `${host} resolves to a private, local or reserved address and is refused.`));
      const wanted = options?.family === 4 || options?.family === 6 ? list.filter((a) => a.family === options.family) : list;
      const pick = wanted[0] ?? list[0];
      if (options?.all) return callback(null, [{ address: pick.address, family: pick.family }]);
      return callback(null, pick.address, pick.family);
    });
  };
}

/** Resolve a host with the guard and return the address it allows (for the proxy). */
export function resolveSafe(host, opts = {}) {
  return new Promise((resolve, reject) => {
    guardedLookup(opts)(host, {}, (err, address, family) => (err ? reject(err) : resolve({ address, family })));
  });
}

/**
 * Turn what a person typed into the URLs to try, best first: a bare domain becomes https and then
 * http. Throws GuardError for anything the guard refuses.
 */
export function candidateUrls(input, opts = {}) {
  const raw = String(input ?? '').trim();
  if (!raw) throw new GuardError('bad_url', 'Type a web address first.');
  if (/^[a-z][a-z0-9+.-]*:\/\//i.test(raw)) return [checkUrl(raw, opts).href];
  if (/^[a-z][a-z0-9+.-]*:/i.test(raw) && !/^[^:/]+:\d+/.test(raw)) throw new GuardError('bad_scheme', 'Only http and https addresses can be audited.');
  return [checkUrl(`https://${raw}`, opts).href, checkUrl(`http://${raw}`, opts).href];
}
