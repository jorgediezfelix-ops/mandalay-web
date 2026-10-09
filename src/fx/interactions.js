import { gsap } from 'gsap';

// Custom cursor: an exact dot and an inertial ring that grows over interactive
// elements and can carry a label (data-cursor="View").
export function initCursor() {
  const el = document.querySelector('[data-cursor-root]');
  if (!el) return;
  if (!window.matchMedia('(hover: hover) and (pointer: fine)').matches) {
    el.remove();
    return;
  }
  document.documentElement.classList.add('has-cursor');
  const dot = el.querySelector('.cursor__dot');
  const ring = el.querySelector('.cursor__ring');
  const label = el.querySelector('.cursor__label');
  const dx = gsap.quickTo(dot, 'x', { duration: 0.08, ease: 'power3' });
  const dy = gsap.quickTo(dot, 'y', { duration: 0.08, ease: 'power3' });
  const rx = gsap.quickTo(ring, 'x', { duration: 0.5, ease: 'power3' });
  const ry = gsap.quickTo(ring, 'y', { duration: 0.5, ease: 'power3' });

  window.addEventListener(
    'pointermove',
    (e) => {
      if (e.pointerType === 'touch') return;
      dx(e.clientX);
      dy(e.clientY);
      rx(e.clientX);
      ry(e.clientY);
      el.classList.add('is-visible');
    },
    { passive: true },
  );
  document.documentElement.addEventListener('pointerleave', () => el.classList.remove('is-visible'));
  window.addEventListener('pointerdown', () => el.classList.add('is-down'));
  window.addEventListener('pointerup', () => el.classList.remove('is-down'));

  document.addEventListener('pointerover', (e) => {
    const field = e.target.closest('input, textarea, select');
    const link = e.target.closest('a, button, label, [role="tab"]');
    let labelled = e.target.closest('[data-cursor]');
    // a plain link nested inside a labelled area (e.g. CTAs over the hero) wins
    if (labelled && link && labelled !== link && labelled.contains(link)) labelled = null;
    el.classList.toggle('is-field', !!field);
    el.classList.toggle('is-link', !!link && !labelled && !field);
    el.classList.toggle('is-label', !!labelled);
    label.textContent = labelled ? labelled.dataset.cursor : '';
  });
}

// Magnetic elements drift toward the pointer and spring back.
export function initMagnetic(scope = document) {
  if (!window.matchMedia('(hover: hover) and (pointer: fine)').matches) return;
  scope.querySelectorAll('[data-magnetic]').forEach((el) => {
    if (el._magnetic) return;
    el._magnetic = true;
    const strength = parseFloat(el.dataset.magnetic) || 0.32;
    const xTo = gsap.quickTo(el, 'x', { duration: 0.7, ease: 'elastic.out(1, 0.45)' });
    const yTo = gsap.quickTo(el, 'y', { duration: 0.7, ease: 'elastic.out(1, 0.45)' });
    el.addEventListener('pointermove', (e) => {
      const r = el.getBoundingClientRect();
      xTo((e.clientX - (r.left + r.width / 2)) * strength);
      yTo((e.clientY - (r.top + r.height / 2)) * strength);
    });
    el.addEventListener('pointerleave', () => {
      xTo(0);
      yTo(0);
    });
  });
}

// Full-screen menu: the page behind becomes inert while it's open, focus returns on close.
export function initMenu({ lenis }) {
  const menu = document.querySelector('[data-menu]');
  const toggle = document.querySelector('[data-menu-toggle]');
  if (!menu || !toggle) return null;
  const items = menu.querySelectorAll('.menu__link');
  const label = toggle.querySelector('span');
  const background = [document.getElementById('main'), document.querySelector('.footer'), document.querySelector('.nav__links'), document.querySelector('.nav__logo')];
  let open = false;

  const set = (next, { restoreFocus = true } = {}) => {
    if (open === next) return;
    open = next;
    toggle.setAttribute('aria-expanded', String(open));
    label.textContent = open ? toggle.dataset.labelClose : toggle.dataset.labelOpen;
    document.documentElement.classList.toggle('menu-open', open);
    menu.inert = !open;
    background.forEach((el) => el && (el.inert = open));
    if (open) {
      lenis?.stop();
      menu.scrollTop = 0;
      gsap.fromTo(menu, { clipPath: 'inset(0% 0% 100% 0%)' }, { clipPath: 'inset(0% 0% 0% 0%)', duration: 0.9, ease: 'expo.inOut' });
      gsap.fromTo(items, { yPercent: 110 }, { yPercent: 0, duration: 1, ease: 'expo.out', stagger: 0.035, delay: 0.3 });
      menu.querySelector('a')?.focus({ preventScroll: true });
    } else {
      lenis?.start();
      gsap.to(menu, { clipPath: 'inset(0% 0% 100% 0%)', duration: 0.7, ease: 'expo.inOut' });
      if (restoreFocus) toggle.focus({ preventScroll: true });
    }
  };

  menu.inert = true;
  toggle.addEventListener('click', () => set(!open));
  window.addEventListener('keydown', (e) => e.key === 'Escape' && set(false));
  return { close: (opts) => set(false, opts), get open() { return open; } };
}

// Each location uses its local clock; shared site clocks keep their existing zone.
export function initClock() {
  const els = document.querySelectorAll('[data-clock]');
  if (!els.length) return;
  const formats = new Map();
  const clocks = Array.from(els, (el) => {
    const zone = el.dataset.clockZone || 'America/Mexico_City';
    if (!formats.has(zone)) formats.set(zone, new Intl.DateTimeFormat('es-MX', {
      timeZone: zone,
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: false,
    }));
    return { el, fmt: formats.get(zone) };
  });
  const tick = () => {
    const now = new Date();
    clocks.forEach(({ el, fmt }) => (el.textContent = fmt.format(now)));
  };
  tick();
  setInterval(tick, 1000);
}
