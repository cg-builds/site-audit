import assert from 'node:assert/strict';
import { test } from 'node:test';
import { blocksAll, isAllowed, parseRobots, rulesFor } from '../src/robots.mjs';

const rules = (txt, ua = 'siteauditbot') => rulesFor(parseRobots(txt), ua);

test('disallow all blocks the site', () => assert.equal(blocksAll(rules('User-agent: *\nDisallow: /')), true));
test('an empty disallow allows everything', () => assert.equal(blocksAll(rules('User-agent: *\nDisallow:')), false));
test('no robots.txt allows everything', () => assert.equal(isAllowed(rules(''), '/x'), true));
test('a block for another bot is not ours', () => assert.equal(blocksAll(rules('User-agent: BadBot\nDisallow: /\n\nUser-agent: *\nDisallow: /admin')), false));
test('our own group wins over the star group', () => {
  const r = rules('User-agent: *\nDisallow:\n\nUser-agent: SiteAuditBot\nDisallow: /private');
  assert.equal(isAllowed(r, '/private/a'), false);
  assert.equal(isAllowed(r, '/a'), true);
});
test('the longest rule wins and allow wins a tie', () => {
  const r = rules('User-agent: *\nDisallow: /shop\nAllow: /shop/open\nDisallow: /tie\nAllow: /tie');
  assert.equal(isAllowed(r, '/shop/x'), false);
  assert.equal(isAllowed(r, '/shop/open/1'), true);
  assert.equal(isAllowed(r, '/tie'), true);
});
test('wildcards and end anchors', () => {
  const r = rules('User-agent: *\nDisallow: /*?sort=\nDisallow: /*.pdf$');
  assert.equal(isAllowed(r, '/list?sort=up'), false);
  assert.equal(isAllowed(r, '/a.pdf'), false);
  assert.equal(isAllowed(r, '/a.pdf.html'), true);
});
test('several agents can share one group, and sitemaps are read', () => {
  const p = parseRobots('User-agent: a\nUser-agent: SiteAuditBot\nDisallow: /x # note\nSitemap: https://e.test/s.xml');
  assert.equal(isAllowed(rulesFor(p, 'siteauditbot'), '/x'), false);
  assert.deepEqual(p.sitemaps, ['https://e.test/s.xml']);
});
