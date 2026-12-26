// What the checks read from a page, collected inside the browser by one function. It runs with
// page.evaluate, so it must not use anything from outside its own body. The same function runs
// on the page as rendered with JavaScript and on the raw HTML with JavaScript turned off.

export function extractPage() {
  const MAX_SNIPPET = 300;
  const clip = (s, n = MAX_SNIPPET) => {
    const t = String(s ?? '').replace(/\s+/g, ' ').trim();
    return t.length > n ? t.slice(0, n - 1) + '…' : t;
  };
  const cssPath = (el) => {
    if (!el || el.nodeType !== 1) return null;
    if (el.id && document.querySelectorAll('#' + CSS.escape(el.id)).length === 1) return '#' + CSS.escape(el.id);
    const parts = [];
    let cur = el;
    while (cur && cur.nodeType === 1 && cur !== document.documentElement) {
      if (cur.id && document.querySelectorAll('#' + CSS.escape(cur.id)).length === 1) {
        parts.unshift('#' + CSS.escape(cur.id));
        break;
      }
      const tag = cur.tagName.toLowerCase();
      const parent = cur.parentElement;
      if (!parent) {
        parts.unshift(tag);
        break;
      }
      const same = [...parent.children].filter((c) => c.tagName === cur.tagName);
      parts.unshift(same.length > 1 ? `${tag}:nth-of-type(${same.indexOf(cur) + 1})` : tag);
      cur = parent;
    }
    return parts.join(' > ');
  };
  const visible = (el) => {
    const r = el.getBoundingClientRect();
    const st = getComputedStyle(el);
    return r.width > 0 && r.height > 0 && st.visibility !== 'hidden' && st.display !== 'none' && Number(st.opacity) !== 0;
  };
  const meta = (name) => {
    const el = [...document.querySelectorAll('meta[name]')].find((m) => m.getAttribute('name').toLowerCase() === name);
    return el ? { content: el.getAttribute('content') ?? '', snippet: clip(el.outerHTML), selector: cssPath(el) } : null;
  };

  // Cloudflare swaps email addresses for a code that its own script turns back. Read the code, so an
  // address is never called missing (or its link broken) when that script did not run.
  const cfEmail = (hex) => {
    if (!/^([0-9a-f]{2}){4,}$/i.test(hex ?? '')) return null;
    const b = hex.match(/../g).map((x) => parseInt(x, 16));
    const s = b.slice(1).map((x) => String.fromCharCode(x ^ b[0])).join('');
    return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s) ? s : null;
  };
  const og = (prop) => [...document.querySelectorAll('meta[property], meta[name]')].find((m) => (m.getAttribute('property') ?? m.getAttribute('name')).toLowerCase() === prop && m.getAttribute('content')?.trim())?.getAttribute('content') ?? null;

  const titleEl = document.querySelector('title');
  const h2s = [...document.querySelectorAll('h2')].slice(0, 10).map((h) => clip(h.textContent.trim(), 120));
  const h1s = [...document.querySelectorAll('h1')].map((h) => ({ text: clip(h.textContent.trim() || h.querySelector('img[alt]')?.getAttribute('alt') || '', 120), snippet: clip(h.outerHTML), selector: cssPath(h) }));
  const navRoots = [...document.querySelectorAll('nav, header, [role="navigation"]')];
  const inNav = (a) => navRoots.some((n) => n.contains(a));
  // Does something other than its address answer a click on this link? A menu that opens a list, a
  // popup or a script. Listeners put on the link itself are marked by watchClicks in src/render.mjs.
  const heard = window[Symbol.for('site-audit.clicks')];
  const answers = (a) => {
    if (a.closest('[uk-filter-control], [uk-toggle], [uk-tab], [uk-switcher], [data-filter], [data-tab], [data-bs-target]')) return true;
    if (a.closest('[onclick], [data-toggle], [data-bs-toggle], [data-target], [data-popup], [aria-haspopup], [aria-expanded], [aria-controls], [role="tab"], [role="tablist"], summary')) return true;
    for (let el = a, i = 0; el && i < 3 && !/^(BODY|HEADER|NAV|MAIN|UL)$/.test(el.tagName); el = el.parentElement, i++) if (typeof el.onclick === 'function' || heard?.has(el)) return true;
    // Listeners that jQuery keeps on a parent and matches by selector.
    try {
      const jq = window.jQuery;
      for (let el = a.parentNode; jq?._data && el; el = el.parentNode) if ((jq._data(el, 'events')?.click ?? []).some((h) => h.selector && a.closest(h.selector))) return true;
    } catch {}
    return false;
  };
  // The open tab of a strip of tabs, which pressing again does nothing to.
  const ON = '.active, .uk-active, .is-active, .selected, .current, [aria-selected="true"], [aria-current]:not([aria-current="false"])';
  const current = (a) => {
    const item = a.closest('li, [role="tab"]') ?? a;
    const strip = item.parentElement;
    return Boolean((a.matches(ON) || item.matches(ON)) && strip && [...strip.children].filter((c) => c.querySelector?.('a[href]') || c.matches?.('a[href]')).length >= 2);
  };
  const opensList = (a) => Boolean(a.closest('li')?.querySelector('ul, ol') || (a.nextElementSibling && !/^A$/.test(a.nextElementSibling.tagName) && a.nextElementSibling.querySelector('a[href]') && !visible(a.nextElementSibling)));
  const WIDGET = /\b(livesite-(schedule|contact|book|pay|message)\w*|calendly\w*|acuity\w*|setmore\w*|vagaro\w*|booksy\w*|schedulicity\w*|squareup\w*|square-appointments\w*|hcp-button|housecall\w*|jobber\w*|thryv\w*)\b/i;
  const links = [...document.querySelectorAll('a[href]')].slice(0, 400).map((a) => {
    let raw = a.getAttribute('href') ?? '';
    if (/\/cdn-cgi\/l\/email-protection/i.test(raw)) {
      const mail = cfEmail(raw.split('#')[1]) ?? cfEmail(a.getAttribute('data-cfemail') ?? a.querySelector('[data-cfemail]')?.getAttribute('data-cfemail'));
      if (mail) raw = `mailto:${mail}`;
    }
    let href = null;
    try {
      href = new URL(raw, document.baseURI).href;
    } catch {}
    return {
      raw: clip(raw, 300),
      href,
      text: clip(a.textContent || a.getAttribute('aria-label') || a.getAttribute('title') || '', 80),
      label: clip(a.getAttribute('aria-label') || a.getAttribute('aria-labelledby') || '', 80),
      inNav: inNav(a),
      button: a.getAttribute('role') === 'button' || /(^|[-_\s])(btn|button|cta)($|[-_\s\d])/i.test(a.getAttribute('class') ?? ''),
      brand: Boolean(a.closest('[class*="logo" i], [class*="brand" i], [id*="logo" i]') || a.querySelector('[class*="logo" i], [class*="brand" i], [id*="logo" i]')),
      current: current(a),
      answers: answers(a),
      ownClick: typeof a.onclick === 'function' || Boolean(heard?.has(a)),
      opensList: opensList(a),
      shown: visible(a),
      // A builder's scroll button: its address is the page itself, and a script moves to the part named.
      scrolls: a.hasAttribute('data-anchor') || a.hasAttribute('data-scroll-to') || a.hasAttribute('data-scroll'),
      // A booking or form widget that a script on the page opens from its own class name.
      widget: WIDGET.test(`${a.getAttribute('class') ?? ''} ${a.id} ${[...a.attributes].filter((x) => /^data-/.test(x.name)).map((x) => `${x.name}=${x.value}`).join(' ')}`),
      snippet: clip(a.outerHTML, 200),
      selector: cssPath(a),
    };
  });

  const forms = [...document.querySelectorAll('form')].map((f) => {
    const fields = [...f.querySelectorAll('input, textarea, select')].filter((i) => !['hidden', 'submit', 'button', 'image', 'reset'].includes((i.getAttribute('type') || '').toLowerCase()));
    const names = fields.map((i) => (i.getAttribute('name') || i.getAttribute('type') || i.tagName).toLowerCase());
    const isSearch = f.getAttribute('role') === 'search' || (fields.length === 1 && /^(q|s|search|query)$/.test(names[0] ?? ''));
    return { fields: fields.length, names, isSearch, hasTextarea: fields.some((i) => i.tagName === 'TEXTAREA'), snippet: clip(f.outerHTML), selector: cssPath(f) };
  });
  // Spots where a form is meant to appear (an embed or a form builder's empty box).
  const FORM_WORD = /(^|[-_\s])(contact-?|quote-?|web-?)?forms?($|[-_\s])/i;
  const formShells = [...document.querySelectorAll('[id*="form" i], [class*="form" i], [data-form], iframe[src*="form" i]')]
    .filter((el) => el.tagName === 'IFRAME' || el.hasAttribute('data-form') || FORM_WORD.test(el.id) || FORM_WORD.test(el.getAttribute('class') ?? ''))
    .filter((el) => el.tagName !== 'FORM' && !el.closest('form') && !el.querySelector('form') && el.querySelectorAll('input, textarea').length === 0)
    .slice(0, 5)
    .map((el) => ({ snippet: clip(el.outerHTML), selector: cssPath(el) }));

  const schemaTypes = [];
  const sameAs = [];
  const badSchema = [];
  for (const s of document.querySelectorAll('script[type="application/ld+json"]')) {
    try {
      const walk = (n) => {
        if (!n || typeof n !== 'object') return;
        if (Array.isArray(n)) return n.forEach(walk);
        const t = n['@type'];
        if (t) (Array.isArray(t) ? t : [t]).forEach((x) => schemaTypes.push(String(x)));
        if (n.sameAs) sameAs.push(...[n.sameAs].flat().map(String));
        if (n['@graph']) walk(n['@graph']);
      };
      walk(JSON.parse(s.textContent));
    } catch (err) {
      if (s.textContent.trim()) badSchema.push({ snippet: clip(s.textContent, 200), error: clip(err.message, 100) });
    }
  }
  for (const el of document.querySelectorAll('[itemtype]')) {
    const t = el.getAttribute('itemtype').split('/').pop();
    if (t) schemaTypes.push(t);
  }

  const bodyText = document.body ? document.body.innerText || document.body.textContent || '' : '';
  const phoneRe = /(?:\+?1[\s.-]?)?\(?\b\d{3}\)?[\s.-]?\d{3}[\s.-]\d{4}\b/g;
  const emailRe = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi;
  const phonesInText = [...new Set(bodyText.match(phoneRe) ?? [])].slice(0, 10);
  const hidden = [...document.querySelectorAll('[data-cfemail]')].map((el) => cfEmail(el.getAttribute('data-cfemail'))).filter(Boolean);
  const emailsInText = [...new Set([...(bodyText.match(emailRe) ?? []), ...hidden])].slice(0, 10);
  const findTextEl = (needle) => {
    const walker = document.createTreeWalker(document.body || document, NodeFilter.SHOW_TEXT);
    for (let n = walker.nextNode(); n; n = walker.nextNode()) if (n.textContent.includes(needle)) return n.parentElement;
    return null;
  };
  const phoneEls = phonesInText.slice(0, 3).map((p) => {
    const el = findTextEl(p);
    return { text: p, snippet: el ? clip(el.outerHTML) : p, selector: el ? cssPath(el) : null };
  });
  // Every phone number shown, with the words around it that say whose number it is.
  const phoneSpots = [];
  const phoneWalker = document.createTreeWalker(document.body || document, NodeFilter.SHOW_TEXT);
  for (let n = phoneWalker.nextNode(); n && phoneSpots.length < 40; n = phoneWalker.nextNode()) {
    const found = n.parentElement?.closest('script, style, noscript, template') ? null : n.textContent.match(phoneRe);
    if (!found || !visible(n.parentElement)) continue;
    let box = n.parentElement;
    const words = (el) => (el.innerText ?? el.textContent ?? '').replace(phoneRe, '').replace(/[^\p{L}]+/gu, '');
    while (words(box).length < 3 && box.parentElement && box.parentElement !== document.body && (box.parentElement.innerText ?? '').length < 240) box = box.parentElement;
    for (const text of found) phoneSpots.push({ text, around: clip(box.innerText ?? box.textContent, 240), snippet: clip(n.parentElement.outerHTML), selector: cssPath(n.parentElement) });
  }
  const streets = [...new Set((bodyText.match(/\b\d{1,5}\s+(?:[A-Z][\w.']*\s+){1,4}(?:Street|St|Road|Rd|Avenue|Ave|Lane|Ln|Drive|Dr|Boulevard|Blvd|Turnpike|Tpke|Highway|Hwy|Court|Ct|Place|Pl|Way|Plaza|Route|Rte)\b/g) ?? []).map((s) => s.toLowerCase().replace(/\s+/g, ' ')))].slice(0, 10);
  const telLinks = links.filter((l) => /^tel:/i.test(l.raw));
  const mailtoLinks = links.filter((l) => /^mailto:/i.test(l.raw));

  // Phone layout: sideways scrolling and the share of text smaller than 12 px as the phone shows it.
  const scale = window.visualViewport ? window.visualViewport.scale : 1;
  let chars = 0;
  let small = 0;
  let smallSample = null;
  const walker = document.createTreeWalker(document.body || document, NodeFilter.SHOW_TEXT);
  for (let n = walker.nextNode(); n; n = walker.nextNode()) {
    const t = n.textContent.trim();
    if (!t || !n.parentElement || !visible(n.parentElement)) continue;
    const px = parseFloat(getComputedStyle(n.parentElement).fontSize) * scale;
    chars += t.length;
    if (px < 12) {
      small += t.length;
      if (!smallSample) smallSample = { snippet: clip(n.parentElement.outerHTML), selector: cssPath(n.parentElement), px: Math.round(px * 10) / 10 };
    }
  }
  let wideEl = null;
  // A phone zooms out to fit content that is too wide, so innerWidth grows with it. When the page
  // asks for the phone's own width, compare with the screen instead.
  // Setting only the starting zoom to 1 does the same.
  const vpTag = document.querySelector('meta[name="viewport" i]')?.getAttribute('content') ?? '';
  const followsPhone = /device-width/i.test(vpTag) || (!/\bwidth\s*=/i.test(vpTag) && /initial-scale\s*=\s*1(\.0*)?\s*([,;]|$)/i.test(vpTag));
  const vw = followsPhone ? screen.width : window.innerWidth;
  for (const el of document.querySelectorAll('body *')) {
    const r = el.getBoundingClientRect();
    if (r.right > vw + 5 && r.width > 0 && getComputedStyle(el).position !== 'fixed') {
      wideEl = { snippet: clip(el.outerHTML), selector: cssPath(el), width: Math.round(r.width) };
      break;
    }
  }

  // Words a template leaves behind, the newest copyright year, and buttons that are not links.
  const PLACEHOLDER = /lorem ipsum|\bdolor sit amet\b|\b(your|add|insert) (tagline|slogan|text|content|headline) (goes )?here\b|\bi.m a (paragraph|title)\. click here\b|\bclick (here )?to (edit|add) (this|your own) text\b|\bthis is a sample (page|text|paragraph)\b/i;
  let filler = bodyText.match(PLACEHOLDER)?.[0] ?? null;
  let fillerEl = filler ? findTextEl(filler) : null;
  if (!filler) {
    // Words that are only filler when they are all an element says: "Your brand" as a heading, or a
    // line of nothing but dots. A form label, a sentence and a dotted price line are not.
    const OWN_NAME = /^(welcome to |about )?\W?your (brand|company|business|store|site)( name)?( here)?\W?$|^\W?(company|business|brand) name( here)?\W?$/i;
    const DOTS = /^(?:[.\u2022\u00b7]\s*){5,}$|^(?:\u2026\s*){2,}$/;
    for (const el of document.querySelectorAll('h1, h2, h3, h4, h5, h6, p, li, span, div, a, strong')) {
      const said = (el.textContent ?? '').replace(/\s+/g, ' ').trim();
      if (!said || said.length > 200 || el.closest('form, label, table, [aria-hidden="true"]')) continue;
      const brand = said.length < 60 && OWN_NAME.test(said) && el.closest('h1, h2, header, [class*="logo" i], [class*="brand" i], [class*="hero" i]');
      // A row of slideshow dots is a control: a pager class nearby, or one dot in each child.
      const pager = el.closest('[class*="dot" i], [class*="nav" i], [class*="pag" i], [class*="slide" i], [class*="carousel" i], [class*="indicator" i], [class*="bullet" i], [role="tablist"]');
      const oneEach = el.children.length >= 3 && [...el.children].every((c) => /^[.\u2022\u00b7]?$/.test((c.textContent ?? '').trim()));
      const dots = DOTS.test(said) && !pager && !oneEach && !(/^(SPAN|STRONG|A)$/.test(el.tagName) && (el.parentElement?.textContent ?? '').trim() !== said);
      if ((brand || dots) && visible(el)) {
        filler = said;
        fillerEl = el;
        break;
      }
    }
  }
  const years = [...bodyText.matchAll(/(?:\u00a9|\(c\)|\bcopyright\b)[^\n]{0,60}/gi)].flatMap((m) => (m[0].match(/\b(?:19|20)\d\d\b/g) ?? []).map((y) => ({ year: Number(y), text: clip(m[0], 100) })));
  const buttons = [...document.querySelectorAll('button, input[type="submit"], input[type="button"], [role="button"]')].slice(0, 100).map((b) => clip(b.textContent || b.value || b.getAttribute('aria-label') || '', 80));

  // Files and forms that a secure page still sends or loads over plain http.
  const insecure = [];
  if (location.protocol === 'https:') {
    for (const el of document.querySelectorAll('img[src], script[src], iframe[src], link[rel~="stylesheet" i][href], source[src], video[src], audio[src], form[action]')) {
      const v = el.getAttribute('src') ?? el.getAttribute('href') ?? el.getAttribute('action') ?? '';
      if (/^\s*http:\/\//i.test(v)) insecure.push({ url: clip(v, 300), form: el.tagName === 'FORM', snippet: clip(el.outerHTML), selector: cssPath(el) });
    }
  }
  const videos = [...document.querySelectorAll('video')].slice(0, 20).map((v) => ({
    autoplay: v.hasAttribute('autoplay'),
    muted: v.hasAttribute('muted') || v.muted,
    controls: v.hasAttribute('controls'),
    captions: [...v.querySelectorAll('track')].some((k) => /^(captions|subtitles)?$/i.test(k.getAttribute('kind') ?? '')),
    snippet: clip(v.outerHTML),
    selector: cssPath(v),
  }));
  // Things that react to a mouse click but that a keyboard cannot reach.
  const FOCUSABLE = 'a[href], button, input, select, textarea, summary, label, [tabindex], [contenteditable]';
  const mouseOnly = [...document.querySelectorAll('[onclick]')]
    .filter((el) => !/^(HTML|BODY|FORM)$/.test(el.tagName) && !el.matches(FOCUSABLE) && !el.closest(FOCUSABLE) && !el.querySelector(FOCUSABLE) && visible(el))
    .map((el) => ({ snippet: clip(el.outerHTML), selector: cssPath(el) }));

  // Visitor tracking, and signs that the site asks first.
  const code = [...document.scripts].map((s) => `${s.src} ${s.src ? '' : s.textContent.slice(0, 5000)}`).join('\n');
  const trackers = [
    ['Google Analytics or Google Ads', /googletagmanager\.com\/gt|google-analytics\.com|\bgtag\(\s*['"]config['"]/i],
    ['Facebook Pixel', /connect\.facebook\.net\/[^\s]*fbevents|\bfbq\(\s*['"]init['"]/i],
    ['Hotjar', /static\.hotjar\.com/i],
    ['Microsoft Clarity', /clarity\.ms\/tag/i],
    ['TikTok Pixel', /analytics\.tiktok\.com/i],
    ['LinkedIn Insight', /snap\.licdn\.com/i],
  ].filter(([, re]) => re.test(code)).map(([n]) => n);
  const asks = [...document.querySelectorAll('button, a, [role="button"], input[type="button"]')].some((b) => /^(accept|allow|agree|i agree|got it|ok|okay|reject|decline|manage|cookie)\b/i.test((b.textContent || b.value || '').trim()));
  const consent = /onetrust|cookiebot|cookieyes|cookie-law-info|termly|osano|iubenda|complianz|usercentrics|trustarc|didomi|quantcast|cookieconsent|cookie-?banner|cookie-?notice|consent-?manager/i.test(code + [...document.querySelectorAll('[id*="cookie" i], [class*="cookie" i], [id*="consent" i]')].slice(0, 20).map((e) => `${e.id} ${e.getAttribute('class')}`).join(' ') + (document.querySelector('[id*="cookie" i], [id*="consent" i]') ? ' cookie-banner' : '')) || (asks && /\bcookies?\b/i.test(document.body?.textContent ?? ''));
  // Alt text that only repeats a file name that ends in a number, such as "Asset 2" or "IMG_2041".
  const bare = (s) => String(s).toLowerCase().replace(/[^a-z0-9]+/g, '');
  const fileAlts = [...document.images]
    .filter((i) => {
      const alt = i.getAttribute('alt')?.trim();
      if (!alt || !/\d$/.test(alt) || /^data:/i.test(i.getAttribute('src') ?? '')) return false;
      let file = (i.currentSrc || i.src).split(/[?#]/)[0].split('/').pop();
      try {
        file = decodeURIComponent(file);
      } catch {}
      const stem = file.replace(/\.[a-z0-9]+$/i, '').replace(/-\d+x\d+$/, '').replace(/-scaled$/, '');
      return bare(alt) === bare(stem) || /^(img|dsc|dscn|dcim|pxl|screenshot)[ _-]?\d{3,}/i.test(alt);
    })
    .map((i) => ({ alt: clip(i.getAttribute('alt'), 80), snippet: clip(i.outerHTML), selector: cssPath(i) }));
  const headTitles = document.head ? [...document.head.querySelectorAll('title')] : [];
  const descriptions = [...document.querySelectorAll('meta[name="description" i]')];
  const canonicalEl = document.querySelector('link[rel="canonical" i][href]');

  return {
    url: location.href,
    ids: [...document.querySelectorAll('[id], a[name]')].slice(0, 500).map((el) => el.id || el.getAttribute('name')),
    lang: document.documentElement.getAttribute('lang') || '',
    title: titleEl ? { text: clip(titleEl.textContent, 200), snippet: clip(titleEl.outerHTML) } : null,
    description: meta('description'),
    titleCount: headTitles.length,
    descriptionCount: descriptions.length,
    extraTag: clip((headTitles[1] ?? descriptions[1])?.outerHTML ?? ''),
    share: { title: og('og:title'), description: og('og:description'), image: og('og:image') ?? og('og:image:url') ?? og('twitter:image') },
    fileAlts,
    robots: meta('robots'),
    googlebot: meta('googlebot'),
    viewport: meta('viewport'),
    h1s,
    h2s,
    links,
    navLinks: links.filter((l) => l.inNav),
    forms,
    formShells,
    schemaTypes,
    sameAs,
    badSchema,
    canonical: canonicalEl ? { href: canonicalEl.href, snippet: clip(canonicalEl.outerHTML) } : null,
    filler: filler ? { text: filler, snippet: fillerEl ? clip(fillerEl.outerHTML) : filler, selector: fillerEl ? cssPath(fillerEl) : null } : null,
    years,
    buttons,
    insecure,
    videos,
    mouseOnly,
    trackers,
    consent,
    words: (bodyText.match(/[\p{L}\p{N}]+/gu) ?? []).length,
    phonesInText,
    phoneEls,
    phoneSpots,
    streets,
    emailsInText,
    telLinks,
    mailtoLinks,
    text: clip(bodyText, 4000),
    textLength: bodyText.trim().length,
    layout: {
      innerWidth: vw,
      screenWidth: screen.width,
      scale: Math.round(scale * 1000) / 1000,
      scrollWidth: document.documentElement.scrollWidth,
      wideEl,
      textChars: chars,
      smallChars: small,
      smallShare: chars ? Math.round((small / chars) * 1000) / 1000 : 0,
      smallSample,
    },
  };
}
