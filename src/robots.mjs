// robots.txt: parse groups, pick the group for a user agent, and match paths with the usual
// rules (longest match wins, Allow wins a tie, * and $ wildcards). No network here.

export function parseRobots(text) {
  const groups = [];
  const sitemaps = [];
  let cur = null;
  let lastWasAgent = false;
  for (const rawLine of String(text ?? '').split(/\r?\n/)) {
    const line = rawLine.replace(/#.*$/, '').trim();
    if (!line) continue;
    const m = line.match(/^([A-Za-z-]+)\s*:\s*(.*)$/);
    if (!m) continue;
    const key = m[1].toLowerCase();
    const val = m[2].trim();
    if (key === 'user-agent') {
      if (!cur || !lastWasAgent) {
        cur = { agents: [], rules: [] };
        groups.push(cur);
      }
      cur.agents.push(val.toLowerCase());
      lastWasAgent = true;
      continue;
    }
    lastWasAgent = false;
    if (key === 'sitemap') {
      if (val) sitemaps.push(val);
      continue;
    }
    if (!cur) continue;
    if (key === 'allow' || key === 'disallow') cur.rules.push({ allow: key === 'allow', path: val });
  }
  return { groups, sitemaps };
}

/** The rules that apply to a user agent token (e.g. "siteauditbot"), falling back to "*". */
export function rulesFor(parsed, token) {
  const t = token.toLowerCase();
  const own = parsed.groups.filter((g) => g.agents.some((a) => a !== '*' && t.includes(a)));
  const chosen = own.length ? own : parsed.groups.filter((g) => g.agents.includes('*'));
  return chosen.flatMap((g) => g.rules);
}

function toRegex(path) {
  const anchored = path.endsWith('$');
  const body = (anchored ? path.slice(0, -1) : path).split('*').map((p) => p.replace(/[.+?^${}()|[\]\\]/g, '\\$&')).join('.*');
  return new RegExp('^' + body + (anchored ? '$' : ''));
}

/** True when the path (with its query) may be fetched under these rules. */
export function isAllowed(rules, pathWithQuery) {
  let best = null;
  for (const r of rules) {
    if (r.path === '') continue; // "Disallow:" with no value allows everything
    if (toRegex(r.path).test(pathWithQuery)) {
      const len = r.path.length;
      if (!best || len > best.len || (len === best.len && r.allow)) best = { len, allow: r.allow };
    }
  }
  return best ? best.allow : true;
}

/** True when these rules shut out the whole site (the home page and a typical inner page). */
export function blocksAll(rules) {
  return !isAllowed(rules, '/') && !isAllowed(rules, '/contact') && !isAllowed(rules, '/about-us');
}
