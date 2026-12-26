// The PDF: page 1 is the proposal with the score, the pages after it are the evidence. Printed by
// Chromium from one self contained HTML string, with scripts off and every request refused.
import { existsSync, readFileSync } from 'node:fs';
import { basename, join } from 'node:path';
import { chromium } from 'playwright';
import { SANDBOX } from './render.mjs';
import { auditHead, day, esc, finding, hostOf, measuredNote, proposalBody, scoreCard } from './views.mjs';

const PUBLIC = new URL('../public/', import.meta.url);

export function pdfHtml(row, shotsDir) {
  const r = row.result;
  const font = readFileSync(new URL('schibsted-grotesk-latin-wght-normal.woff2', PUBLIC)).toString('base64');
  const css = readFileSync(new URL('style.css', PUBLIC), 'utf8').replace(/url\('[^']+woff2'\)/, `url(data:font/woff2;base64,${font})`);
  const shot = (f) => {
    const file = join(shotsDir, basename(f));
    return existsSync(file) ? `data:image/png;base64,${readFileSync(file).toString('base64')}` : null;
  };
  const name = row.name ?? hostOf(r.url);
  const first = row.proposal
    ? `<h1>Website proposal for ${esc(name)}</h1><p class="soft">${esc(day(r.auditedAt))}. ${esc(hostOf(r.url))} scored ${r.score.total} out of 100.</p>${scoreCard(r.score)}<div class="proposal" style="margin-top:14pt">${proposalBody(row.proposal, { links: false })}</div><p class="small soft" style="margin-top:10pt">The markers (F1, F2) point to the evidence on the next pages. This covers scope and order only.</p>`
    : `${auditHead(r)}${scoreCard(r.score)}`;
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>${esc(name)}</title><style>${css}</style></head><body><main><div class="wrap">${first}
<h2 class="${row.proposal ? 'page2' : ''}">The evidence</h2>${r.findings.map((f) => finding(f, shot)).join('')}${measuredNote(r)}</div></main></body></html>`;
}

export async function makePdf(row, shotsDir) {
  const browser = await chromium.launch({ chromiumSandbox: SANDBOX });
  try {
    const ctx = await browser.newContext({ javaScriptEnabled: false, offline: true });
    const page = await ctx.newPage();
    await page.setContent(pdfHtml(row, shotsDir), { waitUntil: 'load', timeout: 20_000 });
    return await page.pdf({ format: 'Letter', printBackground: true, preferCSSPageSize: true, tagged: true });
  } finally {
    await browser.close();
  }
}
