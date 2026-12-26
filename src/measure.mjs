// Speed, tap targets and accessibility for the home page: Lighthouse (mobile, simulated slow 4G,
// its defaults, median of 3 runs) and axe-core. Lighthouse gets its own Chromium, behind the same guard proxy as
// every other browser request. The numbers are measured on this machine and will differ from
// Google PageSpeed; the page says so.
import { createServer } from 'node:net';
import axe from 'axe-core';
import lighthouse from 'lighthouse';
import { chromium } from 'playwright';
import { PHONE, SANDBOX } from './render.mjs';
import { proxyArgs } from './proxy.mjs';

const LIGHTHOUSE_LIMIT_MS = 60_000;
const SPEED_BUDGET_MS = 60_000;
export const LIGHTHOUSE_RUNS = 3; // one run in five differs on real sites, so take the median

const freePort = () =>
  new Promise((resolve, reject) => {
    const s = createServer();
    s.on('error', reject);
    s.listen(0, '127.0.0.1', () => {
      const { port } = s.address();
      s.close(() => resolve(port));
    });
  });

export async function runLighthouse(url, proxyUrl) {
  const port = await freePort();
  const browser = await chromium.launch({
    chromiumSandbox: SANDBOX,
    args: [...proxyArgs(proxyUrl), `--remote-debugging-port=${port}`, '--ignore-certificate-errors', '--disable-dev-shm-usage'],
  });
  let timer;
  try {
    const run = lighthouse(url, {
      port,
      logLevel: 'silent',
      output: 'json',
      onlyCategories: ['performance', 'accessibility'],
      formFactor: 'mobile',
      emulatedUserAgent: PHONE.userAgent,
      maxWaitForLoad: 30_000,
    });
    const limit = new Promise((_, reject) => {
      timer = setTimeout(() => reject(new Error('Lighthouse took too long')), LIGHTHOUSE_LIMIT_MS);
    });
    const { lhr } = await Promise.race([run, limit]);
    if (lhr.runtimeError) throw new Error(lhr.runtimeError.message);
    const num = (id) => lhr.audits[id]?.numericValue ?? null;
    const pct = (s) => (s === null || s === undefined ? null : Math.round(s * 100));
    const lcpNode = findNode(lhr.audits['lcp-breakdown-insight'] ?? lhr.audits['lcp-discovery-insight']);
    const requests = lhr.audits['network-requests']?.details?.items ?? [];
    const biggest = [...requests].sort((a, b) => (b.transferSize ?? 0) - (a.transferSize ?? 0))[0];
    return {
      version: lhr.lighthouseVersion,
      performance: pct(lhr.categories.performance?.score),
      accessibility: pct(lhr.categories.accessibility?.score),
      fcpMs: Math.round(num('first-contentful-paint') ?? 0),
      lcpMs: Math.round(num('largest-contentful-paint') ?? 0),
      tbtMs: Math.round(num('total-blocking-time') ?? 0),
      cls: Math.round((num('cumulative-layout-shift') ?? 0) * 1000) / 1000,
      bytes: Math.round(num('total-byte-weight') ?? 0),
      lcpSnippet: lcpNode?.snippet ?? null,
      scriptBytes: requests.filter((r) => r.resourceType === 'Script').reduce((a, r) => a + (r.transferSize ?? 0), 0),
      bigImages: requests.filter((r) => r.resourceType === 'Image' && r.transferSize > 500_000).map((r) => ({ url: String(r.url).slice(0, 300), bytes: r.transferSize })),
      biggest: biggest ? { url: String(biggest.url).slice(0, 300), bytes: biggest.transferSize } : null,
    };
  } finally {
    clearTimeout(timer);
    await browser.close().catch(() => {});
  }
}

/** The middle value of each number over the runs, so one odd run cannot move the score. */
export function medianRun(runs) {
  const mid = (k) => {
    const v = runs.map((r) => r[k]).filter((x) => x !== null).sort((a, b) => a - b);
    return v.length ? v[Math.floor((v.length - 1) / 2)] : null;
  };
  const out = { ...runs[0], runs: runs.length };
  for (const k of ['performance', 'accessibility', 'fcpMs', 'lcpMs', 'tbtMs', 'cls', 'bytes', 'scriptBytes']) out[k] = mid(k);
  return out;
}

function findNode(value) {
  if (!value || typeof value !== 'object') return null;
  if (value.type === 'node' && value.snippet) return value;
  for (const v of Object.values(value)) {
    const hit = findNode(v);
    if (hit) return hit;
  }
  return null;
}

/** axe-core on a page that is already open. Only rules for WCAG A and AA, plus tap target size. */
export async function runAxe(page) {
  await page.evaluate(axe.source);
  const violations = await page.evaluate(async () => {
    const r = await window.axe.run(document, { runOnly: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'], rules: { 'target-size': { enabled: true } }, resultTypes: ['violations'] });
    return r.violations.map((v) => ({ rule: v.id, impact: v.impact, help: v.help, count: v.nodes.length, snippet: v.nodes[0]?.html?.slice(0, 300) ?? null, selector: typeof v.nodes[0]?.target?.[0] === 'string' ? v.nodes[0].target[0] : null }));
  });
  return { version: axe.version, violations };
}

/** Called by auditSite after the crawl. A tool that fails is reported as not measured. */
export async function measure({ site, session, onStep = () => {}, signal }) {
  const home = site.pages[0];
  const out = { lighthouse: null, axe: null, errors: [] };
  onStep('accessibility', 'Checking accessibility and tap targets');
  try {
    out.axe = await runAxe(home.page);
  } catch (err) {
    out.errors.push(`axe-core: ${err.message.split('\n')[0]}`);
  }
  const runs = [];
  const from = Date.now();
  for (let i = 1; i <= LIGHTHOUSE_RUNS; i++) {
    if (signal?.aborted || (runs.length && Date.now() - from > SPEED_BUDGET_MS)) break; // very slow site: use what we have
    onStep('speed', `Measuring speed, run ${i} of ${LIGHTHOUSE_RUNS}`);
    try {
      runs.push(await runLighthouse(home.fetch.finalUrl, session.proxy.url));
    } catch (err) {
      out.errors.push(`Lighthouse: ${err.message.split('\n')[0]}`);
      if (!runs.length) break; // a page that fails once this way fails every time
    }
  }
  if (runs.length) out.lighthouse = medianRun(runs);
  return out;
}
