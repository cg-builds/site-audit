// One audit, start to finish: fetch the home page, read robots.txt and the sitemap, crawl up to
// 10 pages, render each one as a phone, run the checks, and save a screenshot crop per finding.
// Code only: the model is never called here.
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { isChallenge, judgeHome, judgeRendered } from './blocked.mjs';
import { CHECKS, classifyPage, isForSaleHost, isNoindex, pageKey, siteKey } from './checks.mjs';
import { ROBOTS_TOKEN, createFetcher } from './fetcher.mjs';
import { GuardError, candidateUrls } from './guard.mjs';
import { openBrowser, renderPage, screenshotCrop, screenshotPhone } from './render.mjs';
import { scoreAudit } from './score.mjs';
import { blocksAll, isAllowed, parseRobots, rulesFor } from './robots.mjs';

export const MAX_PAGES = 10;
const CRAWL_BUDGET_MS = 75_000; // a very slow site is read as far as this allows
const SEVERITY = { critical: 0, high: 1, medium: 2, low: 3 };
const GUARD_CODES = ['blocked_address', 'bad_port', 'bad_scheme', 'bad_url'];
const NOT_PAGES = /\.(pdf|jpe?g|png|gif|webp|avif|svg|ico|zip|docx?|xlsx?|pptx?|mp[34]|mov|webm|css|js|json|xml|txt|woff2?)$/i;
const SKIP_PATH = /^\/cdn-cgi\//i; // Cloudflare's own addresses, such as its hidden email links: not pages
const MAX_SITEMAPS = 3;
const PRIORITY = /contact|quote|estimate|book|appointment|schedule|service|about|menu/i;

// Crawlers that fetch pages to answer a question or to show a link in an AI assistant. Crawlers that
// only collect training text (GPTBot and others) are left out: blocking those is the owner's choice.
const AI_SEARCH = ['OAI-SearchBot', 'ChatGPT-User', 'PerplexityBot', 'Claude-SearchBot'];

const isHtml = (f) => !f.headers?.['content-type'] || /html/i.test(f.headers['content-type']);
const textOf = (html) =>
  String(html ?? '')
    .replace(/<(script|style|noscript)[\s\S]*?<\/\1>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/\s+/g, ' ')
    .trim();

const tagTexts = (html, tag) => [...String(html ?? '').matchAll(new RegExp(`<${tag}\\b[^>]*>([\\s\\S]*?)</${tag}>`, 'gi'))].map((m) => textOf(m[1]));

const locsIn = (xml) => [...xml.matchAll(/<loc>\s*(?:<!\[CDATA\[)?\s*([^<\s\]]+)/gi)].slice(0, 2000).map((m) => m[1].replace(/&amp;/g, '&'));

/** What the page list shows for one page. */
function pageRow(p, site) {
  const d = p.dom ?? p.raw;
  const key = pageKey(p.url);
  const linkedFrom = site.pages.filter((o) => o !== p && (o.dom ?? o.raw)?.links?.some((l) => l.href && /^https?:/i.test(l.href) && pageKey(l.href.replace(/^http:/i, new URL(p.url).protocol)) === key)).length;
  return {
    url: p.url, status: p.fetch.status, ms: p.fetch.ms, title: d?.title?.text ?? '', description: d?.description?.content ?? '', h1: d?.h1s?.find((h) => h.text)?.text ?? '',
    words: d?.words ?? null, linkedFrom, noindex: isNoindex(p), unlinked: Boolean(p.unlinked),
  };
}

/**
 * @param {string} input what the person typed
 * @param {object} opts shotsDir (where crops go; none when absent), onStep(step, detail),
 *   checks (subset to run), maxPages, fetcher options, allowLoopback and allowAnyPort (fixtures only)
 */
export async function auditSite(input, opts = {}) {
  const { shotsDir = null, onStep = () => {}, checks = CHECKS, maxPages = MAX_PAGES, measure = null, signal = null } = opts;
  const guard = { allowLoopback: opts.allowLoopback ?? false, allowAnyPort: opts.allowAnyPort ?? false };
  const fetcher = createFetcher({ ...guard, extraCa: opts.extraCa ?? null, minIntervalMs: opts.minIntervalMs, timeoutMs: opts.timeoutMs });
  const started = Date.now();
  const timings = {};
  const again = async (url) => {
    await new Promise((r) => setTimeout(r, opts.retryMs ?? 3000));
    return fetcher.fetch(url);
  };
  const shaky = (f) => (f.error && !f.status) || f.status >= 500; // worth a second look before anyone is told
  const mark = (name, since) => {
    timings[name] = Date.now() - since;
  };

  // 1. Home page. A bare domain is tried on https first, then http.
  onStep('home', 'Fetching the home page');
  let t = Date.now();
  const candidates = candidateUrls(input, guard);
  let homeFetch;
  for (const url of candidates) {
    homeFetch = await fetcher.fetch(url);
    if (GUARD_CODES.includes(homeFetch.error?.code)) throw new GuardError(homeFetch.error.code, homeFetch.error.message);
    if (!homeFetch.error) break;
  }
  // Never call a site down on one try. The second try goes to the first address again.
  if (shaky(homeFetch)) {
    const second = await again(candidates[0]);
    if (!shaky(second) || !homeFetch.status) homeFetch = second;
  }
  mark('home', t);
  const site = {
    input: String(input).trim(),
    startUrl: homeFetch.url,
    home: { url: homeFetch.url, fetch: homeFetch, text: textOf(homeFetch.body), notice: null },
    pages: [],
    brokenLinks: [],
    moved: [], // links that were forwarded to another page of the site
    sitemapBad: [], // pages the sitemap lists that do not exist
    robots: null,
    sitemap: null,
    skippedByRobots: [],
    unread: [], // pages that refused us or did not answer: nothing may be claimed missing because of them
    http: null,
    crawlComplete: false,
    linked: new Set(),
    year: new Date(started).getUTCFullYear(),
  };

  site.home.notice = classifyPage({ text: site.home.text, title: tagTexts(homeFetch.body, 'title')[0], headings: [...tagTexts(homeFetch.body, 'h1'), ...tagTexts(homeFetch.body, 'h2')] });

  const homeTitle = tagTexts(homeFetch.body, 'title')[0];
  const elsewhere = Boolean(homeFetch.finalUrl) && siteKey(homeFetch.finalUrl) !== siteKey(homeFetch.url);
  let blocked = judgeHome(homeFetch, { title: homeTitle, text: site.home.text, notice: site.home.notice, elsewhere });
  const stop = () => ({
    input: site.input, url: homeFetch.finalUrl ?? homeFetch.url, startUrl: homeFetch.url, title: null, auditedAt: new Date(started).toISOString(),
    ms: Date.now() - started, timings, requests: fetcher.requests, pages: [], skippedByRobots: [], notChecked: [], cutShort: false,
    stopped: 'blocked', blocked, homeShot: null, measured: null, score: null, findings: [],
  });
  if (blocked) return stop();

  const gates = checks.filter((c) => c.gate);
  const rest = checks.filter((c) => !c.gate);
  const hits = [];
  const notChecked = [];
  const runGates = () => {
    for (const c of gates) {
      const ev = c.run(site);
      if (ev) return hits.push([c, ev]);
    }
    return 0;
  };
  runGates();

  const session = await openBrowser({ ...guard, log: opts.log });
  let cutShort = false;
  const onAbort = () => session.close(); // whatever is running then fails and the audit ends
  signal?.addEventListener('abort', onAbort, { once: true });
  let extra = null;
  try {
    if (!hits.length) {
      // 2. robots.txt and sitemap.
      onStep('indexing', 'Checking robots.txt and the sitemap');
      t = Date.now();
      const origin = new URL(homeFetch.finalUrl).origin;
      const robotsUrl = origin + '/robots.txt';
      const rf = await fetcher.fetch(robotsUrl);
      const hasRobots = !rf.error && rf.status === 200 && !/<html/i.test(rf.body.slice(0, 500));
      const parsed = parseRobots(hasRobots ? rf.body : '');
      const rules = rulesFor(parsed, ROBOTS_TOKEN);
      site.robots = { url: robotsUrl, status: rf.status ?? null, text: hasRobots ? rf.body : '', blocksGoogle: blocksAll(rulesFor(parsed, 'googlebot')), blocksUs: blocksAll(rules) };
      site.robots.blockedAi = site.robots.blocksGoogle ? [] : AI_SEARCH.filter((b) => blocksAll(rulesFor(parsed, b.toLowerCase())));
      const places = parsed.sitemaps.length ? [parsed.sitemaps[0]] : [origin + '/sitemap.xml', origin + '/sitemap_index.xml'];
      let unsure = rf.status !== 200 && rf.status !== 404 && rf.status !== 410; // robots.txt may name one we could not see
      for (const url of places) {
        const sf = await fetcher.fetch(url);
        const found = !sf.error && sf.status === 200 && /<(urlset|sitemapindex)\b/i.test(sf.body);
        let locs = found ? locsIn(sf.body) : [];
        if (found && /<sitemapindex\b/i.test(sf.body)) {
          // An index only names other sitemaps. Read the ones about pages first, and a few at most.
          const parts = locs.filter((l) => URL.canParse(l) && siteKey(l) === siteKey(origin) && !/\.gz$/i.test(l)).sort((a, b) => Number(/page/i.test(b)) - Number(/page/i.test(a)));
          locs = [];
          for (const part of parts.slice(0, MAX_SITEMAPS)) {
            const pf = await fetcher.fetch(part);
            if (!pf.error && pf.status === 200 && /<urlset\b/i.test(pf.body)) locs.push(...locsIn(pf.body));
          }
        }
        if (!found && ![200, 404, 410].includes(sf.status)) unsure = true;
        if (!found && /\.gz$/i.test(url)) unsure = true;
        if (found || !site.sitemap) site.sitemap = { found, url, status: sf.status ?? null, urls: locs.filter((l) => URL.canParse(l)) };
        if (found) break;
      }
      site.sitemap.unsure = !site.sitemap.found && unsure;

      // Does plain http forward to https? Only asked for a site that has https.
      const secure = new URL(homeFetch.finalUrl);
      const httpUrl = opts.httpUrl ?? (secure.protocol === 'https:' && !secure.port ? `http://${secure.host}/` : null);
      if (httpUrl) {
        const hf = await fetcher.fetch(httpUrl);
        if (!hf.error && !isChallenge({ status: hf.status, headers: hf.headers, text: textOf(hf.body), html: hf.body })) site.http = { url: httpUrl, finalUrl: hf.finalUrl, status: hf.status, redirects: hf.redirects };
      }
      mark('robots', t);

      // 3. Crawl and render. The home page is always read (the person asked for it); every other
      // page only when robots.txt allows it.
      onStep('crawl', `Reading up to ${maxPages} pages`);
      t = Date.now();
      const key = siteKey(homeFetch.finalUrl);
      // On a secure site the http form of an address is the same page, so it is not read twice.
      const secureSite = homeFetch.finalUrl.startsWith('https:');
      const linkKey = (url) => pageKey(secureSite ? String(url).replace(/^http:/i, 'https:') : url);
      const seen = new Set([linkKey(homeFetch.finalUrl), linkKey(homeFetch.url)]);
      const read = new Set(); // pages already read, whatever address led to them
      let follow = true;
      site.linked = seen;
      const queue = [];
      let forward = null;
      const addPage = async (fetched) => {
        read.add(linkKey(fetched.finalUrl));
        const js = await renderPage(session, fetched, { js: true });
        const raw = await renderPage(session, fetched, { js: false });
        await raw.page.close();
        if (js.forward) forward = js.forward;
        site.pages.push({ url: fetched.finalUrl, fetch: fetched, dom: js.data, raw: raw.data, badImages: js.badImages ?? [], page: js.page, unlinked: !follow });
        for (const l of follow ? (js.data?.links ?? []) : []) {
          if (!l.href || !/^https?:/i.test(l.href)) continue;
          const u = new URL(l.href);
          if (siteKey(u.href) !== key || NOT_PAGES.test(u.pathname) || SKIP_PATH.test(u.pathname)) continue;
          const k = linkKey(u.href);
          if (seen.has(k)) continue;
          seen.add(k);
          u.hash = '';
          queue.push({ url: u.href, from: fetched.finalUrl, text: l.text, snippet: l.snippet, selector: l.selector, nav: l.inNav });
        }
        queue.sort((a, b) => Number(PRIORITY.test(b.url)) - Number(PRIORITY.test(a.url)) || Number(b.nav) - Number(a.nav));
      };
      await addPage(homeFetch);
      // An almost empty home page whose script opens another address is only a doorway. Go through it
      // once, as a browser would, and judge what is behind it.
      const doorway = forward && /^https?:/i.test(forward) && pageKey(forward) !== pageKey(homeFetch.finalUrl) && judgeRendered(homeFetch.finalUrl, site.pages[0].dom)?.kind === 'empty';
      const there = doorway ? new URL(forward) : null;
      if (there && (siteKey(there.href) !== key || isAllowed(rules, there.pathname + there.search))) {
        let next = await fetcher.fetch(there.href);
        if (shaky(next)) next = await again(there.href);
        if (!GUARD_CODES.includes(next.error?.code)) {
          homeFetch = { ...next, url: homeFetch.url, firstTls: homeFetch.firstTls, redirects: [...homeFetch.redirects, { url: homeFetch.finalUrl, status: 'script', location: there.href }, ...next.redirects] };
          const title = tagTexts(next.body, 'title')[0];
          const forSale = isForSaleHost(next.finalUrl);
          site.home = { url: homeFetch.url, fetch: homeFetch, text: textOf(next.body), notice: forSale ? 'parked' : classifyPage({ text: textOf(next.body), title, headings: [...tagTexts(next.body, 'h1'), ...tagTexts(next.body, 'h2')] }) };
          const away = siteKey(next.finalUrl) !== siteKey(homeFetch.url);
          if (!forSale) blocked = judgeHome(homeFetch, { title, text: site.home.text, notice: site.home.notice, elsewhere: away });
          if (blocked) return stop();
          if (!runGates()) {
            await site.pages.pop().page.close();
            for (const k of [linkKey(next.finalUrl), linkKey(there.href)]) seen.add(k);
            await addPage(homeFetch);
          }
        }
      }
      // Many parking pages are drawn by a script, so look again at the page as rendered.
      const hd = site.pages[0].dom;
      if (hd && !hits.length) site.home.notice = classifyPage({ text: hd.text, title: hd.title?.text, headings: [...hd.h1s.map((h) => h.text), ...(hd.h2s ?? [])] });
      if (hits.length || runGates()) queue.length = 0;
      if (!hits.length) blocked = judgeRendered(homeFetch.finalUrl, hd ?? site.pages[0].raw);
      if (blocked) return stop();
      let requests = 1;
      const fromSitemap = () => {
        const urls = (site.sitemap.urls ?? []).filter((u) => siteKey(u) === key && !NOT_PAGES.test(new URL(u).pathname) && !seen.has(linkKey(u)));
        return [...new Map(urls.map((u) => [linkKey(u), { url: u, listed: true }])).values()];
      };
      while (requests < maxPages && !hits.length) {
        if (!queue.length) {
          if (!follow) break;
          // Every page a link leads to has been read. What the sitemap still lists has no link to it;
          // read those too, but do not follow their links: a visitor never gets there.
          site.crawlComplete = !site.unread.length && !site.skippedByRobots.length;
          follow = false;
          queue.push(...fromSitemap());
          if (!queue.length) break;
        }
        signal?.throwIfAborted();
        if (Date.now() - t > CRAWL_BUDGET_MS) {
          cutShort = true;
          break;
        }
        const next = queue.shift();
        if (read.has(linkKey(next.url))) continue;
        const u = new URL(next.url);
        if (!isAllowed(rules, u.pathname + u.search)) {
          site.skippedByRobots.push(next.url);
          continue;
        }
        requests++;
        onStep('crawl', `Reading page ${requests} of up to ${maxPages}: ${u.pathname}`);
        let f = await fetcher.fetch(next.url);
        if (shaky(f)) f = await again(next.url);
        if (f.error && !f.status) {
          site.unread.push(next.url);
          continue;
        }
        if (f.status >= 400) {
          // Only "not found" and "gone" are surely broken. A refusal, a server error or no answer says
          // that this page could not be read just now, not that the link is dead.
          if (f.status === 404 || f.status === 410) (next.listed ? site.sitemapBad : site.brokenLinks).push({ ...next, status: f.status });
          else site.unread.push(next.url);
          if (f.status === 429) break; // asked to slow down: stop reading
          continue;
        }
        if (isChallenge({ status: f.status, headers: f.headers, title: tagTexts(f.body, 'title')[0], text: textOf(f.body), html: f.body })) {
          site.unread.push(next.url);
          continue;
        }
        if (siteKey(f.finalUrl) !== key || !isHtml(f)) continue;
        if (!next.listed && linkKey(f.finalUrl) !== linkKey(next.url)) site.moved.push({ ...next, finalUrl: f.finalUrl, redirects: f.redirects });
        if (read.has(linkKey(f.finalUrl))) continue; // a second address for a page we have
        await addPage(f);
      }
      if (follow && !queue.length && !cutShort) site.crawlComplete = !site.unread.length && !site.skippedByRobots.length;
      mark('crawl', t);

      // 4. Speed, phone layout and accessibility (added by src/measure.mjs).
      if (measure && !hits.length) {
        t = Date.now();
        extra = await measure({ site, session, onStep, guard, signal });
        site.measured = extra;
        mark('measure', t);
      }

      signal?.throwIfAborted();
      onStep('checks', 'Checking contact paths, indexing and phone layout');
      for (const c of hits.length ? [] : rest) {
        if (c.unsure?.(site)) {
          notChecked.push(c.id);
          continue;
        }
        const ev = c.run(site);
        if (!ev) continue;
        if (c.needsAllPages && (site.skippedByRobots.length || site.unread.length || cutShort)) notChecked.push(c.id);
        else hits.push([c, ev]);
      }
    } else if (homeFetch.body) {
      const js = await renderPage(session, homeFetch, { js: true });
      site.pages.push({ url: homeFetch.finalUrl, fetch: homeFetch, dom: js.data, raw: null, page: js.page });
    }

    // 5. Findings, worst first, each with a screenshot crop.
    hits.sort((a, b) => SEVERITY[a[0].severity] - SEVERITY[b[0].severity] || checks.indexOf(a[0]) - checks.indexOf(b[0]));
    onStep('evidence', 'Saving the evidence');
    t = Date.now();
    if (shotsDir) await mkdir(shotsDir, { recursive: true });
    const findings = [];
    const onHome = []; // [finding, selector] for what can be marked on the picture of the home page
    for (const [i, [c, ev]] of hits.entries()) {
      const id = `F${i + 1}`;
      let screenshot = null;
      let crop = false;
      const p = site.pages.find((x) => x.url === ev.url) ?? (site.pages.length ? site.pages[0] : null);
      if (shotsDir && p?.page) {
        const file = `${id}-${c.id.replace(/\W+/g, '-')}.png`;
        const got = await screenshotCrop(p.page, ev.selector ?? null, join(shotsDir, file));
        if (got) screenshot = file;
        crop = got === 'element';
      }
      findings.push({
        id,
        check: c.id,
        category: c.category,
        severity: c.severity,
        title: c.title,
        detail: ev.detail,
        why: c.why,
        fix: c.fix,
        evidence: { url: ev.url, snippet: ev.snippet ?? null, link: ev.link ?? null, screenshot, crop, ...(ev.items ? { items: ev.items } : {}) },
      });
      if (ev.selector && p === site.pages[0]) onHome.push([findings.at(-1), ev.selector]);
    }
    let homeShot = null;
    if (shotsDir && site.pages[0]?.page && (await screenshotCrop(site.pages[0].page, null, join(shotsDir, 'home.png')))) homeShot = 'home.png';
    let phone = null;
    if (homeShot) {
      const got = await screenshotPhone(site.pages[0].page, onHome.map(([, s]) => s), join(shotsDir, 'phone.jpg'));
      if (got) {
        phone = { file: 'phone.jpg', width: got.width, height: got.height };
        onHome.forEach(([f], i) => got.spots[i] && (f.evidence.spot = got.spots[i]));
      }
    }
    mark('evidence', t);

    return {
      input: site.input,
      url: homeFetch.finalUrl ?? homeFetch.url,
      startUrl: homeFetch.url,
      title: site.pages[0]?.dom?.title?.text ?? null,
      auditedAt: new Date(started).toISOString(),
      ms: Date.now() - started,
      timings,
      requests: fetcher.requests,
      pages: site.pages.map((p) => pageRow(p, site)),
      skippedByRobots: site.skippedByRobots,
      unread: site.unread,
      notChecked,
      cutShort,
      stopped: hits.find(([c]) => c.gate)?.[0].id ?? null,
      homeShot,
      phone,
      measured: extra,
      score: measure ? scoreAudit({ findings, measured: extra }) : null,
      findings,
    };
  } finally {
    signal?.removeEventListener('abort', onAbort);
    await session.close();
  }
}

export { classifyPage };
