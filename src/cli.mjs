// Audit one site from the command line: node src/cli.mjs example.com [--html folder] [--json]
import { cpSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { parseArgs } from 'node:util';
import { auditSite } from './audit.mjs';
import { measure } from './measure.mjs';
import { auditBody, layout } from './views.mjs';

const { values, positionals } = parseArgs({ allowPositionals: true, options: { html: { type: 'string' }, json: { type: 'boolean' } } });
if (!positionals[0]) {
  console.error('usage: node src/cli.mjs <web address> [--html folder] [--json]');
  process.exit(2);
}
try {
  const r = await auditSite(positionals[0], { measure, shotsDir: values.html, onStep: (s, d) => values.json || console.log(`. ${d}`) });
  if (r.blocked) {
    console.log(values.json ? JSON.stringify(r, null, 2) : `\n${r.blocked.text}`);
    process.exit(3);
  }
  if (values.html) {
    cpSync(new URL('../public', import.meta.url), values.html, { recursive: true });
    writeFileSync(join(values.html, 'index.html'), layout({ title: `Site audit of ${r.url}`, wide: true, body: auditBody(r, (f) => f) }));
  }
  if (values.json) console.log(JSON.stringify(r, null, 2));
  else {
    console.log(`\n${r.url}  (${r.pages.length} pages, ${(r.ms / 1000).toFixed(1)} s)`);
    console.log(`Score ${r.score.total} of 100: ${r.score.categories.map((c) => `${c.name} ${c.points ?? 'not measured'}/${c.weight}`).join(', ')}`);
    for (const f of r.findings) console.log(`${f.id} [${f.severity}] ${f.check}: ${f.detail}`);
    if (!r.findings.length) console.log('Nothing found.');
    if (r.notChecked.length) console.log(`Not checked (some pages could not be read): ${r.notChecked.join(', ')}`);
  }
} catch (err) {
  console.error(`Refused: ${err.message}`);
  process.exit(1);
}
