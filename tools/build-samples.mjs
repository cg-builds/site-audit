// Audits the demo's three sample sites (made up businesses from fixtures/) and saves the results,
// the screenshots and a proposal in samples/. Run it again after a change to the checks or the look:
//   tools/dev node tools/build-samples.mjs      (needs the writing model, OLLAMA_URL)
import { createHash } from 'node:crypto';
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { SITES } from '../fixtures/sites.mjs';
import { startFixtures } from '../fixtures/server.mjs';
import { auditSite } from '../src/audit.mjs';
import { measure } from '../src/measure.mjs';
import { ollamaClient, writeProposal } from '../src/proposal.mjs';

const PICK = ['sunny-paws-grooming', 'lakeside-dental', 'riverbend-auto'];
const model = process.env.WRITER_MODEL ?? 'qwen3:8b';
const url = process.env.OLLAMA_URL ?? 'http://127.0.0.1:11434';
const fx = await startFixtures();
const out = [];
rmSync('samples', { recursive: true, force: true });
for (const slug of PICK) {
  const id = createHash('sha256').update(slug).digest('hex').slice(0, 24);
  mkdirSync(`samples/${id}`, { recursive: true });
  let r = await auditSite(fx.urls[slug], { allowLoopback: true, allowAnyPort: true, extraCa: fx.ca, measure, shotsDir: `samples/${id}` });
  r = JSON.parse(JSON.stringify(r).replaceAll(new URL(fx.urls[slug]).host, `${slug}.test`));
  const name = SITES.find((s) => s.slug === slug).name;
  let p;
  for (let seed = 1; seed <= 5; seed++) {
    p = await writeProposal(r, ollamaClient({ url, model, seed }), { business: name });
    if (!p.flagged) break;
  }
  const { draft, ...keep } = p;
  out.push({ id, name, result: r, proposal: { ...keep, model } });
  console.log(`${name}: ${r.score.total}, ${r.findings.length} findings, flagged ${p.flagged}`);
}
await fx.close();
writeFileSync('samples/samples.json', JSON.stringify(out, null, 1) + '\n');
