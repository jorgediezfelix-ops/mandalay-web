import { track } from '../utils/track.js';

// M. Global search (Spotlight): ⌘K / Ctrl+K or "/" opens it. Searches pages, numbered sections,
// artists, events, destinations, equipment, releases and articles from /search/<lang>.json.
const norm = (s) => String(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const ORDER = ['pages', 'sections', 'artists', 'events', 'venues', 'equipment', 'releases', 'articles'];

export function initSearch({ L, lenis, goTo }) {
  const root = document.querySelector('[data-search]');
  if (!root) return;
  const S = L.ui.search;
  const input = root.querySelector('[data-search-q]');
  const out = root.querySelector('[data-search-results]');
  const background = [document.getElementById('main'), document.querySelector('.footer'), document.querySelector('.nav'), document.querySelector('.menu')];
  let index = null;
  let open = false;
  let links = [];
  let active = -1;
  let opener = null;

  const load = async () => {
    if (index) return index;
    try {
      const res = await fetch(root.dataset.index);
      index = (await res.json()).map((e) => ({ ...e, nt: norm(e.t), hay: norm(`${e.t} ${e.s} ${e.k ?? ''}`) }));
    } catch {
      index = [];
    }
    return index;
  };

  const mark = (text, q) => {
    if (!q) return esc(text);
    const i = norm(text).indexOf(q);
    return i < 0 ? esc(text) : `${esc(text.slice(0, i))}<mark>${esc(text.slice(i, i + q.length))}</mark>${esc(text.slice(i + q.length))}`;
  };

  const render = () => {
    const q = norm(input.value.trim());
    const terms = q.split(/\s+/).filter(Boolean);
    let hits;
    if (!terms.length) hits = (index ?? []).filter((e) => e.g === 'pages');
    else {
      hits = (index ?? [])
        .filter((e) => terms.every((t) => e.hay.includes(t)))
        .map((e) => ({ e, score: (e.nt.startsWith(q) ? 100 : 0) + (e.nt.includes(q) ? 40 : 0) + terms.filter((t) => e.nt.includes(t)).length * 10 - ORDER.indexOf(e.g) }))
        .sort((a, b) => b.score - a.score)
        .map((x) => x.e);
    }
    const groups = ORDER.map((g) => [g, hits.filter((e) => e.g === g).slice(0, g === 'pages' && !terms.length ? 12 : 6)]).filter(([, list]) => list.length);
    let n = 0;
    out.innerHTML = groups.length
      ? groups
          .map(
            ([g, list]) => `<div class="search__group" role="group" aria-label="${esc(S.groups[g])}">
        <p class="search__label mono">${esc(S.groups[g])}</p>
        <ul>${list.map((e) => `<li><a class="search__item" id="sr-${n++}" role="option" href="${esc(e.u)}"><span class="search__t">${mark(e.t, q)}</span><span class="search__s mono">${esc(e.s)}</span></a></li>`).join('')}</ul>
      </div>`,
          )
          .join('')
      : `<p class="search__empty">${esc(S.empty.replace('{q}', input.value.trim()))}</p>`;
    links = [...out.querySelectorAll('.search__item')];
    setActive(links.length ? 0 : -1);
  };

  const setActive = (i) => {
    links[active]?.classList.remove('is-active');
    links[active]?.setAttribute('aria-selected', 'false');
    active = i;
    const el = links[active];
    if (!el) return input.removeAttribute('aria-activedescendant');
    el.classList.add('is-active');
    el.setAttribute('aria-selected', 'true');
    input.setAttribute('aria-activedescendant', el.id);
    el.scrollIntoView({ block: 'nearest' });
  };

  const show = async () => {
    if (open) return;
    open = true;
    opener = document.activeElement;
    root.hidden = false;
    void root.offsetWidth; // start the transition from the hidden state
    root.classList.add('is-open');
    background.forEach((el) => el && (el.inert = true));
    document.documentElement.classList.add('search-open');
    lenis?.stop();
    input.focus();
    track('search_open', {});
    await load();
    render();
  };
  const hide = ({ restore = true } = {}) => {
    if (!open) return;
    open = false;
    root.classList.remove('is-open');
    background.forEach((el) => el && (el.inert = false));
    document.documentElement.classList.remove('search-open');
    lenis?.start();
    setTimeout(() => !open && (root.hidden = true), 300);
    if (restore) opener?.focus?.({ preventScroll: true });
  };

  // Same-page results scroll in place (and let tabs / filters react to the hash).
  const follow = (a, e) => {
    const u = new URL(a.href, location.href);
    track('search_select', { q: input.value.trim(), url: u.pathname + u.hash });
    if (u.pathname === location.pathname && u.hash) {
      e?.preventDefault();
      hide({ restore: false });
      setTimeout(() => goTo(u.hash, { focus: true }), 60);
    } else if (!e) location.href = a.href;
  };

  document.querySelectorAll('[data-search-open]').forEach((b) => b.addEventListener('click', show));
  root.querySelectorAll('[data-search-close]').forEach((b) => b.addEventListener('click', () => hide()));
  input.addEventListener('input', render);
  out.addEventListener('click', (e) => {
    const a = e.target.closest('.search__item');
    if (a) follow(a, e);
  });
  out.addEventListener('mousemove', (e) => {
    const a = e.target.closest('.search__item');
    if (a && links.indexOf(a) !== active) setActive(links.indexOf(a));
  });
  window.addEventListener('keydown', (e) => {
    const typing = e.target.matches?.('input, textarea, select, [contenteditable]');
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
      e.preventDefault();
      open ? hide() : show();
    } else if (e.key === '/' && !typing && !open) {
      e.preventDefault();
      show();
    } else if (open && e.key === 'Escape') {
      hide();
    } else if (open && (e.key === 'ArrowDown' || e.key === 'ArrowUp') && links.length) {
      e.preventDefault();
      setActive((active + (e.key === 'ArrowDown' ? 1 : -1) + links.length) % links.length);
    } else if (open && e.key === 'Enter' && links[active] && e.target === input) {
      e.preventDefault();
      follow(links[active]);
    }
  });
}
