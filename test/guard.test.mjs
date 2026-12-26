import assert from 'node:assert/strict';
import { test } from 'node:test';
import { candidateUrls, checkUrl, guardedLookup, isBlockedIp, resolveSafe } from '../src/guard.mjs';

const code = (fn) => {
  try {
    fn();
  } catch (e) {
    return e.code;
  }
  return null;
};

test('private, local, Docker and reserved IPv4 addresses are blocked', () => {
  for (const ip of ['127.0.0.1', '127.9.9.9', '0.0.0.0', '10.0.0.5', '172.16.0.1', '172.17.0.1', '172.31.250.10', '192.168.1.10', '192.168.1.248', '169.254.169.254', '100.64.0.1', '198.18.0.1', '224.0.0.1', '255.255.255.255']) assert.equal(isBlockedIp(ip), true, ip);
});

test('public IPv4 addresses are allowed', () => {
  for (const ip of ['1.1.1.1', '93.184.216.34', '172.15.0.1', '172.32.0.1', '192.167.1.1', '100.128.0.1']) assert.equal(isBlockedIp(ip), false, ip);
});

test('IPv6 loopback, local and wrapped private addresses are blocked', () => {
  for (const ip of ['::', '::1', 'fe80::1', 'fd00::1', 'ff02::1', '::ffff:127.0.0.1', '::ffff:c0a8:010a', '64:ff9b::c0a8:10a', '64:ff9b::10.0.0.1', '2002:7f00:1::1', '2001:db8::1']) assert.equal(isBlockedIp(ip), true, ip);
  assert.equal(isBlockedIp('2606:4700:4700::1111'), false);
});

test('something that is not an address is blocked', () => assert.equal(isBlockedIp('nope'), true));

test('only http and https', () => {
  for (const u of ['ftp://example.com', 'file:///etc/passwd', 'javascript:alert(1)', 'gopher://example.com', 'data:text/html,hi']) assert.equal(code(() => checkUrl(u)), 'bad_scheme', u);
  assert.equal(checkUrl('https://example.com/a').href, 'https://example.com/a');
});

test('odd spellings of loopback are caught after URL parsing', () => {
  for (const u of ['http://2130706433/', 'http://0x7f.1/', 'http://127.1/', 'http://0177.0.0.1/', 'http://[::ffff:127.0.0.1]/', 'http://[::1]/']) assert.equal(code(() => checkUrl(u)), 'blocked_address', u);
});

test('local names, credentials, odd ports and long addresses are refused', () => {
  for (const u of ['http://localhost/', 'http://a.localhost/', 'http://nas.local/', 'http://db.internal/', 'http://router.lan/']) assert.equal(code(() => checkUrl(u)), 'blocked_address', u);
  assert.equal(code(() => checkUrl('http://user:pw@example.com/')), 'bad_url');
  assert.equal(code(() => checkUrl('http://example.com:11434/')), 'bad_port');
  assert.equal(code(() => checkUrl('http://ollama/')), 'bad_url');
  assert.equal(code(() => checkUrl('https://example.com/' + 'a'.repeat(3000))), 'bad_url');
});

test('a host is refused when any address it resolves to is private', async () => {
  const resolver = (h, o, cb) => cb(null, [{ address: '93.184.216.34', family: 4 }, { address: '192.168.1.10', family: 4 }]);
  await assert.rejects(resolveSafe('sneaky.example', { resolver }), { code: 'blocked_address' });
});

test('the connection gets the address that was checked', async () => {
  let calls = 0;
  const resolver = (h, o, cb) => cb(null, [{ address: ++calls === 1 ? '93.184.216.34' : '127.0.0.1', family: 4 }]);
  assert.deepEqual(await resolveSafe('rebind.example', { resolver }), { address: '93.184.216.34', family: 4 });
  assert.equal(calls, 1);
});

test('lookup answers in the shape Node asks for', async () => {
  const resolver = (h, o, cb) => cb(null, [{ address: '1.1.1.1', family: 4 }]);
  const got = await new Promise((r) => guardedLookup({ resolver })('x.example', { all: true }, (e, a) => r(a)));
  assert.deepEqual(got, [{ address: '1.1.1.1', family: 4 }]);
});

test('a bare domain is tried on https, then http', () => {
  assert.deepEqual(candidateUrls(' example.com '), ['https://example.com/', 'http://example.com/']);
  assert.deepEqual(candidateUrls('http://example.com/x'), ['http://example.com/x']);
  assert.equal(code(() => candidateUrls('')), 'bad_url');
  assert.equal(code(() => candidateUrls('javascript:alert(1)')), 'bad_scheme');
});
