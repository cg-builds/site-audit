import assert from 'node:assert/strict';
import { test } from 'node:test';
import { CHECKS } from '../src/checks.mjs';
import { medianRun } from '../src/measure.mjs';
import { exactTotal, withFixes } from '../public/score-math.js';
import { COST, GATES, WEIGHTS, fixValues, markFor, scoreAudit } from '../src/score.mjs';

const lh = (performance = 100, accessibility = 100) => ({ lighthouse: { performance, accessibility } });
const f = (check, i = 1) => ({ id: `F${i}`, check, category: check.split('.')[0] });

test('weights are the approved ones and add up to 100', () => {
  assert.deepEqual(WEIGHTS, { find: 25, reach: 25, phones: 15, speed: 15, broken: 10, a11y: 10 });
  assert.equal(Object.values(WEIGHTS).reduce((a, b) => a + b), 100);
});
test('a clean, fast site scores 100', () => assert.equal(scoreAudit({ findings: [], measured: lh() }).total, 100));
test('the same evidence gives the same score, in any order', () => {
  const a = [f('find.noindex', 1), f('reach.no_phone', 2), f('broken.broken_links', 3)];
  assert.equal(scoreAudit({ findings: a, measured: lh() }).total, scoreAudit({ findings: [...a].reverse(), measured: lh() }).total);
});
test('noindex empties findability and nothing else', () => {
  const s = scoreAudit({ findings: [f('find.noindex')], measured: lh() });
  assert.equal(s.total, 75);
  assert.equal(s.categories[0].mark, 'red');
});
test('a category never goes below zero', () => {
  const s = scoreAudit({ findings: CHECKS.filter((c) => c.category === 'find').map((c, i) => f(c.id, i)), measured: lh() });
  assert.equal(s.categories[0].points, 0);
});
test('a site that is not there scores 0', () => {
  for (const g of GATES) assert.equal(scoreAudit({ findings: [f(g)] }).total, 0);
});
test('small timing noise does not move the speed score', () => {
  assert.equal(scoreAudit({ findings: [], measured: lh(96) }).total, scoreAudit({ findings: [], measured: lh(100) }).total);
});
test('what could not be measured is left out, not guessed', () => {
  const s = scoreAudit({ findings: [], measured: { lighthouse: null } });
  assert.equal(s.total, 100);
  assert.equal(s.complete, false);
  assert.equal(s.categories.find((c) => c.id === 'speed').mark, 'none');
});
test('every check has a cost, is a gate, explains a Lighthouse score, or is not scored', () => {
  for (const c of CHECKS) assert.ok(c.id in COST || GATES.includes(c.id) || ['speed', 'a11y', 'trust'].includes(c.category), c.id);
});
test('trust findings are listed but never move the score', () => assert.equal(scoreAudit({ findings: [f('trust.no_privacy_policy')], measured: lh() }).total, 100));
test('marks', () => assert.deepEqual([100, 80, 79, 50, 49, null].map(markFor), ['green', 'green', 'amber', 'amber', 'red', 'none']));
test('one odd Lighthouse run does not count', () => {
  const r = (performance, cls) => ({ performance, accessibility: 95, fcpMs: 1, lcpMs: 1, tbtMs: 0, cls, bytes: 1 });
  const m = medianRun([r(100, 0), r(83, 0.33), r(99, 0)]);
  assert.equal(m.performance, 99);
  assert.equal(m.cls, 0);
  assert.equal(m.runs, 3);
});
test('a site with one red category is never marked good', () => {
  const s = scoreAudit({ findings: ['reach.no_phone', 'reach.no_contact_form'].map((c, i) => f(c, i)), measured: lh() });
  assert.equal(s.total, 85);
  assert.equal(s.categories[1].mark, 'red');
  assert.equal(s.mark, 'amber');
});
test('trying a fix gives the score a new audit without that finding would give', () => {
  const findings = [f('reach.phone_not_tappable', 1), f('reach.placeholder_email', 2), f('find.short_title', 3), f('a11y.low_contrast', 4), f('speed.slow_lcp', 5)];
  const measured = lh(72, 91);
  const score = scoreAudit({ findings, measured });
  const { costs, worth } = fixValues({ findings, score });
  assert.deepEqual(Object.keys(costs), ['F3', 'F1', 'F2']); // speed and accessibility are measured, not guessed
  for (const fixed of [['F1'], ['F1', 'F2'], ['F3'], ['F1', 'F2', 'F3']]) {
    const again = scoreAudit({ findings: findings.filter((x) => !fixed.includes(x.id)), measured });
    assert.equal(Math.round(exactTotal(withFixes(score.categories, costs, fixed))), again.total, fixed.join());
  }
  assert.equal(Math.round(worth.F1 * 100) / 100, 8.75);
});
test('no fix is priced on a site that is down, or when the costs have changed since', () => {
  const down = [f(GATES[0])];
  assert.deepEqual(fixValues({ findings: down, score: scoreAudit({ findings: down }) }).costs, {});
  const findings = [f('reach.no_phone')];
  const score = scoreAudit({ findings, measured: lh() });
  score.categories[1].percent -= 10;
  assert.deepEqual(fixValues({ findings, score }).costs, {});
});
