// The proposal writer. A local Ollama model gets the findings (facts only, no HTML from the site)
// and writes one page in plain words. The claim checker reads every sentence; the ones that fail
// are sent back once with the reason. What still fails is taken out of the proposal and the
// proposal is flagged. The order of the fixes is set by code, worst first, never by the model.
import { REASON_TEXT, checkItems } from './claims.mjs';

export const MAX_FINDINGS = 6;
const SECTIONS = ['wrong', 'fixes', 'get'];
export const HEADINGS = { wrong: 'What is wrong', fixes: 'What I would fix, in this order', get: 'What you get' };

export class WriterError extends Error {
  constructor(message, status = 502) {
    super(message);
    this.name = 'WriterError';
    this.status = status;
  }
}

const SYSTEM = `You write short website proposals for owners of small local businesses who are not technical.
Rules:
- Use only the findings you are given. Do not add any other problem, fact or advice.
- Every item is exactly one sentence and cites the id of each finding it is about.
- Plain, friendly words a busy shop owner knows. Short sentences. Speak to the owner as "you".
- No numbers unless they are in the finding. No prices, no costs, no deadlines, no promises about rankings, sales or results. A fix lets Google list the site; never say the site will show up.
- No jargon without a plain explanation. No dashes.`;

function itemSchema(ids) {
  return { type: 'object', properties: { text: { type: 'string' }, cites: { type: 'array', items: { type: 'string', enum: ids }, minItems: 1 } }, required: ['text', 'cites'] };
}

const facts = (findings) => findings.map((f) => ({ id: f.id, problem: f.title, facts: f.detail, why_it_matters: f.why, fix: f.fix }));

export function firstRequest(business, findings) {
  const ids = findings.map((f) => f.id);
  const list = (min, max) => ({ type: 'array', items: itemSchema(ids), minItems: min, maxItems: max });
  return {
    messages: [
      { role: 'system', content: SYSTEM },
      {
        role: 'user',
        content: `Website: ${business}\nFindings, worst first:\n${JSON.stringify(facts(findings), null, 1)}\n\nWrite the proposal as JSON with three lists:\n"wrong": what is wrong and how it affects customers, one item for each of the worst findings (at most 4 items).\n"fixes": what I will do, one item per finding, in the order given, starting with a verb.\n"get": what the owner has once the fixes are done, at most 3 items, each about a finding above.`,
      },
    ],
    format: { type: 'object', properties: { wrong: list(1, 4), fixes: list(findings.length, findings.length), get: list(1, 3) }, required: SECTIONS },
  };
}

export function rewriteRequest(business, findings, failed) {
  const ids = findings.map((f) => f.id);
  return {
    messages: [
      { role: 'system', content: SYSTEM },
      {
        role: 'user',
        content: `Website: ${business}\nFindings:\n${JSON.stringify(facts(findings), null, 1)}\n\nThese sentences from the proposal were refused by a fact checker. Rewrite each one as one sentence that says only what its finding says.\n${JSON.stringify(failed.map((f, i) => ({ n: i + 1, section: f.section, sentence: f.text, cites: f.cites, refused_because: f.reasons.map((r) => REASON_TEXT[r]) })), null, 1)}\n\nReturn JSON: {"rewrites": [{"n": 1, "text": "...", "cites": ["F1"]}]}`,
      },
    ],
    format: { type: 'object', properties: { rewrites: { type: 'array', items: { type: 'object', properties: { n: { type: 'integer' }, ...itemSchema(ids).properties }, required: ['n', 'text', 'cites'] }, minItems: failed.length, maxItems: failed.length } }, required: ['rewrites'] },
  };
}

/** An Ollama chat client. `headers` carries the visitor key when it talks to the demo gate. */
export function ollamaClient({ url, model, headers = {}, timeoutMs = 240_000, seed = 1, keepAlive, fetchImpl = fetch }) {
  return async function chat(request) {
    try {
      return await once(request, seed);
    } catch (err) {
      if (!err.unfinished) throw err;
      return once(request, seed + 1000); // a run on answer: one more try with another seed
    }
  };

  async function once({ messages, format }, useSeed) {
    let res;
    try {
      res = await fetchImpl(`${url.replace(/\/$/, '')}/api/chat`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', ...headers },
        body: JSON.stringify({ model, messages, format, think: false, stream: false, ...(keepAlive ? { keep_alive: keepAlive } : {}), options: { temperature: 0.2, seed: useSeed, num_ctx: 8192, num_predict: 1800 } }),
        signal: AbortSignal.timeout(timeoutMs),
      });
    } catch (err) {
      throw new WriterError(err.name === 'TimeoutError' ? 'The writing model took too long.' : 'The writing model cannot be reached. The PC may be asleep. The score card does not need it.', 503);
    }
    const body = await res.json().catch(() => ({}));
    if (!res.ok) throw new WriterError(typeof body.error === 'string' ? body.error : `The writing model answered HTTP ${res.status}.`, res.status);
    try {
      return JSON.parse(body.message?.content ?? '');
    } catch {
      throw Object.assign(new WriterError('The writing model did not finish its answer. Try again.'), { unfinished: true });
    }
  }
}

// House style: no long dashes, no markdown, single spaces.
export const tidy = (s) =>
  String(s ?? '')
    .replace(/\s*[\u2013\u2014]\s*/g, ', ')
    .replace(/^\s*\[?F\d+(\s*(,|and)\s*F\d+)*\]?\s*[:.)]\s*/, '')
    .replace(/\s*[[(]\s*F\d+(\s*(,|and)\s*F\d+)*\s*[\])]/g, '')
    .replace(/\s*\[?\(?\bF\d+\b\)?\]?(?=[\s.,;]|$)/g, '')
    .replace(/[*_`#]/g, '')
    .replace(/\s+/g, ' ')
    .replace(/\s+([.,;!?])/g, '$1')
    .replace(/,+\s*([.!?])/g, '$1')
    .trim()
    .replace(/[,;:]$/, '')
    .replace(/([^.!?"])$/, '$1.');

const clean = (items, section) =>
  (Array.isArray(items) ? items : [])
    .map((i) => ({ section, text: tidy(i?.text), cites: [...new Set((Array.isArray(i?.cites) ? i.cites : []).map(String))] }))
    .filter((i, n, all) => i.text && all.findIndex((x) => x.text === i.text) === n);

/**
 * Write a proposal for an audit result. Returns { sections, flagged, removed, stats, ms }.
 * stats keeps the counts before and after the rewrite for the eval.
 */
export async function writeProposal(audit, chat, { business = new URL(audit.url).host, onStep = () => {} } = {}) {
  const started = Date.now();
  if (audit.blocked || audit.pages?.[0]?.status >= 400) throw new WriterError('The site blocked this audit, so there is nothing true to propose. Delete it and look at the site by hand.', 409);
  const findings = audit.findings.slice(0, MAX_FINDINGS);
  if (!findings.length) throw new WriterError('There is nothing to propose: the audit found no problems.', 409);
  onStep('write', 'Writing the proposal');
  const draft = await chat(firstRequest(business, findings));
  let items = checkItems(SECTIONS.flatMap((s) => clean(draft[s], s)), findings);
  if (!items.length) throw new WriterError('The writing model returned an empty proposal. Try again.');
  const before = items.map((i) => ({ ...i }));

  const failed = items.filter((i) => i.reasons.length);
  if (failed.length) {
    onStep('rewrite', `Rewriting ${failed.length} ${failed.length === 1 ? 'sentence' : 'sentences'} the checker refused`);
    let rewrites = [];
    try {
      const out = await chat(rewriteRequest(business, findings, failed));
      rewrites = Array.isArray(out.rewrites) ? out.rewrites : [];
    } catch (err) {
      if (!(err instanceof WriterError)) throw err; // no second answer: the failed sentences are taken out below
    }
    items = items.flatMap((i) => {
      if (!i.reasons.length) return [i];
      const r = rewrites.find((x) => Number(x?.n) === failed.indexOf(i) + 1);
      if (!r) return [i];
      const again = checkItems(clean([r], i.section), findings);
      return again.length ? again : [i];
    });
  }
  const removed = items.filter((i) => i.reasons.length);
  const kept = items.filter((i) => !i.reasons.length);
  const rank = (i) => Math.min(...i.cites.map((c) => findings.findIndex((f) => f.id === c)));
  const sections = SECTIONS.map((s) => {
    const list = kept.filter((i) => i.section === s).map(({ text, cites }) => ({ text, cites }));
    if (s === 'fixes') list.sort((a, b) => rank(a) - rank(b));
    return { id: s, heading: HEADINGS[s], items: list };
  });
  const covered = new Set(sections[1].items.flatMap((i) => i.cites));
  const uncovered = findings.filter((f) => !covered.has(f.id)).map((f) => f.id);
  return {
    sections,
    flagged: removed.length > 0 || uncovered.length > 0,
    removed: removed.map(({ section, text, cites, reasons }) => ({ section, text, cites, reasons })),
    uncovered,
    stats: {
      sentences: before.length,
      unsupportedBefore: before.filter((i) => i.reasons.length).length,
      rewritten: failed.length > 0,
      sentencesAfter: items.length,
      unsupportedAfterRewrite: removed.length,
      unsupportedDelivered: checkItems(sections.flatMap((s) => s.items.map((i) => ({ ...i, section: s.id }))), findings).filter((i) => i.reasons.length).length,
    },
    draft: before.map(({ section, text, cites, reasons }) => ({ section, text, cites, reasons })),
    ms: Date.now() - started,
  };
}
