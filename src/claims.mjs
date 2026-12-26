// The claim checker. Every sentence the model writes must rest on a finding from the audit. Rules,
// all plain code:
//
//   no_citation     it cites no finding, or one that is not in the audit
//   off_topic       it does not talk about anything the cited findings are about
//   other_problem   it names a kind of problem (slow, menu, certificate...) that no cited finding has
//   number          it has a number that is not in the cited findings
//   price           it mentions money
//   promise         it promises a result, a place in search or a deadline
//   wrong_section   it describes a problem under "What you get"
//
// This is a net, not a proof: it catches claims with nothing behind them, not every bad nuance.
import { CHECK_BY_ID } from './checks.mjs';

const WORDS = { two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, dozen: 12, half: 50, twice: 2, double: 2, triple: 3 };
const PRICE = /[$€£]\s?\d|\b(price|prices|pricing|cost|costs|fee|fees|discount|dollars?|usd|free of charge|affordable|cheap|budget|invoice|hourly|quote you)\b/i;
const PROMISE =
  /\b(guarantee[ds]?|guaranteed|promise[ds]?|rank(ing)? (first|higher|#?1|number one)|first page of google|top of google|(more|increased?|boost(ed)?|grow(th)?( in)?) (sales|revenue|profits?|conversions?)|will (double|triple)|(with)?in (a|one|two|three|\d+) (hours?|days?|weeks?|months?)|by (monday|tuesday|wednesday|thursday|friday|next week|tomorrow)|overnight)\b/i;
// A fix lets Google list a site; whether and where it shows up is Google's choice.
const SEARCH_PROMISE = /\b(will|now|again)\b.{0,40}\b(show(s|n)? up|appear|be (listed|found|visible))\b.{0,60}\b(google|search)\b|\bgoogle (will( now)? (find|list|show)|now (finds|lists|shows)|(finds|lists))\b.{0,30}\b(you|all|your site|every)\b|\b(customers|people|visitors) will (now )?find you (on|in|through) (google|search)/i;
const STILL_BROKEN = /\b(does not|doesn.t|do not|don.t|has no|have no|lacks?|is missing|needs? an?|currently|move a lot|there is no|blocks|is blocked|is marked|tells google not|instead of taking)\b/i;

// Words that name a kind of problem, and the checks that make them true.
const TOPICS = [
  [/\b(slow(ly|er)?|speed|faster|load(ing)? time|seconds)\b/i, /^speed\.|reach\.form_needs_js|find\.no_sitemap$/],
  [/\bmenus?\b|\bnavigation\b/i, /menu_links_home/],
  [/\b(certificate|ssl|https|not secure|insecure|security warning)\b/i, /ssl_|no_https|http_not_redirected|mixed_content|old_address/],
  [/\b(broken links?|error pages?|dead links?|404)\b/i, /broken_links|site_down|menu_links_home|sitemap_bad/],
  [/\bsitemap\b/i, /sitemap|orphan/],
  [/\brobots\.txt\b/i, /robots_block_all|no_sitemap|ai_crawlers/],
  [/\bnoindex\b/i, /noindex/],
  [/\b(schema|structured data)\b/i, /schema/],
  [/\bmeta description\b/i, /description|duplicate_tags/],
  [/\b(placeholder|template) (email|address)\b/i, /placeholder_email/],
  [/\b(alt text|screen readers?)\b/i, /^a11y\./],
  [/\b(contrast|pale)\b/i, /low_contrast/],
  [/\bsideways\b/i, /sideways_scroll/],
  [/\b(booking|book (online|now|a time|an appointment)|appointments?)\b/i, /booking/],
  [/\b(contact form|web form)\b/i, /form|labels/],
  [/\b(phone number|tap to call|call you)\b/i, /phone|site_down|no_email|no_viewport|suspended|parked|redirect|form|schema|booking/],
  [/\b(privacy|cookies?|track(ed|ing))\b/i, /^trust\./],
  [/\bcanonical\b/i, /canonical/],
  [/\bcaptions?\b/i, /captions/],
  [/\b(copyright|lorem ipsum)\b/i, /copyright|placeholder_text/],
  [/\b(suspended|suspension)\b/i, /suspended/],
  [/\b(parked|for sale)\b/i, /parked/],
  [/\b(hacked|malware|virus|outdated|old fashioned|competitors?|social media|reviews?|blog|logo|wordpress|plugins?|products|shop online|online (store|shop|orders?)|payments?|newsletter|videos?)\b/i, /(?!)/],
];

const norm = (s) => String(s ?? '').toLowerCase();

export function numbersIn(text) {
  const t = norm(text).replace(/\bh1\b/g, 'heading').replace(/\b24\/7\b/g, 'always');
  const digits = (t.match(/\d+(?:[.,]\d+)*/g) ?? []).map((n) => String(Number(n.replace(/,/g, ''))));
  const words = Object.entries(WORDS).filter(([w]) => new RegExp(`\\b${w}\\b`).test(t)).map(([, n]) => String(n));
  return [...new Set([...digits, ...words])];
}

// The share of a sentence's longer words that are in the findings: near copies are on topic.
function overlap(text, source) {
  const words = [...new Set(text.match(/[a-z]{4,}/g) ?? [])];
  const have = new Set(source.match(/[a-z]{4,}/g) ?? []);
  return words.length ? words.filter((w) => have.has(w)).length / words.length : 0;
}

export function splitSentences(text) {
  return String(text ?? '')
    .replace(/\s+/g, ' ')
    .trim()
    .split(/(?<=[.!?])\s+(?=["'(]?[A-Z])/)
    .map((s) => s.trim())
    .filter(Boolean);
}

/** The reasons a sentence is not supported by the findings it cites; empty when it is fine. */
export function checkSentence(text, cites, findings, section = null) {
  const known = (cites ?? []).map((id) => findings.find((f) => f.id === id));
  if (!known.length || known.some((f) => !f)) return ['no_citation'];
  const t = norm(text);
  const reasons = [];
  const source = known.map((f) => [f.title, f.detail, f.why, f.fix].join(' ')).join(' ');
  const keywords = known.flatMap((f) => CHECK_BY_ID.get(f.check)?.keywords ?? []);
  if (!keywords.some((k) => t.includes(k)) && overlap(t, norm(source)) < 0.6) reasons.push('off_topic');
  if (TOPICS.some(([re, ok]) => re.test(t) && !known.some((f) => ok.test(f.check)) && !re.test(source))) reasons.push('other_problem');
  const have = new Set(numbersIn(source));
  if (numbersIn(text).some((n) => !have.has(n))) reasons.push('number');
  if (PRICE.test(text)) reasons.push('price');
  if (PROMISE.test(text) && !PROMISE.test(source)) reasons.push('promise');
  else if (section !== 'wrong' && SEARCH_PROMISE.test(text)) reasons.push('promise');
  if (section === 'get' && (STILL_BROKEN.test(text) || known.some((f) => overlap(t.replace(/\b(your|this|that|with|from|when)\b/g, ''), norm(`${f.title} ${f.detail}`)) >= 0.8))) reasons.push('wrong_section');
  return reasons;
}

/** Check a list of { text, cites } items, splitting any item that holds several sentences. */
export function checkItems(items, findings) {
  return items.flatMap((item) => splitSentences(item.text).map((text) => ({ ...item, text, reasons: checkSentence(text, item.cites, findings, item.section) })));
}

export const REASON_TEXT = {
  no_citation: 'cites no finding from this audit',
  off_topic: 'does not match the finding it cites',
  other_problem: 'names a problem the audit did not find there',
  number: 'has a number that is not in the finding',
  price: 'talks about money',
  promise: 'promises a result, a place in Google or a deadline',
  wrong_section: 'describes the problem, but this list is what the owner has after the fix',
};
