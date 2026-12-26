// Score stability and time per audit: audits the same site several times and reports the spread.
// node eval/stability.mjs [--runs 5] [--sites a,b] [--out results/stability]
// Appends nothing: each run rewrites runs.jsonl and summary.json.
import { mkdirSync, writeFileSync } from 'node:fs';
import { cpus } from 'node:os';
import { join } from 'node:path';
import { parseArgs } from 'node:util';
import { auditSite } from '../src/audit.mjs';
import { measure } from '../src/measure.mjs';
import { startFixtures } from '../fixtures/server.mjs';

const { values } = parseArgs({
  options: {
    runs: { type: 'string', default: '5' },
    sites: { type: 'string', default: 'maple-ridge-landscaping,riverbend-auto,foxglove-photography,lakeside-dental,harbor-light-cleaning' },
    out: { type: 'string', default: 'results/stability' },
    live: { type: 'string' }, // real addresses instead of fixtures; use only sites you own
  },
});
const fx = values.live ? null : await startFixtures();
const slugs = (values.live ?? values.sites).split(',');
const rows = [];
try {
  for (const slug of slugs) {
    for (let run = 1; run <= Number(values.runs); run++) {
      const r = await (fx ? auditSite(fx.urls[slug], { allowLoopback: true, allowAnyPort: true, extraCa: fx.ca, measure }) : auditSite(slug, { measure }));
      const row = { site: slug, run, total: r.score.total, marks: r.score.categories.map((c) => c.mark), points: r.score.categories.map((c) => c.points), performance: r.measured?.lighthouse?.performance ?? null, lcpMs: r.measured?.lighthouse?.lcpMs ?? null, cls: r.measured?.lighthouse?.cls ?? null, findings: r.findings.map((f) => f.check), pages: r.pages.length, ms: r.ms, timings: r.timings, errors: r.measured?.errors ?? [] };
      rows.push(row);
      console.log(`${slug.padEnd(26)} run ${run}: ${row.total} (Lighthouse ${row.performance}) ${(r.ms / 1000).toFixed(1)}s`);
    }
  }
} finally {
  await fx?.close();
}
const same = (list) => new Set(list.map((x) => JSON.stringify(x))).size === 1;
const sites = [...new Set(rows.map((r) => r.site))].map((site) => {
  const rs = rows.filter((r) => r.site === site);
  const t = rs.map((r) => r.total);
  const p = rs.map((r) => r.performance);
  return { site, runs: rs.length, min: Math.min(...t), max: Math.max(...t), spread: Math.max(...t) - Math.min(...t), rawLighthouseSpread: Math.max(...p) - Math.min(...p), marksStable: same(rs.map((r) => r.marks)), findingsStable: same(rs.map((r) => r.findings)) };
});
const ms = rows.map((r) => r.ms).sort((a, b) => a - b);
const summary = { runs: rows.length, maxSpread: Math.max(...sites.map((s) => s.spread)), marksStable: sites.every((s) => s.marksStable), findingsStable: sites.every((s) => s.findingsStable), medianMs: ms[Math.floor(ms.length / 2)], minMs: ms[0], maxMs: ms.at(-1), machine: `${cpus()[0]?.model ?? 'unknown'}, ${process.env.DEV_CPUS ?? 6} CPUs given to the container`, sites };
mkdirSync(values.out, { recursive: true });
writeFileSync(join(values.out, 'runs.jsonl'), rows.map((r) => JSON.stringify(r)).join('\n') + '\n');
writeFileSync(join(values.out, 'summary.json'), JSON.stringify(summary, null, 2) + '\n');
console.log(JSON.stringify(summary, null, 2));
