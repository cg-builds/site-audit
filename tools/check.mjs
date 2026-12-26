// The project check: lint, then every test. Ends with CHECK: PASS or CHECK: FAIL.
import { spawnSync } from 'node:child_process';

const lint = spawnSync(process.execPath, ['tools/lint.mjs'], { encoding: 'utf8' });
process.stdout.write(lint.stdout);
const t = spawnSync(process.execPath, ['--test', '--test-concurrency=1', '--test-reporter=tap', 'test/*.test.mjs'], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
const n = (k) => Number(t.stdout.match(new RegExp(`^# ${k} (\\d+)`, 'm'))?.[1] ?? 0);
if (t.status !== 0) console.log(t.stdout.split('\n').filter((l) => /^\s*not ok|error:|expected:|actual:/.test(l)).slice(0, 40).join('\n') || t.stderr.slice(-2000));
console.log(`tests: ${n('pass')} passed, ${n('fail')} failed, ${n('skipped')} skipped`);
const ok = lint.status === 0 && t.status === 0 && n('pass') > 0;
console.log(ok ? 'CHECK: PASS' : 'CHECK: FAIL');
process.exit(ok ? 0 : 1);
