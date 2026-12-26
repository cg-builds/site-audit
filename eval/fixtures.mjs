// The fixture eval: audits every made up site, compares the findings with fixtures/labels.json and
// reports precision and recall per check. Writes, in --out (default results/fixtures):
//   audits.jsonl    one line per site: expected, found, missed, false alarms, time
//   summary.json    the numbers the README quotes
//   summary.md      the same as a table
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { parseArgs } from 'node:util';
import { auditSite } from '../src/audit.mjs';
import { CHECKS } from '../src/checks.mjs';
import { startFixtures } from '../fixtures/server.mjs';

const { values } = parseArgs({ options: { out: { type: 'string', default: 'results/fixtures' }, only: { type: 'string' }, shots: { type: 'string' } } });
const labels = JSON.parse(readFileSync(new URL('../fixtures/labels.json', import.meta.url), 'utf8')).sites;
const checkIds = CHECKS.map((c) => c.id);
const slugs = Object.keys(labels).filter((s) => !values.only || values.only.split(',').includes(s));
let measure = null;
try {
  ({ measure } = await import('../src/measure.mjs'));
} catch (err) {
  if (err.code !== 'ERR_MODULE_NOT_FOUND') throw err;
}

const fx = await startFixtures();
const rows = [];
try {
  for (const slug of slugs) {
    const shotsDir = values.shots ? join(values.shots, slug) : null;
    const r = await auditSite(fx.urls[slug], { allowLoopback: true, allowAnyPort: true, extraCa: fx.ca, httpUrl: fx.httpUrls[slug], shotsDir, measure });
    const expected = labels[slug].flaws.filter((f) => checkIds.includes(f));
    const found = r.findings.map((f) => f.check);
    const row = { site: slug, kind: labels[slug].kind, expected, found, missed: expected.filter((e) => !found.includes(e)), falseAlarms: found.filter((f) => !expected.includes(f)), blocked: r.blocked?.kind ?? null, notChecked: r.notChecked, pages: r.pages.length, requests: r.requests, ms: r.ms };
    row.blockedRight = Boolean(r.blocked) === (row.kind === 'blocked') && !(r.blocked && r.score);
    rows.push(row);
    console.log(`${row.missed.length || row.falseAlarms.length || !row.blockedRight ? 'DIFF' : 'ok  '} ${slug.padEnd(26)} found ${found.length}, missed [${row.missed}], false alarms [${row.falseAlarms}] ${(r.ms / 1000).toFixed(1)}s`);
  }
} finally {
  await fx.close();
}

const pct = (a, b) => (b ? Math.round((a / b) * 1000) / 10 : null);
const perCheck = checkIds.map((id) => {
  const tp = rows.filter((r) => r.expected.includes(id) && r.found.includes(id)).length;
  const fn = rows.filter((r) => r.missed.includes(id)).length;
  const fp = rows.filter((r) => r.falseAlarms.includes(id)).length;
  return { check: id, planted: tp + fn, tp, fp, fn, precision: pct(tp, tp + fp), recall: pct(tp, tp + fn) };
});
const sum = (k) => perCheck.reduce((a, c) => a + c[k], 0);
const clean = rows.filter((r) => r.kind === 'clean');
const times = rows.map((r) => r.ms).sort((a, b) => a - b);
const summary = {
  sites: rows.length,
  cleanSites: clean.length,
  blockedSites: rows.filter((r) => r.kind === 'blocked').length,
  blockedRecognised: rows.filter((r) => r.kind === 'blocked' && r.blockedRight).length,
  wronglyBlocked: rows.filter((r) => r.kind !== 'blocked' && r.blocked).length,
  cleanSitesWithFindings: clean.filter((r) => r.found.length).length,
  checks: checkIds.length,
  planted: sum('tp') + sum('fn'),
  found: sum('tp'),
  falseAlarms: sum('fp'),
  precision: pct(sum('tp'), sum('tp') + sum('fp')),
  recall: pct(sum('tp'), sum('tp') + sum('fn')),
  medianMs: times[Math.floor(times.length / 2)],
  maxMs: times.at(-1),
  perCheck,
};
if (!values.only) {
  mkdirSync(values.out, { recursive: true });
  rmSync(join(values.out, 'audits.jsonl'), { force: true });
  writeFileSync(join(values.out, 'audits.jsonl'), rows.map((r) => JSON.stringify(r)).join('\n') + '\n');
  writeFileSync(join(values.out, 'summary.json'), JSON.stringify(summary, null, 2) + '\n');
  const md = [
    '# Fixture eval',
    '',
    `${summary.sites} made up sites (${summary.cleanSites} clean, ${summary.blockedSites} that block the audit), ${summary.checks} checks, ${summary.planted} planted flaws. Rebuilt with \`npm run eval:fixtures\`.`,
    '',
    `Precision ${summary.precision}%, recall ${summary.recall}%, ${summary.falseAlarms} false alarms, ${summary.cleanSitesWithFindings} clean sites with a finding. ${summary.blockedRecognised} of ${summary.blockedSites} blocked sites recognised, ${summary.wronglyBlocked} open sites wrongly called blocked.`,
    '',
    '| Check | Planted | Found | False alarms | Missed | Precision | Recall |',
    '| --- | --- | --- | --- | --- | --- | --- |',
    ...perCheck.map((c) => `| \`${c.check}\` | ${c.planted} | ${c.tp} | ${c.fp} | ${c.fn} | ${c.precision === null ? 'n/a' : c.precision + '%'} | ${c.recall === null ? 'n/a' : c.recall + '%'} |`),
    '',
  ];
  writeFileSync(join(values.out, 'summary.md'), md.join('\n'));
}
console.log(`\nprecision ${summary.precision}% recall ${summary.recall}% over ${summary.planted} planted flaws, ${summary.falseAlarms} false alarms`);
process.exit(rows.some((r) => r.missed.length || r.falseAlarms.length || !r.blockedRight) ? 1 : 0);
