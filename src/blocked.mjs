// Did the site show us its real page? A firewall or a "prove you are human" page is not the
// business's website, and scoring it would accuse the owner of problems the site does not have.
// When the answer is no, the audit stops with a reason and gives no score and no findings.
// Nothing here tries to get past a block.

const CHALLENGE_TITLE = /^(just a moment|attention required|access denied|access to this page has been denied|pardon our interruption|checking your browser.*|verify(ing)? (that )?you are (a )?human|are you a robot|human verification|robot challenge screen|ddos-guard|request blocked|(error )?403( -)?( forbidden)?|forbidden|429 too many requests|too many requests)\s*[.!?…]*\s*(\|.*cloudflare.*)?$/i;
const CHALLENGE_TEXT = /\b(checking (if the site connection is secure|your browser before)|verify(ing)? (that )?you are (a )?human|enable javascript and cookies to continue|sorry, you have been blocked|unusual traffic from your|request unsuccessful\. incapsula|press (&|and) hold to confirm|access to this page is forbidden|your access to this site has been (limited|blocked)|you don.t have permission to access)\b/i;
const CHALLENGE_HTML = /\/cdn-cgi\/challenge-platform\/h\/[bg]\/orchestrate|\/\.well-known\/sgcaptcha|_Incapsula_Resource|captcha-delivery\.com|id="px-captcha"|awsWafCookieDomainList/i;

/** True for a firewall or captcha page, whatever status it came with. */
export function isChallenge({ status = 200, headers = {}, title = '', text = '', html = '' } = {}) {
  if (/challenge/i.test(String(headers?.['cf-mitigated'] ?? ''))) return true;
  const t = String(text).replace(/\s+/g, ' ').trim();
  if (t.length > 1500) return false; // a real page may talk about any of this
  return CHALLENGE_TITLE.test(String(title).trim()) || CHALLENGE_TEXT.test(t) || CHALLENGE_HTML.test(String(html)) || (status === 202 && t.length < 200);
}

const host = (url) => {
  try {
    return new URL(url).host.replace(/^www\./, '');
  } catch {
    return 'The site';
  }
};
const LOOK = 'There is no score, because it would be about the block and not about the site. Look at this site by hand.';

export function blockedResult(kind, url, status = null) {
  const h = host(url);
  const text = {
    blocked: `${h} blocked the audit${status ? ` (HTTP ${status})` : ''}. ${LOOK}`,
    login: `${h} asks for a password before it shows anything (HTTP 401). There is nothing to score.`,
    dropped: `${h} dropped the connection twice. It may be down, or it may turn away automated visits, and the audit cannot tell which. Open it in a browser to check.`,
    dns: `The address of ${h} could not be looked up right now. That may be a problem on this side. Try again in a few minutes.`,
    not_a_page: `${h} did not answer with a web page, so there is nothing to score.`,
    empty: `${h} came back almost empty, which is not enough to judge fairly. ${LOOK}`,
  }[kind];
  return { kind, status, text };
}

/**
 * Judge the fetched home page. `notice` is a parked or suspended notice, which hosts often serve
 * with an error status; `elsewhere` means the address forwards to another site. Both are findings.
 */
export function judgeHome(f, { title, text, notice = null, elsewhere = false }) {
  if (f.error && !f.status) {
    if (f.error.code === 'EAI_AGAIN') return blockedResult('dns', f.url);
    if (['ECONNRESET', 'EPIPE', 'HPE_INVALID_CONSTANT'].includes(f.error.code)) return blockedResult('dropped', f.url);
    return null; // really down: src/checks.mjs reports it
  }
  if (isChallenge({ status: f.status, headers: f.headers, title, text, html: f.body })) return blockedResult('blocked', f.finalUrl, f.status);
  if (notice || elsewhere) return null;
  if (f.status === 401) return blockedResult('login', f.finalUrl, 401);
  if (f.status >= 400 && f.status < 500 && f.status !== 404 && f.status !== 410) return blockedResult('blocked', f.finalUrl, f.status);
  if (f.status < 400 && f.headers?.['content-type'] && !/html/i.test(f.headers['content-type'])) return blockedResult('not_a_page', f.finalUrl, f.status);
  return null;
}

/** Judge the home page as the browser drew it: some blocks only show after a script has run. */
export function judgeRendered(url, d) {
  if (!d) return blockedResult('empty', url);
  if (isChallenge({ title: d.title?.text, text: d.text })) return blockedResult('blocked', url);
  if (d.words < 30 && !d.links.length && !d.forms.length) return blockedResult('empty', url);
  return null;
}
