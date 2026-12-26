// Whole audits against fixture sites. The full set with precision and recall is eval/fixtures.mjs.
import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import { startFixtures } from '../fixtures/server.mjs';
import { auditSite } from '../src/audit.mjs';

let fx;
const dir = mkdtempSync(join(tmpdir(), 'site-audit-test-'));
const audit = (slug, over = {}) => auditSite(fx.urls[slug], { allowLoopback: true, allowAnyPort: true, extraCa: fx.ca, minIntervalMs: 0, ...over });
const ids = (r) => r.findings.map((f) => f.check).sort();
before(async () => {
  fx = await startFixtures();
});
after(async () => {
  await fx.close();
  rmSync(dir, { recursive: true, force: true });
});

test('a clean site has no findings', async () => assert.deepEqual(ids(await audit('maple-ridge-landscaping')), []));
test('a clean site full of near misses has no findings', async () => assert.deepEqual(ids(await audit('quarry-road-masonry')), []));
test('findings carry an id, a category, a severity, evidence and a crop', async () => {
  const r = await audit('sunny-paws-grooming', { shotsDir: join(dir, 'shots') });
  assert.deepEqual(ids(r), ['reach.no_booking_link', 'reach.phone_not_tappable', 'reach.placeholder_email']);
  for (const f of r.findings) {
    assert.match(f.id, /^F\d+$/);
    assert.equal(f.category, 'reach');
    assert.ok(f.severity && f.evidence.url && f.evidence.snippet);
    assert.ok(existsSync(join(dir, 'shots', f.evidence.screenshot)), f.id);
  }
  assert.equal(r.findings.find((f) => f.check === 'reach.placeholder_email').evidence.link, 'mailto:you@example.com');
  // The whole home page as one picture, with a mark where the problem is, and none where it has no place.
  assert.ok(existsSync(join(dir, 'shots', r.phone.file)));
  const spot = (check) => r.findings.find((f) => f.check === check).evidence.spot;
  assert.ok(spot('reach.phone_not_tappable').y < 0.2);
  assert.ok(spot('reach.placeholder_email').y > 0.8 && spot('reach.placeholder_email').y < 1);
  assert.equal(spot('reach.no_booking_link'), undefined);
});
test('robots.txt is respected: only the home page is read, and missing things are not guessed at', async () => {
  const r = await audit('riverbend-auto');
  assert.deepEqual(fx.hits['riverbend-auto'].filter((p) => ['/services', '/about', '/contact'].includes(p)), []);
  assert.ok(r.notChecked.includes('reach.no_contact_form'));
  assert.ok(ids(r).includes('find.robots_block_all'));
});
test('the page limit holds', async () => assert.equal((await audit('maple-ridge-landscaping', { maxPages: 2 })).pages.length, 2));
test('broken links name each failing page', async () => {
  const f = (await audit('harbor-light-cleaning')).findings.find((x) => x.check === 'broken.broken_links');
  assert.deepEqual(f.evidence.items.map((i) => i.status), [404, 404]);
});
test('a dead, parked or redirected site reports only that', async () => {
  assert.deepEqual(ids(await audit('hilltop-hardware')), ['broken.site_down']);
  assert.deepEqual(ids(await audit('oak-street-electric')), ['broken.parked']);
  assert.deepEqual(ids(await audit('silver-spoon-catering')), ['broken.wrong_redirect']);
});
test('without the test switch, a fixture address is refused', async () => {
  await assert.rejects(auditSite('https://127.0.0.1/'), { code: 'blocked_address' });
});
test('a site that blocks the audit gets a reason, no score, no findings and no more requests', async () => {
  for (const slug of ['frost-hollow-marina', 'juniper-gate-spa', 'otter-creek-kayaks']) {
    const r = await audit(slug);
    assert.ok(r.blocked.text, slug);
    assert.equal(r.score, null);
    assert.deepEqual(r.findings, []);
  }
  assert.deepEqual(fx.hits['frost-hollow-marina'], ['/']);
});
test('a page that refuses the audit is not a broken link, and nothing is called missing because of it', async () => {
  const r = await audit('saddle-brook-fencing');
  assert.deepEqual(ids(r), []);
  assert.ok(r.unread[0].endsWith('/contact'));
  for (const c of ['reach.no_contact_form', 'reach.no_email', 'reach.no_booking_link']) assert.ok(r.notChecked.includes(c), c);
});
test('a clean site full of near misses for the wider checks has no findings', async () => assert.deepEqual(ids(await audit('amber-mill-theater', { httpUrl: fx.httpUrls['amber-mill-theater'] })), []));
test('a clean site with a hidden email, a sitemap index and harmless forwards has no findings', async () => {
  const r = await audit('hazel-run-bindery');
  assert.deepEqual(ids(r), []);
  assert.ok(!fx.hits['hazel-run-bindery'].some((p) => p.startsWith('/cdn-cgi/')), 'the hidden email link is not opened');
});
test('an http link to the same site is reported, and the page is not read twice', async () => {
  const r = await audit('marsh-lane-kennels');
  assert.deepEqual(ids(r), ['a11y.file_name_alt', 'broken.old_address_links', 'find.inner_no_h1', 'find.sitemap_bad_pages']);
  assert.equal(new Set(r.pages.map((p) => p.url)).size, r.pages.length);
  assert.equal(fx.hits['marsh-lane-kennels'].filter((p) => p === '/').length, 1);
});
test('a sitemap index is followed, and a page no link leads to is read and marked', async () => {
  const r = await audit('gull-point-charters');
  assert.deepEqual(ids(r), ['broken.redirect_chain', 'find.moved_links', 'find.orphan_pages']);
  assert.deepEqual(r.pages.filter((p) => p.unlinked).map((p) => new URL(p.url).pathname), ['/spring-sale']);
  assert.ok(r.pages[0].title && r.pages[0].linkedFrom > 0);
});
