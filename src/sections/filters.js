import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger.js';
import { track } from '../utils/track.js';

const norm = (s) => String(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
const fill = (s, v) => s.replace(/\{(\w+)\}/g, (_, k) => v[k] ?? '');
const key = (k) => `f${k[0].toUpperCase()}${k.slice(1)}`;

// Finder: <select data-filter-group="genre"> (+ search) over [data-filter-item data-f-genre="techno house"].
export function initFilters({ reduced }) {
  document.querySelectorAll('[data-filter-root]').forEach((root) => {
    const items = [...root.querySelectorAll('[data-filter-item]')];
    const groups = [...root.querySelectorAll('[data-filter-group]')];
    const q = root.querySelector('[data-filter-q]');
    const count = root.querySelector('[data-filter-count]');
    const reset = root.querySelector('[data-filter-reset]');
    const empty = root.querySelector('[data-filter-empty]');
    const list = root.querySelector('[data-filter-list]');
    if (!items.length) return;

    const apply = () => {
      const active = groups.map((g) => [g.dataset.filterGroup, g.value]).filter(([, v]) => v);
      const terms = norm(q?.value).split(/\s+/).filter(Boolean);
      const shown = items.filter((it) => {
        const ok = active.every(([k, v]) => (it.dataset[key(k)] ?? '').split(' ').includes(v)) && terms.every((t) => norm(it.dataset.fQ ?? it.textContent).includes(t));
        it.hidden = !ok;
        return ok;
      });
      if (count) count.textContent = fill(count.dataset.tpl, { n: shown.length, total: items.length });
      if (empty) empty.hidden = shown.length > 0;
      if (list) list.hidden = !shown.length;
      if (reset) reset.hidden = !active.length && !terms.length;
      if (!reduced && shown.length) gsap.fromTo(shown, { opacity: 0, y: 14 }, { opacity: 1, y: 0, duration: 0.5, ease: 'expo.out', stagger: 0.03 });
      ScrollTrigger.refresh();
    };
    groups.forEach((g) =>
      g.addEventListener('change', () => {
        apply();
        track('filter', { group: g.dataset.filterGroup, value: g.value });
      }),
    );
    root.querySelector('[data-filter-search]')?.addEventListener('click', apply);
    let t = 0;
    q?.addEventListener('input', () => {
      clearTimeout(t);
      t = setTimeout(apply, 120);
    });
    reset?.addEventListener('click', () => {
      groups.forEach((g) => (g.value = ''));
      if (q) q.value = '';
      apply();
    });
  });
}

// Chip filter: [data-chip] buttons over [data-chip-item data-tags="…"] (map points dim, lists hide).
export function initChipFilters() {
  document.querySelectorAll('[data-chipfilter]').forEach((root) => {
    const chips = [...root.querySelectorAll('[data-chip]')];
    const items = [...root.querySelectorAll('[data-chip-item]')];
    const set = (v) => {
      chips.forEach((c) => c.setAttribute('aria-pressed', String(c.dataset.chip === v)));
      items.forEach((it) => {
        const on = !v || (it.dataset.tags ?? '').split(' ').includes(v);
        if (it.closest('svg') || it.closest('.dest__list') || it.classList.contains('ref-map-marker')) it.classList.toggle('is-dim', !on);
        else it.hidden = !on;
      });
    };
    root.addEventListener('click', (e) => {
      const destination = e.target.closest('[data-destination]');
      if(destination) root.querySelectorAll('[data-destination]').forEach(el=>el.setAttribute('aria-pressed', String(el.dataset.destination===destination.dataset.destination)));
      const chip = e.target.closest('[data-chip]');
      const link = e.target.closest('[data-chip-link]');
      if (chip) {
        set(chip.dataset.chip);
        track('chip_filter', { value: chip.dataset.chip });
      } else if (link) set(link.dataset.chipLink);
    });
  });
}

// Accessible tabs: [data-tabs] with role="tab" buttons controlling role="tabpanel" elements.
export function initTabs() {
  document.querySelectorAll('[data-tabs]').forEach((root) => {
    const tabs = [...root.querySelectorAll('[role="tab"]')];
    const panels = tabs.map((t) => document.getElementById(t.getAttribute('aria-controls')));
    let current = tabs.findIndex((t) => t.getAttribute('aria-selected') === 'true');
    const select = (i, focus = false) => {
      current = i;
      tabs.forEach((t, j) => {
        t.setAttribute('aria-selected', String(j === i));
        t.tabIndex = j === i ? 0 : -1;
      });
      panels.forEach((p, j) => (p.hidden = j !== i));
      if (focus) tabs[i].focus();
      gsap.fromTo(panels[i], { opacity: 0, y: 14 }, { opacity: 1, y: 0, duration: 0.6, ease: 'expo.out' });
      ScrollTrigger.refresh();
    };
    tabs.forEach((t, i) => t.addEventListener('click', () => select(i)));
    root.addEventListener('keydown', (e) => {
      if (!e.target.matches('[role="tab"]')) return;
      const n = tabs.length;
      const to = { ArrowRight: current + 1, ArrowLeft: current - 1, Home: 0, End: n - 1 }[e.key];
      if (to === undefined) return;
      e.preventDefault();
      select((to + n) % n, true);
    });
  });

  // Route maps draw their arcs the first time they become visible.
  const io = new IntersectionObserver((entries) => entries.forEach((e) => e.isIntersecting && e.target.classList.add('is-drawn')), { threshold: 0.35 });
  document.querySelectorAll('[data-route]').forEach((el) => io.observe(el));
}

// Horizontal carousel with scroll-snap and prev/next buttons.
export function initCarousels({ reduced }) {
  document.querySelectorAll('[data-carousel]').forEach((root) => {
    const track = root.querySelector('[data-carousel-track]');
    const prev = root.querySelector('[data-carousel-prev]');
    const next = root.querySelector('[data-carousel-next]');
    const step = () => {
      const first = track.firstElementChild;
      return first ? first.getBoundingClientRect().width + parseFloat(getComputedStyle(track).columnGap || 0) : track.clientWidth * 0.8;
    };
    const sync = () => {
      prev.disabled = track.scrollLeft < 4;
      next.disabled = track.scrollLeft + track.clientWidth >= track.scrollWidth - 4;
    };
    const move = (direction) => {
      const left = Math.max(0, Math.min(track.scrollWidth - track.clientWidth, track.scrollLeft + direction * step()));
      // Keep the buttons deterministic with Lenis and native scroll-snap.
      // Swiping the track still uses the browser's native snapping.
      track.scrollTo({ left, behavior: 'auto' });
      sync();
    };
    prev.addEventListener('click', () => move(-1));
    next.addEventListener('click', () => move(1));
    track.addEventListener('scroll', sync, { passive: true });
    new ResizeObserver(sync).observe(track);
    sync();
  });
}

// Share: copy the page link.
export function initCopy(L) {
  document.querySelectorAll('[data-copy]').forEach((btn) =>
    btn.addEventListener('click', async () => {
      try {
        await navigator.clipboard.writeText(btn.dataset.copy || location.href);
        btn.textContent = L.ui.detail.copied;
      } catch {
        /* clipboard blocked: nothing to do */
      }
    }),
  );
}
