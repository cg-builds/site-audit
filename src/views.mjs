// Every page as a string. All text from audited sites and from the model goes through esc().
// Links are relative and one level deep, so the app also works under a path prefix.
import { fixValues } from './score.mjs';

export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const MARK = { green: ['g', 'Good'], amber: ['a', 'Needs work'], red: ['r', 'Problem'], none: ['n', 'Not measured'] };
const SEV = { critical: ['r', 'Fix first'], high: ['r', 'Important'], medium: ['a', 'Worth fixing'], low: ['n', 'Nice to have'] };

export const hostOf = (url) => {
  try {
    return new URL(url).host.replace(/^www\./, '');
  } catch {
    return String(url);
  }
};
const safeHref = (u) => (/^https?:\/\//i.test(String(u)) ? esc(u) : null);
export const day = (iso) => new Date(iso).toLocaleDateString('en-US', { timeZone: 'America/New_York', year: 'numeric', month: 'long', day: 'numeric' });

const LOGO = '<svg viewBox="0 0 20 24" aria-hidden="true"><rect x="1.5" y="1.5" width="17" height="21" rx="4" fill="none" stroke="currentColor" stroke-width="3"/><circle cx="10" cy="15" r="3" fill="currentColor"/></svg>';

export function layout({ title, body, bar = '', wide = false, banner = '', script = false, footer = '' }) {
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex">
<title>${esc(title)}</title>
<link rel="stylesheet" href="style.css">
${script ? '<script src="app.js" type="module"></script>' : ''}
</head>
<body${wide ? ' class="wide"' : ''}>
<div class="top"><a class="brand" href="./">${LOGO}Site Audit</a>${bar}</div>
${banner ? `<div class="banner noprint">${banner}</div>` : ''}
<main>${wide ? body : `<div class="wrap">${body}</div>`}</main>
${wide ? '' : `<footer><div class="wrap">${footer || 'Code finds the facts and sets the score. A local model only writes the proposal.'}</div></footer>`}
</body>
</html>`;
}

export function scoreCard(score) {
  const [cls] = MARK[score.mark];
  const max = Math.max(...score.categories.map((c) => c.weight));
  const rows = score.categories
    .map((c) => {
      const [k, word] = MARK[c.mark];
      return `<tr><th scope="row">${esc(c.name)}</th><td class="track"><span class="bar" style="width:${Math.round((c.weight / max) * 100)}%"><i class="${k}" style="width:${c.percent ?? 0}%"></i></span></td><td class="pts">${c.points ?? '?'} of ${c.weight}</td><td class="word ${k}">${word}</td></tr>`;
    })
    .join('\n');
  return `<section class="tallycard" aria-label="Score card">
<div class="total"><b class="${cls}">${score.total}</b><span>out of 100${score.complete ? '' : ', from what could be measured'}</span></div>
<table class="cats"><tbody>
${rows}
</tbody></table>
</section>`;
}

export function finding(f, shot) {
  const [k, word] = SEV[f.severity];
  const img = f.evidence.screenshot && shot ? shot(f.evidence.screenshot) : null;
  const link = f.evidence.link;
  const items = f.evidence.items?.filter((i) => i.url);
  return `<article class="finding${img ? '' : ' noshot'}" id="${esc(f.id)}">
<header><span class="fid">${esc(f.id)}</span><h3>${esc(f.title)}</h3><span class="sev ${k}">${word}</span></header>
<div>
<p>${esc(f.detail)} ${esc(f.why)}</p>
${f.evidence.snippet ? `<code>${esc(f.evidence.snippet)}</code>` : ''}
${items?.length ? `<ul>${items.map((i) => `<li class="small">${esc(i.url)} ${'status' in i ? ` (${i.status ? `HTTP ${i.status}` : 'no answer'})` : ''}</li>`).join('')}</ul>` : link ? `<p class="small">Link: ${esc(link)}</p>` : ''}
<p><strong>The fix:</strong> ${esc(f.fix)}</p>
</div>
${img ? `<figure><img src="${esc(img)}" alt="Screenshot of the page for ${esc(f.id)}" loading="lazy"><figcaption>${safeHref(f.evidence.url) ? esc(f.evidence.url) : ''}</figcaption></figure>` : `<p class="small soft">${esc(f.evidence.url)}</p>`}
</article>`;
}

export function auditHead(r) {
  const n = r.findings.length;
  const pages = r.pages.length;
  return `<h1>${esc(hostOf(r.url))}</h1>
<p class="soft">Audited ${esc(day(r.auditedAt))}. ${pages} ${pages === 1 ? 'page' : 'pages'} read, ${n} ${n === 1 ? 'finding' : 'findings'}.</p>`;
}

export function measuredNote(r) {
  const l = r.measured?.lighthouse;
  const parts = [];
  if (l) parts.push(`Speed and accessibility come from Lighthouse ${esc(l.version)} (mobile, median of ${l.runs ?? 1} runs, performance ${l.performance}, accessibility ${l.accessibility}) measured on this machine, so Google PageSpeed will show different numbers.`);
  for (const e of r.measured?.errors ?? []) parts.push(`Not measured: ${esc(e)}.`);
  if (r.notChecked?.length) parts.push(`${r.cutShort ? 'The site was too slow to read every page' : r.unread?.length ? 'Some pages did not let the audit in or did not answer' : "The site's robots.txt asks crawlers to stay out of some pages, or the site did not say if it has a sitemap"}, so ${r.notChecked.length} ${r.notChecked.length === 1 ? 'check was' : 'checks were'} skipped and not counted.`);
  if (r.findings.some((f) => f.category === 'trust')) parts.push('Trust and privacy findings are listed but do not change the score.');
  return parts.length ? `<p class="small soft">${parts.join(' ')}</p>` : '';
}

const samePage = (a, b) => String(a).replace(/\/+$/, '') === String(b).replace(/\/+$/, '');

/** Every page read, with the findings whose evidence is on it. Audits saved before the list existed have no titles. */
export function pageRows(r) {
  return r.pages.map((p) => ({ ...p, issues: r.findings.filter((f) => samePage(f.evidence.url, p.url) || f.evidence.items?.some((i) => i.url && samePage(i.url, p.url))).map((f) => f.id) }));
}

const pathOf = (url) => {
  const u = new URL(url);
  return u.pathname + u.search;
};

export function pagesPage(row, opts) {
  const rows = pageRows(row.result);
  const id = encodeURIComponent(row.id);
  const line = (p) => `<tr><th scope="row">${esc(pathOf(p.url))}${p.noindex ? '<br><span class="small soft">marked noindex</span>' : ''}${p.unlinked ? '<br><span class="small soft">only in the sitemap</span>' : ''}</th><td data-label="Title">${p.title === undefined ? 'not saved' : esc(p.title) || 'none'}</td><td data-label="Words">${p.words ?? '?'}</td><td data-label="Linked from">${p.linkedFrom ?? '?'} ${p.linkedFrom === 1 ? 'page' : 'pages'}</td><td data-label="Answer">${p.ms === undefined ? '?' : `${(p.ms / 1000).toFixed(1)} s`}</td><td data-label="Findings">${p.issues.map((i) => `<a class="cite" href="audit?id=${id}#${esc(i)}" aria-label="Finding ${esc(num(i))}">${esc(num(i))}</a>`).join(' ') || 'none'}</td></tr>`;
  const body = `<h1>Pages we read</h1>
<p class="soft">${rows.length} ${rows.length === 1 ? 'page' : 'pages'} on ${esc(day(row.result.auditedAt))}. ${rows.filter((p) => p.issues.length).length} with findings.</p>
<table class="pages"><thead><tr><th scope="col">Page</th><th scope="col">Title</th><th scope="col">Words</th><th scope="col">Linked from</th><th scope="col">Answer</th><th scope="col">Findings</th></tr></thead><tbody>
${rows.map(line).join('\n')}
</tbody></table>
<p class="small noprint">Download as a spreadsheet: <a href="csv?id=${id}&amp;what=findings">findings</a> or <a href="csv?id=${id}&amp;what=pages">pages</a>.</p>`;
  return layout({ ...opts, title: `Pages of ${nameOf(row)}`, script: true, bar: auditBar(row, 'pages'), wide: true, body: `<div class="sheet plain"><div class="col">${body}</div></div>` });
}

// A cell that starts with one of these runs as a formula in a spreadsheet, and the text is from someone else's site.
const cell = (v) => `"${String(v ?? '').replace(/^(?=[=+\-@\t\r])/, "'").replace(/"/g, '""')}"`;
const csv = (head, rows) => '\ufeff' + [head, ...rows].map((r) => r.map(cell).join(',')).join('\r\n') + '\r\n';

export function auditCsv(r, what) {
  if (what === 'pages') return csv(['Page', 'HTTP status', 'Title', 'Title length', 'Description', 'Description length', 'Main heading', 'Words', 'Linked from (pages)', 'Answer time (ms)', 'Noindex', 'Only in the sitemap', 'Findings'], pageRows(r).map((p) => [p.url, p.status, p.title, p.title?.length, p.description, p.description?.length, p.h1, p.words, p.linkedFrom, p.ms, p.noindex ? 'yes' : 'no', p.unlinked ? 'yes' : 'no', p.issues.join(' ')]));
  return csv(['Id', 'Check', 'How important', 'Problem', 'Detail', 'Fix', 'Page', 'Evidence', 'All addresses'], r.findings.map((f) => [f.id, f.check, SEV[f.severity][1], f.title, f.detail, f.fix, f.evidence.url, f.evidence.snippet, (f.evidence.items ?? []).map((i) => i.url).join(' ')]));
}

// ---------- the findings screen: list, marked phone, and the chosen finding ----------

const WORDS = ['', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine'];
const num = (id) => String(id).replace(/^F/, '');
const pin = (f) => `<span class="pin ${SEV[f.severity][0]}">${esc(num(f.id))}</span>`;
const one = (n) => String(Math.round(n * 10) / 10);
const phoneOf = (r) => (r.phone ? r.phone.file : r.homeShot);
const nameOf = (row) => row.name ?? hostOf(row.result.url);

/** Marks sit at the right edge of the picture; ones that would overlap move one step left. */
function marks(r) {
  const placed = [];
  const scale = 282 / (r.phone?.width ?? 390);
  return r.findings
    .filter((f) => f.evidence.spot && r.phone)
    .map((f) => {
      const y = (f.evidence.spot.y + f.evidence.spot.h / 2) * r.phone.height * scale;
      let step = 0;
      while (placed.some((p) => p.step === step && Math.abs(p.y - y) < 32)) step++;
      placed.push({ y, step });
      const s = f.evidence.spot;
      const pc = (v) => `${(v * 100).toFixed(2)}%`;
      return `<span class="ring" data-for="${esc(f.id)}" style="left:${pc(s.x)};top:${pc(s.y)};width:${pc(s.w)};height:${pc(s.h)}"></span><a class="mark pin ${SEV[f.severity][0]}" href="#${esc(f.id)}" style="top:clamp(20px, ${pc(s.y + s.h / 2)}, calc(100% - 20px));right:${6 + step * 34}px" aria-label="${esc(f.title)}">${esc(num(f.id))}</a>`;
    })
    .join('');
}

function phone(r, shot, withMarks = true) {
  return `<div class="phone"><div class="screen"${withMarks ? ' tabindex="0" role="region" aria-label="The home page on a phone"' : ''}><div class="shot"><img src="${esc(shot(phoneOf(r)))}" alt="The home page of ${esc(hostOf(r.url))} as a phone shows it">${withMarks ? marks(r) : ''}</div></div></div>`;
}

/** One line under the score, worked out from the findings and never written by a model. */
function lead(r, { costs }) {
  const n = r.findings.length;
  if (!n) return 'No problems found by the checks. That is rare, and good.';
  const main = r.findings.filter((f) => ['critical', 'high'].includes(f.severity));
  if (r.stopped) return 'Customers do not get to this site at all. Fix that first.';
  if (main.length) return `${main.length === 1 ? 'One problem is' : `${WORDS[main.length] ?? main.length} problems are`} worth fixing before the rest.${Object.keys(costs).length ? ' Tick a fix to see what the score becomes.' : ''}`;
  return `Nothing urgent. ${n === 1 ? 'One smaller thing' : `${n} smaller things`} to tidy up.`;
}

function detail(r, f, i, shot, { worth }) {
  const [k, word] = SEV[f.severity];
  const e = f.evidence;
  const next = r.findings[i + 1];
  const value = f.id in worth && worth[f.id] < 0.05 ? 'adds points once the bigger problems in its area are fixed' : f.id in worth ? `worth ${one(worth[f.id])} ${one(worth[f.id]) === '1' ? 'point' : 'points'}` : f.category === 'speed' || f.category === 'a11y' ? 'part of a measured score' : f.category === 'trust' ? 'does not change the score' : '';
  const onHome = samePage(e.url, r.url);
  const place = e.spot || !r.phone ? '' : onHome ? 'It has no place of its own on the page, so there is no mark on the phone.' : `Found on ${URL.canParse(e.url) ? pathOf(e.url) : e.url}, so there is no mark on the phone.`;
  const items = e.items?.filter((x) => x.url);
  // Audits saved before the phone picture existed do not say which crops show the problem itself.
  const img = e.screenshot && (e.crop ?? !r.phone) ? shot(e.screenshot) : null;
  return `<article class="one" id="${esc(f.id)}" tabindex="-1">
<p class="sev ${k}">${word}${value ? `, ${value}` : ''}</p>
<h2>${esc(f.title)}</h2>
${img ? `<div class="crop"><img src="${esc(img)}" alt="The place on the page"></div>` : ''}
<p>${esc(f.detail)} ${esc(f.why)}</p>
<div class="fix"><h3>The fix</h3><p>${esc(f.fix)}</p></div>
${e.snippet ? `<code>${esc(e.snippet)}</code>` : ''}
${items?.length ? `<ul class="small addresses">${items.map((x) => `<li>${esc(x.url)}${'status' in x ? ` (${x.status ? `HTTP ${x.status}` : 'no answer'})` : ''}</li>`).join('')}</ul>` : e.link ? `<p class="small">Link: ${esc(e.link)}</p>` : ''}
${place ? `<p class="small soft">${esc(place)}</p>` : ''}
${next ? `<p class="next"><a href="#${esc(next.id)}">Next: ${esc(next.title)}</a></p>` : ''}
</article>`;
}

function areas(score) {
  return `<section class="areas"><h2>Score by area</h2><ul>${score.categories
    .map((c) => `<li data-cat="${c.id}"><span>${esc(c.name)}</span><span class="pts">${c.points ?? '?'} of ${c.weight}</span><span class="bar"><i class="${MARK[c.mark][0]}" style="width:${c.percent ?? 0}%"></i></span></li>`)
    .join('')}</ul></section>`;
}

export function auditBody(r, shot, { intro = '' } = {}) {
  const values = fixValues(r);
  const groups = [...new Set(r.findings.map((f) => SEV[f.severity][1]))];
  const row = (f) => `<li><a class="item" href="#${esc(f.id)}">${pin(f)}<span>${esc(f.title)}</span></a>${f.id in values.costs ? `<label class="try"><span>${values.worth[f.id] >= 0.05 ? `+${one(values.worth[f.id])}` : ''}</span><input type="checkbox" value="${esc(f.id)}" aria-label="Try the fix: ${esc(f.title)}"></label>` : ''}</li>`;
  const data = { categories: r.score.categories.map(({ id, weight, percent, findings }) => ({ id, weight, percent, findings })), costs: values.costs, total: r.score.total };
  return `<div class="sheet${phoneOf(r) ? '' : ' nophone'}" data-score="${esc(JSON.stringify(data))}">
<div class="list">
<div class="head">${intro}<h1 class="score"><b>${r.score.total}</b> <span>out of 100${r.score.complete ? '' : ', from what could be measured'}</span></h1>
<p class="lead">${lead(r, values)}</p></div>
<nav class="groups" aria-label="Findings">${groups.map((g) => `<h2>${g}</h2><ul>${r.findings.filter((f) => SEV[f.severity][1] === g).map(row).join('')}</ul>`).join('')}</nav>
</div>
${phoneOf(r) ? `<div class="stage">${phone(r, shot)}<p class="small">The home page, as a customer's phone shows it</p></div>` : ''}
<div class="detail"><div class="articles">${r.findings.map((f, i) => detail(r, f, i, shot, values)).join('\n')}</div>
<div class="below">${areas(r.score)}${measuredNote(r)}</div></div>
</div>`;
}

// ---------- app pages ----------

export function proposalBody(p, { links = true } = {}) {
  const cite = (id) => (links ? `<a class="cite" href="#${esc(id)}" title="See finding ${esc(id)}">${esc(id)}</a>` : `<span class="cite">${esc(id)}</span>`);
  return p.sections
    .filter((s) => s.items.length)
    .map((s) => {
      const tag = s.id === 'fixes' ? 'ol' : 'ul';
      return `<h3>${esc(s.heading)}</h3><${tag}>${s.items.map((i) => `<li>${esc(i.text)} ${i.cites.map(cite).join('')}</li>`).join('')}</${tag}>`;
    })
    .join('\n');
}

function flagNote(p) {
  if (!p.flagged) return '';
  const bits = [];
  if (p.removed.length) bits.push(`<p>The checker took out ${p.removed.length} ${p.removed.length === 1 ? 'sentence' : 'sentences'} that the findings do not back up:</p><ul>${p.removed.map((r) => `<li>${esc(r.text)}</li>`).join('')}</ul>`);
  if (p.uncovered?.length) bits.push(`<p>No fix was written for ${esc(p.uncovered.join(', '))}. Add it by hand or write the proposal again.</p>`);
  return `<div class="flag noprint"><p><strong>Read this one before you use it.</strong></p>${bits.join('')}</div>`;
}

const proposalForm = (row, label, cls = 'btn') => `<form method="post" action="proposal"><input type="hidden" name="id" value="${esc(row.id)}"><button class="${cls}">${label}</button></form>`;

/** The bar of one audit: its screens, and the one next thing to do. */
function auditBar(row, here) {
  const id = encodeURIComponent(row.id);
  const tab = (path, label) => `<a href="${path}?id=${id}"${path === here ? ' aria-current="page"' : ''}>${label}</a>`;
  const n = row.result.findings.length;
  const action = !n ? '' : row.proposal ? `<a class="btn" href="pdf?id=${id}">Download the PDF</a>` : row.proposalStatus === 'running' ? '' : proposalForm(row, 'Write the proposal');
  return `<span class="site">${esc(nameOf(row))}</span><nav class="tabs noprint" aria-label="This audit">${tab('audit', 'Findings')}${n ? tab('proposal', 'Proposal') : ''}${tab('pages', 'Pages')}</nav><span class="go noprint">${action}</span>`;
}

/** The letter: neighbouring sentences about the same finding become one paragraph, with its proof beside it. */
function letter(row, shot) {
  const r = row.result;
  const by = new Map(r.findings.map((f) => [f.id, f]));
  const cite = (id) => `<a class="cite" href="audit?id=${encodeURIComponent(row.id)}#${esc(id)}" aria-label="See finding ${esc(num(id))}">${esc(num(id))}</a>`;
  const proof = (id) => {
    const f = by.get(id);
    if (!f) return '';
    const e = f.evidence;
    return e.screenshot && e.crop ? `<img src="${esc(shot(e.screenshot))}" alt="The place on the page">` : e.snippet ? `<code>${esc(e.snippet)}</code>` : '';
  };
  const rows = [];
  for (const s of row.proposal.sections.filter((x) => x.items.length)) {
    rows.push(`<h2 class="p">${esc(s.heading)}</h2>`);
    if (s.id !== 'wrong') {
      const tag = s.id === 'fixes' ? 'ol' : 'ul';
      rows.push(`<${tag} class="p">${s.items.map((i) => `<li>${esc(i.text)} ${i.cites.map(cite).join('')}</li>`).join('')}</${tag}>`);
      continue;
    }
    const groups = [];
    for (const i of s.items) {
      const key = i.cites.join(' ');
      if (groups.at(-1)?.key === key) groups.at(-1).texts.push(i.text);
      else groups.push({ key, cites: i.cites, texts: [i.text] });
    }
    for (const g of groups) rows.push(`<p class="p"><strong>${esc(g.texts[0])}</strong> ${esc(g.texts.slice(1).join(' '))} ${g.cites.map(cite).join('')}</p><div class="proof">${g.cites.map(proof).join('')}</div>`);
  }
  return `<div class="letter" id="proposal-text"><h1 class="p">Website proposal for ${esc(nameOf(row))}</h1><div class="proof tally"><b>${r.score.total}</b><span>out of 100<br>${esc(day(r.auditedAt))}</span></div>${rows.join('\n')}<div class="p end"></div></div>`;
}

export function proposalPage(row, opts) {
  const n = row.result.findings.length;
  const shot = (f) => `shot?id=${encodeURIComponent(row.id)}&f=${encodeURIComponent(f)}`;
  let body;
  if (!n) body = '<div class="col"><h1>Nothing to propose</h1><p>The checks found no problems on this site.</p></div>';
  else if (row.proposalStatus === 'running') body = `<div class="col"><h1>Writing the proposal</h1><p id="writing" data-id="${esc(row.id)}" role="status">${esc(row.proposalStep || 'Working')}. This usually takes a few seconds.</p></div>`;
  else if (row.proposal) {
    body = `<div class="col">${flagNote(row.proposal)}${letter(row, shot)}
<div class="row noprint"><button class="btn two" id="copy" type="button">Copy the text</button>${row.sample ? '' : proposalForm(row, 'Write it again', 'btn two')}</div>
<p class="small soft">Written by ${esc(row.proposal.model)}. The small numbers lead to the finding behind each sentence. Scope and order only, no prices.</p></div>`;
  } else body = `<div class="col"><h1>No proposal yet</h1>${row.proposalError ? `<p class="error" role="alert">${esc(row.proposalError)}</p>` : ''}<p>One page in plain language: what is wrong, what to fix first, and what the owner gets. Every sentence has to point back to a finding.</p>${proposalForm(row, 'Write the proposal')}</div>`;
  return layout({ ...opts, title: `Proposal for ${nameOf(row)}`, script: true, wide: true, bar: auditBar(row, 'proposal'), body: `<div class="sheet plain desk">${body}</div>` });
}

export function auditPage(row, opts) {
  const r = row.result;
  const n = r.pages.length;
  const intro = `<p class="small soft">${row.sample ? 'A made up business. ' : ''}${n} ${n === 1 ? 'page' : 'pages'} read on ${esc(day(r.auditedAt))}</p>`;
  return layout({
    ...opts,
    title: `${nameOf(row)}: ${r.score.total} out of 100`,
    script: true,
    wide: true,
    bar: auditBar(row, 'audit'),
    body: auditBody(r, (f) => `shot?id=${encodeURIComponent(row.id)}&f=${encodeURIComponent(f)}`, { intro }),
  });
}

export const STEPS = [
  ['home', 'Fetching the home page'],
  ['indexing', 'Checking robots.txt and the sitemap'],
  ['crawl', 'Reading up to 10 pages'],
  ['accessibility', 'Checking accessibility and tap targets'],
  ['speed', 'Measuring speed, three times'],
  ['checks', 'Checking contact paths, indexing and phone layout'],
];

export function progressPage(row, ahead, opts) {
  const now = STEPS.findIndex(([k]) => k === row.step);
  return layout({
    ...opts,
    title: `Auditing ${row.input}`,
    script: true,
    body: `<h1>Auditing ${esc(row.input)}</h1>
<p id="progress" data-id="${esc(row.id)}" role="status">${row.status === 'queued' ? `Waiting for ${ahead === 1 ? 'one audit' : `${ahead} audits`} ahead of yours.` : 'Usually done in under a minute. One page a second, so the site barely notices.'}</p>
<ol class="steps">${STEPS.map(([k, label], i) => `<li data-step="${k}" class="${i < now ? 'done' : i === now ? 'now' : ''}">${label}</li>`).join('')}</ol>
<noscript><p><a href="audit?id=${esc(row.id)}">Reload this page</a> to see the result.</p></noscript>`,
  });
}

export function messagePage(title, text, opts = {}) {
  return layout({ ...opts, title, body: `<h1>${esc(title)}</h1><p>${esc(text)}</p><p><a class="btn" href="./">Back to the start</a></p>` });
}

export function homePage({ samples = [], audits = [], error = '', value = '', demo = false, ...opts }) {
  const shotOf = (a) => (f) => `shot?id=${encodeURIComponent(a.id)}&f=${encodeURIComponent(f)}`;
  const card = (a) => {
    const done = a.status === 'done';
    const name = esc(a.sample ? a.name : a.result ? hostOf(a.result.url) : a.input);
    const n = a.result?.findings.length;
    const say = done ? `${n} ${n === 1 ? 'finding' : 'findings'}. ${a.proposal ? 'Proposal written.' : 'No proposal yet.'}` : a.status === 'failed' ? esc(a.error) : 'In progress';
    const file = done ? phoneOf(a.result) : null;
    return `<li class="card"><a href="audit?id=${esc(a.id)}"><span class="thumb">${file ? `<img src="${esc(shotOf(a)(file))}" alt="" loading="lazy">` : `<span>${a.status === 'failed' ? 'No picture' : done ? 'No picture' : 'Working on it'}</span>`}</span><strong>${name}</strong>${done ? `<b class="num">${a.result.score.total}</b>` : ''}</a><p class="small soft">${say}${done && !a.sample ? ` ${esc(day(a.result.auditedAt))}.` : ''}</p>${a.sample ? '' : `<form method="post" action="delete"><input type="hidden" name="id" value="${esc(a.id)}"><button class="link" aria-label="Delete the audit of ${name}">Delete</button></form>`}</li>`;
  };
  const peek = demo ? samples.find((s) => s.result.phone) : null;
  return layout({
    ...opts,
    title: 'Site Audit',
    script: true,
    body: `<div class="hero${peek ? ' with' : ''}"><div><h1>See a website the way its customers do</h1>
<p>Type a small business website. You get a score, the proof for every problem, and a proposal to fix it.</p>
<form class="start" method="post" action="start">
<label for="url">Website address</label>
<input id="url" name="url" type="text" inputmode="url" autocomplete="url" autocapitalize="none" spellcheck="false" placeholder="example.com" required maxlength="2000" value="${esc(value)}"${error ? ' aria-describedby="err" aria-invalid="true"' : ''}>
<button class="btn">Audit the site</button>
</form>
${error ? `<p class="error" id="err" role="alert">${esc(error)}</p>` : ''}
<p class="small soft">Reads at most 10 pages, one a second, and respects robots.txt.${demo ? ' Your audit is private to its link and deleted after 24 hours.' : ''}</p></div>
${peek ? `<div class="peek" aria-hidden="true" inert>${phone(peek.result, shotOf(peek))}</div>` : ''}</div>
${samples.length ? `<h2>Or open a sample</h2><p class="soft">Three made up businesses with real kinds of problems, audited ahead of time.</p><ul class="cards">${samples.map(card).join('')}</ul>` : ''}
${demo ? '' : `<h2>Your audits</h2>${audits.length ? `<ul class="cards">${audits.map(card).join('')}</ul>` : '<p class="soft">None yet. The first one shows up here.</p>'}`}`,
  });
}
