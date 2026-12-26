// Compare audits of real sites with labels made in a browser by an AI session, not by a person.
// The list, the labels and the per site results stay in data/real-sites (ignored by git); only totals are written to
// results/real-sites (first run) and results/real-sites-rerun. Run: node eval/real.mjs [--run again]
//
// labels.json  { status, sites: [{ id, control, excluded, flaws: [{ kind, accept: [check ids] }] }] }
//              accept is empty when no check is meant to catch the flaw. A site with excluded set is
//              left out of every count.
// results-first/, results-again/  <site id>/result.json, one audit per site
// review-first.json, review-again.json  { "<site id>": { alarms: { "<check id>": "right" | "wrong" }, flaws: ["seen" | "gone" | "unclear"], reasons: { "<flaw number>": "why it was not caught" },
//              other: { "<check id>": "why this finding outside the labels is wrong" } } }
//              what a second look at the live page, also by an AI session, showed; anything not listed counts as not reviewed.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { parseArgs } from 'node:util';
import { CHECKS } from '../src/checks.mjs';

const { values } = parseArgs({ options: { data: { type: 'string', default: 'data/real-sites' }, out: { type: 'string' }, run: { type: 'string', default: 'first' } } });
// --run first: the sites as the tool first met them. --run again: the same sites after fixes made
// because of the first run, which shows only that the fixes work.
const again = values.run === 'again';
values.out ??= again ? 'results/real-sites-rerun' : 'results/real-sites';
const suffix = again ? 'again' : 'first';
const NOTE = again
  ? 'This is a rerun on the same sites, after fixes made because of what the first run got wrong. It only shows that the fixes work. It is not a fair new score: that needs sites the tool has not seen. The first run is in results/real-sites.'
  : 'First run: the checks were final before any of these sites was read.';
const read = (f) => JSON.parse(readFileSync(join(values.data, f), 'utf8'));
const labels = read('labels.json');
const leftOut = labels.sites.filter((s) => s.excluded).length;
labels.sites = labels.sites.filter((s) => !s.excluded);
const review = existsSync(join(values.data, `review-${suffix}.json`)) ? read(`review-${suffix}.json`) : {};
// Flaws a visitor sees at a glance, the kind the labels are about.
const VISIBLE = new Set([...CHECKS.filter((c) => c.gate).map((c) => c.id), 'broken.placeholder_text', 'broken.menu_links_home', 'broken.dead_button', 'broken.map_error', 'reach.phone_link_mismatch', 'reach.email_link_mismatch', 'reach.two_phones', 'find.builder_title', 'find.missing_title', 'reach.placeholder_email', 'reach.placeholder_phone']);

const perCheck = new Map();
const row = (id) => perCheck.get(id) ?? perCheck.set(id, { check: id, labelled: 0, caught: 0, missed: 0, blocked: 0, alarms: 0, right: 0, wrong: 0, notReviewed: 0 }).get(id);
const noCheck = new Map();
const controls = { sites: 0, audited: 0, blocked: 0, visibleAlarms: 0, wrongAlarms: 0, scores: [] };
const sites = { total: labels.sites.length, leftOut, audited: 0, blocked: 0, failed: 0 };
const flaws = { total: 0, withCheck: 0, caught: 0, missed: 0, blocked: 0, withoutCheck: 0 };
const everything = {};
const notCaught = [];
const otherWrong = new Map();

for (const s of labels.sites) {
  const text = readFileSync(join(values.data, `results-${suffix}`, s.id, 'result.json'), 'utf8');
  const r = text.trim() ? JSON.parse(text) : null;
  const state = !r ? 'failed' : r.blocked ? 'blocked' : 'audited';
  sites[state]++;
  const fired = new Set((r?.findings ?? []).map((f) => f.check));
  for (const id of fired) everything[id] = (everything[id] ?? 0) + 1;
  const seen = review[s.id] ?? {};
  const claimed = new Set();
  for (const [i, f] of s.flaws.entries()) {
    flaws.total++;
    if (!f.accept.length) {
      flaws.withoutCheck++;
      noCheck.set(f.kind, (noCheck.get(f.kind) ?? 0) + 1);
      continue;
    }
    flaws.withCheck++;
    const hit = f.accept.find((id) => fired.has(id));
    f.accept.forEach((id) => claimed.add(id));
    const t = row(hit ?? f.accept[0]);
    t.labelled++;
    const outcome = hit ? 'caught' : state === 'audited' ? 'missed' : 'blocked';
    t[outcome]++;
    flaws[outcome]++;
    if (!hit) notCaught.push({ check: f.accept[0], kind: f.kind, outcome, secondLook: seen.flaws?.[i] ?? 'notReviewed', reason: seen.reasons?.[i] ?? null });
  }
  const alarms = [...fired].filter((id) => VISIBLE.has(id) && !claimed.has(id));
  for (const id of alarms) {
    const t = row(id);
    t.alarms++;
    t[seen.alarms?.[id] ?? 'notReviewed']++;
  }
  for (const [id, reason] of Object.entries(seen.other ?? {})) {
    if (!fired.has(id)) throw new Error(`${id} did not fire on ${s.id}`);
    const k = `${id}|${reason}`;
    const o = otherWrong.get(k) ?? otherWrong.set(k, { check: id, reason, sites: 0, controls: 0 }).get(k);
    o.sites++;
    if (s.control) o.controls++;
  }
  if (s.control) {
    controls.sites++;
    if (state === 'audited') { controls.audited++; controls.scores.push(r.score.total); } else controls.blocked++;
    controls.visibleAlarms += alarms.length;
    controls.wrongAlarms += alarms.filter((id) => seen.alarms?.[id] === 'wrong').length;
  }
}
controls.scores.sort((a, b) => a - b);
const second = { seen: 0, gone: 0, unclear: 0, notReviewed: 0 };
for (const s of labels.sites) s.flaws.forEach((_, i) => second[review[s.id]?.flaws?.[i] ?? 'notReviewed']++);

const out = {
  note: NOTE, labels: labels.status, sites, flaws, controls, secondLook: second,
  checks: [...perCheck.values()].sort((a, b) => a.check.localeCompare(b.check)),
  notCaught,
  otherWrong: [...otherWrong.values()],
  noCheck: [...noCheck].map(([kind, count]) => ({ kind, count })).sort((a, b) => b.count - a.count || a.kind.localeCompare(b.kind)),
  firedOnSites: Object.fromEntries(Object.entries(everything).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))),
};
mkdirSync(values.out, { recursive: true });
writeFileSync(join(values.out, 'summary.json'), JSON.stringify(out, null, 2) + '\n');
const md = [
  `# Real sites against labels made by an AI session${again ? ', rerun after fixes' : ''}`, '',
  NOTE, '',
  `Labels: ${labels.status}. Totals only; no business is named here.`, '',
  `${sites.leftOut} more sites were left out because their addresses were uncertain. ${sites.total} sites counted: ${sites.audited} audited, ${sites.blocked} could not be audited, ${sites.failed} failed. ${flaws.total} labelled flaws: ${flaws.withCheck} have a check, ${flaws.withoutCheck} do not. Of those with a check, ${flaws.caught} caught, ${flaws.missed} missed, ${flaws.blocked} on sites that could not be audited.`, '',
  `${controls.sites} sites were labelled as having no visible flaw. On them the visible flaw checks fired ${controls.visibleAlarms} times, ${controls.wrongAlarms} of them wrong on a second look, also by an AI session.`, '',
  '| Check | Labelled | Caught | Missed | Could not audit | Fired without a label | Right on a second look | Wrong | Not looked at |',
  '| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |',
  ...out.checks.map((c) => `| \`${c.check}\` | ${c.labelled} | ${c.caught} | ${c.missed} | ${c.blocked} | ${c.alarms} | ${c.right} | ${c.wrong} | ${c.notReviewed} |`), '',
  '## Labelled flaws that were not caught', '', '| Flaw | Second look at the page | Why it was not caught |', '| --- | --- | --- |',
  ...notCaught.map((n) => `| ${n.kind} | ${n.secondLook} | ${n.reason ?? 'not looked into'} |`), '',
  '## Wrong findings outside the labels', '', 'Only the findings that looked doubtful were checked, not all of them.', '', '| Check | Sites | Of them without a visible flaw | Why it was wrong |', '| --- | ---: | ---: | --- |',
  ...[...otherWrong.values()].map((o) => `| \`${o.check}\` | ${o.sites} | ${o.controls} | ${o.reason} |`), '',
  '## Labelled flaws with no check', '', '| Flaw | Sites |', '| --- | ---: |',
  ...out.noCheck.map((k) => `| ${k.kind} | ${k.count} |`), '',
];
writeFileSync(join(values.out, 'summary.md'), md.join('\n'));
console.log(md.join('\n'));
