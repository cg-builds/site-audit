// Syntax check for every .mjs file, plus the house rules for text: no em or en dashes anywhere.
import { spawnSync } from 'node:child_process';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';

const SKIP = new Set(['node_modules', '.git', 'tmp', 'data']);
function* walk(dir) {
  for (const n of readdirSync(dir)) {
    if (SKIP.has(n)) continue;
    const p = join(dir, n);
    if (statSync(p).isDirectory()) yield* walk(p);
    else yield p;
  }
}
let bad = 0;
for (const f of walk('.')) {
  if (f.endsWith('.mjs')) {
    const r = spawnSync(process.execPath, ['--check', f], { encoding: 'utf8' });
    if (r.status !== 0) {
      bad++;
      console.log(`${f}: ${r.stderr.split('\n').find((l) => /Error/.test(l)) ?? 'syntax error'}`);
    }
  }
  if (/\.(mjs|js|md|html|css|json)$/.test(f) && !/package-lock|results[\\/]/.test(f)) {
    readFileSync(f, 'utf8').split('\n').forEach((l, i) => {
      if (/[\u2013\u2014]/.test(l)) {
        bad++;
        console.log(`${f}:${i + 1} has a long dash`);
      }
    });
  }
}
console.log(bad ? `lint: ${bad} problems` : 'lint: ok');
process.exit(bad ? 1 : 0);
