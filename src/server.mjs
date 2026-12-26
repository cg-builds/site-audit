// Starts the app from the environment. DEMO_MODE=1 is the public demo.
import { accessChecker } from './access.mjs';
import { createApp } from './app.mjs';
import { ollamaClient } from './proposal.mjs';
import { openStore } from './store.mjs';

const env = process.env;
const demo = env.DEMO_MODE === '1';
const dataDir = env.DATA_DIR ?? 'data';
const model = env.WRITER_MODEL ?? (demo ? 'qwen3:4b' : 'qwen3:8b');
const url = env.OLLAMA_URL ?? (demo ? 'http://127.0.0.1:8793' : 'http://127.0.0.1:11434');
const store = openStore(dataDir);
const app = createApp({
  store,
  demo,
  samplesDir: new URL('../samples', import.meta.url).pathname,
  publicHosts: (env.PUBLIC_HOSTS ?? '').split(',').map((h) => h.trim()).filter(Boolean),
  who: demo ? null : accessChecker({ team: env.ACCESS_TEAM_DOMAIN, aud: env.ACCESS_AUD, dataDir }),
  chatFor: (visitor) => ({ model, chat: ollamaClient({ url, model, seed: Math.floor(Math.random() * 1e6), headers: demo ? { 'x-demo-visitor': visitor } : {} }) }),
});
const host = env.BIND ?? '127.0.0.1';
const port = Number(env.PORT ?? (demo ? 8795 : 8794));
app.server.listen(port, host, () => console.log(`site-audit ${demo ? 'demo' : 'app'} on http://${host}:${port}, writer ${model}`));
for (const sig of ['SIGTERM', 'SIGINT']) process.on(sig, () => app.close().then(() => process.exit(0)));
