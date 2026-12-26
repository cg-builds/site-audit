import assert from 'node:assert/strict';
import { test } from 'node:test';
import { isChallenge, judgeHome, judgeRendered } from '../src/blocked.mjs';
import { BOT_NAME, USER_AGENT } from '../src/fetcher.mjs';
import { writeProposal } from '../src/proposal.mjs';

const f = (over = {}) => ({ url: 'https://a.test/', finalUrl: 'https://a.test/', status: 200, headers: { 'content-type': 'text/html' }, body: '', ...over });
const kind = (over, page = {}) => judgeHome(f(over), { title: 'Acme', text: 'Roofs and gutters in Alder Creek.', ...page })?.kind ?? null;

test('refusals are blocks, whatever the page says', () => {
  for (const status of [403, 406, 429, 451]) assert.equal(kind({ status }), 'blocked', String(status));
  assert.equal(kind({ status: 401 }), 'login');
  assert.equal(kind({ status: 503 }, { title: 'Just a moment...', text: 'Checking your browser before accessing' }), 'blocked');
  assert.equal(kind({ headers: { 'content-type': 'text/html', 'cf-mitigated': 'challenge' } }), 'blocked');
});
test('missing pages, server errors and dead addresses stay findings', () => {
  for (const status of [200, 404, 410, 500, 503]) assert.equal(kind({ status }), null, String(status));
  assert.equal(kind({ status: undefined, error: { code: 'ECONNREFUSED' } }), null);
  assert.equal(kind({ status: undefined, error: { code: 'ENOTFOUND' } }), null);
});
test('a dropped connection or a name server hiccup proves nothing about the site', () => {
  assert.equal(kind({ status: undefined, error: { code: 'ECONNRESET' } }), 'dropped');
  assert.equal(kind({ status: undefined, error: { code: 'EAI_AGAIN' } }), 'dns');
});
test('a suspended notice or a forward to another site wins over its error status', () => {
  assert.equal(kind({ status: 403 }, { title: 'Account Suspended', notice: 'suspended' }), null);
  assert.equal(kind({ status: 403 }, { elsewhere: true }), null);
});
test('a file is not a web page', () => assert.equal(kind({ headers: { 'content-type': 'application/pdf' } }), 'not_a_page'));
test('real pages that use the same words are not blocks', () => {
  for (const title of ['Blocked drains cleared | Acme', 'Forbidden Fruit Cafe', 'Access Denied Escape Rooms', 'Security checks and alarms']) assert.equal(isChallenge({ title, text: 'Call us.' }), false, title);
  assert.equal(isChallenge({ title: 'Help', text: 'Sorry, you have been blocked '.padEnd(2000, 'and other questions. ') }), false);
});
test('an almost empty page is not judged', () => {
  const d = { title: null, text: '', words: 3, links: [], forms: [] };
  assert.equal(judgeRendered('https://a.test/', d).kind, 'empty');
  assert.equal(judgeRendered('https://a.test/', { ...d, links: [{}] }), null);
  assert.equal(judgeRendered('https://a.test/', null).kind, 'empty');
});
test('no proposal for a blocked audit, including one saved before blocks were recognised', async () => {
  const chat = () => assert.fail('the model must not be asked');
  await assert.rejects(writeProposal({ url: 'https://a.test/', blocked: { kind: 'blocked' }, findings: [] }, chat), { status: 409 });
  await assert.rejects(writeProposal({ url: 'https://a.test/', pages: [{ status: 403 }], findings: [{ id: 'F1' }] }, chat), { status: 409 });
});
test('the user agent is a phone and names the tool', () => {
  assert.equal(BOT_NAME, 'SiteAuditBot/0.1');
  assert.ok(USER_AGENT.endsWith(` ${BOT_NAME}`) && /Mobile/.test(USER_AGENT));
});
