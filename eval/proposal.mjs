// Proposal faithfulness: each model writes a proposal for every flawed fixture audit, with several
// seeds. Counts sentences the claim checker refuses in the first draft, after the one rewrite, and
// in what is delivered. Results are append-only JSONL, one file per model; finished runs are skipped.
//
//   node eval/proposal.mjs --collect        audit the fixture sites once, save the inputs
//   node eval/proposal.mjs                  run every model (OLLAMA_URL, default http://127.0.0.1:11434)
//   node eval/proposal.mjs --report         rebuild summary.json and summary.md from the JSONL
import { appendFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { parseArgs } from 'node:util';
import { SITES } from '../fixtures/sites.mjs';
import { ollamaClient, writeProposal } from '../src/proposal.mjs';

const { values } = parseArgs({
  options: {
    collect: { type: 'boolean' },
    report: { type: 'boolean' },
    models: { type: 'string', default: 'qwen3:4b,qwen3:8b,qwen3.8:27b' },
    seeds: { type: 'string', default: '41,42,43' }, // seeds the claim checker was not adjusted on
    out: { type: 'string', default: 'results/proposals' },
  },
});
const OLLAMA = process.env.OLLAMA_URL ?? 'http://127.0.0.1:11434';
const INPUTS = join(values.out, 'audits.jsonl');
const fileFor = (m) => join(values.out, `${m.replace(/[^\w.]+/g, '-')}.jsonl`);
const lines = (f) => (existsSync(f) ? readFileSync(f, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l)) : []);
const models = values.models.split(',');
mkdirSync(values.out, { recursive: true });

if (values.collect) {
  const { startFixtures } = await import('../fixtures/server.mjs');
  const { auditSite } = await import('../src/audit.mjs');
  const { measure } = await import('../src/measure.mjs');
  const labels = JSON.parse(readFileSync(new URL('../fixtures/labels.json', import.meta.url), 'utf8')).sites;
  const fx = await startFixtures();
  const rows = [];
  for (const site of SITES.filter((s) => labels[s.slug]?.kind === 'flawed')) {
    const r = await auditSite(fx.urls[site.slug], { allowLoopback: true, allowAnyPort: true, extraCa: fx.ca, measure });
    const text = JSON.stringify({ site: site.slug, business: site.name, url: r.url, score: r.score.total, findings: r.findings });
    // The random local ports become made up addresses, so the inputs do not change between runs.
    let out = text;
    for (const [slug, url] of Object.entries(fx.urls)) out = out.replaceAll(new URL(url).host, `${slug}.test`);
    rows.push(out);
    console.log(site.slug, r.findings.length);
  }
  await fx.close();
  writeFileSync(INPUTS, rows.join('\n') + '\n');
} else if (!values.report) {
  const audits = lines(INPUTS);
  for (const model of models) {
    const done = new Set(lines(fileFor(model)).map((r) => `${r.site}:${r.seed}`));
    const chat = (seed) => ollamaClient({ url: OLLAMA, model, seed, timeoutMs: 600_000 });
    if (audits.some((a) => values.seeds.split(',').some((s) => !done.has(`${a.site}:${s}`)))) {
      await writeProposal(audits[0], chat(0)).catch(() => {}); // loads the model, so load time is not in the results
    }
    for (const a of audits)
      for (const seed of values.seeds.split(',').map(Number)) {
        if (done.has(`${a.site}:${seed}`)) continue;
        let row = { model, site: a.site, seed, at: new Date().toISOString() };
        try {
          const p = await writeProposal(a, chat(seed), { business: a.business });
          row = { ...row, ms: p.ms, flagged: p.flagged, uncovered: p.uncovered, ...p.stats, draft: p.draft, sections: p.sections, removed: p.removed };
        } catch (err) {
          row.error = err.message;
        }
        appendFileSync(fileFor(model), JSON.stringify(row) + '\n');
        console.log(`${model} ${a.site} seed ${seed}: ${row.error ?? `${row.unsupportedBefore}/${row.sentences} refused, ${row.unsupportedAfterRewrite} after rewrite, ${(row.ms / 1000).toFixed(1)}s`}`);
      }
  }
}

if (!values.collect) {
  const sum = (rs, k) => rs.reduce((a, r) => a + r[k], 0);
  const pct = (a, b) => (b ? Math.round((a / b) * 1000) / 10 : null);
  const perModel = models.map((model) => {
    const all = lines(fileFor(model));
    const rs = all.filter((r) => !r.error);
    const ms = rs.map((r) => r.ms).sort((a, b) => a - b);
    const reasons = {};
    for (const r of rs) for (const d of r.draft) for (const x of d.reasons) reasons[x] = (reasons[x] ?? 0) + 1;
    return {
      model, proposals: all.length, errors: all.length - rs.length, sentences: sum(rs, 'sentences'),
      refusedBefore: sum(rs, 'unsupportedBefore'), rateBefore: pct(sum(rs, 'unsupportedBefore'), sum(rs, 'sentences')),
      refusedAfterRewrite: sum(rs, 'unsupportedAfterRewrite'), rateAfterRewrite: pct(sum(rs, 'unsupportedAfterRewrite'), sum(rs, 'sentencesAfter')),
      delivered: sum(rs, 'unsupportedDelivered'), rewritten: rs.filter((r) => r.rewritten).length, flagged: rs.filter((r) => r.flagged).length,
      medianMs: ms[Math.floor(ms.length / 2)] ?? null, maxMs: ms.at(-1) ?? null, reasons,
    };
  });
  writeFileSync(join(values.out, 'summary.json'), JSON.stringify({ sites: lines(INPUTS).length, seeds: values.seeds, models: perModel }, null, 2) + '\n');
  const s = (ms) => (ms === null ? 'n/a' : `${(ms / 1000).toFixed(1)} s`);
  const md = [
    '# Proposal eval', '',
    `Every flawed fixture audit (${lines(INPUTS).length}), seeds ${values.seeds}. "Unsupported" means refused by the claim checker in \`src/claims.mjs\`. Delivered is 0 by design: what fails twice is taken out and the proposal is flagged.`, '',
    '| Model | Proposals | Errors | Sentences | Unsupported, first draft | Unsupported, after one rewrite | Delivered | Flagged | Median time | Slowest |',
    '| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |',
    ...perModel.map((m) => `| ${m.model} | ${m.proposals} | ${m.errors} | ${m.sentences} | ${m.refusedBefore} (${m.rateBefore}%) | ${m.refusedAfterRewrite} (${m.rateAfterRewrite}%) | ${m.delivered} | ${m.flagged} | ${s(m.medianMs)} | ${s(m.maxMs)} |`), '',
  ];
  writeFileSync(join(values.out, 'summary.md'), md.join('\n'));
  console.log(md.join('\n'));
  console.log(JSON.stringify(perModel.map((m) => [m.model, m.reasons])));
}
