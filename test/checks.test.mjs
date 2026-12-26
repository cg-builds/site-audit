import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { CATEGORIES, CHECKS, CHECK_BY_ID, classifyPage, isForSaleHost, isContactForm, isPlaceholderEmail, isPlaceholderPhone, pageKey, phoneDigits, sameName, siteKey } from '../src/checks.mjs';

const dom = (over = {}) => ({ title: { text: 'Acme | Roofs in Alder Creek', snippet: '' }, description: { content: 'x' }, h1s: [{ text: 'Roofs' }], links: [], navLinks: [], forms: [], formShells: [], schemaTypes: [], phonesInText: [], phoneEls: [], emailsInText: [], telLinks: [], mailtoLinks: [], ids: [], sameAs: [], badSchema: [], canonical: null, filler: null, years: [], buttons: [], insecure: [], videos: [], mouseOnly: [], trackers: [], consent: false, words: 300, viewport: { content: 'width=device-width' }, ...over });
const site = (over = {}, fetch = {}) => ({ startUrl: 'https://a.test/', home: { url: 'https://a.test/', notice: null }, pages: [{ url: 'https://a.test/', fetch: { finalUrl: 'https://a.test/', headers: {}, ...fetch }, dom: dom(over), raw: null }], brokenLinks: [], linked: new Set(), year: 2026 });
const add = (s, path, over = {}, fetch = {}) => (s.pages.push({ url: `https://a.test${path}`, fetch: { headers: {}, ...fetch }, dom: dom(over), raw: null }), s);
const run = (id, s) => CHECK_BY_ID.get(id).run(s);

test('every check has the words the app and the proposal need, and a known category', () => {
  assert.equal(new Set(CHECKS.map((c) => c.id)).size, CHECKS.length);
  for (const c of CHECKS) {
    assert.ok(CATEGORIES[c.category], c.id);
    assert.match(c.severity, /^(critical|high|medium|low)$/);
    for (const k of ['title', 'why', 'fix']) assert.ok(c[k].length > 8, `${c.id} ${k}`);
    assert.ok(c.keywords.length);
  }
});
test('every check is planted on at least one fixture site', () => {
  const labels = JSON.parse(readFileSync(new URL('../fixtures/labels.json', import.meta.url), 'utf8')).sites;
  const planted = new Set(Object.values(labels).flatMap((s) => s.flaws));
  assert.deepEqual(CHECKS.filter((c) => !planted.has(c.id)).map((c) => c.id), []);
});
test('placeholder emails', () => {
  for (const e of ['you@example.com', 'info@yourdomain.com', 'info@mysite.com', 'your@email.com', 'name@email.com']) assert.equal(isPlaceholderEmail(e), true, e);
  for (const e of ['hello@mapleridge.test', 'kestrel.stone@gmail.com', 'maria@email-works.com', 'info@examplehomes.com']) assert.equal(isPlaceholderEmail(e), false, e);
});
test('notice pages, and words that only look like one', () => {
  assert.equal(classifyPage({ title: 'Account Suspended' }), 'suspended');
  assert.equal(classifyPage({ text: 'This domain is for sale.' }), 'parked');
  assert.equal(classifyPage({ text: 'We hang suspended ceilings.' }), null);
  assert.equal(classifyPage({ title: 'Agency', text: 'Is your website suspended? '.padEnd(900, 'We can help. ') }), null);
});
test('builder default titles', () => {
  for (const t of ['Home', 'My Site', 'Home | My Site', 'Untitled document']) assert.ok(run('find.builder_title', site({ title: { text: t } })), t);
  for (const t of ['Home repairs | Quarry Road', 'Home | Acme Roofing', 'Website design in Alder Creek']) assert.equal(run('find.builder_title', site({ title: { text: t } })), null, t);
});
test('noindex in a header counts, and noindex on an inner page does not', () => {
  assert.ok(run('find.noindex', site({}, { headers: { 'x-robots-tag': 'noindex' } })));
  const s = site();
  s.pages.push({ url: 'https://a.test/thanks', fetch: { headers: {} }, dom: dom({ robots: { content: 'noindex', snippet: '' } }) });
  assert.equal(run('find.noindex', s), null);
});
test('contact forms', () => {
  assert.equal(isContactForm({ fields: 3, names: ['name', 'reply', 'x'], hasTextarea: true }), true);
  assert.equal(isContactForm({ fields: 2, names: ['name', 'email'] }), true);
  assert.equal(isContactForm({ fields: 1, names: ['email'] }), false);
  assert.equal(isContactForm({ fields: 2, names: ['from', 'to'] }), false);
  assert.equal(isContactForm({ fields: 2, names: ['q', 'email'], isSearch: true }), false);
});
test('a dead menu, a working menu and a one page menu', () => {
  const nav = (hrefs) => hrefs.map((raw, i) => ({ raw, text: ['Services', 'About', 'Contact'][i], href: new URL(raw, 'https://a.test/').href, snippet: '', selector: null }));
  const menu = (hrefs, ids = []) => run('broken.menu_links_home', site({ navLinks: nav(hrefs), ids }));
  assert.ok(menu(['/', '/', '/']));
  assert.ok(menu(['#', '#', '#']));
  assert.ok(menu(['#a', '#b', '#c']));
  assert.equal(menu(['/s', '/', '/']), null);
  assert.equal(menu(['#a', '#b', '#c'], ['a', 'b', 'c']), null);
});
test('booking links by host or by words, but not Facebook', () => {
  const s = (href, text) => run('reach.no_booking_link', site({ links: [{ href, text }] }));
  assert.equal(s('https://calendly.com/x', 'Go'), null);
  assert.equal(s('https://a.test/x', 'Schedule a visit'), null);
  assert.ok(s('https://facebook.com/x', 'Facebook'));
});
test('certificates: 21 days is the line', () => {
  const s = (tls) => ({ home: { url: 'https://a.test/', fetch: { firstTls: tls } } });
  assert.ok(run('broken.ssl_expiring', s({ authorized: true, daysLeft: 21, validTo: '2027-01-01' })));
  assert.equal(run('broken.ssl_expiring', s({ authorized: true, daysLeft: 22 })), null);
  assert.ok(run('broken.ssl_error', s({ authorized: false, error: 'CERT_HAS_EXPIRED' })));
});
test('www, https and index files are the same site or page', () => {
  assert.equal(siteKey('http://www.a.test/'), siteKey('https://a.test/x'));
  assert.notEqual(siteKey('https://a.test/'), siteKey('https://b.test/'));
  assert.equal(pageKey('https://a.test/index.html#x'), pageKey('https://a.test/'));
});

// ---------- the wider checks: where each one draws its line ----------
test('canonical: another site or a home page copy is wrong, http and www forms are not', () => {
  const c = (href) => run('find.bad_canonical', site({ canonical: { href, snippet: '' } }));
  assert.ok(c('https://old.test/'));
  for (const h of ['https://a.test/', 'http://a.test/', 'https://www.a.test/']) assert.equal(c(h), null, h);
  const inner = { canonical: { href: 'https://a.test/', snippet: '' } };
  assert.equal(run('find.bad_canonical', add(site(), '/x', inner)), null);
  assert.ok(run('find.bad_canonical', add(add(site(), '/x', inner), '/y', inner)));
});
test('duplicate titles ignore page 2 and copies that name their original', () => {
  const t = { title: { text: 'Same', snippet: '' } };
  assert.ok(run('find.duplicate_titles', add(add(site(), '/x', t), '/y', t)));
  assert.equal(run('find.duplicate_titles', add(add(site(), '/x', t), '/x?page=2', t)), null);
  assert.equal(run('find.duplicate_titles', add(add(site(), '/x', t), '/y', { ...t, canonical: { href: 'https://a.test/x' } })), null);
});
test('noindex matters on a main page in the menu, not on a thank you page', () => {
  const link = (p) => ({ raw: p, href: `https://a.test${p}`, text: p, inNav: true });
  const hidden = { robots: { content: 'noindex', snippet: '' } };
  assert.ok(run('find.inner_noindex', add(site({ navLinks: [link('/services')] }), '/services', hidden)));
  assert.equal(run('find.inner_noindex', add(site({ navLinks: [link('/thanks')] }), '/thanks', hidden)), null);
});
test('pages without a link are only claimed after a complete crawl', () => {
  const s = { ...site(), sitemap: { url: 'https://a.test/sitemap.xml', urls: ['https://a.test/', 'https://a.test/lost'] }, linked: new Set([pageKey('https://a.test/')]) };
  assert.equal(run('find.orphan_pages', { ...s, crawlComplete: false }), null);
  assert.match(run('find.orphan_pages', { ...s, crawlComplete: true }).detail, /One page/);
});
test('a sitemap that could not be read is unsure, not missing', () => {
  assert.equal(CHECK_BY_ID.get('find.no_sitemap').unsure({ sitemap: { found: false, unsure: true } }), true);
  assert.equal(CHECK_BY_ID.get('find.no_sitemap').unsure({ sitemap: { found: false, unsure: false } }), false);
});
test('messy addresses: session codes and many settings, but not campaign tags', () => {
  const m = (href) => run('find.messy_urls', site({ links: [{ href, text: 'x', raw: href }] }));
  assert.ok(m('https://a.test/x?PHPSESSID=1'));
  assert.ok(m('https://a.test/x?a=1&b=2&c=3&d=4'));
  for (const h of ['https://a.test/x?utm_source=a&utm_medium=b&utm_campaign=c&utm_term=d', 'https://a.test/x?page=2', 'https://b.test/x?PHPSESSID=1']) assert.equal(m(h), null, h);
});
test('a call to action counts in the header, but a plain Contact item does not', () => {
  const c = (text, inNav, over = {}) => run('reach.no_cta', site({ links: [{ href: 'https://a.test/x', raw: '/x', text, inNav }], ...over }));
  assert.ok(c('Contact', true));
  assert.equal(c('Get a quote', true), null);
  assert.equal(c('Contact us today', false), null);
  assert.equal(c('Contact', true, { phonesInText: ['555-555-0100'] }), null);
});
test('social links: a profile counts, a share button does not', () => {
  const s = (href) => run('find.social_not_in_schema', site({ schemaTypes: ['Bakery'], links: [{ href, raw: href, text: 'f' }] }));
  assert.ok(s('https://www.facebook.com/madeup'));
  for (const h of ['https://www.facebook.com/sharer/sharer.php?u=x', 'https://www.facebook.com/', 'https://twitter.com/intent/tweet']) assert.equal(s(h), null, h);
});
test('copyright: two years behind is old, last year is not, and a range counts by its end', () => {
  const y = (...years) => run('trust.old_copyright', site({ years: years.map((year) => ({ year, text: '' })) }));
  assert.ok(y(2024));
  assert.equal(y(2025), null);
  assert.equal(y(2012, 2026), null);
});
test('privacy: a form without a policy counts, a site that collects nothing does not', () => {
  const form = { fields: 2, names: ['name', 'email'], snippet: '', selector: null };
  assert.ok(run('trust.no_privacy_policy', site({ forms: [form] })));
  assert.ok(run('trust.no_privacy_policy', site({ trackers: ['Hotjar'] })));
  assert.equal(run('trust.no_privacy_policy', site()), null);
  assert.equal(run('trust.no_privacy_policy', site({ forms: [form], links: [{ text: 'Privacy', label: '', raw: '/p' }] })), null);
});
test('http that stays on http counts, a redirect does not', () => {
  const h = (finalUrl, status = 200) => run('broken.http_not_redirected', { ...site(), http: { url: 'http://a.test/', finalUrl, status } });
  assert.ok(h('http://a.test/'));
  assert.equal(h('https://a.test/'), null);
  assert.equal(h('http://a.test/', 403), null);
});
test('slow server uses the middle page, so one slow answer does not count', () => {
  const s = add(add(site({}, { ms: 9000 }), '/x', {}, { ms: 200 }), '/y', {}, { ms: 300 });
  assert.equal(run('speed.slow_server', s), null);
});
test('short titles: a name behind "Home" says too little, a short real title is fine', () => {
  for (const t of ['Home - Acme', 'Acme | Home', 'Acme Roofs']) assert.ok(run('find.short_title', site({ title: { text: t, snippet: '' } })), t);
  for (const t of ['Home book repair', 'Acme Roofing | Alder Creek', 'My Site']) assert.equal(run('find.short_title', site({ title: { text: t, snippet: '' } })), null, t);
});
test('links that moved: a permanent forward counts, a login or a slash does not', () => {
  const s = (status, url, finalUrl) => run('find.moved_links', { ...site(), moved: [{ url, finalUrl, from: 'https://a.test/', redirects: [{ status }] }] });
  assert.ok(s(301, 'https://a.test/old', 'https://a.test/new'));
  assert.equal(s(302, 'https://a.test/members', 'https://a.test/login'), null);
  assert.equal(s(301, 'https://a.test/about', 'https://www.a.test/about/'), null);
});
test('links to the old http address of the same site only', () => {
  const s = (href) => run('broken.old_address_links', site({ links: [{ href, snippet: '', selector: null }] }));
  assert.ok(s('http://www.a.test/'));
  assert.equal(s('http://other.test/'), null);
  assert.equal(s('https://a.test/x'), null);
});
test('forwarding: two steps are normal, three are reported', () => {
  const s = (n) => run('broken.redirect_chain', { ...site(), http: { url: 'http://a.test/', redirects: Array.from({ length: n }, (_, i) => ({ status: 301, location: `https://a.test/${i}` })) } });
  assert.equal(s(2), null);
  assert.ok(s(3));
});
test('one cause, one finding: a hidden home page and a dead menu are not reported twice', () => {
  const s = add(site({ robots: { content: 'noindex', snippet: '' }, navLinks: [{ href: 'https://a.test/services', text: 'Services', raw: '/services' }] }), '/services', { robots: { content: 'noindex', snippet: '' } });
  assert.equal(run('find.inner_noindex', s), null);
});
const link = (raw, text, over = {}) => ({ raw, text, label: '', href: new URL(raw, 'https://a.test/').href, snippet: '', selector: null, inNav: false, button: false, brand: false, answers: false, opensList: false, ...over });
const spot = (text, around = `Ring ${text}`) => ({ text, around, snippet: '', selector: null });
test('phone digits', () => {
  for (const s of ['tel:+15555550101', 'tel:555-555-0101,,12', '(555) 555-0101', '1 (555) 555-0101 ext 4', 'tel:5555550101;ext=4', 'tel:%28555%29%20555-0101']) assert.equal(phoneDigits(s), '5555550101', s);
  for (const s of ['tel:911', 'tel:+442071234567', '555-0101']) assert.equal(phoneDigits(s), null, s);
});
test('call links that dial another number', () => {
  const go = (telLinks, phoneSpots = []) => run('reach.phone_link_mismatch', site({ telLinks, phoneSpots, phonesInText: phoneSpots.map((s) => s.text) }));
  assert.ok(go([link('tel:5555550102', 'Call (555) 555-0101')]));
  assert.ok(go([link('tel:5555550102', 'Call us now')], [spot('(555) 555-0101')]));
  assert.equal(go([link('tel:+15555550101', 'Call 555.555.0101')]), null);
  assert.equal(go([link('tel:5555550101', 'Call us now')], [spot('(555) 555-0101')]), null);
  assert.equal(go([link('tel:5555550102', 'Call us now')]), null, 'nothing shown to compare with');
  assert.equal(go([link('tel:5555550102', 'Call us now')], [spot('(555) 555-0103', 'Fax (555) 555-0103')]), null, 'only a fax is shown');
  assert.equal(go([link('tel:5555550102', 'Text the shop')], [spot('(555) 555-0101')]), null, 'the link says which phone');
  assert.equal(go([link('tel:18005557446', 'Call 1-800-555-SIGN')], [spot('(555) 555-0101')]), null, 'a number in letters');
  assert.equal(go([link('tel:5555550101', 'Office (555) 555-0101 or cell (555) 555-0102')]), null);
});
test('email links that write to another address', () => {
  const go = (raw, text) => run('reach.email_link_mismatch', site({ mailtoLinks: [link(raw, text)] }));
  assert.ok(go('mailto:old@a.test', 'info@a.test'));
  assert.equal(go('mailto:info@a.test?subject=Hi', 'Info@A.test'), null);
  assert.equal(go('mailto:info@a.test', 'Email us'), null);
  assert.equal(go('mailto:info@a.test', 'info@a.testCall us'), null);
  assert.equal(go('mailto:info%40a.test,sue@a.test', 'sue@a.test'), null);
  assert.equal(go('mailto:you@example.com', 'info@a.test'), null, 'has its own check');
  assert.equal(go('mailto:100%@a.test', 'info@a.test')?.link, 'mailto:100%@a.test', 'a broken code does not stop the audit');
});
test('two phone numbers', () => {
  const go = (phoneSpots, over = {}) => run('reach.two_phones', site({ phoneSpots, ...over }));
  const [a, b] = ['(555) 555-0101', '(555) 555-0102'];
  assert.ok(go([spot(a), spot(b)]));
  assert.equal(go([spot(a), spot('+1 555-555-0101')]), null);
  for (const w of ['Fax', 'Cell', 'After hours', 'Toll-free']) assert.equal(go([spot(a), spot(b, `${w}: ${b}`)]), null, w);
  assert.equal(go([spot(a, `${a} or ${b}`), spot(b, `${a} or ${b}`)]), null, 'side by side');
  assert.equal(go([spot(a), spot('(800) 555-0102')]), null);
  assert.equal(go([spot(a), spot(b)], { streets: ['12 main street', '40 mill road'] }), null, 'two places');
  assert.equal(go(['01', '02', '03', '04'].map((n) => spot(`(555) 555-01${n}`))), null, 'a directory');
});
test('dead buttons and menu items', () => {
  const go = (l, title = 'Acme | Roofs') => run('broken.dead_button', site({ links: [l], title: { text: title } }));
  for (const l of [link('#', 'Gallery', { inNav: true }), link('#', 'Order here', { button: true }), link('/', 'Book Your Visit'), link('/index.html', 'Our services'), link('javascript:void(0)', 'Get a quote')]) assert.ok(go(l), l.text);
  for (const l of [link('/', 'Home', { inNav: true }), link('/', 'Acme Roofs'), link('#', 'Menu', { inNav: true }), link('#', 'Back to top'), link('#', 'Gallery', { inNav: true, opensList: true }), link('#', 'Book now', { answers: true }), link('#', 'Facebook'), link('/#contact', 'Contact'), link('/gallery', 'Gallery'), link('/', 'Gallery', { brand: true }), link('tel:5555550101', 'Book by phone')]) assert.equal(go(l), null, l.text);
  assert.equal(go(link('/', 'Gallery Lane Framers'), 'Gallery Lane Framers | Frames'), null, 'the name of the business');
  const all = ['Services', 'About', 'Contact'].map((t) => link('/', t, { inNav: true }));
  assert.equal(run('broken.dead_button', site({ links: all, navLinks: all })), null, 'the whole menu has its own check');
});
test('expired domain notices, and pages that only talk about them', () => {
  for (const s of ['Domain name has expired.', 'This domain name expired on 12/01/2026 and is pending renewal or deletion.', 'The registration for this domain has lapsed', 'The domain registration expired yesterday', 'This website has expired']) assert.equal(classifyPage({ text: s }), 'parked', s);
  for (const s of ['Has your domain expired?', 'When your domain has expired, we renew it.', 'This offer has expired.', 'If a domain has expired, call us.', 'Our public domain films are free.']) assert.equal(classifyPage({ text: s }), null, s);
  assert.equal(classifyPage({ text: 'The domain has expired. '.padEnd(1500, 'We repair computers. ') }), null, 'a full page');
});
test('hosts that sell domains', () => {
  for (const u of ['https://forsale.godaddy.com/x', 'https://www.sedo.com/a', 'https://dan.com/']) assert.equal(isForSaleHost(u), true, u);
  for (const u of ['https://www.godaddy.com/', 'https://jordan.com/', 'https://a.test/dan.com', 'nonsense']) assert.equal(isForSaleHost(u), false, u);
});
test('viewport tags that fit the phone, and ones that do not', () => {
  const go = (content) => run('phones.no_viewport', site({ viewport: content && { content, snippet: '' } }));
  for (const c of ['width=device-width', 'initial-scale=1', 'initial-scale=1.0, minimum-scale=1', 'user-scalable=yes; initial-scale=1']) assert.equal(go(c), null, c);
  for (const c of [null, '', 'width=1024', 'width=1024, initial-scale=1', 'initial-scale=0.5', 'initial-scale=1.5', 'initial-scale=10', 'user-scalable=no']) assert.ok(go(c), String(c));
});
test('a listener around a link does not excuse it, one on the link itself does', () => {
  const go = (l) => run('broken.dead_button', site({ links: [l] }));
  assert.ok(go(link('/', 'Book a table', { answers: true })));
  assert.equal(go(link('/', 'Book a table', { answers: true, ownClick: true })), null);
  assert.equal(go(link('#', 'Book a table', { button: true, answers: true })), null);
});

test('a fixed phone sized viewport fits when the page is no wider, a missing tag never does', () => {
  const go = (content, layout) => run('phones.no_viewport', site({ viewport: content && { content, snippet: '' }, layout }));
  assert.equal(go('width=320, user-scalable=yes', { innerWidth: 320, scrollWidth: 320 }), null);
  assert.ok(go('width=320', { innerWidth: 980, scrollWidth: 980 }), 'zoomed out to show a wide page');
  assert.ok(go('width=320', { innerWidth: 320, scrollWidth: 860 }), 'wider than it asks for');
  assert.ok(go('width=1024', { innerWidth: 1024, scrollWidth: 1024 }));
  assert.ok(go(null, { innerWidth: 320, scrollWidth: 320 }));
});
test('a dead looking button that a click answers, scrolls or a booking widget opens is not dead', () => {
  const go = (l) => run('broken.dead_button', site({ links: [l] }));
  assert.ok(go(link('', 'Schedule Now', { button: true })));
  assert.equal(go(link('', 'Schedule Now', { button: true, widget: true })), null);
  assert.equal(go(link('#', 'Get a free estimate', { button: true, works: true })), null);
  assert.ok(go(link('#', 'Get a free estimate', { button: true, works: false })));
  assert.equal(go(link('/', 'Request a Quote', { scrolls: true })), null);
  assert.ok(go(link('/', 'Request a Quote')));
});
test('a call or email link that never shows is not read as one a visitor uses', () => {
  const mail = { raw: 'mailto:info@mysite.com', text: 'info@mysite.com', snippet: '', selector: null };
  assert.ok(run('reach.placeholder_email', site({ mailtoLinks: [{ ...mail, seen: true }] })));
  assert.equal(run('reach.placeholder_email', site({ mailtoLinks: [{ ...mail, seen: false }] })), null);
  const tel = { raw: 'tel:5555550199', text: 'Call Us', label: '', snippet: '', selector: null };
  const spots = [{ text: '(555) 555-0101', around: 'Call (555) 555-0101', snippet: '', selector: null }];
  assert.ok(run('reach.phone_link_mismatch', site({ telLinks: [{ ...tel, seen: true }], phoneSpots: spots, phonesInText: ['(555) 555-0101'] })));
  assert.equal(run('reach.phone_link_mismatch', site({ telLinks: [{ ...tel, seen: false }], phoneSpots: spots, phonesInText: ['(555) 555-0101'] })), null);
});
test('placeholder phone numbers, and real ones that look odd', () => {
  for (const n of ['888-888-5555', '(555) 555-5555', '123-456-7890', '000-000-0000', '(845) 555-1212', '1-888-555-1212']) assert.ok(isPlaceholderPhone(n), n);
  for (const n of ['(555) 555-0101', '(555) 555-0165', '(845) 250-2049', '1-800-555-7446', '(888) 555-0176', '555-1212']) assert.equal(isPlaceholderPhone(n), false, n);
  const spot = (text) => ({ text, around: `Phone: ${text}`, snippet: '', selector: null });
  assert.ok(run('reach.placeholder_phone', site({ phoneSpots: [spot('(555) 555-0101'), spot('888-888-5555')] })));
  assert.equal(run('reach.placeholder_phone', site({ phoneSpots: [spot('(555) 555-0101')] })), null);
});
test('a coming soon page, and a full site that says one service is coming soon', () => {
  assert.equal(classifyPage({ title: 'Acme', headings: ['Launching Soon'], text: 'Launching Soon. Sign up to hear when we open.' }), 'coming-soon');
  assert.equal(classifyPage({ headings: ['Website coming soon!'], text: 'x'.repeat(800) }), 'coming-soon');
  assert.equal(classifyPage({ text: 'Under construction. Check back later.' }), 'coming-soon');
  assert.equal(classifyPage({ headings: ['Snow plowing coming soon'], text: 'x'.repeat(800) }), null);
  assert.equal(classifyPage({ headings: ['Coming soon'], text: 'x'.repeat(4000) }), null);
  const s = site();
  s.home.notice = 'coming-soon';
  s.home.fetch = { finalUrl: 'https://a.test/' };
  s.home.text = 'Launching Soon';
  assert.ok(run('broken.coming_soon', s));
});
test('menu items that only repeat the business name are not menu items', () => {
  const nav = (text) => ({ raw: '/', href: 'https://a.test/', text, inNav: true, snippet: '', selector: null });
  const go = (texts) => run('broken.menu_links_home', site({ title: { text: 'Prime Barbers', snippet: '' }, navLinks: texts.map(nav) }));
  assert.equal(go(['Prime BarbersPrime Barbers', 'Prime Barbers', 'More']), null);
  assert.ok(go(['Services', 'About', 'Contact']));
});
test('Google Sites leaves "Page Navigation" as the title', () => assert.ok(run('find.builder_title', site({ title: { text: 'Page Navigation', snippet: '' } }))));
test('the open tab and the business name are not dead buttons', () => {
  const go = (l, title) => run('broken.dead_button', site({ links: [l], ...(title ? { title: { text: title, snippet: '' } } : {}) }));
  assert.equal(go(link('', '1958 roadster', { button: true, current: true })), null);
  assert.ok(go(link('', '1958 roadster', { button: true })));
  assert.equal(go(link('#!', 'Edilene Cleaning', { inNav: true }), 'Home | Edilene Cleaning'), null);
  assert.equal(go(link('#', 'Edilene Cleaning', { inNav: true, brand: true })), null);
  assert.ok(go(link('#', 'Gallery', { inNav: true }), 'Home | Edilene Cleaning'));
});
test('parking and auction wordings count only on a short page that names a domain', () => {
  for (const text of ['Parked domain, buy it here. Links to independent local providers. ' + 'Water damage, mold, flood cleanup. '.repeat(10), 'acme.test is available on GoDaddy Auctions. Get This Domain. Related Search Topics', 'This domain is available for purchase. Buy Now', 'The owner of this domain has not yet uploaded their website.'])
    assert.equal(classifyPage({ text }), 'parked', text.slice(0, 40));
  assert.equal(classifyPage({ text: 'Make an offer on any table in the barn. Buy now or hold it for a week.' }), null);
  assert.equal(classifyPage({ text: 'Make an offer on anything you see. We also help other shops buy a domain name.' }), null);
  assert.equal(classifyPage({ text: 'We help shops buy a domain name. Make an offer on our tools. ' + 'Tables, chairs and lamps for sale. '.repeat(30) }), null);
});
test('the same name at another ending is the business\'s own site', () => {
  assert.equal(sameName('https://www.acmekennels.com/', 'http://acmekennels.net/'), true);
  assert.equal(sameName('https://abc.com/', 'https://abc.net/'), false, 'too short to trust');
  assert.equal(sameName('https://otheragency.com/', 'https://acmekennels.net/'), false);
  const s = site({}, { finalUrl: 'https://www.acmekennels.com/', redirects: [{ url: 'http://acmekennels.net/', location: 'https://www.acmekennels.com/', status: 301 }] });
  s.startUrl = 'http://acmekennels.net/';
  s.home.fetch = s.pages[0].fetch;
  assert.equal(run('broken.wrong_redirect', s), null);
  s.home.fetch.finalUrl = 'https://www.agencysites.com/';
  assert.ok(run('broken.wrong_redirect', s));
});
test('"HOME |" and the site address is a builder title', () => {
  const go = (t, url = 'https://hurleydigging.test/') => {
    const s = site({ title: { text: t, snippet: '' } }, { finalUrl: url });
    return run('find.builder_title', s);
  };
  assert.ok(go('HOME | hurleydigging'));
  assert.ok(go('HOME | pineknollexcavation', 'http://127.0.0.1:4100/'));
  assert.ok(go('Home | hurleydigging.com'));
  assert.equal(go('HOME | Hurley Digging'), null);
  assert.equal(go('Home | Plumbing'), null);
  assert.equal(go('hurleydigging'), null, 'no "home" in it');
});
test('scroll links in a menu are not dead', () => {
  const nav = (text) => ({ raw: '/', href: 'https://a.test/', text, inNav: true, scrolls: true, snippet: '', selector: null });
  assert.equal(run('broken.menu_links_home', site({ navLinks: ['Services', 'About', 'Contact'].map(nav) })), null);
});
test('a number beside another kind of place is not a second business number', () => {
  const spot = (text, around) => ({ text, around, snippet: '', selector: null });
  const go = (spots, title = 'Acme | Roofs in Alder Creek') => run('reach.two_phones', site({ title: { text: title, snippet: '' }, phoneSpots: spots }));
  assert.equal(go([spot('(555) 555-0101', 'Acme Roofs (555) 555-0101'), spot('555-555-0177', 'RED DOOR INN - 555-555-0177, close to the falls')]), null);
  assert.equal(go([spot('(555) 555-0101', 'Acme Roofs (555) 555-0101'), spot('555-555-0177', 'Lunch at the Mill Diner, 555-555-0177')]), null);
  assert.ok(go([spot('(555) 555-0101', 'Acme Roofs (555) 555-0101'), spot('555-555-0177', 'Reach us at 555-555-0177')]));
  assert.ok(go([spot('(555) 555-0101', 'Red Door Inn (555) 555-0101'), spot('555-555-0177', 'Rooms at the inn: 555-555-0177')], 'Red Door Inn | Rooms in Alder Creek'), 'an inn\'s own two numbers');
});
test('"We\'ll be back soon" and maintenance notices are coming soon pages', () => {
  for (const text of ["We'll Be Back Soon! We are working hard to improve your experience. Contact sales@agency.test", 'Down for maintenance.', 'Site under maintenance, check back later.'])
    assert.equal(classifyPage({ text }), 'coming-soon', text);
  assert.equal(classifyPage({ headings: ['We’ll be back soon'], text: 'x'.repeat(1200) }), 'coming-soon');
  assert.equal(classifyPage({ headings: ['Furnace maintenance'], text: 'We do furnace maintenance. '.repeat(40) }), null);
});
