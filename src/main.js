import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger.js';
import { SplitText } from 'gsap/SplitText.js';
import Lenis from 'lenis';
import { CONFIG } from './config.js';
import { device, nextFrame } from './utils/device.js';
import { initTracking } from './utils/track.js';
import { loadPhoto } from './hero/photos.js';
import { AudioEngine } from './audio/AudioEngine.js';
import { initCursor, initMagnetic, initMenu, initClock } from './fx/interactions.js';
import { initReveals, initMarquees, initBreaks } from './fx/scroll.js';
import { initDivisions } from './sections/divisions.js';
import { initEcosystem } from './sections/ecosystem.js';
import { initPortraits } from './sections/artists.js';
import { initTours } from './sections/tours.js';
import { initProduction } from './sections/production.js';
import { initRentals } from './sections/rentals.js';
import { initEditorial } from './sections/editorial.js';
import { initLeads, setContactType, applyPrefill } from './sections/leads.js';
import { initFilters, initChipFilters, initTabs, initCarousels, initCopy } from './sections/filters.js';
import { initWizards, initBuilders } from './sections/wizard.js';
import { initSearch } from './sections/search.js';

gsap.registerPlugin(ScrollTrigger, SplitText);

const html = document.documentElement;
const lang = html.lang.startsWith('en') ? 'en' : 'es';
// Touch devices use the static, native-scroll presentation; desktop retains motion.
const reduced = device.reducedMotion || device.touch;
const isHome = !!document.querySelector('[data-hero]');
const quick = reduced || !isHome || html.classList.contains('is-return');
html.dataset.tier = device.tier;

// Start the heavy downloads immediately, in parallel with fonts (the WebGL hero lives on home only).
const dataP = import(`./data/${lang}.js`).then((m) => m.default);
const heroModP = isHome && !reduced && device.tier !== 'static' ? import('./hero/HeroDistortion.js') : null;
const photosP = isHome ? Promise.allSettled(CONFIG.heroImages.map(loadPhoto)) : Promise.resolve([]);

const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const expoOut = (t) => (t === 1 ? 1 : 1 - Math.pow(2, -10 * t));

// ── Smooth scroll ────────────────────────────────────────────
// Native scrolling on touch devices avoids competing scroll controllers in iOS Safari.
const lenis = reduced || device.touch ? null : new Lenis({ lerp: 0.085, smoothWheel: true });
if (device.touch) ScrollTrigger.config({ ignoreMobileResize: true });
if (lenis) {
  lenis.on('scroll', ScrollTrigger.update);
  gsap.ticker.add((t) => lenis.raf(t * 1000));
  gsap.ticker.lagSmoothing(0);
  lenis.stop();
}
if ('scrollRestoration' in history) history.scrollRestoration = 'manual';

const audio = new AudioEngine({ bpm: CONFIG.bpm });
let hero = null;
let menu = null;

// In-page navigation: smooth scroll that respects scroll-margin, moves focus and updates the URL.
function goTo(href, { focus = true, immediate = false, push = true } = {}) {
  const target = href === '#top' ? null : document.querySelector(href);
  if (href !== '#top' && !target) return;
  const offset = target ? -(parseFloat(getComputedStyle(target).scrollMarginTop) || 0) : 0;
  if (lenis) {
    // Native hash navigation can move the page before Lenis updates its position.
    // Use the actual document position and refresh dimensions after pinned layouts.
    lenis.resize();
    const destination = target ? target.getBoundingClientRect().top + window.scrollY : 0;
    lenis.scrollTo(destination, { offset, immediate, duration: 1.6, easing: expoOut, force: true });
  }
  else if (target) target.scrollIntoView();
  else window.scrollTo(0, 0);
  if (focus && target) {
    if (!target.matches('a, button, input, select, textarea, [tabindex]')) target.tabIndex = -1;
    target.focus({ preventScroll: true });
  }
  if (push && location.hash !== href) history.pushState(null, '', href === '#top' ? location.pathname + location.search : href);
  // Tabs, catalogue filters and the contact router react to the anchor (#s-05-08 → Rigging).
  window.dispatchEvent(new CustomEvent('mdl:hash', { detail: href }));
}

// CTAs carry their context to the page they open: contact area + note, and form prefill values.
document.addEventListener('click', (e) => {
  const a = e.target.closest('a[data-contact-note], a[data-prefill]');
  if (!a) return;
  try {
    if (a.dataset.contactNote) sessionStorage.setItem('mdl-contact', JSON.stringify({ type: a.dataset.contactType, note: a.dataset.contactNote }));
    if (a.dataset.prefill) sessionStorage.setItem('mdl-prefill', a.dataset.prefill);
  } catch {
    /* storage unavailable: the ?area= deep link still preselects the area */
  }
});

// Links to an anchor of the current page (#s-02-08, /booking/#s-02-08, /contacto/?area=venues#s-12-02)
// scroll in place instead of reloading.
document.addEventListener('click', (e) => {
  const a = e.target.closest('a[href]');
  if (!a || e.defaultPrevented || a.target || e.metaKey || e.ctrlKey || e.shiftKey) return;
  const u = new URL(a.href, location.href);
  if (u.origin !== location.origin || u.pathname !== location.pathname || u.hash.length < 2) return;
  const href = u.hash;
  const area = u.searchParams.get('area');
  const exists = href === '#top' || document.querySelector(href);
  if (!exists && !(area && document.querySelector('[data-contact-form]'))) return;
  e.preventDefault();
  if (area || a.dataset.contactType) setContactType(area ?? a.dataset.contactType, a.dataset.contactNote);
  if (a.dataset.prefill) {
    try {
      applyPrefill(JSON.parse(a.dataset.prefill));
      sessionStorage.removeItem('mdl-prefill');
    } catch {
      /* malformed prefill */
    }
  }
  const target = exists ? href : '#s-12-02';
  if (menu?.open) {
    menu.close({ restoreFocus: false });
    setTimeout(() => goTo(target), 450);
  } else {
    goTo(target);
  }
});
window.addEventListener('popstate', () => goTo(location.hash || '#top', { focus: false, push: false }));
window.addEventListener('hashchange', () => goTo(location.hash || '#top', { focus: false, immediate: true, push: false }));

// Size single-line wordmarks to fill their container exactly.
function fitWords() {
  document.querySelectorAll('[data-fit]').forEach((el) => {
    el.style.fontSize = '100px';
    const ratio = el.parentElement.clientWidth / el.scrollWidth;
    el.style.fontSize = `${Math.floor(100 * ratio * 100) / 100}px`;
  });
}

function initSound(L) {
  const btn = document.querySelector('[data-sound]');
  if (!btn) return;
  if (!audio.supported) {
    btn.hidden = true;
    return;
  }
  btn.addEventListener('click', async () => {
    const on = btn.getAttribute('aria-pressed') !== 'true';
    btn.setAttribute('aria-pressed', String(on));
    html.classList.toggle('sound-on', on);
    if (on) await audio.start();
    else audio.stop();
  });
  gsap.ticker.add(() => {
    if (audio.on) btn.style.setProperty('--lvl', audio.level().toFixed(3));
  });
}

async function initHero(scenes) {
  const root = document.querySelector('[data-hero]');
  const canvas = root.querySelector('[data-hero-canvas]');
  const label = root.querySelector('[data-scene-label]');
  const setLabel = (i, s) => {
    if (label) label.textContent = `${String(i + 1).padStart(2, '0')}/${String(scenes.length).padStart(2, '0')} — ${s.label}`;
  };
  const useStatic = () => html.classList.add('hero-static');
  if (scenes.length) setLabel(0, scenes[0]);

  if (!heroModP || !scenes.length) useStatic();
  else {
    try {
      const { HeroDistortion } = await heroModP;
      hero = new HeroDistortion({ canvas, root, scenes, tier: device.tier, audio, onSceneChange: setLabel, onFail: useStatic });
    } catch (err) {
      console.warn('[MANDALAY] WebGL hero unavailable, using still image.', err);
      useStatic();
    }
  }

  ScrollTrigger.create({ trigger: root, start: 'top top', end: 'bottom top', onUpdate: (self) => hero?.setScroll(self.progress) });
  if (!reduced) {
    gsap.to(root.querySelector('[data-hero-media]'), { yPercent: 24, ease: 'none', scrollTrigger: { trigger: root, start: 'top top', end: 'bottom top', scrub: true } });
    gsap.to(root.querySelector('.hero__inner'), { yPercent: -10, opacity: 0, ease: 'none', scrollTrigger: { trigger: root, start: 'top top', end: '85% top', scrub: true } });
  }
}

function finish(loader) {
  clearTimeout(window.__mdlBoot);
  loader?.remove();
  lenis?.start();
  html.classList.remove('boot-failed');
  html.classList.add('is-ready');
  try {
    sessionStorage.setItem('mdl-intro', '1');
  } catch {
    /* private mode */
  }
  ScrollTrigger.refresh();
  if (location.hash.length > 1) {
    // Deep link: jump now, then re-align after late layout changes (pin spacers, full load)
    // unless the visitor has already started scrolling.
    const hash = location.hash;
    const align = () => goTo(hash, { immediate: true, focus: false, push: false });
    let userMoved = false;
    const cancel = () => (userMoved = true);
    ['wheel', 'touchstart', 'keydown'].forEach((ev) => window.addEventListener(ev, cancel, { once: true, passive: true }));
    align();
    const again = () => !userMoved && location.hash === hash && align();
    ScrollTrigger.addEventListener('refresh', again);
    window.addEventListener('load', () => setTimeout(again, 50), { once: true });
    setTimeout(() => {
      again();
      ScrollTrigger.removeEventListener('refresh', again);
    }, 2500);
  }
}

function intro(loader) {
  const word = document.querySelector('[data-hero-word]');
  const chars = word ? SplitText.create(word, { type: 'chars', charsClass: 'char', aria: 'none' }).chars : [];
  fitWords();
  if (quick || !loader) {
    const items = document.querySelectorAll('[data-hero-in]');
    if (items.length) gsap.set(items, { opacity: 1, y: 0 });
    hero?.intro({ quick: true });
    finish(loader);
    return;
  }
  gsap
    .timeline({ onComplete: () => finish(loader) })
    .to(loader.querySelectorAll('[data-loader-fade]'), { opacity: 0, y: -24, duration: 0.5, ease: 'power2.in', stagger: 0.04 })
    .to(loader, { clipPath: 'inset(0% 0% 100% 0%)', duration: 1.1, ease: 'expo.inOut' }, '-=0.15')
    .add(() => hero?.intro(), '-=0.9')
    .from(chars, { yPercent: 108, duration: 1.3, ease: 'expo.out', stagger: 0.045 }, '-=0.7')
    .to('[data-hero-in]', { opacity: 1, y: 0, duration: 1.1, ease: 'expo.out', stagger: 0.06 }, '-=1.1');
}

async function boot() {
  initCursor();
  initClock();
  initTracking();
  menu = initMenu({ lenis });

  const loader = document.querySelector('[data-loader]');
  const countEl = loader?.querySelector('[data-loader-count]');
  const barEl = loader?.querySelector('[data-loader-bar]');
  const statusEl = loader?.querySelector('[data-loader-status]');
  const shown = { v: 0 };
  const progress = (p, text) => {
    if (!loader || quick) return;
    if (text) statusEl.textContent = text;
    gsap.to(shown, {
      v: p * 100,
      duration: 0.6,
      ease: 'power2.out',
      overwrite: true,
      onUpdate: () => {
        countEl.textContent = String(Math.round(shown.v)).padStart(3, '0');
        barEl.style.transform = `scaleX(${shown.v / 100})`;
      },
    });
  };

  const t0 = performance.now();
  const L = await dataP;
  progress(0.2);
  await Promise.race([document.fonts.ready, wait(2500)]);
  fitWords();
  progress(0.5, L.ui.loader.visuals);

  let scenes = (await Promise.race([photosP, wait(6000).then(() => [])]))
    .filter((r) => r.status === 'fulfilled')
    .map((r, i) => ({ ...r.value, label: ['Main stage', 'Warehouse', 'Laser room'][i] ?? `Scene ${i + 1}` }));
  if (isHome && !reduced && !scenes.length && device.tier !== 'static') {
    // No photos available: paint the generative scenes as a fallback.
    const { SCENES, paintScene } = await import('./hero/scenes.js');
    const width = device.tier === 'full' ? 2048 : 1440;
    for (const def of SCENES) {
      await nextFrame();
      scenes.push(paintScene(def, width));
    }
  }

  initSections(L);
  if (isHome) await initHero(scenes);
  progress(1, L.ui.loader.ready);
  if (!quick) await wait(Math.max(0, 900 - (performance.now() - t0)) + 350);
  intro(loader);

  // Refit only when viewport width changes, not when content height changes.
  let fittedWidth = html.clientWidth;
  window.addEventListener('resize', () => {
    const width = html.clientWidth;
    if (width === fittedWidth) return;
    fittedWidth = width;
    fitWords();
  }, { passive: true });
  document.fonts.addEventListener?.('loadingdone', fitWords);
  initPortraits();
  initSearch({ L, lenis, goTo });

  // ?debug exposes the runtime for QA — only on local hosts.
  if (/^(localhost|127\.0\.0\.1)$/.test(location.hostname) && new URLSearchParams(location.search).has('debug')) {
    window.MANDALAY = { lenis, hero, audio, goTo };
  }
}

function initSections(L) {
  initSound(L);
  initDivisions();
  if (!device.touch) initEcosystem();
  initTours({ reduced });
  initProduction({ audio, reduced, L });
  initLeads({ L, goTo });
  initWizards({ L, reduced });
  initBuilders({ L });
  initFilters({ reduced });
  initChipFilters();
  initTabs();
  initCarousels({ reduced });
  initCopy(L);
  initRentals({ L, lenis, goTo });
  initEditorial({ lenis, reduced });
  initMagnetic();
  initReveals({ reduced });
  initMarquees({ lenis, reduced });
  initBreaks({ reduced });
}

boot().catch((err) => {
  console.error('[MANDALAY] boot failed', err);
  html.classList.add('boot-failed');
  document.querySelector('[data-loader]')?.remove();
  lenis?.start();
});
