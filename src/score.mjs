// The score. Fixed weights and plain arithmetic: the same evidence always gives the same score,
// and no model is involved.
//
// - Findability, reach, phones and broken things start at full points. Each finding takes away a
//   fixed share of its category (COST).
// - Speed is Lighthouse's performance score, rounded to the nearest 10 so small timing noise does
//   not move it. Accessibility is Lighthouse's accessibility score. Their findings explain the
//   number and cost nothing extra.
// - Trust and privacy findings are listed but not scored: what is required depends on the business.
// - A site that is down, parked, suspended or forwarded elsewhere scores 0.
// - A category that could not be measured is left out and the total is taken over the rest.
import { exactTotal, percentLeft, withFixes } from '../public/score-math.js';
import { CATEGORIES } from './checks.mjs';

export const WEIGHTS = { find: 25, reach: 25, phones: 15, speed: 15, broken: 10, a11y: 10 };

export const COST = {
  'find.noindex': 1,
  'find.robots_block_all': 1,
  'find.missing_title': 0.4,
  'find.builder_title': 0.35,
  'find.missing_meta_description': 0.2,
  'find.missing_h1': 0.2,
  'find.no_local_business_schema': 0.15,
  'find.no_sitemap': 0.1,
  'find.bad_canonical': 0.4,
  'find.inner_noindex': 0.25,
  'find.needs_js': 0.2,
  'find.thin_content': 0.15,
  'find.sitemap_wrong_host': 0.1,
  'find.duplicate_titles': 0.1,
  'find.invalid_schema': 0.1,
  'find.ai_crawlers_blocked': 0.05,
  'find.inner_no_description': 0.05,
  'find.social_not_in_schema': 0.05,
  'find.orphan_pages': 0.05,
  'find.messy_urls': 0.05,
  'find.vague_links': 0.05,
  'find.short_title': 0.15,
  'find.duplicate_tags': 0.1,
  'find.sitemap_bad_pages': 0.1,
  'find.short_description': 0.05,
  'find.inner_no_h1': 0.05,
  'find.no_share_preview': 0.05,
  'find.moved_links': 0.05,
  'reach.phone_not_tappable': 0.35,
  'reach.no_phone': 0.35,
  'reach.placeholder_email': 0.35,
  'reach.placeholder_phone': 0.35,
  'reach.phone_link_mismatch': 0.35,
  'reach.email_link_mismatch': 0.3,
  'reach.two_phones': 0.1,
  'reach.no_contact_form': 0.25,
  'reach.form_needs_js': 0.25,
  'reach.no_email': 0.15,
  'reach.no_booking_link': 0.1,
  'reach.no_cta': 0.2,
  'reach.long_form': 0.05,
  'phones.no_viewport': 0.7,
  'phones.sideways_scroll': 0.4,
  'phones.small_text': 0.3,
  'phones.small_tap_targets': 0.2,
  'broken.ssl_error': 0.6,
  'broken.menu_links_home': 0.6,
  'broken.no_https': 0.5,
  'broken.broken_links': 0.3,
  'broken.dead_button': 0.3,
  'broken.map_error': 0.3,
  'broken.placeholder_text': 0.3,
  'broken.http_not_redirected': 0.3,
  'broken.broken_images': 0.2,
  'broken.mixed_content': 0.2,
  'broken.ssl_expiring': 0.3,
  'broken.old_address_links': 0.1,
  'broken.redirect_chain': 0.05,
};
export const GATES = ['broken.site_down', 'broken.suspended', 'broken.parked', 'broken.coming_soon', 'broken.wrong_redirect'];

export const markFor = (percent) => (percent === null ? 'none' : percent >= 80 ? 'green' : percent >= 50 ? 'amber' : 'red');

export function scoreAudit({ findings, measured = null }) {
  const stopped = findings.find((f) => GATES.includes(f.check));
  const lh = measured?.lighthouse;
  const categories = Object.entries(WEIGHTS).map(([id, weight]) => {
    let percent;
    if (stopped) percent = 0;
    else if (id === 'speed') percent = lh?.performance === null || lh?.performance === undefined ? null : Math.round(lh.performance / 10) * 10;
    else if (id === 'a11y') percent = lh?.accessibility ?? null;
    else percent = percentLeft(findings.filter((f) => f.category === id).map((f) => COST[f.check] ?? 0));
    return { id, name: CATEGORIES[id], weight, percent, points: percent === null ? null : Math.round((percent * weight) / 10) / 10, mark: markFor(percent), findings: findings.filter((f) => f.category === id).map((f) => f.id) };
  });
  const measuredCats = categories.filter((c) => c.percent !== null);
  const total = Math.round(exactTotal(categories));
  // One red category is enough to keep the whole site from being called good.
  const mark = markFor(total) === 'green' && categories.some((c) => c.mark === 'red') ? 'amber' : markFor(total);
  return { total, mark, complete: measuredCats.length === categories.length, categories };
}

/**
 * What each fix would add to the score: { costs: { F1: 0.35 }, worth: { F1: 8.75 } }. Speed and
 * accessibility are measured, so their findings have no known worth. Nothing is offered for a site
 * that is down, or for an audit saved when the costs were different.
 */
export function fixValues(r) {
  const none = { costs: {}, worth: {} };
  if (!r.score || r.findings.some((f) => GATES.includes(f.check))) return none;
  const costs = {};
  const worth = {};
  for (const c of r.score.categories) {
    const own = r.findings.filter((f) => f.category === c.id && COST[f.check]);
    if (!own.length || ['speed', 'a11y'].includes(c.id)) continue;
    if (percentLeft(own.map((f) => COST[f.check])) !== c.percent) return none;
    for (const f of own) costs[f.id] = COST[f.check];
  }
  const now = exactTotal(r.score.categories);
  for (const id of Object.keys(costs)) worth[id] = exactTotal(withFixes(r.score.categories, costs, [id])) - now;
  return { costs, worth };
}
