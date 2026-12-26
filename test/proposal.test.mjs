import assert from 'node:assert/strict';
import { test } from 'node:test';
import { CHECK_BY_ID } from '../src/checks.mjs';
import { checkItems, checkSentence, numbersIn, splitSentences } from '../src/claims.mjs';
import { WriterError, ollamaClient, tidy, writeProposal } from '../src/proposal.mjs';

const mk = (id, check, detail) => {
  const c = CHECK_BY_ID.get(check);
  return { id, check, title: c.title, detail, why: c.why, fix: c.fix, severity: c.severity };
};
const findings = [
  mk('F1', 'reach.phone_not_tappable', 'The number (555) 555-0107 is plain text, not a tap to call link.'),
  mk('F2', 'broken.broken_links', '2 links lead to an error page: /team (HTTP 404), /old (HTTP 404).'),
];
const audit = { url: 'https://sunny.test/', findings };
const why = (t, c = ['F1']) => checkSentence(t, c, findings);

test('a supported sentence passes', () => {
  assert.deepEqual(why('Customers cannot tap your phone number to call you.'), []);
  assert.deepEqual(why('Two links on your site lead to an error page.', ['F2']), []);
});
test('no citation, or a made up one', () => {
  assert.deepEqual(why('Customers cannot tap your phone number.', []), ['no_citation']);
  assert.deepEqual(why('Customers cannot tap your phone number.', ['F9']), ['no_citation']);
});
test('a sentence about something else', () => assert.ok(why('Your garden photos are lovely.').includes('off_topic')));
test('a problem the cited finding does not have', () => {
  assert.ok(why('Your phone page is slow.').includes('other_problem'));
  assert.ok(why('Your phone number is outdated.').includes('other_problem'));
});
test('numbers must come from the finding, as digits or words', () => {
  assert.ok(why('Five links lead to an error page.', ['F2']).includes('number'));
  assert.ok(why('You lose 30% of phone calls.').includes('number'));
  assert.deepEqual(numbersIn('two links, 1,200 people'), ['1200', '2']);
});
test('money, promises and deadlines', () => {
  assert.ok(why('I will fix the phone number for $200.').includes('price'));
  assert.ok(why('A tap to call phone number is guaranteed to help.').includes('promise'));
  assert.ok(why('I will fix the phone number within a week.').includes('promise'));
});
test('several sentences in one item are checked one by one', () => {
  assert.equal(splitSentences('Tap to call. It costs $5. See a.test now').length, 3);
  assert.deepEqual(checkItems([{ text: 'The phone number cannot be tapped. You need a new logo.', cites: ['F1'] }], findings).map((i) => i.reasons.length > 0), [false, true]);
});
test('house style', () => assert.equal(tidy('**Fix** the phone \u2014 now [F1].'), 'Fix the phone, now.'));

test('ids in the text and loose ends are cleaned up, not counted as numbers', () => {
  assert.equal(tidy('F1: The phone number cannot be tapped'), 'The phone number cannot be tapped.');
  assert.equal(tidy('Easy to call \u2014.'), 'Easy to call.');
});
test('a near copy of the finding is on topic, an invented shop is not', () => {
  const f = [mk('F1', 'find.missing_meta_description', 'x')];
  assert.deepEqual(checkSentence('Write one or two sentences that say what you do, where, and how to reach you.', ['F1'], f), []);
  assert.ok(checkSentence('Your site loads so customers can shop online.', ['F1'], [mk('F1', 'broken.site_down', 'x')]).includes('other_problem'));
});

test('a fix may let Google list the site, but not promise it', () => {
  const f = [mk('F1', 'find.noindex', 'The home page is marked noindex.')];
  assert.ok(checkSentence('Your site will show up in Google search results.', ['F1'], f, 'get').includes('promise'));
  assert.deepEqual(checkSentence('Google is allowed to list your site.', ['F1'], f, 'get'), []);
  assert.deepEqual(checkSentence('Your site is hidden, so people cannot find you in Google.', ['F1'], f, 'wrong'), []);
});
test('the finding\'s own words about Google are fine', () => {
  const f = [mk('F1', 'find.no_sitemap', 'There is no sitemap at /sitemap.xml.')];
  assert.deepEqual(checkSentence('A sitemap helps Google find every page, new ones included.', ['F1'], f, 'get'), []);
  assert.ok(checkSentence('Google will find all your pages.', ['F1'], f, 'get').includes('promise'));
});
test('a problem under What you get is refused', () => {
  assert.ok(checkSentence('Your site tells Google not to list it.', ['F1'], [mk('F1', 'find.noindex', 'The home page is marked noindex.')], 'get').includes('wrong_section'));
  assert.ok(checkSentence('Your phone number does not work as a link.', ['F1'], findings, 'get').includes('wrong_section'));
  assert.deepEqual(checkSentence('Customers can tap your phone number to call.', ['F1'], findings, 'get'), []);
});
test('an unfinished answer gets one more try', async () => {
  const replies = ['{"wrong": [', '{"ok": 1}'];
  const c = ollamaClient({ url: 'http://x', model: 'm', fetchImpl: async () => new Response(JSON.stringify({ message: { content: replies.shift() } })) });
  assert.deepEqual(await c({}), { ok: 1 });
});

const good = {
  wrong: [{ text: 'Customers cannot tap your phone number to call you.', cites: ['F1'] }],
  fixes: [{ text: 'Repair the broken links.', cites: ['F2'] }, { text: 'Turn your phone number into a tap to call link.', cites: ['F1'] }],
  get: [{ text: 'A phone number people can tap.', cites: ['F1'] }],
};
test('a clean draft needs one call, and code puts the worst fix first', async () => {
  let calls = 0;
  const p = await writeProposal(audit, async () => (calls++, good));
  assert.equal(calls, 1);
  assert.equal(p.flagged, false);
  assert.deepEqual(p.sections[1].items.map((i) => i.cites[0]), ['F1', 'F2']);
});
test('a refused sentence is rewritten once', async () => {
  const answers = [{ ...good, get: [{ text: 'You will double your sales.', cites: ['F1'] }] }, { rewrites: [{ n: 1, text: 'A phone number people can tap.', cites: ['F1'] }] }];
  const p = await writeProposal(audit, async () => answers.shift());
  assert.equal(p.stats.unsupportedBefore, 1);
  assert.equal(p.stats.unsupportedAfterRewrite, 0);
  assert.equal(p.flagged, false);
});
test('a sentence that fails twice is taken out and the proposal is flagged', async () => {
  let calls = 0;
  const bad = { text: 'You will double your sales.', cites: ['F1'] };
  const p = await writeProposal(audit, async () => (++calls === 1 ? { ...good, get: [bad] } : { rewrites: [{ n: 1, ...bad }] }));
  assert.equal(calls, 2);
  assert.equal(p.flagged, true);
  assert.equal(p.removed.length, 1);
  assert.equal(p.stats.unsupportedDelivered, 0);
  assert.ok(!JSON.stringify(p.sections).includes('double'));
});
test('a finding with no fix sentence is flagged', async () => {
  const p = await writeProposal(audit, async () => ({ ...good, fixes: [good.fixes[1]] }));
  assert.deepEqual(p.uncovered, ['F2']);
  assert.equal(p.flagged, true);
});
test('nothing found, nothing proposed', async () => assert.rejects(writeProposal({ ...audit, findings: [] }, async () => good), { status: 409 }));
test('the gate\'s own message reaches the visitor, and a sleeping PC is explained', async () => {
  const c = (fetchImpl) => ollamaClient({ url: 'http://x', model: 'm', fetchImpl });
  await assert.rejects(c(async () => new Response('{"error":"The demo is busy."}', { status: 503 }))({}), (e) => e instanceof WriterError && e.message === 'The demo is busy.' && e.status === 503);
  await assert.rejects(c(async () => { throw new TypeError('fetch failed'); })({}), /asleep/);
});
