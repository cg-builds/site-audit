// The checks. Each one reads the site model built by src/audit.mjs and returns the evidence for a
// flaw, or null. No model is involved anywhere: the same page always gives the same findings.
//
// A check returns { url, snippet?, link?, selector?, detail?, items? }:
//   url       the page the evidence is on
//   snippet   the HTML that proves it (or the missing tag described in plain words)
//   link      the failing link, for link checks
//   selector  what to crop in the screenshot (null means the top of the page)
//   detail    one plain sentence with the specifics
//
// `needsAllPages: true` checks say that something is missing from the site. When robots.txt kept the
// crawler out of some pages, they are listed as not checked instead of guessed at.
//
// `gate: true` checks run first; when one fires the site is not a working site, so nothing else
// is reported (a parked page has no missing H1 worth fixing).

export const CATEGORIES = {
  find: 'Can customers find you',
  reach: 'Can customers reach you',
  phones: 'Works on phones',
  speed: 'Speed',
  broken: 'Broken things',
  a11y: 'Accessibility',
  trust: 'Trust and privacy',
};

const LOCAL_BUSINESS_TYPES = new Set(
  ('LocalBusiness AnimalShelter AutomotiveBusiness AutoBodyShop AutoDealer AutoPartsStore AutoRental AutoRepair AutoWash GasStation ' +
    'ChildCare Dentist DryCleaningOrLaundry EmergencyService EmploymentAgency EntertainmentBusiness FinancialService AccountingService ' +
    'FoodEstablishment Bakery BarOrPub Brewery CafeOrCoffeeShop Distillery FastFoodRestaurant IceCreamShop Restaurant Winery Caterer ' +
    'HealthAndBeautyBusiness BeautySalon DaySpa HairSalon HealthClub NailSalon TattooParlor HomeAndConstructionBusiness Electrician ' +
    'GeneralContractor HVACBusiness HousePainter Locksmith MovingCompany Plumber RoofingContractor InternetCafe LegalService Attorney ' +
    'Notary Library LodgingBusiness BedAndBreakfast Campground Hostel Hotel Motel Resort MedicalBusiness MedicalClinic Optician ' +
    'Pharmacy Physician ProfessionalService RealEstateAgent SelfStorage ShoppingCenter SportsActivityLocation Store BikeStore ' +
    'BookStore ClothingStore ComputerStore ElectronicsStore Florist FurnitureStore GardenStore GroceryStore HardwareStore HobbyShop ' +
    'HomeGoodsStore JewelryStore LiquorStore MensClothingStore MobilePhoneStore MovieRentalStore MusicStore OfficeEquipmentStore ' +
    'OutletStore PawnShop PetStore ShoeStore SportingGoodsStore TireShop ToyStore WholesaleStore TravelAgency VeterinaryCare ' +
    'LandscapingBusiness Landscaper LawnCare CleaningService TreeService ExerciseGym YogaStudio PetGrooming').split(' '),
);

const BUILDER_TITLES = new Set([
  'my site', 'my site 1', 'my website', 'mysite', 'wix site', 'wix website', 'my wix site', 'site title', 'untitled', 'untitled document',
  'untitled page', 'my wordpress website', 'just another wordpress site', 'my blog', 'squarespace', 'my squarespace site', 'new site',
  'new website', 'website', 'web page', 'webpage', 'my godaddy website', 'weebly', 'my weebly site', 'your site title', 'your business name',
  'business name', 'company name', 'homepage', 'home page', 'index', 'default page', 'page title', 'new page', 'shopify store', 'my store',
  'page navigation',
]);

const PLACEHOLDER_EMAIL =
  /^(?:.*@(?:example\.(?:com|org|net)|yourdomain\.[a-z]+|yoursite\.[a-z]+|yourbusiness\.[a-z]+|yourcompany\.[a-z]+|domain\.com|mysite\.com|site\.com|company\.com|website\.com|business\.com)|(?:your|you|yourname|your\.name|youremail|name|email|myemail|someone|user|test)@(?:email|mail|gmail|domain|example|address|company|business)\.[a-z.]+)$/i;

const BOOKING_HOSTS =
  /(?:^|\.)(calendly\.com|acuityscheduling\.com|as\.me|setmore\.com|vagaro\.com|booksy\.com|fresha\.com|schedulicity\.com|square\.site|squareup\.com|housecallpro\.com|getjobber\.com|jobber\.com|zocdoc\.com|mindbodyonline\.com|opentable\.com|resy\.com|simplybook\.me|appointlet\.com|10to8\.com|styleseat\.com|servicetitan\.com|gloriafood\.com|toasttab\.com|calendar\.app\.google|bookeo\.com|fareharbor\.com|checkfront\.com|cal\.com|tidycal\.com)$/i;
const BOOKING_TEXT = /\b(book|booking|schedule|appointment|appointments|reserve|reservation|reservations)\b/i;

export const plain = (s, n = 200) => {
  const t = String(s ?? '').replace(/\s+/g, ' ').trim();
  return t.length > n ? t.slice(0, n - 1) + '…' : t;
};

export function isPlaceholderEmail(address) {
  return PLACEHOLDER_EMAIL.test(String(address).trim());
}

const SUSPENDED = /\b(account|website|site|page) (has been |is |was )?(temporarily )?suspended\b|\bsuspended (account|page|website|site)\b/i;
const PARKED =
  /\bdomain (name )?(is|may be|might be) (for sale|available|parked)\b|\bbuy this domain\b|\bparked (free|domain)\b|\bparked courtesy of\b|\bthis domain has expired\b|\bdomain has recently been registered\b|\bfuture home of\b.{0,60}\b(domain|website|site)\b/i;

// An expired name, said as a fact about this page's own address. Only believed on a page that says
// little else, and not when it speaks of someone's domain ("when your domain has expired").
const EXPIRED =
  /(?<!\b(?:your|a|any|old|client.s|customer.s) )\bdomain(?: name)?(?: registration)? (?:has |is |was )?(?:now )?(?:expired|lapsed)\b(?!\s*\?)|\b(?:registration|hosting) (?:for|of) (?:this|the) (?:domain|website|site)(?: name)? (?:has |is )?(?:expired|lapsed)\b|\bthis (?:domain|website|site) (?:name )?(?:has |is )?(?:expired|pending (?:renewal|deletion))\b|\bpending renewal or deletion\b/i;
// More wordings of parking, auction and host default pages. Believed only on a page that says
// little else and names a domain, so a shop that asks for offers on its stock is not parked.
const PARKED_SHORT =
  /\bparked domain\b|\b(?:is|are) (?:now )?available (?:on|at|through) [\w.]+(?: domain)? auctions?\b|\bdomain auctions?\b|\bavailable for purchase\b|\bmake an offer\b|\b(?:inquire|enquire|ask) about (?:this|the) domain\b|\bget this domain\b|\bthis (?:web ?page|website|site|domain)(?: name)? is parked\b|\bdomain parking\b|\bowner of this domain has not (?:yet )?(?:uploaded|published|set up|put up)\b|\bthis domain (?:name )?(?:is|has been) registered\b|\bbuy (?:it|this) (?:here|now)\b/i;
// A page put up before the site: the notice is all its heading says, and the page says little else.
const COMING_SOON = /^\W*(?:(?:our |new )?(?:web)?site (?:is )?|we(?:.re| are) )?(?:coming soon|launching soon|opening soon|under construction|(?:we.ll|we will) be (?:back|right back) soon|be right back|down for maintenance|under maintenance|in maintenance mode)\W*$/i;
const COMING_SOON_TEXT = /\b(?:coming soon|launching soon|under construction|be back soon|be right back|down for maintenance|under maintenance|maintenance mode)\b/i;
/** Where registrars and domain dealers send visitors of a name that is for sale. */
const FOR_SALE_HOST = /(^|\.)(forsale\.godaddy\.com|afternic\.com|sedo\.com|sedoparking\.com|dan\.com|hugedomains\.com|buydomains\.com|bodis\.com|parkingcrew\.net|above\.com)$/i;
export const isForSaleHost = (url) => URL.canParse(url) && FOR_SALE_HOST.test(new URL(url).hostname);

/**
 * 'parked', 'suspended', 'coming-soon' or null. A notice page says so in its title or a heading, or says little
 * else; the same words deep in a normal page are only words ("suspended ceilings").
 */
export function classifyPage({ text = '', title = '', headings = [] } = {}) {
  const t = String(text).replace(/\s+/g, ' ').trim();
  const loud = [title, ...headings].join(' . ');
  const says = (re) => re.test(loud) || (t.length <= 400 && re.test(t));
  if (says(SUSPENDED)) return 'suspended';
  if (says(PARKED) || (t.length <= 1000 && EXPIRED.test(`${loud} . ${t}`))) return 'parked';
  // The wording must be about a domain in the same sentence: "make an offer on this domain", not on a table.
  const aboutDomain = (s) => /\bdomain\b|\b[\w-]+\.(?:com|net|org|biz|us|co|info|test)\b/i.test(s);
  if (t.length <= 800 && `${loud} . ${t}`.split(/[.!?]+(?=\s+[A-Z])/).some((s) => PARKED_SHORT.test(s) && aboutDomain(s))) return 'parked';
  if ((t.length <= 2500 && [title, ...headings].some((h) => COMING_SOON.test(String(h ?? '').trim()))) || (t.length <= 300 && COMING_SOON_TEXT.test(t))) return 'coming-soon';
  return null;
}

/** A form for writing to the business: a message box, or at least two fields with one to reply to. */
export function isContactForm(f) {
  if (f.isSearch || f.fields < 2) return false;
  return f.hasTextarea || f.names.some((n) => /mail|phone|tel|message|comment/i.test(n));
}

/** The start of a site's identity: host without www, plus the port. */
export function siteKey(url) {
  const u = new URL(url);
  const port = u.port || (u.protocol === 'https:' ? '443' : '80');
  const std = port === '443' || port === '80';
  return u.hostname.replace(/^www\./i, '').toLowerCase() + (std ? '' : ':' + port);
}

/** The same name at another ending (shop.net to shop.com) is the business's own site, not somewhere else. */
export function sameName(a, b) {
  const name = (u) => {
    const h = new URL(u).hostname.replace(/^www\./i, '').toLowerCase().split('.');
    return h.length >= 2 ? h[h.length - 2] : null;
  };
  const x = name(a);
  return !!x && x.length >= 4 && x === name(b);
}

const siteHost = (url) => new URL(url).hostname.replace(/^www\./i, '').toLowerCase();
const paths = (pages) => pages.slice(0, 5).map((p) => new URL(p.url).pathname).join(', ');
const NOT_A_PAGE = /\.(pdf|jpe?g|png|gif|webp|svg|xml|txt)$/i;
const ACTION = /\b(call|contact|book|quotes?|estimate|schedule|appointments?|reserve|reservations?|order|buy|shop|get started|sign up|request|e-?mail|message|text us|visit us|directions|join|donate|subscribe|enquire|inquire|hire|apply|register|start)\b/i;
/** A business's own page on a social network, not a share button or the network's home page. */
const isProfile = (href) => {
  const u = new URL(href);
  return /(^|\.)(facebook|instagram|linkedin|youtube|tiktok|x|twitter|pinterest)\.com$/i.test(u.hostname) && u.pathname.length > 1 && !/^\/(sharer?|intent|share|dialog|pin\/create|shareArticle|embed|watch)\b/i.test(u.pathname);
};

/** The ten digits of a US phone number, without the country code or an extension, or null. */
export function phoneDigits(s) {
  const d = String(s).replace(/^tel:/i, '').replace(/%[0-9a-f]{2}/gi, ' ').split(/[,;xp]|ext/i)[0].replace(/\D/g, '').replace(/^1(?=\d{10}$)/, '');
  return d.length === 10 ? d : null;
}
/** A number no business has: one or two digits over and over, 123-456-7890, or 555-1212. */
export function isPlaceholderPhone(digits) {
  const d = String(digits ?? '').replace(/\D/g, '').replace(/^1(?=\d{10}$)/, '');
  return d.length === 10 && (new Set(d).size <= 2 || d === '1234567890' || d.endsWith('5551212'));
}
const PHONE_SHOWN = /(?:\+?1[\s.-]?)?\(?\b\d{3}\)?[\s.-]?\d{3}[\s.-]\d{4}\b/g;
/** A number spelled in letters, such as 1-800-555-SIGN, as digits. */
const inLetters = (s) => {
  const m = String(s).match(/\b(?:1[\s.-]?)?\(?\d{3}\)?[\s.-]?(?=[A-Z\d.\s-]*[A-Z])[A-Z\d][A-Z\d.\s-]{5,}\b/);
  return m ? phoneDigits(m[0].replace(/[A-Z]/g, (c) => '22233344455566677778889999'[c.charCodeAt(0) - 65]).replace(/^1/, '').replace(/\D/g, '').slice(0, 10)) : null;
};
const nice = (d) => `(${d.slice(0, 3)}) ${d.slice(3, 6)}-${d.slice(6)}`;
const EMAIL_SHOWN = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi;
// Words next to a second number that tell a customer what it is for.
// A number beside another kind of place ("Stay at the Willow Inn - 555-0177") is that place's, not a second line.
const OTHER_PLACE = /\b(inn|motel|hotel|lodge|resort|b ?& ?b|bed (?:and|&) breakfast|restaurant|diner|caf[eé]|pizzeria|tavern|brewery|winery|taxi|limo|hospital|urgent care|police|sheriff|fire (?:department|company)|town hall|village hall|library|chamber of commerce|poison control)\b/i;
const PHONE_LABEL = /\b(fax|cell|mobile|office|home|shop|store|toll[ -]?free|text|sms|emergenc(y|ies)|after hours|24[ /]?7|sales|service|parts|billing|support|appointments?|reservations?|front desk|direct|alternate|alt|evenings?|weekends?|owner|manager|main|local|branch|location|ext)\b/i;
/** Words that promise a page or an action. A link that says one of these and opens the home page is dead. */
const PROMISE = /^(?:(?:our|the|view|see|browse|visit|my|your|get|request|make|leave|read|a|an|free|online|more|all)\s+)*(?:book|booking|appointments?|schedule|reserv(?:e|ations?)|gallery|galleries|portfolio|photos|projects|services?|about|contact|quotes?|estimates?|pricing|prices|reviews?|testimonials?|faqs?|team|hours|directions|careers|financing|apply)\b/i;
/**
 * What a link would be from its address and words alone: 'goes nowhere' ("#" with nothing behind
 * it), 'only opens the home page' (a promise such as "Get a quote" that leads home), or null.
 * src/render.mjs clicks the ones it finds, to see if a script answers.
 */
export function deadKind(l, homeKey) {
  const text = l.text.trim();
  if (!text || l.brand || /^(tel|mailto|sms):/i.test(l.raw) || l.scrolls || l.widget) return null;
  if (/^(#!?|javascript:\s*(void\s*\(?\s*0?\s*\)?)?;?)?$/i.test(l.raw.trim())) {
    if (l.current) return null; // the tab that is already open: pressing it again changes nothing
    if (l.answers || l.opensList || !(l.inNav || l.button || PROMISE.test(text))) return null;
    if (/^(home|menu|close|open|top|back to top|skip\b.*|toggle\b.*|search|more|\W+)$/i.test(text) || !/\p{L}{2}/u.test(text)) return null;
    return 'goes nowhere';
  }
  return l.href && !l.href.includes('#') && pageKey(l.href) === homeKey && !l.ownClick && PROMISE.test(text) ? 'only opens the home page' : null;
}
/** Links that are a dead end, and that do nothing else when clicked. */
function deadLinks(site) {
  const homeKey = pageKey(home(site).fetch.finalUrl ?? home(site).url);
  const names = new Set(allLive(site).flatMap((p) => String(dom(p).title?.text ?? '').split(/\s*[|\u2013\u2014:-]\s*/)).map((s) => s.trim().toLowerCase()).filter(Boolean));
  const out = [];
  for (const p of allLive(site)) {
    if (!p.dom) continue; // without its scripts a page cannot show what a click does
    for (const l of p.dom.links) {
      if (l.works) continue; // a click opened a booking box or a form, or scrolled down the page
      const says = deadKind(l, homeKey);
      if (says && !names.has(l.text.trim().toLowerCase())) out.push({ p, l, says }); // the business name is a way home, not a promise
    }
  }
  return out;
}

const home = (site) => site.pages[0];
const dom = (p) => p?.dom ?? p?.raw ?? null;
const allLive = (site) => site.pages.filter((p) => dom(p));

/** Is this page marked "do not list" in a tag or a header? */
export function isNoindex(p) {
  const re = /\b(noindex|none)\b/i;
  return re.test(String(p?.fetch?.headers?.['x-robots-tag'] ?? '')) || [p?.dom, p?.raw].some((d) => [d?.robots, d?.googlebot].some((m) => m && re.test(m.content)));
}

// Rules with a check of their own, and rules another category already reports.
const AXE_COVERED = new Set(['image-alt', 'input-image-alt', 'color-contrast', 'label', 'select-name', 'target-size', 'document-title', 'meta-viewport']);
const fromAxe = (site, rules, say) => {
  const hits = (site.measured?.axe?.violations ?? []).filter((v) => rules.includes(v.rule));
  if (!hits.length) return null;
  return { url: home(site).url, snippet: hits[0].snippet, selector: hits[0].selector, detail: say(hits.reduce((a, v) => a + v.count, 0)) };
};

export const CHECKS = [
  // ---------- gates: the site is not up, or not theirs ----------
  {
    id: 'broken.site_down',
    category: 'broken',
    severity: 'critical',
    gate: true,
    title: 'The site does not load',
    why: 'Anyone who clicks your link or finds you on Google hits an error page and calls the next business.',
    fix: 'Find out why the site is down (hosting, domain or server error) and bring it back up.',
    keywords: ['down', 'load', 'error', 'offline', 'open', 'hosting', 'site'],
    run(site) {
      const f = site.home.fetch;
      if (f.error && !f.status) return { url: site.home.url, snippet: plain(f.error.message, 160), detail: `The address did not answer (${downText(f.error.code)}).` };
      if (f.status >= 500 || f.status === 404 || f.status === 410) {
        if (site.home.notice === 'suspended') return null;
        return { url: f.finalUrl, snippet: `HTTP ${f.status}`, detail: `The home page answers with an error (HTTP ${f.status}).` };
      }
      return null;
    },
  },
  {
    id: 'broken.suspended',
    category: 'broken',
    severity: 'critical',
    gate: true,
    title: 'The site is suspended by its host',
    why: 'Visitors see a suspension notice instead of your business.',
    fix: 'Settle the hosting account (often an unpaid bill) or move the site to a new host, then check every page loads.',
    keywords: ['suspend', 'suspension', 'hosting', 'host', 'account', 'site'],
    run(site) {
      if (site.home.notice !== 'suspended') return null;
      return { url: site.home.fetch.finalUrl, snippet: plain(site.home.text, 200), detail: 'The home page shows a suspension notice from the hosting company.' };
    },
  },
  {
    id: 'broken.parked',
    category: 'broken',
    severity: 'critical',
    gate: true,
    title: 'The domain shows a parked page',
    why: 'Visitors see a notice about the domain instead of your business.',
    fix: 'Point the domain at a real website, or renew it if it lapsed.',
    keywords: ['parked', 'domain', 'for sale', 'site'],
    run(site) {
      if (site.home.notice !== 'parked') return null;
      const f = site.home.fetch;
      if (isForSaleHost(f.finalUrl)) return { url: site.startUrl, link: f.finalUrl, snippet: `Forwards to ${plain(f.finalUrl, 200)}`, detail: 'The address forwards to a page that offers the domain for sale.' };
      const gone = EXPIRED.test(site.home.text) && !/for sale|buy this domain/i.test(site.home.text);
      return { url: f.finalUrl, snippet: plain(site.home.text, 200), detail: gone ? 'The home page is a notice that the domain has expired.' : 'The home page is a parking page that offers the domain for sale.' };
    },
  },
  {
    id: 'broken.coming_soon',
    category: 'broken',
    severity: 'critical',
    gate: true,
    title: 'The site is a coming soon page',
    why: 'Visitors find a notice that the site is not ready, and nothing about your business.',
    fix: 'Publish the real site, or at least your services, town, phone number and hours.',
    keywords: ['coming soon', 'launching soon', 'under construction', 'not ready', 'site'],
    run(site) {
      if (site.home.notice !== 'coming-soon') return null;
      return { url: site.home.fetch.finalUrl, snippet: plain(site.pages?.[0]?.dom?.text ?? site.home.text, 200), detail: 'The home page says the site is coming soon, and shows little else.' };
    },
  },
  {
    id: 'broken.wrong_redirect',
    category: 'broken',
    severity: 'high',
    gate: true,
    title: 'The address sends visitors somewhere else',
    why: 'People who type your address end up on a different website and may think you closed.',
    fix: 'Fix the forwarding so the domain shows your own site, or point it at your real address.',
    keywords: ['redirect', 'forward', 'sends', 'somewhere else', 'different', 'address', 'domain'],
    run(site) {
      const f = site.home.fetch;
      if (!f.finalUrl || siteKey(f.finalUrl) === siteKey(site.startUrl) || sameName(f.finalUrl, site.startUrl)) return null;
      const hop = f.redirects.find((r) => siteKey(r.location) !== siteKey(site.startUrl));
      return {
        url: site.startUrl,
        link: hop?.location ?? f.finalUrl,
        snippet: hop ? `${hop.status === 'script' ? 'Script' : `HTTP ${hop.status}`} redirect: ${hop.url} -> ${hop.location}` : null,
        detail: `The address forwards to ${new URL(f.finalUrl).host} instead of showing the business's own site.`,
      };
    },
  },

  // ---------- can customers find you ----------
  {
    id: 'find.noindex',
    category: 'find',
    severity: 'critical',
    title: 'The site tells Google not to list it',
    why: 'With this tag in place, Google leaves the site out of search results.',
    fix: 'Remove the noindex setting (often a "hide from search engines" switch in the site builder) and ask Google to look again.',
    keywords: ['google', 'search', 'noindex', 'index', 'hidden', 'hide', 'found', 'find', 'results', 'list'],
    run(site) {
      // The home page only: a noindex on an inner page (a thank you page, a cart) is often on purpose.
      const p = home(site);
      const header = p.fetch.headers?.['x-robots-tag'];
      const detail = 'The home page is marked noindex.';
      if (header && /\b(noindex|none)\b/i.test(String(header))) return { url: p.url, snippet: `X-Robots-Tag: ${plain(header, 120)}`, selector: null, detail };
      for (const d of [p.raw, p.dom]) {
        for (const m of [d?.robots, d?.googlebot]) {
          if (m && /\b(noindex|none)\b/i.test(m.content)) return { url: p.url, snippet: m.snippet, selector: null, detail };
        }
      }
      return null;
    },
  },
  {
    id: 'find.robots_block_all',
    category: 'find',
    severity: 'critical',
    title: 'robots.txt blocks search engines from the whole site',
    why: 'Google cannot read any page, so the site barely shows up in search.',
    fix: 'Change robots.txt so search engines may read the site.',
    keywords: ['google', 'search', 'robots', 'block', 'read', 'found', 'find', 'results'],
    run(site) {
      if (!site.robots?.blocksGoogle) return null;
      return { url: site.robots.url, snippet: plain(site.robots.text, 200), selector: null, detail: 'robots.txt tells every search engine to stay out of the whole site.' };
    },
  },
  {
    id: 'find.no_sitemap',
    category: 'find',
    severity: 'low',
    unsure: (site) => Boolean(site.sitemap?.unsure),
    title: 'No sitemap',
    why: 'A sitemap helps Google find every page, new ones included.',
    fix: 'Turn on the sitemap in the site builder, or add one, and list it in robots.txt.',
    keywords: ['sitemap', 'site map', 'google', 'pages', 'search'],
    run(site) {
      if (site.sitemap?.found) return null;
      return { url: site.sitemap?.url ?? new URL('/sitemap.xml', site.startUrl).href, snippet: `GET ${new URL(site.sitemap?.url ?? '/sitemap.xml', site.startUrl).pathname} -> ${site.sitemap?.status ? `HTTP ${site.sitemap.status}` : 'no answer'}`, selector: null, detail: 'No working sitemap was found at the usual address or in robots.txt.' };
    },
  },
  {
    id: 'find.builder_title',
    category: 'find',
    severity: 'high',
    title: 'The page title is still the website builder default',
    why: 'The title is the headline people see in Google. "My Site" tells them nothing about your business.',
    fix: 'Write a title with the business name, the main service and the town.',
    keywords: ['title', 'google', 'headline', 'name', 'default', 'my site'],
    run(site) {
      const t = dom(home(site))?.title;
      if (!t?.text) return null;
      const parts = t.text.split(/\s*[|\u2013\u2014-]\s*/).map((x) => x.trim().toLowerCase()).filter(Boolean);
      const whole = t.text.trim().toLowerCase();
      // "HOME | shopname": the page name and the bare address, with nothing written by the owner.
      const host = new URL(home(site).fetch.finalUrl ?? home(site).url).hostname.replace(/^www\./i, '').split('.')[0].replace(/[^a-z0-9]/gi, '').toLowerCase();
      const raw = t.text.split(/\s*[|\u2013\u2014-]\s*/).map((x) => x.trim()).filter(Boolean);
      const address = (x) => {
        const bare = x.replace(/\.(com|net|org|biz|us|co|info|test)$/i, '');
        const k = bare.replace(/[^a-z0-9]/gi, '').toLowerCase();
        return !/\s/.test(bare) && k.length >= 4 && (k === host || /^[a-z0-9]{12,}$/.test(bare)); // the address, or a long name run together in small letters
      };
      const homeAndAddress = raw.length >= 2 && parts.includes('home') && raw.every((x) => x.toLowerCase() === 'home' || address(x));
      if (whole === 'home' || homeAndAddress || parts.some((x) => BUILDER_TITLES.has(x))) return { url: home(site).url, snippet: t.snippet, selector: null, detail: `The home page title is "${plain(t.text, 80)}".` };
      return null;
    },
  },
  {
    id: 'find.missing_title',
    category: 'find',
    severity: 'high',
    title: 'The home page has no title',
    why: 'Google shows the title as the headline of your listing; without one it guesses.',
    fix: 'Add a title with the business name, the main service and the town.',
    keywords: ['title', 'google', 'headline', 'name'],
    run(site) {
      const d = dom(home(site));
      if (d?.title?.text) return null;
      return { url: home(site).url, snippet: d?.title ? d.title.snippet : 'No <title> tag in the page.', selector: null, detail: 'The home page has no title.' };
    },
  },
  {
    id: 'find.missing_meta_description',
    category: 'find',
    severity: 'medium',
    title: 'No meta description',
    why: 'Google often shows this text under your name; without it, it picks random words from the page.',
    fix: 'Write one or two sentences that say what you do, where, and how to reach you.',
    keywords: ['description', 'google', 'text', 'summary', 'search'],
    run(site) {
      const d = dom(home(site));
      if (d?.description?.content.trim()) return null;
      return { url: home(site).url, snippet: d?.description?.snippet ?? 'No <meta name="description"> tag in the page.', selector: null, detail: 'The home page has no meta description.' };
    },
  },
  {
    id: 'find.missing_h1',
    category: 'find',
    severity: 'medium',
    title: 'No main heading',
    why: 'The main heading (H1) tells Google and visitors what the page is about at a glance.',
    fix: 'Add one main heading on the home page that names the service and the town.',
    keywords: ['heading', 'h1', 'google', 'page', 'visitors'],
    run(site) {
      const d = dom(home(site));
      if (d?.h1s.some((h) => h.text)) return null;
      return { url: home(site).url, snippet: d?.h1s[0]?.snippet ?? 'No <h1> tag in the page.', selector: null, detail: 'The home page has no main heading (H1).' };
    },
  },
  {
    id: 'find.no_local_business_schema',
    needsAllPages: true,
    category: 'find',
    severity: 'low',
    title: 'No local business details for Google',
    why: 'This hidden code gives Google your address, hours and phone in a form it can trust, which helps map results.',
    fix: 'Add LocalBusiness schema (JSON-LD) with name, address, phone and hours.',
    keywords: ['schema', 'google', 'business details', 'address', 'hours', 'map', 'local'],
    run(site) {
      for (const p of allLive(site)) if (dom(p).schemaTypes.some((t) => LOCAL_BUSINESS_TYPES.has(String(t).split('/').pop()))) return null;
      const seen = [...new Set(allLive(site).flatMap((p) => dom(p).schemaTypes))];
      return { url: home(site).url, snippet: seen.length ? `Schema types found: ${plain(seen.join(', '), 150)}` : 'No schema.org code in the pages checked.', selector: null, detail: 'None of the pages checked has LocalBusiness schema.' };
    },
  },

  {
    id: 'find.bad_canonical',
    category: 'find',
    severity: 'high',
    title: 'The site points Google at a different page',
    why: 'A hidden tag says which address is the real one. When it names the wrong page, Google may list that page and drop this one.',
    fix: 'Make the canonical tag on each page name that page\'s own address.',
    keywords: ['canonical', 'google', 'address', 'page', 'tag', 'real one'],
    run(site) {
      const h = home(site);
      const c = dom(h)?.canonical;
      if (c && /^https?:/i.test(c.href) && siteKey(c.href) !== siteKey(h.url)) return { url: h.url, link: c.href, snippet: c.snippet, selector: null, detail: `The home page tells search engines that the real page is on ${new URL(c.href).host}.` };
      const homeKey = pageKey(h.url);
      const wrong = allLive(site).slice(1).filter((p) => dom(p).canonical && pageKey(p.url) !== homeKey && pageKey(dom(p).canonical.href) === homeKey);
      if (wrong.length < 2) return null;
      return { url: wrong[0].url, link: dom(wrong[0]).canonical.href, snippet: dom(wrong[0]).canonical.snippet, selector: null, detail: `${wrong.length} inner pages tell search engines that the home page is the real page (${paths(wrong)}).`, items: wrong.map((p) => ({ url: p.url })) };
    },
  },
  {
    id: 'find.inner_noindex',
    category: 'find',
    severity: 'high',
    title: 'A main page is hidden from Google',
    why: 'Google leaves this page out of search, so nobody finds it by looking for that service.',
    fix: 'Remove the noindex setting from the page.',
    keywords: ['google', 'search', 'noindex', 'hidden', 'page', 'find'],
    run(site) {
      if (isNoindex(home(site))) return null; // the whole site is hidden: find.noindex says so
      const main = allLive(site).slice(1).filter((p) => /\b(services?|about|contact|menu|products?|gallery|portfolio|pricing|locations?)\b/i.test(new URL(p.url).pathname) && dom(home(site)).navLinks.some((l) => l.href && pageKey(l.href) === pageKey(p.url)));
      for (const p of main) {
        const header = p.fetch.headers?.['x-robots-tag'];
        const m = [dom(p).robots, dom(p).googlebot, p.raw?.robots].find((x) => x && /\b(noindex|none)\b/i.test(x.content));
        if (m || (header && /\b(noindex|none)\b/i.test(String(header)))) return { url: p.url, snippet: m?.snippet ?? `X-Robots-Tag: ${plain(header, 120)}`, selector: null, detail: `The page ${new URL(p.url).pathname} is in the menu but marked noindex.` };
      }
      return null;
    },
  },
  {
    id: 'find.ai_crawlers_blocked',
    category: 'find',
    severity: 'low',
    title: 'AI assistants are kept out of the site',
    why: 'People ask ChatGPT and similar tools for a local business. Assistants that cannot read your site are less likely to mention it.',
    fix: 'If you want to be mentioned there, allow these crawlers in robots.txt.',
    keywords: ['ai', 'assistant', 'chatgpt', 'robots', 'crawler', 'read'],
    run(site) {
      const b = site.robots?.blockedAi ?? [];
      if (!b.length) return null;
      return { url: site.robots.url, snippet: plain(site.robots.text, 200), selector: null, detail: `robots.txt keeps out ${b.join(', ')}.` };
    },
  },
  {
    id: 'find.needs_js',
    category: 'find',
    severity: 'medium',
    title: 'The page is blank until a script runs',
    why: 'Search engines and AI assistants may see an empty page, and so do visitors when the script fails to load.',
    fix: 'Put the main text and the menu in the page itself, so they show without a script.',
    keywords: ['script', 'blank', 'empty', 'javascript', 'page', 'text', 'google', 'search'],
    run(site) {
      const h = home(site);
      if (!h.dom || !h.raw || h.dom.words < 60 || h.raw.words >= Math.min(40, h.dom.words * 0.3)) return null;
      return { url: h.url, snippet: `Words on the home page: ${h.raw.words} without JavaScript, ${h.dom.words} with it.`, selector: null, detail: 'Almost none of the home page text is there without JavaScript.' };
    },
  },
  {
    id: 'find.thin_content',
    category: 'find',
    severity: 'medium',
    title: 'The home page says very little',
    why: 'Google and customers both need words that say what you do, where, and why to choose you.',
    fix: 'Add a few short paragraphs about your services, your area and how you work.',
    keywords: ['words', 'text', 'page', 'home', 'says', 'little', 'content', 'services', 'google'],
    run(site) {
      const d = dom(home(site));
      if (!d || d.words >= 60) return null;
      return { url: home(site).url, snippet: plain(d.text, 200), selector: null, detail: `The whole home page has ${d.words} words, menu and footer included.` };
    },
  },
  {
    id: 'find.duplicate_titles',
    category: 'find',
    severity: 'medium',
    title: 'Several pages share the same title',
    why: 'Google uses the title to tell pages apart, and people use it to pick which result to click.',
    fix: 'Give each page its own title that names what is on it.',
    keywords: ['title', 'page', 'google', 'same', 'share'],
    run(site) {
      const groups = new Map();
      for (const p of allLive(site)) {
        const d = dom(p);
        const own = !d.canonical || pageKey(d.canonical.href) === pageKey(p.url);
        if (!d.title?.text || new URL(p.url).search || !own) continue; // ?page=2 and copies that name their original are fine
        const k = d.title.text.trim().toLowerCase();
        groups.set(k, [...(groups.get(k) ?? []), p]);
      }
      const g = [...groups.values()].sort((a, b) => b.length - a.length)[0];
      if (!g || g.length < 2) return null;
      return { url: g[1].url, snippet: dom(g[0]).title.snippet, selector: null, detail: `${g.length} pages have the title "${plain(dom(g[0]).title.text, 80)}" (${paths(g)}).`, items: g.map((p) => ({ url: p.url })) };
    },
  },
  {
    id: 'find.inner_no_description',
    category: 'find',
    severity: 'low',
    title: 'Inner pages have no meta description',
    why: 'Google often shows this text under the page name. Without it, it picks words from the page.',
    fix: 'Write one or two sentences for each main page.',
    keywords: ['description', 'google', 'text', 'page', 'sentence'],
    run(site) {
      const inner = allLive(site).slice(1).filter((p) => !new URL(p.url).search);
      const none = inner.filter((p) => !dom(p).description?.content.trim());
      if (none.length < 2 || none.length * 2 < inner.length) return null;
      return { url: none[0].url, snippet: 'No <meta name="description"> tag in the page.', selector: null, detail: `${none.length} of the ${inner.length} inner pages checked have no meta description (${paths(none)}).`, items: none.map((p) => ({ url: p.url })) };
    },
  },
  {
    id: 'find.invalid_schema',
    category: 'find',
    severity: 'medium',
    title: 'The business details for Google have a mistake in them',
    why: 'The hidden code that describes the business cannot be read, so Google ignores it.',
    fix: 'Fix the mistake in the JSON-LD code and test it with Google\'s Rich Results test.',
    keywords: ['schema', 'code', 'google', 'mistake', 'business details', 'read', 'hidden'],
    run(site) {
      for (const p of allLive(site)) {
        const b = dom(p).badSchema[0];
        if (b) return { url: p.url, snippet: b.snippet, selector: null, detail: `A block of schema code does not parse (${b.error}).` };
      }
      return null;
    },
  },
  {
    id: 'find.social_not_in_schema',
    needsAllPages: true,
    category: 'find',
    severity: 'low',
    title: 'Social pages are not tied to the business for Google',
    why: 'Naming your social pages in the hidden business details helps Google connect them to you.',
    fix: 'Add the social page addresses to the business details as sameAs.',
    keywords: ['social', 'facebook', 'instagram', 'google', 'profile', 'details'],
    run(site) {
      const has = allLive(site).some((p) => dom(p).schemaTypes.some((t) => LOCAL_BUSINESS_TYPES.has(String(t).split('/').pop()) || /^Organization$/.test(t)));
      if (!has || allLive(site).some((p) => dom(p).sameAs.length)) return null; // no business details at all is its own finding
      for (const p of allLive(site)) {
        const l = dom(p).links.find((x) => x.href && isProfile(x.href));
        if (l) return { url: p.url, link: l.href, snippet: l.snippet, selector: l.selector, detail: `The site links to ${new URL(l.href).hostname.replace(/^www\./, '')}, but the business details do not list any social page.` };
      }
      return null;
    },
  },
  {
    id: 'find.sitemap_wrong_host',
    category: 'find',
    severity: 'medium',
    title: 'The sitemap lists a different website',
    why: 'Google ignores a sitemap whose pages are on another address, often left over from an old domain or a test site.',
    fix: 'Rebuild the sitemap with the addresses the site uses today.',
    keywords: ['sitemap', 'address', 'google', 'different', 'pages', 'domain'],
    run(site) {
      const urls = site.sitemap?.urls ?? [];
      const key = siteKey(home(site).url);
      if (!urls.length || urls.some((u) => siteKey(u) === key)) return null;
      return { url: site.sitemap.url, link: urls[0], snippet: `<loc>${plain(urls[0], 200)}</loc>`, selector: null, detail: `Every address in the sitemap is on another website (${new URL(urls[0]).host}).` };
    },
  },
  {
    id: 'find.orphan_pages',
    category: 'find',
    severity: 'low',
    title: 'Some pages have no link leading to them',
    why: 'Visitors cannot reach these pages from the site, and Google treats them as less important.',
    fix: 'Link to each page from the menu or from a related page, or remove it.',
    keywords: ['link', 'page', 'reach', 'menu', 'google', 'visitors'],
    run(site) {
      if (!site.crawlComplete) return null; // a link may be on a page that was not read
      if (CHECK_BY_ID.get('broken.menu_links_home').run(site)) return null; // the dead menu is the cause
      const secure = (u) => pageKey(home(site).url.startsWith('https:') ? u.replace(/^http:/i, 'https:') : u);
      const gone = new Set((site.sitemapBad ?? []).map((b) => b.url)); // those are find.sitemap_bad_pages
      const key = siteKey(home(site).url);
      const lost = [...new Set((site.sitemap?.urls ?? []).filter((u) => siteKey(u) === key && !NOT_A_PAGE.test(new URL(u).pathname) && !gone.has(u) && !site.linked.has(secure(u))))];
      if (!lost.length) return null;
      return { url: site.sitemap.url, link: lost[0], snippet: `<loc>${plain(lost[0], 200)}</loc>`, selector: null, detail: `${lost.length === 1 ? 'One page is' : `${lost.length} pages are`} in the sitemap, but no link on the site leads there (${lost.slice(0, 5).map((u) => new URL(u).pathname).join(', ')}).`, items: lost.slice(0, 10).map((url) => ({ url })) };
    },
  },
  {
    id: 'find.messy_urls',
    category: 'find',
    severity: 'low',
    title: 'Some page addresses are long or full of codes',
    why: 'Addresses like this are hard to share, and Google may list the same page many times.',
    fix: 'Use short addresses made of plain words, without session codes.',
    keywords: ['address', 'url', 'code', 'long', 'short', 'google', 'share'],
    run(site) {
      const key = siteKey(home(site).url);
      for (const p of allLive(site)) {
        for (const l of dom(p).links) {
          if (!l.href || !/^https?:/i.test(l.href) || siteKey(l.href) !== key) continue;
          const u = new URL(l.href);
          const names = [...u.searchParams.keys()].filter((k) => !/^(utm_|gclid|fbclid)/i.test(k));
          const why = /;jsessionid=/i.test(u.pathname) || names.some((k) => /^(phpsessid|jsessionid|sessionid|session_id|sid|aspsessionid\w*)$/i.test(k)) ? 'has a session code in it' : names.length >= 4 ? `carries ${names.length} settings` : u.pathname.length > 120 ? `is ${u.pathname.length} characters long` : null;
          if (why) return { url: p.url, link: l.href, snippet: l.snippet, selector: l.selector, detail: `A link to ${plain(u.pathname, 60)} ${why}.` };
        }
      }
      return null;
    },
  },
  {
    id: 'find.vague_links',
    category: 'find',
    severity: 'low',
    title: 'Links say "click here" instead of where they go',
    why: 'Google and people who use a screen reader rely on the link text to know what is behind it.',
    fix: 'Name the page in the link, such as "See our roofing work".',
    keywords: ['link', 'click here', 'text', 'google', 'screen reader', 'read more'],
    run(site) {
      const d = dom(home(site));
      const vague = (d?.links ?? []).filter((l) => l.href && !l.label && /^(click here|here|read more|learn more|more|more info|link|this|details)\W*$/i.test(l.text));
      if (vague.length < 3) return null;
      return { url: home(site).url, snippet: vague[0].snippet, selector: vague[0].selector, detail: `${vague.length} links on the home page say only ${[...new Set(vague.map((l) => `"${l.text}"`))].slice(0, 3).join(' or ')}.` };
    },
  },

  {
    id: 'find.short_title',
    category: 'find',
    severity: 'medium',
    title: 'The page title says too little',
    why: 'The title is the headline people see in Google. A name on its own does not say what you do or where.',
    fix: 'Write a title with the business name, the main service and the town.',
    keywords: ['title', 'google', 'headline', 'name', 'short'],
    run(site) {
      const t = dom(home(site))?.title;
      if (!t?.text || CHECK_BY_ID.get('find.builder_title').run(site)) return null;
      const parts = t.text.split(/\s*[|\u2013\u2014:]\s*|\s+-\s+/).map((x) => x.trim().toLowerCase()).filter(Boolean);
      const opener = parts.length === 2 && parts.some((x) => /^(home|homepage|home page|welcome)$/.test(x));
      if (!opener && t.text.trim().length >= 15) return null;
      return { url: home(site).url, snippet: t.snippet, selector: null, detail: `The home page title is only "${plain(t.text, 80)}".` };
    },
  },
  {
    id: 'find.short_description',
    category: 'find',
    severity: 'low',
    title: 'The description for Google is very short',
    why: 'Google has room for one or two sentences under your name. A few words waste that space.',
    fix: 'Write one or two sentences that say what you do, where, and how to reach you.',
    keywords: ['description', 'google', 'short', 'text', 'sentence'],
    run(site) {
      const c = dom(home(site))?.description;
      const t = c?.content.trim();
      if (!t || t.length >= 50) return null;
      return { url: home(site).url, snippet: c.snippet, selector: null, detail: `The home page description is only "${plain(t, 80)}".` };
    },
  },
  {
    id: 'find.duplicate_tags',
    category: 'find',
    severity: 'medium',
    title: 'A page has two titles or two descriptions',
    why: 'Google has to guess which one is meant. Two plugins doing the same job is the usual cause.',
    fix: 'Keep one title and one description on each page, and turn off the plugin that adds the second.',
    keywords: ['title', 'description', 'two', 'double', 'twice', 'google', 'plugin', 'one'],
    run(site) {
      const bad = allLive(site).filter((p) => dom(p).titleCount > 1 || dom(p).descriptionCount > 1);
      if (!bad.length) return null;
      const d = dom(bad[0]);
      const what = d.titleCount > 1 ? `${d.titleCount} titles` : `${d.descriptionCount} meta descriptions`;
      return { url: bad[0].url, snippet: d.extraTag, selector: null, detail: `The page ${new URL(bad[0].url).pathname} has ${what}${bad.length > 1 ? `, and ${bad.length - 1} more ${bad.length === 2 ? 'page has' : 'pages have'} the same problem` : ''}.`, items: bad.map((p) => ({ url: p.url })) };
    },
  },
  {
    id: 'find.inner_no_h1',
    category: 'find',
    severity: 'low',
    title: 'Inner pages have no main heading',
    why: 'The main heading (H1) tells Google and visitors what each page is about.',
    fix: 'Give each page one main heading that names what is on it.',
    keywords: ['heading', 'h1', 'google', 'page', 'visitors'],
    run(site) {
      const none = allLive(site).slice(1).filter((p) => !dom(p).h1s.some((h) => h.text));
      if (none.length < 2) return null;
      return { url: none[0].url, snippet: dom(none[0]).h1s[0]?.snippet ?? 'No <h1> tag in the page.', selector: null, detail: `${none.length} inner pages have no main heading (${paths(none)}).`, items: none.map((p) => ({ url: p.url })) };
    },
  },
  {
    id: 'find.no_share_preview',
    category: 'find',
    severity: 'low',
    title: 'Shared links show no picture',
    why: 'When someone sends your site to a friend or posts it, the picture and title come from hidden share tags. Without them the link can look bare.',
    fix: 'Add share tags (Open Graph) with a title, a sentence and a photo.',
    keywords: ['share', 'picture', 'photo', 'link', 'preview', 'open graph', 'tags', 'post'],
    run(site) {
      const h = home(site);
      const s = dom(h)?.share;
      if (!s || (s.title && s.image)) return null;
      const missing = [!s.title && 'og:title', !s.image && 'og:image'].filter(Boolean);
      return { url: h.url, snippet: `Missing on the home page: ${missing.join(', ')}`, selector: null, detail: `The home page has no share ${missing.length === 2 ? 'title or picture' : s.title ? 'picture' : 'title'}.` };
    },
  },
  {
    id: 'find.sitemap_bad_pages',
    category: 'find',
    severity: 'medium',
    title: 'The sitemap lists pages that should not be there',
    why: 'The sitemap is the list you hand to Google. Pages that are gone or hidden make it less useful.',
    fix: 'Take these pages out of the sitemap, or bring them back.',
    keywords: ['sitemap', 'page', 'google', 'gone', 'hidden', 'list'],
    run(site) {
      const listed = new Set((site.sitemap?.urls ?? []).map(pageKey));
      const inMenu = (p) => dom(home(site))?.navLinks.some((l) => l.href && pageKey(l.href) === pageKey(p.url)); // that is find.inner_noindex
      const gone = [...(site.sitemapBad ?? []), ...(site.brokenLinks ?? []).filter((b) => listed.has(pageKey(b.url)))].map((b) => ({ url: b.url, status: b.status }));
      const hidden = isNoindex(home(site)) ? [] : allLive(site).slice(1).filter((p) => listed.has(pageKey(p.url)) && isNoindex(p) && !inMenu(p)).map((p) => ({ url: p.url, status: p.fetch.status ?? 200 }));
      const all = [...gone, ...hidden];
      if (!all.length) return null;
      const say = [gone.length && `${gone.length} that ${gone.length === 1 ? 'does' : 'do'} not exist`, hidden.length && `${hidden.length} marked noindex`].filter(Boolean).join(' and ');
      return { url: site.sitemap.url, link: all[0].url, snippet: `<loc>${plain(all[0].url, 200)}</loc>`, selector: null, detail: `Of the pages we read from the sitemap, it lists ${say} (${all.slice(0, 5).map((b) => new URL(b.url).pathname).join(', ')}).`, items: all.slice(0, 10) };
    },
  },
  {
    id: 'find.moved_links',
    category: 'find',
    severity: 'low',
    title: 'Links on the site point to old page addresses',
    why: 'Each one sends visitors and Google through a detour before the right page opens.',
    fix: 'Change each link to the address where the page is now.',
    keywords: ['link', 'address', 'old', 'forward', 'detour', 'page', 'redirect'],
    run(site) {
      // A temporary forward (302) is often on purpose, such as a members page that asks for a login.
      const list = (site.moved ?? []).filter((m) => [301, 308].includes(m.redirects[0]?.status) && pageKey(m.url) !== pageKey(m.finalUrl));
      if (!list.length) return null;
      const f = list[0];
      return { url: f.from, link: f.url, snippet: f.snippet, selector: f.selector, detail: `${list.length === 1 ? 'One link is' : `${list.length} links are`} forwarded to another page (${list.slice(0, 3).map((m) => `${new URL(m.url).pathname} to ${new URL(m.finalUrl).pathname}`).join(', ')}).`, items: list.slice(0, 10).map((m) => ({ url: m.url })) };
    },
  },

  // ---------- can customers reach you ----------
  {
    id: 'reach.phone_not_tappable',
    needsAllPages: true,
    category: 'reach',
    severity: 'high',
    title: 'The phone number cannot be tapped',
    why: 'On a phone, people expect to tap the number to call. If they have to copy it, many give up.',
    fix: 'Turn every phone number on the site into a tap to call link.',
    keywords: ['phone', 'call', 'tap', 'number'],
    run(site) {
      if (allLive(site).some((p) => dom(p).telLinks.length)) return null;
      for (const p of allLive(site)) {
        const el = dom(p).phoneEls[0];
        if (el) return { url: p.url, snippet: el.snippet, selector: el.selector, detail: `The number ${el.text} is plain text, not a tap to call link.` };
      }
      return null;
    },
  },
  {
    id: 'reach.phone_link_mismatch',
    category: 'reach',
    severity: 'high',
    title: 'A call link dials a different number',
    why: 'People who tap to call reach a number that is not the one you show, and you never know they tried.',
    fix: 'Make the number behind each call link the same as the number on the page.',
    keywords: ['phone', 'call', 'number', 'dial', 'tap', 'link', 'wrong'],
    run(site) {
      const pages = allLive(site);
      const say = (p, l, detail) => ({ url: p.url, link: l.raw, snippet: l.snippet, selector: l.selector, detail });
      for (const p of pages) {
        for (const l of dom(p).telLinks) {
          if (l.seen === false) continue; // never shown, on a phone or a computer
          const dials = phoneDigits(l.raw);
          const shows = (l.text.match(PHONE_SHOWN) ?? []).map(phoneDigits).filter(Boolean);
          if (dials && shows.length && !shows.includes(dials)) return say(p, l, `The link shows ${nice(shows[0])} but dials ${nice(dials)}.`);
        }
      }
      // A button without a number, such as "Call us now", that dials one the site never shows.
      const spots = pages.flatMap((p) => dom(p).phoneSpots ?? []);
      const known = new Set([...spots.map((s) => phoneDigits(s.text)), ...pages.flatMap((p) => dom(p).phonesInText.map(phoneDigits))].filter(Boolean));
      const shown = spots.filter((s) => !/\bfax\b/i.test(s.around)).map((s) => phoneDigits(s.text)).filter(Boolean);
      if (!shown.length) return null;
      for (const p of pages) {
        for (const l of dom(p).telLinks) {
          const dials = phoneDigits(l.raw);
          if (l.seen === false || !dials || known.has(dials) || inLetters(l.text) === dials || PHONE_LABEL.test(l.text)) continue;
          return say(p, l, `"${plain(l.text || l.label || 'The call button', 40)}" dials ${nice(dials)}, but the site shows ${nice(shown[0])}.`);
        }
      }
      return null;
    },
  },
  {
    id: 'reach.email_link_mismatch',
    category: 'reach',
    severity: 'high',
    title: 'An email link writes to a different address',
    why: 'Customers who click the address write to one you may not read, and their message is lost.',
    fix: 'Make the address behind each email link the same as the address on the page.',
    keywords: ['email', 'address', 'link', 'wrong', 'message', 'write'],
    run(site) {
      for (const p of allLive(site)) {
        for (const l of dom(p).mailtoLinks) {
          if (l.seen === false) continue;
          let to = l.raw.replace(/^mailto:/i, '').split('?')[0];
          try {
            to = decodeURIComponent(to);
          } catch {}
          const goes = to.toLowerCase().split(/[,;]/).map((s) => s.trim()).filter(Boolean);
          // Words that touch the address in the text ("info@a.comCall us") are not a different address.
          const shows = (l.text.match(EMAIL_SHOWN) ?? []).map((s) => s.toLowerCase());
          if (!goes.length || !shows.length || goes.some(isPlaceholderEmail)) continue; // that is reach.placeholder_email
          if (shows.some((s) => goes.some((g) => s.includes(g) || g.startsWith(s)))) continue;
          return { url: p.url, link: l.raw, snippet: l.snippet, selector: l.selector, detail: `The link shows ${shows[0]} but writes to ${goes[0]}.` };
        }
      }
      return null;
    },
  },
  {
    id: 'reach.two_phones',
    category: 'reach',
    severity: 'low',
    title: 'Two phone numbers and no word on which to call',
    why: 'Customers do not know which number is right, and one of them may be out of date.',
    fix: 'Show one main number everywhere, or say what each number is for.',
    keywords: ['phone', 'number', 'two', 'different', 'call', 'which'],
    run(site) {
      const pages = allLive(site);
      if (new Set(pages.flatMap((p) => dom(p).streets ?? [])).size > 1) return null; // more than one place, each with its number
      const bare = new Map();
      const explained = new Set();
      const ownWords = `${dom(home(site))?.title?.text ?? ''} ${dom(home(site))?.share?.title ?? ''}`;
      const elsewhere = (around) => {
        const m = around.match(OTHER_PLACE);
        return !!m && !new RegExp(`\\b${m[1].replace(/[^\w ]/g, '.')}\\b`, 'i').test(ownWords);
      };
      for (const p of pages) {
        for (const s of dom(p).phoneSpots ?? []) {
          const d = phoneDigits(s.text);
          if (!d || isPlaceholderPhone(d)) continue; // that is reach.placeholder_phone
          const together = new Set((s.around.match(PHONE_SHOWN) ?? []).map(phoneDigits)).size > 1; // offered side by side on purpose
          if (together || PHONE_LABEL.test(s.around) || elsewhere(s.around) || /^8(00|33|44|55|66|77|88)/.test(d)) explained.add(d);
          else if (!bare.has(d)) bare.set(d, { p, s });
        }
      }
      for (const d of explained) bare.delete(d);
      if (bare.size < 2 || bare.size > 3) return null; // a longer list is a directory
      const [a, b] = [...bare.keys()];
      const { p, s } = bare.get(b);
      return { url: p.url, snippet: s.snippet, selector: s.selector, detail: `The site shows ${nice(a)} and ${nice(b)} without saying what each is for.` };
    },
  },
  {
    id: 'reach.placeholder_phone',
    category: 'reach',
    severity: 'high',
    title: 'A phone number is a template placeholder',
    why: 'Customers who call it reach no one, and some will not look for another number.',
    fix: 'Replace the placeholder with the real business phone number.',
    keywords: ['phone', 'number', 'placeholder', 'template', 'call', 'fake'],
    run(site) {
      for (const p of allLive(site)) {
        for (const s of dom(p).phoneSpots ?? []) if (isPlaceholderPhone(phoneDigits(s.text))) return { url: p.url, snippet: s.snippet, selector: s.selector, detail: `The page shows ${s.text}, a number from a template.` };
        for (const l of dom(p).telLinks) if (l.seen !== false && isPlaceholderPhone(phoneDigits(l.raw))) return { url: p.url, link: l.raw, snippet: l.snippet, selector: l.selector, detail: `A call link dials ${plain(l.raw.replace(/^tel:/i, ''), 30)}, a number from a template.` };
      }
      return null;
    },
  },
  {
    id: 'reach.no_phone',
    needsAllPages: true,
    category: 'reach',
    severity: 'medium',
    title: 'No phone number on the site',
    why: 'Many local customers still want to call before they buy.',
    fix: 'Put a tap to call phone number in the header and on the contact page.',
    keywords: ['phone', 'call', 'number'],
    run(site) {
      if (allLive(site).some((p) => dom(p).telLinks.length || dom(p).phonesInText.length)) return null;
      return { url: home(site).url, snippet: 'No phone number in the pages checked.', selector: null, detail: 'None of the pages checked shows a phone number.' };
    },
  },
  {
    id: 'reach.placeholder_email',
    category: 'reach',
    severity: 'high',
    title: 'The email address is a template placeholder',
    why: 'Messages sent to it never reach you, and customers think you ignored them.',
    fix: 'Replace the placeholder with the real business email address.',
    keywords: ['email', 'placeholder', 'template', 'message', 'address'],
    run(site) {
      for (const p of allLive(site)) {
        for (const a of dom(p).mailtoLinks) {
          if (a.seen === false) continue; // left in a box that never shows
          const addr = decodeURIComponent(a.raw.replace(/^mailto:/i, '').split('?')[0]);
          if (isPlaceholderEmail(addr)) return { url: p.url, link: a.raw, snippet: a.snippet, selector: a.selector, detail: `The email link points to ${addr}, a template placeholder.` };
        }
        for (const e of dom(p).emailsInText) if (isPlaceholderEmail(e)) return { url: p.url, snippet: e, selector: null, detail: `The page shows ${e}, a template placeholder.` };
      }
      return null;
    },
  },
  {
    id: 'reach.no_email',
    needsAllPages: true,
    category: 'reach',
    severity: 'low',
    title: 'No email address on the site',
    why: 'Some customers prefer to write, and an address they can see builds trust.',
    fix: 'Show the business email address on the contact page as a link.',
    keywords: ['email', 'address', 'write', 'message'],
    run(site) {
      if (allLive(site).some((p) => dom(p).mailtoLinks.length || dom(p).emailsInText.length)) return null;
      return { url: home(site).url, snippet: 'No email address in the pages checked.', selector: null, detail: 'None of the pages checked shows an email address.' };
    },
  },
  {
    id: 'reach.no_contact_form',
    needsAllPages: true,
    category: 'reach',
    severity: 'medium',
    title: 'No contact form',
    why: 'People who visit after hours need a simple way to ask for a quote.',
    fix: 'Add a short contact form (name, phone or email, message) that sends to the business inbox.',
    keywords: ['form', 'contact', 'message', 'quote', 'after hours'],
    run(site) {
      if (allLive(site).some((p) => (p.dom ?? p.raw).forms.some(isContactForm))) return null;
      const contact = allLive(site).find((p) => /contact|quote|estimate/i.test(new URL(p.url).pathname)) ?? home(site);
      const shell = (contact.dom ?? contact.raw).formShells[0];
      return { url: contact.url, snippet: shell?.snippet ?? 'No contact form in the pages checked.', selector: shell?.selector ?? null, detail: shell ? 'There is an empty box where a contact form should be.' : 'None of the pages checked has a contact form.' };
    },
  },
  {
    id: 'reach.form_needs_js',
    category: 'reach',
    severity: 'medium',
    title: 'The contact form is empty until a script loads',
    why: 'On a slow phone or with a blocked script, visitors see an empty box and no way to write to you.',
    fix: 'Use a form that is in the page itself, or add a phone number and email link next to it that always show.',
    keywords: ['form', 'script', 'javascript', 'empty', 'load', 'contact'],
    run(site) {
      for (const p of allLive(site)) {
        if (!p.dom || !p.raw) continue;
        const real = p.dom.forms.find(isContactForm);
        if (!real) continue;
        const inRaw = p.raw.forms.some(isContactForm);
        if (!inRaw) {
          const shell = p.raw.formShells[0] ?? p.raw.forms[0];
          return { url: p.url, snippet: shell?.snippet ?? 'No form in the page without JavaScript.', selector: real.selector, detail: 'Without JavaScript the contact form renders empty.' };
        }
      }
      return null;
    },
  },
  {
    id: 'reach.no_booking_link',
    needsAllPages: true,
    category: 'reach',
    severity: 'low',
    title: 'No way to book online',
    why: 'A booking link lets customers pick a time without a phone call.',
    fix: 'Add a "Book now" button that opens an online calendar.',
    keywords: ['book', 'booking', 'schedule', 'appointment', 'online', 'calendar'],
    run(site) {
      for (const p of allLive(site)) {
        for (const a of dom(p).links) {
          if (!a.href) continue;
          let host = '';
          try {
            host = new URL(a.href).hostname;
          } catch {}
          if (BOOKING_HOSTS.test(host) || BOOKING_TEXT.test(a.text)) return null;
        }
      }
      return { url: home(site).url, snippet: 'No booking or scheduling link in the pages checked.', selector: null, detail: 'None of the pages checked links to online booking.' };
    },
  },

  {
    id: 'reach.no_cta',
    category: 'reach',
    severity: 'high',
    title: 'The home page never says what to do next',
    why: 'Visitors who are ready to call or book see no button for it, and many leave.',
    fix: 'Put one clear button near the top, such as "Get a quote" or "Call us".',
    keywords: ['button', 'call', 'book', 'quote', 'next', 'action', 'contact'],
    run(site) {
      const h = home(site);
      const d = dom(h);
      if (!d || d.telLinks.length || d.mailtoLinks.length || d.phonesInText.length || d.forms.some(isContactForm) || d.formShells.length) return null;
      const says = (t) => ACTION.test(t);
      if (d.buttons.some(says) || d.links.some((l) => says(l.text) && !(l.inNav && /^contact( us)?$/i.test(l.text)))) return null;
      return { url: h.url, snippet: 'No button, form, phone number or link that asks the visitor to act.', selector: null, detail: 'The home page has no button, form or phone number to act on.' };
    },
  },
  {
    id: 'reach.long_form',
    category: 'reach',
    severity: 'low',
    title: 'The contact form asks for a lot',
    why: 'Each extra box makes more people give up before they send it.',
    fix: 'Ask only for a name, a way to reply and a message. Get the rest on the phone.',
    keywords: ['form', 'box', 'field', 'ask', 'contact', 'question'],
    run(site) {
      for (const p of allLive(site)) {
        const f = dom(p).forms.find((x) => isContactForm(x) && x.fields >= 10);
        if (f) return { url: p.url, snippet: f.snippet, selector: f.selector, detail: `The form has ${f.fields} boxes to fill in.` };
      }
      return null;
    },
  },

  // ---------- works on phones ----------
  {
    id: 'phones.no_viewport',
    category: 'phones',
    severity: 'high',
    title: 'The site is not set up for phones',
    why: 'Without the viewport tag, phones show a tiny copy of the desktop page.',
    fix: 'Add the viewport tag and check each page on a phone.',
    keywords: ['phone', 'mobile', 'viewport', 'small', 'zoom', 'screen'],
    run(site) {
      const d = dom(home(site));
      const v = d?.viewport;
      if (v && (/width\s*=\s*device-width/i.test(v.content) || (!/\bwidth\s*=/i.test(v.content) && /initial-scale\s*=\s*1(\.0*)?\s*([,;]|$)/i.test(v.content)))) return null; // a starting zoom of 1 alone also fits the screen
      // A builder that draws its own phone pages often fixes the width at a phone's (Wix uses 320).
      // That fits when the page is no wider than the width asked for, so the phone need not zoom out.
      const fixed = Number(String(v?.content ?? '').match(/\bwidth\s*=\s*(\d+)/i)?.[1]);
      const l = d?.layout;
      if (fixed && fixed <= 480 && l && l.innerWidth <= fixed + 5 && l.scrollWidth <= l.innerWidth + 5) return null;
      return { url: home(site).url, snippet: v?.snippet ?? 'No <meta name="viewport"> tag in the page.', selector: null, detail: v ? `The viewport tag does not follow the phone's width (${plain(v.content, 80)}).` : 'The page has no viewport tag.' };
    },
  },

  {
    id: 'phones.sideways_scroll',
    category: 'phones',
    severity: 'medium',
    title: 'The page scrolls sideways on a phone',
    why: 'Part of the page is cut off, so visitors have to drag it left and right to read.',
    fix: 'Make the wide part (often a table or a photo) shrink to the width of the screen.',
    keywords: ['sideways', 'scroll', 'wide', 'phone', 'screen', 'cut off', 'width'],
    run(site) {
      const l = dom(home(site))?.layout;
      if (!l || l.scrollWidth <= l.innerWidth + 5) return null;
      return { url: home(site).url, snippet: l.wideEl?.snippet ?? null, selector: null, detail: `The page is ${l.scrollWidth} pixels wide on a screen that is ${l.innerWidth} pixels wide.` };
    },
  },
  {
    id: 'phones.small_text',
    category: 'phones',
    severity: 'medium',
    title: 'The text is too small to read on a phone',
    why: 'Visitors have to pinch and zoom to read, and many leave.',
    fix: 'Set body text to at least 16 pixels and keep small print above 12.',
    keywords: ['text', 'small', 'read', 'phone', 'zoom', 'tiny'],
    run(site) {
      const l = dom(home(site))?.layout;
      if (!l || l.textChars < 100 || l.smallShare <= 0.4) return null;
      return { url: home(site).url, snippet: l.smallSample?.snippet ?? null, selector: l.smallSample?.selector ?? null, detail: `${Math.round(l.smallShare * 100)}% of the text shows smaller than 12 pixels on a phone.` };
    },
  },
  {
    id: 'phones.small_tap_targets',
    category: 'phones',
    severity: 'low',
    title: 'Buttons or links are too small to tap',
    why: 'People tap the wrong thing or miss, which is frustrating on a small screen.',
    fix: 'Give links and buttons more height and more space between them.',
    keywords: ['tap', 'button', 'link', 'small', 'finger', 'phone'],
    run: (site) => fromAxe(site, ['target-size'], (n) => `${n} ${n === 1 ? 'link or button is' : 'links or buttons are'} too small or too close together to tap reliably.`),
  },

  // ---------- speed (Lighthouse, home page, mobile) ----------
  {
    id: 'speed.slow_lcp',
    category: 'speed',
    severity: 'high',
    title: 'The page is slow to show up on a phone',
    why: 'Many people leave before a slow page finishes loading.',
    fix: 'Shrink the largest image or block at the top of the page and load it first.',
    keywords: ['slow', 'load', 'speed', 'seconds', 'wait', 'fast'],
    run(site) {
      const l = site.measured?.lighthouse;
      if (!l || l.lcpMs <= 4000) return null;
      return { url: home(site).url, snippet: l.lcpSnippet, selector: null, detail: `The main part of the page takes about ${Math.round(l.lcpMs / 1000)} seconds to show on a slow phone connection.` };
    },
  },
  {
    id: 'speed.heavy_page',
    category: 'speed',
    severity: 'medium',
    title: 'The page is very heavy',
    why: 'A heavy page loads slowly and uses up visitors\' mobile data.',
    fix: 'Resize and compress the photos, and remove scripts nobody needs.',
    keywords: ['heavy', 'large', 'size', 'photo', 'image', 'megabytes', 'mb', 'data', 'slow', 'load'],
    run(site) {
      const l = site.measured?.lighthouse;
      if (!l || l.bytes <= 3_000_000) return null;
      return { url: home(site).url, link: l.biggest?.url ?? null, snippet: l.biggest ? `Largest file: ${plain(l.biggest.url, 150)} (${(l.biggest.bytes / 1e6).toFixed(1)} MB)` : null, selector: null, detail: `The home page downloads ${(l.bytes / 1e6).toFixed(1)} MB.` };
    },
  },
  {
    id: 'speed.layout_shift',
    category: 'speed',
    severity: 'medium',
    title: 'The page jumps while it loads',
    why: 'Text and buttons move as people reach for them, so they tap the wrong thing.',
    fix: 'Reserve space for photos, banners and embeds before they load.',
    keywords: ['jump', 'move', 'shift', 'load', 'layout'],
    run(site) {
      const l = site.measured?.lighthouse;
      if (!l || l.cls <= 0.25) return null;
      return { url: home(site).url, snippet: `Cumulative layout shift ${l.cls.toFixed(2)} (good is 0.1 or less)`, selector: null, detail: 'Parts of the page move a lot while it loads.' };
    },
  },

  {
    id: 'speed.slow_server',
    category: 'speed',
    severity: 'medium',
    title: 'The server is slow to answer',
    why: 'Every page starts late, before a single photo has loaded.',
    fix: 'Turn on caching or move to a faster host.',
    keywords: ['server', 'slow', 'answer', 'host', 'wait', 'late', 'load', 'seconds'],
    run(site) {
      const ms = site.pages.map((p) => p.fetch.ms).filter(Number.isFinite).sort((a, b) => a - b);
      const mid = ms[Math.floor((ms.length - 1) / 2)];
      if (!ms.length || mid < 2000) return null;
      return { url: home(site).url, snippet: `Middle answer time over ${ms.length} ${ms.length === 1 ? 'page' : 'pages'}: ${(mid / 1000).toFixed(1)} s`, selector: null, detail: `Pages take about ${Math.round(mid / 1000)} seconds to arrive, before photos and scripts.` };
    },
  },
  {
    id: 'speed.oversized_images',
    category: 'speed',
    severity: 'medium',
    title: 'Photos are far bigger than they need to be',
    why: 'Big photo files are the most common reason a small business site feels slow.',
    fix: 'Resize the photos to the size they show at and save them as WebP.',
    keywords: ['photo', 'image', 'picture', 'big', 'file', 'resize', 'size', 'heavy'],
    run(site) {
      const list = site.measured?.lighthouse?.bigImages ?? [];
      if (!list.length) return null;
      return { url: home(site).url, link: list[0].url, snippet: `${plain(list[0].url, 150)} (${(list[0].bytes / 1e6).toFixed(1)} MB)`, selector: null, detail: `${list.length === 1 ? 'One image on the home page is' : `${list.length} images on the home page are`} larger than half a megabyte.`, items: list.slice(0, 10).map((i) => ({ url: i.url })) };
    },
  },
  {
    id: 'speed.heavy_scripts',
    category: 'speed',
    severity: 'medium',
    title: 'The page loads a lot of script code',
    why: 'A phone has to download and run all of it before the page reacts to a tap.',
    fix: 'Remove plugins and widgets nobody uses, and load the rest after the page shows.',
    keywords: ['script', 'code', 'plugin', 'widget', 'javascript', 'heavy', 'load'],
    run(site) {
      const b = site.measured?.lighthouse?.scriptBytes ?? 0;
      if (b <= 1_000_000) return null;
      return { url: home(site).url, snippet: `Script files on the home page: ${(b / 1e6).toFixed(1)} MB`, selector: null, detail: `The home page downloads ${(b / 1e6).toFixed(1)} MB of scripts.` };
    },
  },

  // ---------- accessibility (axe-core on the home page, the rest on every page) ----------
  {
    id: 'a11y.missing_alt',
    category: 'a11y',
    severity: 'medium',
    title: 'Photos have no description',
    why: 'People who use a screen reader, and Google, cannot tell what the photos show.',
    fix: 'Add a short description (alt text) to every photo that carries meaning.',
    keywords: ['photo', 'image', 'picture', 'alt', 'description', 'screen reader'],
    run: (site) => fromAxe(site, ['image-alt', 'input-image-alt'], (n) => `${n} ${n === 1 ? 'image has' : 'images have'} no alt text.`),
  },
  {
    id: 'a11y.low_contrast',
    category: 'a11y',
    severity: 'medium',
    title: 'Some text is too pale to read',
    why: 'Pale text is hard to read outdoors, on older screens and for many older customers.',
    fix: 'Use darker text or a lighter background until the contrast is at least 4.5 to 1.',
    keywords: ['contrast', 'pale', 'light', 'read', 'text', 'color', 'colour', 'dark'],
    run: (site) => fromAxe(site, ['color-contrast'], (n) => `${n} ${n === 1 ? 'piece of text has' : 'pieces of text have'} too little contrast with the background.`),
  },
  {
    id: 'a11y.missing_labels',
    category: 'a11y',
    severity: 'medium',
    title: 'Form fields have no labels',
    why: 'People who use a screen reader cannot tell what to type in each box.',
    fix: 'Give every form field a visible label.',
    keywords: ['label', 'form', 'field', 'box', 'screen reader'],
    run: (site) => fromAxe(site, ['label', 'select-name'], (n) => `${n} form ${n === 1 ? 'field has' : 'fields have'} no label.`),
  },
  {
    id: 'a11y.other_issues',
    category: 'a11y',
    severity: 'low',
    title: 'Other accessibility problems',
    why: 'These get in the way of people who use a screen reader or a keyboard.',
    fix: 'Work through the listed items one by one.',
    keywords: ['accessibility', 'accessible', 'screen reader', 'keyboard', 'language'],
    run(site) {
      const v = (site.measured?.axe?.violations ?? []).filter((x) => !AXE_COVERED.has(x.rule));
      if (!v.length) return null;
      return { url: home(site).url, snippet: v[0].snippet, selector: v[0].selector, detail: `axe-core also reports: ${v.slice(0, 5).map((x) => x.help).join('; ')}.`, items: v.slice(0, 10).map((x) => ({ rule: x.rule, help: x.help, count: x.count })) };
    },
  },

  {
    id: 'a11y.autoplay_video',
    category: 'a11y',
    severity: 'low',
    title: 'A video starts by itself with no way to stop it',
    why: 'Motion that cannot be paused distracts people and makes some feel ill.',
    fix: 'Show the player controls, or let the visitor press play.',
    keywords: ['video', 'play', 'motion', 'stop', 'pause'],
    run(site) {
      for (const p of allLive(site)) {
        const v = dom(p).videos.find((x) => x.autoplay && !x.controls);
        if (v) return { url: p.url, snippet: v.snippet, selector: v.selector, detail: 'A video plays on its own and shows no player controls.' };
      }
      return null;
    },
  },
  {
    id: 'a11y.video_no_captions',
    category: 'a11y',
    severity: 'low',
    title: 'A video has no caption track',
    why: 'People who are deaf, or who watch with the sound off, miss what is said.',
    fix: 'Add a caption file to the video.',
    keywords: ['video', 'caption', 'sound', 'deaf', 'subtitle'],
    run(site) {
      for (const p of allLive(site)) {
        const v = dom(p).videos.find((x) => x.controls && !x.muted && !x.captions);
        if (v) return { url: p.url, snippet: v.snippet, selector: v.selector, detail: 'A video with sound has no caption track.' };
      }
      return null;
    },
  },
  {
    id: 'a11y.mouse_only',
    category: 'a11y',
    severity: 'medium',
    title: 'Some buttons only work with a mouse',
    why: 'People who use a keyboard or a screen reader cannot press them.',
    fix: 'Make them real buttons or links.',
    keywords: ['button', 'mouse', 'keyboard', 'click', 'press'],
    run(site) {
      for (const p of allLive(site)) {
        const m = dom(p).mouseOnly;
        if (m.length) return { url: p.url, snippet: m[0].snippet, selector: m[0].selector, detail: `${m.length} ${m.length === 1 ? 'thing reacts' : 'things react'} to a click but cannot be reached with a keyboard.` };
      }
      return null;
    },
  },

  // ---------- broken things ----------
  {
    id: 'broken.ssl_error',
    category: 'broken',
    severity: 'high',
    title: 'Browsers warn that the site is not secure',
    why: 'A full page security warning scares most people away before they see anything.',
    fix: 'Install a valid certificate for this address and set it to renew by itself.',
    keywords: ['secure', 'security', 'certificate', 'warning', 'ssl', 'https'],
    run(site) {
      const t = site.home.fetch.firstTls ?? site.home.fetch.tls;
      if (!t || t.authorized) return null;
      return { url: site.home.url, snippet: `Certificate error: ${t.error}`, selector: null, detail: sslText(t.error) };
    },
  },
  {
    id: 'broken.ssl_expiring',
    category: 'broken',
    severity: 'medium',
    title: 'The security certificate is about to run out',
    why: 'When it runs out, browsers put a full page warning in front of your site.',
    fix: 'Renew the certificate now and turn on automatic renewal.',
    keywords: ['certificate', 'warning', 'expire', 'renew', 'security', 'secure', 'ssl', 'run out'],
    run(site) {
      const t = site.home.fetch.firstTls ?? site.home.fetch.tls;
      if (!t || !t.authorized || t.daysLeft === null || t.daysLeft > 21) return null;
      return { url: site.home.url, snippet: `Certificate valid until ${t.validTo?.slice(0, 10)} (${t.daysLeft} days left)`, selector: null, detail: `The certificate runs out in ${t.daysLeft} days, on ${t.validTo?.slice(0, 10)}.` };
    },
  },
  {
    id: 'broken.no_https',
    category: 'broken',
    severity: 'high',
    title: 'The site has no secure (https) version',
    why: 'Browsers show "Not secure" next to your address, and people hesitate to send their details.',
    fix: 'Install a free certificate and send every visitor to the https address.',
    keywords: ['secure', 'https', 'not secure', 'certificate', 'browser'],
    run(site) {
      const f = site.home.fetch;
      if (!f.finalUrl?.startsWith('http:')) return null;
      return { url: f.finalUrl, snippet: `The address stays on http: ${plain(f.finalUrl, 150)}`, selector: null, detail: 'The site opens over plain http, so browsers mark it "Not secure".' };
    },
  },
  {
    id: 'broken.broken_links',
    category: 'broken',
    severity: 'medium',
    title: 'Links on the site lead to error pages',
    why: 'A customer who hits an error page often assumes the business is not looking after its site.',
    fix: 'Fix or remove each broken link.',
    keywords: ['link', 'broken', 'error', 'page', 'missing'],
    run(site) {
      const list = site.brokenLinks ?? [];
      if (!list.length) return null;
      const f = list[0];
      return {
        url: f.from,
        link: f.url,
        snippet: f.snippet,
        selector: f.selector,
        detail: `${list.length === 1 ? 'One link leads' : `${list.length} links lead`} to an error page: ${list.slice(0, 5).map((b) => `${new URL(b.url).pathname} (${b.status ? `HTTP ${b.status}` : 'no answer'})`).join(', ')}.`,
        items: list.slice(0, 10).map((b) => ({ url: b.url, status: b.status ?? null, from: b.from, text: b.text })),
      };
    },
  },
  {
    id: 'broken.menu_links_home',
    category: 'broken',
    severity: 'high',
    title: 'The menu does not go anywhere',
    why: 'Every menu item reloads the home page, so visitors cannot reach your services or contact page.',
    fix: 'Point each menu item at its own page, or remove the items that have no page.',
    keywords: ['menu', 'navigation', 'link', 'page', 'home'],
    run(site) {
      const h = home(site);
      const d = dom(h);
      if (!d) return null;
      const homeKey = pageKey(h.fetch.finalUrl);
      const nav = d.navLinks.filter((l) => l.text && !/^(tel|mailto|sms):/i.test(l.raw));
      // The business name, even said twice over (a builder's logo text), is a way home, not a menu item.
      const names = [d.title?.text, d.share?.title].flatMap((t) => String(t ?? '').split(/\s*[|\u2013\u2014:-]\s*/)).map((n) => n.toLowerCase().replace(/\W+/g, '')).filter((n) => n.length > 2);
      const own = (t) => {
        const k = t.toLowerCase().replace(/\W+/g, '');
        return names.some((n) => k.length % n.length === 0 && k === n.repeat(k.length / n.length));
      };
      const inner = nav.filter((l) => !/^(home|homepage|home page|start|logo)?$/i.test(l.text) && !/\blogo\b/i.test(l.text) && !own(l.text));
      if (inner.length < 3) return null;
      const dead = inner.filter((l) => !l.scrolls && !l.works).filter((l) => /^(#!?|javascript:.*)?$/i.test(l.raw.trim()) || (l.href && pageKey(l.href) === homeKey && !hasTarget(d, l)));
      if (dead.length !== inner.length) return null;
      return { url: h.url, link: dead[0].raw, snippet: dead[0].snippet, selector: dead[0].selector, detail: `All ${inner.length} menu items lead back to the home page (${inner.slice(0, 5).map((l) => l.text).join(', ')}).` };
    },
  },
  {
    id: 'broken.dead_button',
    category: 'broken',
    severity: 'high',
    title: 'A button or menu item goes nowhere',
    why: 'A visitor who taps it and sees nothing happen thinks the site is broken and leaves.',
    fix: 'Point it at the right page, or remove it.',
    keywords: ['button', 'menu', 'link', 'nowhere', 'home', 'book', 'gallery', 'dead'],
    run(site) {
      const menuDead = CHECK_BY_ID.get('broken.menu_links_home').run(site); // then the menu is reported as a whole
      const dead = deadLinks(site).filter(({ l }) => !(menuDead && l.inNav));
      if (!dead.length) return null;
      const one = [...new Map(dead.map((d) => [d.l.text.trim().toLowerCase(), d]).reverse()).values()].reverse(); // the first page each is on
      const { p, l } = one[0];
      return { url: p.url, link: l.raw, snippet: l.snippet, selector: l.selector, detail: `${one.slice(0, 5).map((d) => `"${plain(d.l.text, 40)}" ${d.says}`).join(', ')}.`, items: one.slice(0, 10).map((d) => ({ url: d.l.href ?? d.l.raw, from: d.p.url, text: d.l.text })) };
    },
  },
  {
    id: 'broken.map_error',
    category: 'broken',
    severity: 'medium',
    title: 'The map shows an error',
    why: 'Customers who look for directions see an error message where the map should be.',
    fix: 'Put in a new map from the Share button in Google Maps, or renew the map key.',
    keywords: ['map', 'google maps', 'error', 'directions', 'find', 'location'],
    run(site) {
      for (const p of allLive(site)) {
        const e = p.dom?.mapError;
        if (e) return { url: p.url, snippet: e.snippet, selector: e.selector, detail: `Where the map should be, the page ${new URL(p.url).pathname} says "${plain(e.text, 110)}"` };
      }
      return null;
    },
  },
  {
    id: 'broken.placeholder_text',
    category: 'broken',
    severity: 'high',
    title: 'Template text was left on the site',
    why: 'Filler text tells customers the site was never finished.',
    fix: 'Replace it with your own words, or remove that part of the page.',
    keywords: ['text', 'template', 'filler', 'placeholder', 'finished', 'words', 'lorem'],
    run(site) {
      for (const p of allLive(site)) {
        const f = dom(p).filler;
        if (f) return { url: p.url, snippet: f.snippet, selector: f.selector, detail: `The page ${new URL(p.url).pathname} still says "${plain(f.text, 60)}".` };
      }
      return null;
    },
  },
  {
    id: 'broken.broken_images',
    category: 'broken',
    severity: 'medium',
    title: 'Photos are missing',
    why: 'Visitors see an empty box where a photo should be.',
    fix: 'Upload the missing photos again or remove them from the page.',
    keywords: ['photo', 'image', 'picture', 'missing', 'empty', 'broken'],
    run(site) {
      const list = site.pages.flatMap((p) => (p.badImages ?? []).map((i) => ({ ...i, from: p.url })));
      const one = [...new Map(list.map((i) => [i.url, i])).values()];
      if (!one.length) return null;
      return { url: one[0].from, link: one[0].url, snippet: one[0].snippet, selector: null, detail: `${one.length === 1 ? 'One image does' : `${one.length} images do`} not exist on the server any more.`, items: one.slice(0, 10).map((i) => ({ url: i.url })) };
    },
  },
  {
    id: 'broken.http_not_redirected',
    category: 'broken',
    severity: 'medium',
    title: 'The old insecure address still works',
    why: 'People who land on the http address see "Not secure", even though a secure version exists.',
    fix: 'Forward every http address to https.',
    keywords: ['secure', 'http', 'https', 'address', 'forward', 'redirect'],
    run(site) {
      const h = site.http;
      if (!h || h.status >= 400 || !home(site).url.startsWith('https:') || !h.finalUrl?.startsWith('http:') || siteHost(h.finalUrl) !== siteHost(home(site).url)) return null;
      return { url: h.url, snippet: `GET ${plain(h.url, 150)} -> HTTP ${h.status}, no redirect to https`, selector: null, detail: 'The http address opens the site without moving visitors to the secure one.' };
    },
  },
  {
    id: 'broken.mixed_content',
    category: 'broken',
    severity: 'medium',
    title: 'The secure site still uses insecure parts',
    why: 'Browsers block these parts or warn about them, so photos and forms can fail.',
    fix: 'Change each address that starts with http to https.',
    keywords: ['secure', 'insecure', 'http', 'https', 'browser', 'form', 'photo', 'block'],
    run(site) {
      const list = allLive(site).flatMap((p) => dom(p).insecure.map((i) => ({ ...i, from: p.url })));
      if (!list.length) return null;
      const f = list.find((i) => i.form) ?? list[0];
      const n = new Set(list.map((i) => i.url)).size;
      return { url: f.from, link: f.url, snippet: f.snippet, selector: f.selector, detail: f.form ? 'A form on the secure site sends what people type over plain http.' : `${n === 1 ? 'One file is' : `${n} files are`} loaded over plain http.`, items: [...new Set(list.map((i) => i.url))].slice(0, 10).map((url) => ({ url })) };
    },
  },
  {
    id: 'broken.old_address_links',
    category: 'broken',
    severity: 'medium',
    title: 'Links on the site go to the old insecure address',
    why: 'Each click first asks for the page without encryption, and then has to be forwarded.',
    fix: 'Change these links to start with https. A link in the header or footer only has to be fixed once.',
    keywords: ['link', 'secure', 'insecure', 'http', 'https', 'address', 'old', 'forward'],
    run(site) {
      const h = home(site);
      if (!h.url.startsWith('https:')) return null;
      const list = allLive(site).flatMap((p) => dom(p).links.filter((l) => /^http:\/\//i.test(l.href ?? '') && siteHost(l.href) === siteHost(h.url)).map((l) => ({ ...l, from: p.url })));
      if (!list.length) return null;
      const on = [...new Set(list.map((l) => l.from))];
      return { url: list[0].from, link: list[0].href, snippet: list[0].snippet, selector: list[0].selector, detail: `${on.length} of the ${allLive(site).length} pages read ${on.length === 1 ? 'has' : 'have'} a link to ${plain(list[0].href, 80)}.`, items: on.slice(0, 10).map((url) => ({ url })) };
    },
  },
  {
    id: 'broken.redirect_chain',
    category: 'broken',
    severity: 'low',
    title: 'Visitors are forwarded several times before a page opens',
    why: 'Every extra stop adds waiting time, most of all on a phone.',
    fix: 'Forward each old address straight to the final one.',
    keywords: ['forward', 'redirect', 'stop', 'address', 'wait', 'times', 'link'],
    run(site) {
      const all = [site.home.fetch, site.http, ...(site.moved ?? [])].filter((x) => (x?.redirects?.length ?? 0) >= 3);
      const w = all.sort((a, b) => b.redirects.length - a.redirects.length)[0];
      if (!w) return null;
      return { url: w.from ?? home(site).url, link: w.url, snippet: plain([w.url, ...w.redirects.map((r) => r.location)].join(' -> '), 300), selector: w.selector ?? null, detail: `${plain(w.url, 80)} is forwarded ${w.redirects.length} times before a page opens.` };
    },
  },
  {
    id: 'a11y.file_name_alt',
    category: 'a11y',
    severity: 'low',
    title: 'Photo descriptions are only file names',
    why: 'A screen reader reads "Asset 2" out loud, and Google learns nothing about the photo.',
    fix: 'Describe what each photo shows in a few plain words.',
    keywords: ['photo', 'image', 'description', 'file name', 'screen reader', 'alt'],
    run(site) {
      const list = allLive(site).flatMap((p) => (dom(p).fileAlts ?? []).map((a) => ({ ...a, from: p.url })));
      const names = [...new Set(list.map((a) => a.alt))];
      if (names.length < 3) return null; // one "Route 66" is a fair description
      return { url: list[0].from, snippet: list[0].snippet, selector: list[0].selector, detail: `${names.length} images are described by their file name, such as ${names.slice(0, 3).map((n) => `"${n}"`).join(', ')}.` };
    },
  },

  // ---------- trust and privacy: listed, not scored ----------
  {
    id: 'trust.no_privacy_policy',
    needsAllPages: true,
    category: 'trust',
    severity: 'medium',
    title: 'No privacy policy',
    why: 'The site collects details from visitors but does not say what happens to them. Tools like Google Analytics ask for a policy in their terms.',
    fix: 'Add a privacy page that says what you collect and why, and link to it in the footer.',
    keywords: ['privacy', 'policy', 'details', 'collect'],
    run(site) {
      if (allLive(site).some((p) => [p.dom, p.raw].some((d) => d?.links.some((l) => /privacy/i.test(`${l.text} ${l.label} ${l.raw}`))))) return null;
      const form = allLive(site).find((p) => dom(p).forms.some(isContactForm));
      const used = [...new Set(allLive(site).flatMap((p) => dom(p).trackers))];
      if (!form && !used.length) return null;
      const f = form && dom(form).forms.find(isContactForm);
      return { url: (form ?? home(site)).url, snippet: f?.snippet ?? `Tracking found: ${used.join(', ')}`, selector: f?.selector ?? null, detail: `The site ${[form && 'has a contact form', used.length && `loads ${used.join(', ')}`].filter(Boolean).join(' and ')}, but no page checked links to a privacy policy.` };
    },
  },
  {
    id: 'trust.no_cookie_choice',
    needsAllPages: true,
    category: 'trust',
    severity: 'low',
    title: 'Visitors are tracked without being asked',
    why: 'Some privacy laws ask for a choice before tracking starts. Which ones apply depends on where your visitors live.',
    fix: 'Add a cookie notice that lets people accept or refuse tracking.',
    keywords: ['cookie', 'track', 'privacy', 'ask', 'choice', 'visitors'],
    run(site) {
      const used = [...new Set(allLive(site).flatMap((p) => dom(p).trackers))];
      if (!used.length || allLive(site).some((p) => [p.dom, p.raw].some((d) => d?.consent))) return null;
      return { url: home(site).url, snippet: `Tracking found: ${used.join(', ')}`, selector: null, detail: `The site loads ${used.join(', ')} and shows no cookie notice.` };
    },
  },
  {
    id: 'trust.old_copyright',
    category: 'trust',
    severity: 'low',
    title: 'The footer shows an old year',
    why: 'An old year makes people wonder if the business is still open.',
    fix: 'Update the year, or have the site do it by itself.',
    keywords: ['year', 'footer', 'copyright', 'old', 'date'],
    run(site) {
      const all = allLive(site).flatMap((p) => dom(p).years.map((y) => ({ ...y, from: p.url }))).filter((y) => y.year <= site.year + 1);
      const last = all.sort((a, b) => b.year - a.year)[0];
      if (!last || last.year > site.year - 2) return null;
      return { url: last.from, snippet: last.text, selector: null, detail: `The newest copyright year on the pages checked is ${last.year}.` };
    },
  },
];

/** A page address without the hash, trailing slash or index file, for "is this the same page". */
export function pageKey(url) {
  try {
    const u = new URL(url);
    return (u.protocol + '//' + u.host.replace(/^www\./, '') + u.pathname.replace(/\/(index|default|home)\.(html?|php|aspx?)$/i, '/').replace(/\/+$/, '') + u.search).toLowerCase();
  } catch {
    return String(url);
  }
}

// One page sites use #section links in the menu; those work when the section exists.
function hasTarget(d, link) {
  const hash = link.href?.split('#')[1];
  return Boolean(hash && d.ids?.includes(decodeURIComponent(hash)));
}

function downText(code) {
  if (/ENOTFOUND|EAI_AGAIN|no_address/.test(code)) return 'the domain name leads nowhere';
  if (code === 'timeout') return 'it took too long';
  if (code === 'too_many_redirects') return 'it keeps forwarding in a circle';
  return 'the server refused or dropped the connection';
}

function sslText(code) {
  if (/SELF_SIGNED|SELF-SIGNED/i.test(code)) return 'The certificate is self signed, so browsers do not trust it.';
  if (/EXPIRED/i.test(code)) return 'The certificate has expired.';
  if (/ALTNAME|HOSTNAME/i.test(code)) return 'The certificate is for a different address.';
  if (/UNABLE_TO|LOCAL_ISSUER|ISSUER/i.test(code)) return 'The certificate chain is incomplete, so browsers do not trust it.';
  return `The certificate is not trusted (${code}).`;
}

export const CHECK_BY_ID = new Map(CHECKS.map((c) => [c.id, c]));
