// Headless Chromium for the audit, as a phone sees the site. Every browser request goes through
// the guard proxy (src/proxy.mjs). The page's own HTML is never fetched twice: the browser is
// handed the copy the crawler already fetched, and only images, styles and scripts are loaded.
import { chromium } from 'playwright';
import { deadKind, pageKey } from './checks.mjs';
import { extractPage } from './extract.mjs';
import { proxyArgs, startGuardProxy } from './proxy.mjs';
import { USER_AGENT } from './fetcher.mjs';

export const PHONE = {
  viewport: { width: 390, height: 844 },
  deviceScaleFactor: 2,
  isMobile: true,
  hasTouch: true,
  userAgent: USER_AGENT,
};

// Each page runs in Chromium's own sandbox (the containers use docker/seccomp.json for it).
// CHROMIUM_SANDBOX=0 turns it off, only for a machine that cannot run it.
export const SANDBOX = process.env.CHROMIUM_SANDBOX !== '0';

const NAV_TIMEOUT = 15_000;
const SETTLE_MS = 2500;

export async function openBrowser({ allowLoopback = false, allowAnyPort = false, log = () => {} } = {}) {
  const proxy = await startGuardProxy({ allowLoopback, allowAnyPort, log });
  const browser = await chromium.launch({
    chromiumSandbox: SANDBOX,
    args: [...proxyArgs(proxy.url), '--disable-dev-shm-usage', '--no-first-run', '--disable-background-networking', '--disable-component-update', '--disable-domain-reliability', '--disable-sync'],
  });
  const ctxJs = await browser.newContext({ ...PHONE, ignoreHTTPSErrors: true, javaScriptEnabled: true, serviceWorkers: 'block' });
  await ctxJs.addInitScript(watchClicks);
  const ctxRaw = await browser.newContext({ ...PHONE, ignoreHTTPSErrors: true, javaScriptEnabled: false, serviceWorkers: 'block' });
  return {
    browser,
    proxy,
    ctxJs,
    ctxRaw,
    async close() {
      await browser.close().catch(() => {});
      await proxy.close().catch(() => {});
    },
  };
}

/** Runs before the page's own scripts: remembers which elements listen for a click. */
function watchClicks() {
  const heard = new WeakSet();
  const add = EventTarget.prototype.addEventListener;
  EventTarget.prototype.addEventListener = function addEventListener(type, ...rest) {
    if (/^(click|mousedown|mouseup|pointerdown|pointerup|touchstart|touchend)$/.test(type) && this instanceof Element) heard.add(this);
    return add.call(this, type, ...rest);
  };
  Object.defineProperty(window, Symbol.for('site-audit.clicks'), { value: heard });
}

/** The error Google Maps shows in place of a map, in the page or in a frame, or null. Runs in the page. */
function readMapError() {
  const SAYS = /this page (can.?t|cannot|can not|didn.?t|did not) load google maps correctly|google maps platform rejected your request|google maps embed api must be used in an iframe/i;
  const flat = (s) => String(s ?? '').replace(/\s+/g, ' ').trim();
  const box = document.querySelector('.gm-err-container') ?? document.querySelector('.dismissButton')?.closest('div');
  if (box && SAYS.test(box.textContent)) return { text: flat(box.textContent).slice(0, 160), snippet: flat(box.outerHTML).slice(0, 300), inPage: true };
  const text = flat(document.body?.innerText);
  return window !== window.top && text.length < 600 && SAYS.test(text) ? { text: text.slice(0, 160), snippet: null, inPage: false } : null;
}

async function findMapError(page) {
  // Maps are often loaded only when they come into view.
  const maps = page.locator('iframe[src*="map" i], [id*="map" i], [class*="map" i]');
  const uses = await page.evaluate(() => /google\.[a-z.]+\/maps|maps\.google|googleapis\.com\/maps|google maps/i.test(document.documentElement.outerHTML)).catch(() => false);
  const n = uses ? Math.max(1, Math.min(await maps.count(), 3)) : Math.min(await maps.count(), 3);
  if (uses) {
    await page.evaluate(async () => {
      for (let y = 0, i = 0; y < document.documentElement.scrollHeight && i < 15; y += innerHeight, i++) {
        scrollTo(0, y);
        await new Promise((r) => setTimeout(r, 80));
      }
    });
  }
  for (let i = 0; i < n; i++) await maps.nth(i).scrollIntoViewIfNeeded({ timeout: 300 }).catch(() => {});
  if (n) {
    await page.waitForLoadState('networkidle', { timeout: SETTLE_MS }).catch(() => {});
    await new Promise((r) => setTimeout(r, 400));
  }
  let hit = null;
  for (const frame of page.frames()) {
    const e = await frame.evaluate(readMapError).catch(() => null);
    if (!e) continue;
    // Point at the box in the page itself: the map, or the outermost frame around it.
    let outer = frame;
    while (outer.parentFrame() && outer.parentFrame() !== page.mainFrame()) outer = outer.parentFrame();
    const el = outer === page.mainFrame() ? null : await outer.frameElement().catch(() => null);
    const place = el ? await el.evaluate((x) => ({ snippet: x.outerHTML.slice(0, 300), id: x.id, nth: [...document.querySelectorAll('iframe')].indexOf(x) })).catch(() => null) : null;
    hit = { text: e.text, snippet: place?.snippet ?? e.snippet, selector: place ? (place.id ? `iframe[id=${JSON.stringify(place.id)}]` : `iframe >> nth=${place.nth}`) : '.gm-err-container, .dismissButton' };
    break;
  }
  if (n) await page.evaluate(() => scrollTo(0, 0)).catch(() => {});
  return hit;
}

/** Wait until the page has stopped changing for 700 ms (scripts draw forms late), at most 5 seconds. */
async function settle(page) {
  let last = '';
  let still = 0;
  for (let i = 0; i < 20 && still < 3; i++) {
    const now = await page.evaluate(() => `${document.querySelectorAll('*').length}:${document.querySelectorAll('input,textarea').length}:${document.body?.innerText.length ?? 0}`).catch(() => '');
    still = now === last ? still + 1 : 0;
    last = now;
    await new Promise((r) => setTimeout(r, 250));
  }
  // A page with next to nothing on it may still be drawing a notice ("This domain has expired")
  // by script a few seconds late. Wait up to 8 seconds more for its text to grow.
  const size = () => page.evaluate(() => document.body?.innerText.trim().length ?? 0).catch(() => 0);
  const was = await size();
  if (was >= 200) return;
  for (let i = 0; i < 16; i++) {
    await new Promise((r) => setTimeout(r, 500));
    if ((await size()) !== was) {
      await new Promise((r) => setTimeout(r, 500));
      return;
    }
  }
}

function docHeaders(headers = {}) {
  const out = {};
  for (const [k, v] of Object.entries(headers)) {
    if (['content-encoding', 'content-length', 'transfer-encoding', 'connection', 'set-cookie'].includes(k)) continue;
    out[k] = Array.isArray(v) ? v.join(', ') : String(v);
  }
  if (!out['content-type']) out['content-type'] = 'text/html; charset=utf-8';
  return out;
}

/**
 * Load one fetched page in the browser and read it. With js: false, scripts are off and nothing
 * but the document loads (the raw HTML as a crawler without JavaScript sees it).
 * Returns { page, data, error }; the caller closes page.
 */
const DESKTOP = { width: 1280, height: 900 };

/**
 * Call and email links the phone does not show: are they shown on a computer? Marks every link
 * with seen, so a link a template left in a box that never shows is not taken for one a visitor uses.
 */
async function seenOnDesktop(page, data) {
  const lists = [data.links, data.navLinks, data.telLinks, data.mailtoLinks];
  const unseen = [...new Set(data.links.filter((l) => !l.shown && /^(tel|mailto):/i.test(l.raw)).map((l) => l.selector))];
  let there = new Set();
  if (unseen.length) {
    const phone = page.viewportSize();
    await page.setViewportSize(DESKTOP);
    try {
      await page.waitForTimeout(300);
      const shown = await page.evaluate((sels) => sels.map((s) => {
        const el = document.querySelector(s);
        if (!el) return false;
        const r = el.getBoundingClientRect();
        const st = getComputedStyle(el);
        return r.width > 0 && r.height > 0 && st.visibility !== 'hidden' && st.display !== 'none' && Number(st.opacity) !== 0;
      }), unseen);
      there = new Set(unseen.filter((_, i) => shown[i]));
    } finally {
      await page.setViewportSize(phone);
      await page.waitForTimeout(200);
    }
  }
  for (const list of lists) for (const l of list ?? []) l.seen = l.shown || there.has(l.selector);
}

/**
 * Try at most four buttons whose address goes nowhere, as a visitor would: does a click open
 * something on the page (a booking box, a form) or scroll to another part of it? Leaving the page
 * is blocked. Marks each one tried with works.
 */
async function tryButtons(page, data) {
  const pageUrl = page.url();
  const homeKey = pageKey(new URL('/', pageUrl).href);
  const sels = [...new Set(data.links.filter((l) => l.shown && deadKind(l, homeKey)).map((l) => l.selector))].slice(0, 4);
  if (!sels.length) return;
  let opened = false;
  const onPopup = (p) => {
    opened = true;
    p.close().catch(() => {});
  };
  page.on('popup', onPopup);
  const works = new Map();
  try {
    // What changes on the page by itself (a slideshow, a ticker) does not count as an answer.
    await page.evaluate(() => {
      const big = () => new Set([...document.querySelectorAll('body *')].filter((el) => {
        const r = el.getBoundingClientRect();
        if (r.width * r.height < 2000) return false;
        const st = getComputedStyle(el);
        return st.display !== 'none' && st.visibility !== 'hidden' && Number(st.opacity) !== 0;
      }));
      const k = Symbol.for('site-audit.try');
      window[k] = { big, before: big() };
      return new Promise((r) => setTimeout(r, 400)).then(() => {
        const now = big();
        window[k].noisy = new Set([...now].filter((e) => !window[k].before.has(e)).concat([...window[k].before].filter((e) => !now.has(e))));
      });
    });
    for (const sel of sels) {
      opened = false;
      const did = await page.evaluate(async (s) => {
        const t = window[Symbol.for('site-audit.try')];
        const a = document.querySelector(s);
        if (!a || !t) return false;
        const before = t.big();
        const y = window.scrollY;
        const hash = location.hash;
        const stay = (e) => e.preventDefault(); // added last, so the page's own handlers run first
        window.addEventListener('click', stay);
        try {
          a.click();
          await new Promise((r) => setTimeout(r, 700));
        } finally {
          window.removeEventListener('click', stay);
        }
        const after = t.big();
        const changed = [...after].some((e) => !before.has(e) && !t.noisy.has(e)) || [...before].some((e) => !after.has(e) && !t.noisy.has(e));
        const moved = Math.abs(window.scrollY - y) > 80;
        if (moved) window.scrollTo(0, y);
        if (location.hash !== hash) history.replaceState(null, '', location.pathname + location.search + hash);
        if (changed) document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
        return changed || moved;
      }, sel).catch(() => false);
      works.set(sel, did || opened);
      await page.waitForLoadState('load', { timeout: 3000 }).catch(() => {});
    }
  } finally {
    page.off('popup', onPopup);
  }
  for (const list of [data.links, data.navLinks]) for (const l of list ?? []) if (works.has(l.selector)) l.works = works.get(l.selector);
}

export async function renderPage(session, fetched, { js = true } = {}) {
  const ctx = js ? session.ctxJs : session.ctxRaw;
  const page = await ctx.newPage();
  const docUrl = fetched.finalUrl;
  await page.route('**/*', async (route) => {
    const req = route.request();
    if (req.isNavigationRequest() && req.frame() === page.mainFrame() && req.url().split('#')[0] === docUrl.split('#')[0]) {
      return route.fulfill({ status: fetched.status ?? 200, headers: docHeaders(fetched.headers), body: fetched.body ?? '' });
    }
    if (!js) return route.abort();
    const type = req.resourceType();
    if (type === 'media' || type === 'websocket' || type === 'eventsource' || type === 'manifest') return route.abort();
    if (req.isNavigationRequest() && req.frame() === page.mainFrame()) {
      if (req.method() === 'GET') forward ??= req.url();
      return route.abort(); // the crawler decides whether to follow (src/audit.mjs)
    }
    return route.continue();
  });
  let forward = null; // where the page's own script or refresh tag sends the visitor
  const missing = new Set(); // images the server says do not exist
  if (js) page.on('response', (r) => r.request().resourceType() === 'image' && [404, 410].includes(r.status()) && missing.add(r.url()));
  let error = null;
  try {
    await page.goto(docUrl, { waitUntil: 'load', timeout: NAV_TIMEOUT });
    if (js) {
      await page.waitForLoadState('networkidle', { timeout: SETTLE_MS }).catch(() => {});
      await settle(page);
    }
  } catch (err) {
    error = err.message.split('\n')[0];
  }
  let data = null;
  try {
    data = await page.evaluate(extractPage);
  } catch (err) {
    error = error ?? err.message.split('\n')[0];
  }
  if (js && data) data.mapError = await findMapError(page).catch(() => null);
  if (js && data) await seenOnDesktop(page, data).catch(() => {});
  if (js && data) await tryButtons(page, data).catch(() => {});
  let badImages = [];
  if (missing.size) {
    badImages = await page
      .evaluate((urls) => [...document.images].filter((i) => urls.includes(i.currentSrc || i.src)).map((i) => ({ url: i.currentSrc || i.src, snippet: i.outerHTML.slice(0, 300) })), [...missing])
      .catch(() => []);
  }
  return { page, data, badImages, error, forward };
}

/** Screenshot an element (cropped, with a little margin) or the top of the page. Returns 'element', 'top' or false. */
export async function screenshotCrop(page, selector, path) {
  try {
    if (selector) {
      const loc = page.locator(selector).first();
      if (await loc.count()) {
        await loc.scrollIntoViewIfNeeded({ timeout: 2000 }).catch(() => {});
        const box = await loc.boundingBox();
        if (box && box.width > 0 && box.height > 0) {
          const vp = page.viewportSize();
          const pad = 12;
          const x = Math.max(0, box.x - pad);
          const y = Math.max(0, box.y - pad);
          const clip = { x, y, width: Math.min(vp.width - x, box.width + pad * 2), height: Math.min(600, box.height + pad * 2) };
          if (clip.width > 4 && clip.height > 4) {
            await page.screenshot({ path, clip, timeout: 5000 });
            return 'element';
          }
        }
      }
    }
    await page.evaluate(() => window.scrollTo(0, 0));
    const vp = page.viewportSize();
    await page.screenshot({ path, clip: { x: 0, y: 0, width: vp.width, height: Math.min(vp.height, 640) }, timeout: 5000 });
    return 'top';
  } catch {
    return false;
  }
}

const MAX_PHONE_SCREENS = 9; // a very long page is cut here

/**
 * The whole home page as one phone picture, and where each selector is on it.
 * Returns { width, height, spots: [{ x, y, w, h } | null] } with spots as shares of the picture, or null.
 */
export async function screenshotPhone(page, selectors, path) {
  try {
    // Scroll through once so that pictures that load late are there.
    await page.evaluate(async () => {
      for (let y = 0, n = 0; y < document.documentElement.scrollHeight && n < 12; y += innerHeight, n++) {
        scrollTo(0, y);
        await new Promise((r) => setTimeout(r, 60));
      }
      scrollTo(0, 0);
      await new Promise((r) => setTimeout(r, 200));
    });
    const size = await page.evaluate(() => ({ width: document.documentElement.clientWidth, height: Math.max(document.documentElement.scrollHeight, 1), screen: innerHeight }));
    const width = size.width;
    const height = Math.min(size.height, Math.max(size.screen, 1) * MAX_PHONE_SCREENS);
    await page.screenshot({ path, type: 'jpeg', quality: 72, fullPage: true, clip: { x: 0, y: 0, width, height }, timeout: 10_000 });
    const spots = [];
    for (const s of selectors) {
      const box = s
        ? await page
            .locator(s)
            .first()
            .evaluate((el) => {
              const r = el.getBoundingClientRect();
              return { x: r.x + scrollX, y: r.y + scrollY, w: r.width, h: r.height };
            }, null, { timeout: 1000 })
            .catch(() => null)
        : null;
      const x = Math.max(0, box?.x ?? 0);
      const y = Math.max(0, box?.y ?? 0);
      const w = Math.min(width, (box?.x ?? 0) + (box?.w ?? 0)) - x;
      const h = Math.min(height, (box?.y ?? 0) + (box?.h ?? 0)) - y;
      spots.push(box && w > 2 && h > 2 ? { x: x / width, y: y / height, w: w / width, h: h / height } : null);
    }
    return { width, height, spots };
  } catch {
    return null;
  }
}
