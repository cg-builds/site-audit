// Live progress, the marked phone, the "try a fix" boxes and the copy button. The pages work without it.
import { exactTotal, withFixes } from './score-math.js';

const progress = document.getElementById('progress');
const writing = document.getElementById('writing');

async function poll(id, update) {
  try {
    const res = await fetch(`api/audit?id=${encodeURIComponent(id)}`, { cache: 'no-store' });
    if (!res.ok) return location.reload();
    if (update(await res.json())) return;
  } catch {
    // The connection dropped; try again on the next turn.
  }
  setTimeout(() => poll(id, update), 1000);
}

if (progress) {
  poll(progress.dataset.id, (a) => {
    if (a.status === 'done' || a.status === 'failed') {
      location.reload();
      return true;
    }
    if (a.status === 'queued') progress.textContent = `Waiting for ${a.ahead === 1 ? 'one audit' : `${a.ahead} audits`} ahead of yours.`;
    else progress.textContent = a.detail ? `${a.detail}.` : 'Working.';
    const items = [...document.querySelectorAll('.steps li')];
    const now = items.findIndex((li) => li.dataset.step === a.step);
    items.forEach((li, i) => (li.className = a.step === 'evidence' || i < now ? 'done' : i === now ? 'now' : ''));
    return false;
  });
}
if (writing) {
  poll(writing.dataset.id, (a) => {
    if (a.proposal !== 'running') {
      location.reload();
      return true;
    }
    if (a.proposalStep) writing.textContent = `${a.proposalStep}.`;
    return false;
  });
}
document.getElementById('copy')?.addEventListener('click', async (e) => {
  const box = document.getElementById('proposal-text').cloneNode(true);
  box.querySelectorAll('.cite').forEach((c) => c.remove());
  box.querySelectorAll('.proof').forEach((c) => c.remove());
  const line = (n) => {
    const t = n.textContent.trim().replace(/\s+/g, ' ');
    if (/^H\d$/.test(n.tagName)) return `\n${t}`;
    return n.parentElement.tagName === 'OL' ? `${[...n.parentElement.children].indexOf(n) + 1}. ${t}` : `* ${t}`;
  };
  const text = [...box.querySelectorAll('h1, h2, p, li')].map(line).join('\n').trim();
  try {
    await navigator.clipboard.writeText(text);
    e.target.textContent = 'Copied';
  } catch {
    e.target.textContent = 'Copy failed, select the text instead';
  }
  setTimeout(() => (e.target.textContent = 'Copy the text'), 2500);
});
document.querySelectorAll('form').forEach((f) => f.addEventListener('submit', () => setTimeout(() => f.querySelectorAll('button').forEach((b) => (b.disabled = true)), 0)));
window.addEventListener('pageshow', (e) => e.persisted && location.reload());

const sheet = document.querySelector('.sheet[data-score]');
if (sheet) {
  const articles = [...sheet.querySelectorAll('.one')];
  const screen = sheet.querySelector('.screen');
  const small = matchMedia('(max-width: 1080px)');
  sheet.classList.add('js');

  const show = (id, moved) => {
    const now = articles.find((a) => a.id === id) ?? articles[0];
    if (!now) return;
    articles.forEach((a) => a.classList.toggle('on', a === now));
    sheet.querySelectorAll('.item').forEach((a) => (a.hash === `#${now.id}` ? a.setAttribute('aria-current', 'true') : a.removeAttribute('aria-current')));
    let ring = null;
    sheet.querySelectorAll('.ring').forEach((r) => {
      r.classList.toggle('on', r.dataset.for === now.id);
      if (r.dataset.for === now.id) ring = r;
    });
    if (ring && screen) screen.scrollTop = Math.max(0, ring.offsetTop + ring.offsetHeight / 2 - screen.clientHeight / 2);
    sheet.querySelector('.detail').scrollTop = 0;
    if (!moved) return;
    now.focus({ preventScroll: true });
    if (small.matches) (ring ? sheet.querySelector('.stage') : now).scrollIntoView({ block: 'start' });
  };
  sheet.addEventListener('click', (e) => {
    const a = e.target.closest('a[href^="#F"]');
    if (!a) return;
    e.preventDefault();
    history.replaceState(null, '', a.hash);
    show(a.hash.slice(1), true);
  });
  addEventListener('hashchange', () => show(location.hash.slice(1), true));
  const first = () => show(location.hash.slice(1), false);
  first();
  addEventListener('load', first); // the picture has its height now

  // What the score would be with some findings fixed.
  const { categories, costs, total } = JSON.parse(sheet.dataset.score);
  const boxes = [...sheet.querySelectorAll('.try input')];
  const [big, note] = sheet.querySelectorAll('.score b, .score span');
  const before = note.textContent;
  const update = () => {
    const fixed = boxes.filter((b) => b.checked).map((b) => b.value);
    const then = withFixes(categories, costs, fixed);
    big.textContent = Math.round(exactTotal(then));
    note.textContent = fixed.length ? `with ${fixed.length === 1 ? 'one fix' : `${fixed.length} fixes`}, ${total} today` : before;
    for (const c of then) {
      const li = sheet.querySelector(`[data-cat="${c.id}"]`);
      if (c.percent === null) continue;
      li.querySelector('i').style.width = `${c.percent}%`;
      li.querySelector('i').className = c.percent >= 80 ? 'g' : c.percent >= 50 ? 'a' : 'r';
      li.querySelector('.pts').textContent = `${Math.round((c.percent * c.weight) / 10) / 10} of ${c.weight}`;
    }
  };
  boxes.forEach((b) => b.addEventListener('change', update));
  update(); // a browser may bring ticked boxes back
}
