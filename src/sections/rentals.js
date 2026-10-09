import { gsap } from 'gsap';
import { CONFIG } from '../config.js';
import { setContactType } from './leads.js';
import { track } from '../utils/track.js';

const KEY = 'mandalay.quote.v1';
const fill = (s, v) => s.replace(/\{(\w+)\}/g, (_, k) => v[k] ?? '');
const escHTML = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

// Equipment catalogue (rendered statically): category filters and a quote-request builder
// that hands the list to the contact form or to WhatsApp.
export function initRentals({ L, lenis, goTo }) {
  const t = L.sections.rentals;
  const filters = document.querySelector('[data-rent-filters]');
  const grid = document.querySelector('[data-rent-grid]');
  const bar = document.querySelector('[data-quote-bar]');
  const drawer = document.querySelector('[data-quote-drawer]');
  if (!grid || !bar || !drawer) return;

  const items = [...grid.querySelectorAll('.item')];
  const byCode = Object.fromEntries(items.map((it) => [it.dataset.code, it.dataset.name]));
  const quote = load(byCode);

  const selectCat = (btn) => {
    filters.querySelectorAll('[data-cat]').forEach((b) => b.setAttribute('aria-pressed', String(b === btn)));
    const cat = btn.dataset.cat;
    const show = items.filter((it) => cat === 'all' || it.dataset.cat === cat);
    items.forEach((it) => (it.hidden = !show.includes(it)));
    gsap.fromTo(show, { opacity: 0, y: 18 }, { opacity: 1, y: 0, duration: 0.6, ease: 'expo.out', stagger: 0.02 });
  };
  filters.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-cat]');
    if (btn) selectCat(btn);
  });
  // Deep links: #s-06-03 (a category of the architecture) or #item-AUD-01 (one product).
  const byHash = (hash) => {
    const btn = /^#s-06-/.test(hash) && filters.querySelector(hash);
    if (btn) selectCat(btn);
    const item = /^#item-/.test(hash) && grid.querySelector(hash);
    if (item?.hidden) selectCat(filters.querySelector('[data-cat="all"]'));
    if (item) item.classList.add('is-flash'), setTimeout(() => item.classList.remove('is-flash'), 1600);
  };
  if (location.hash) byHash(location.hash);
  window.addEventListener('mdl:hash', (e) => byHash(e.detail));
  window.addEventListener('hashchange', () => byHash(location.hash));

  const setQty = (code, q) => {
    q = Math.max(0, Math.min(99, q));
    q ? quote.set(code, q) : quote.delete(code);
    save(quote);
    sync();
    return q;
  };

  grid.addEventListener('click', (e) => {
    const item = e.target.closest('.item');
    const btn = e.target.closest('button');
    if (!item || !btn) return;
    const code = item.dataset.code;
    const q = quote.get(code) || 0;
    let next = q;
    if (btn.matches('[data-detail]')) return openSheet(item, btn);
    if (btn.matches('[data-add], [data-inc]')) next = setQty(code, q + 1);
    else if (btn.matches('[data-dec]')) next = setQty(code, q - 1);
    // keep keyboard focus on a control that still exists
    if (btn.matches('[data-add]')) {
      item.querySelector('[data-inc]').focus();
      track('rental_add', { code });
      // CSS `scale` animation: GSAP would fold the bar's CSS `translate` into an inline transform and pin it off-screen
      bar.classList.remove('is-pop');
      void bar.offsetWidth;
      bar.classList.add('is-pop');
    } else if (next === 0) item.querySelector('[data-add]').focus();
  });

  // ── Drawer ──
  const list = drawer.querySelector('[data-quote-list]');
  const count = bar.querySelector('[data-quote-count]');
  const modeSel = drawer.querySelector('#q-mode');
  const closeBtn = drawer.querySelector('[data-quote-close]');
  const background = [document.getElementById('main'), document.querySelector('.footer'), document.querySelector('.nav'), bar];
  let open = false;

  const setOpen = (next, { restore = true } = {}) => {
    if (open === next) return;
    open = next;
    drawer.inert = !open;
    drawer.classList.toggle('is-open', open);
    bar.setAttribute('aria-expanded', String(open));
    document.documentElement.classList.toggle('quote-open', open);
    background.forEach((el) => el && (el.inert = open));
    open ? lenis?.stop() : lenis?.start();
    if (open) closeBtn.focus();
    else if (restore) (quote.size ? bar : document.getElementById('rentals-title'))?.focus?.();
  };
  drawer.inert = true;
  bar.addEventListener('click', () => setOpen(!open));
  closeBtn.addEventListener('click', () => setOpen(false));
  drawer.querySelector('[data-quote-scrim]').addEventListener('click', () => setOpen(false));
  window.addEventListener('keydown', (e) => e.key === 'Escape' && open && setOpen(false));

  list.addEventListener('click', (e) => {
    const row = e.target.closest('[data-code]');
    const btn = e.target.closest('button');
    if (!row || !btn) return;
    const code = row.dataset.code;
    const q = quote.get(code) || 0;
    const kind = btn.matches('[data-inc]') ? 'inc' : btn.matches('[data-dec]') ? 'dec' : 'remove';
    const next = setQty(code, kind === 'inc' ? q + 1 : kind === 'dec' ? q - 1 : 0);
    const target = next ? list.querySelector(`[data-code="${code}"] [data-${kind}]`) : null;
    (target || closeBtn).focus();
  });

  const buildNote = () => {
    const dates = drawer.querySelector('#q-dates').value.trim();
    const city = drawer.querySelector('#q-city').value.trim();
    const services = [...drawer.querySelectorAll('[name="q-services"]:checked')].map((i) => i.value).join(', ');
    return [
      t.noteTitle,
      `${t.noteMode}: ${modeSel.value}`,
      dates ? `${t.noteDates}: ${dates}` : null,
      city ? `${t.noteCity}: ${city}` : null,
      services ? `${L.ui.rent.servicesNote}: ${services}` : null,
      '',
      ...[...quote].map(([code, q]) => `• ${q} × ${byCode[code]} (${code})`),
    ]
      .filter((l) => l !== null)
      .join('\n');
  };

  drawer.querySelector('[data-quote-send]').addEventListener('click', (e) => {
    if (!quote.size) return;
    const note = buildNote();
    if (document.querySelector('[data-contact-form]')) {
      setContactType('renta', note, [...quote]);
      setOpen(false, { restore: false });
      goTo('#contact', { focus: false });
      return;
    }
    // The form lives on the contact page: carry the request over and go there.
    try {
      sessionStorage.setItem('mdl-contact', JSON.stringify({ type: 'renta', note, items: [...quote] }));
    } catch {
      /* the ?area= link still preselects Rentals */
    }
    window.location.href = e.currentTarget.dataset.contactUrl;
  });
  drawer.querySelector('[data-quote-wa]')?.addEventListener('click', () => {
    if (!quote.size || !CONFIG.whatsapp) return;
    window.open(`https://wa.me/${CONFIG.whatsapp}?text=${encodeURIComponent(buildNote())}`, '_blank', 'noopener');
  });

  // 06.11 — product sheet in a dialog (the sheet markup ships inside each card).
  const sheet = document.querySelector('[data-sheet]');
  const sheetBody = sheet?.querySelector('[data-sheet-body]');
  let sheetItem = null;
  let sheetOpener = null;
  const closeSheet = () => {
    if (!sheetItem) return;
    sheet.classList.remove('is-open');
    background.forEach((el) => el && (el.inert = false));
    lenis?.start();
    setTimeout(() => (sheet.hidden = true), 350);
    sheetItem = null;
    sheetOpener?.focus();
  };
  function openSheet(item, opener) {
    if (!sheet) return;
    sheetItem = item;
    sheetOpener = opener;
    sheetBody.innerHTML = item.querySelector('[data-detail-body]').innerHTML;
    sheetBody.querySelector('.sheet__name')?.setAttribute('id', 'sheet-title');
    sheet.hidden = false;
    void sheet.offsetWidth; // start the transition from the hidden state
    sheet.classList.add('is-open');
    background.forEach((el) => el && (el.inert = true));
    lenis?.stop();
    sheet.querySelector('.sheet__close').focus();
    track('product_view', { code: item.dataset.code });
  }
  sheet?.querySelectorAll('[data-sheet-close]').forEach((b) => b.addEventListener('click', closeSheet));
  sheet?.querySelector('[data-sheet-add]').addEventListener('click', () => {
    if (!sheetItem) return;
    const code = sheetItem.dataset.code;
    setQty(code, (quote.get(code) || 0) + 1);
    track('rental_add', { code, from: 'sheet' });
    closeSheet();
  });
  window.addEventListener('keydown', (e) => e.key === 'Escape' && sheetItem && closeSheet());

  function sync() {
    let total = 0;
    items.forEach((it) => {
      const q = quote.get(it.dataset.code) || 0;
      total += q;
      it.classList.toggle('is-added', q > 0);
      it.querySelector('[data-qty]').textContent = q;
    });
    count.textContent = total;
    bar.classList.toggle('is-visible', total > 0);
    list.innerHTML = quote.size
      ? [...quote]
          .map(([code, q]) => {
            const name = escHTML(byCode[code]);
            return `<li data-code="${code}">
          <span class="mono">${code}</span>
          <span class="q-name">${name}</span>
          <span class="stepper stepper--sm">
            <button type="button" data-dec aria-label="${escHTML(t.dec)}: ${name}">−</button>
            <output>${q}</output>
            <button type="button" data-inc aria-label="${escHTML(t.inc)}: ${name}">+</button>
          </span>
          <button type="button" class="q-remove" data-remove aria-label="${escHTML(fill(t.remove, { name: byCode[code] }))}">×</button>
        </li>`;
          })
          .join('')
      : `<li class="q-empty">${escHTML(t.empty)}</li>`;
    drawer.querySelectorAll('[data-quote-send], [data-quote-wa]').forEach((b) => (b.disabled = !quote.size));
  }
  sync();
}

function load(byCode) {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) || '{}');
    return new Map(
      Object.entries(raw)
        .map(([c, q]) => [c, Math.floor(Number(q))])
        .filter(([c, q]) => byCode[c] && Number.isInteger(q) && q > 0 && q < 100),
    );
  } catch {
    return new Map();
  }
}

function save(quote) {
  try {
    localStorage.setItem(KEY, JSON.stringify(Object.fromEntries(quote)));
  } catch {
    /* storage unavailable — the request simply won't persist */
  }
}
