import { gsap } from 'gsap';
import { CONFIG } from '../config.js';
import { CONTACT_TYPES } from '../data/shared.js';
import { track } from '../utils/track.js';

// A. CRM — every form on the site creates a lead with a reference such as MDLY-LEAD-2026-00241
// (plus MDLY-BKG-2026-XXXX for booking requests), its source form and page, status NEW and UTM data.
// The reference is generated here so the visitor can quote it; the CRM keeps it as the external id.

const fill = (s, v) => s.replace(/\{(\w+)\}/g, (_, k) => v[k] ?? '');
const digits = (n) => {
  const a = new Uint32Array(1);
  crypto.getRandomValues(a);
  return String(a[0] % 10 ** n).padStart(n, '0');
};
export const leadRef = (kind = 'LEAD', n = 5) => `MDLY-${kind}-${new Date().getFullYear()}-${digits(n)}`;

let router = null;
let goToRef = null;

// Lets any CTA preselect a department and prefill the message (and the rental quote items).
export function setContactType(type, note, items) {
  router?.set(type, note, items);
}

// Values carried from another page (data-prefill on the link) fill empty fields of any form.
export function applyPrefill(values, scope = document) {
  if (!values) return;
  scope.querySelectorAll('form[data-lead-form]').forEach((form) => {
    for (const [name, value] of Object.entries(values)) {
      const els = [...form.querySelectorAll(`[name="${CSS.escape(name)}"]`)].filter((el) => !el.disabled);
      els.forEach((el) => {
        if (el.type === 'radio' || el.type === 'checkbox') el.checked = el.value === value || el.checked;
        else if (el.tagName === 'SELECT') {
          if ([...el.options].some((o) => o.value === value)) el.value = value;
        } else if (!el.value) el.value = value;
        el.dispatchEvent(new Event('change', { bubbles: true }));
      });
    }
  });
}

export function initLeads({ L, goTo }) {
  goToRef = goTo;
  const forms = [...document.querySelectorAll('form[data-lead-form]')];
  if (!forms.length) return;
  const routerForm = document.querySelector('form[data-contact-form]');
  if (routerForm) router = initRouter(routerForm, L);
  forms.forEach((form) => wire(form, L));
  try {
    const carried = JSON.parse(sessionStorage.getItem('mdl-prefill') || 'null');
    sessionStorage.removeItem('mdl-prefill');
    applyPrefill(carried);
  } catch {
    /* nothing carried over */
  }
}

// Serialises a form; repeated names (checkbox groups) are joined.
function collect(form) {
  const data = {};
  for (const [k, v] of new FormData(form).entries()) {
    if (typeof v !== 'string' || !v.trim()) continue;
    data[k] = data[k] ? `${data[k]}, ${v}` : v.trim();
  }
  delete data._gotcha;
  return data;
}

function wire(form, L) {
  const C = L.contact;
  const status = form.querySelector('[data-form-status]');
  const renderedAt = Date.now();
  let started = false;
  const source = form.dataset.leadForm;

  form.addEventListener('input', () => {
    if (started) return;
    started = true;
    track('form_start', { form: source });
  });

  const say = (text, ok = false) => {
    status.textContent = text;
    form.classList.toggle('is-sent', ok);
  };

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (form.elements._gotcha?.value) return;
    const email = form.elements.email;
    const phone = form.elements.phone;
    if (email && phone && !email.value.trim() && !phone.value.trim()) {
      say(C.status.needReach);
      form._wizard?.show(email);
      email.focus();
      track('form_error', { form: source, field: 'reach' });
      return;
    }
    say('');
    if (phone) {
      const p = phone.value.trim();
      phone.setCustomValidity(p && (p.replace(/\D/g, '').length < 7 || /[^0-9+()\s.-]/.test(p)) ? C.status.badPhone : '');
    }
    const invalid = form.querySelector(':invalid:not(fieldset)');
    if (invalid) {
      form._wizard?.show(invalid);
      invalid.reportValidity();
      track('form_error', { form: source, field: invalid.name ?? '' });
      return;
    }
    if (Date.now() - renderedAt < 3000) {
      say(C.status.tooFast);
      return;
    }

    const data = collect(form);
    const service = data.service || data.type || 'general';
    const area = C.types[service] ?? service;
    const params = new URLSearchParams(location.search);
    const ref = leadRef();
    Object.assign(data, {
      lead_id: ref,
      ...(service === 'booking' && { booking_ref: leadRef('BKG', 4) }),
      status: 'NEW',
      service,
      area,
      source,
      page_url: location.href,
      referrer: document.referrer,
      ts: new Date().toISOString(),
      ...Object.fromEntries(['utm_source', 'utm_medium', 'utm_campaign', 'gclid', 'fbclid'].filter((k) => params.get(k)).map((k) => [k, params.get(k)])),
      ...(form._quote?.length && { quote_items: JSON.stringify(Object.fromEntries(form._quote)) }),
    });

    const submit = form.querySelector('[type="submit"]');
    submit.disabled = true;
    say(C.status.sending);
    const first = (data.name ?? '').split(' ')[0];
    try {
      if (CONFIG.formEndpoint) {
        const res = await fetch(CONFIG.formEndpoint, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
          body: JSON.stringify(data),
        });
        if (!res.ok) throw new Error(res.statusText);
        say(fill(C.status.sent, { name: first, area, ref }), true);
        track('generate_lead', { form: source, service, lang: data.lang, budget: data.budget ?? data.fee ?? '', has_quote: !!form._quote?.length });
        form.reset();
        form._quote = null;
      } else if (CONFIG.email) {
        const body = Object.entries(data)
          .filter(([k]) => !['message', 'page_url', 'referrer', 'ts', 'privacy_consent'].includes(k))
          .map(([k, v]) => `${k}: ${v}`)
          .join('\n');
        const subject = `${ref} · ${area} · ${data.name}`.replace(/[\r\n]+/g, ' ');
        window.location.href = `mailto:${CONFIG.email}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(`${body}\n\n${data.message ?? ''}`)}`;
        say(fill(C.status.mailto, { ref }));
        track('generate_lead', { form: source, service, lang: data.lang, channel: 'mailto' });
      } else {
        say(C.status.demo);
      }
    } catch {
      say(C.status.error);
      track('form_error', { form: source, field: 'network' });
    } finally {
      submit.disabled = false;
    }
  });
}

// 12.02 — Intelligent Contact Router: one department at a time, with its own fields.
function initRouter(form, L) {
  const types = form.querySelector('[data-contact-types]');
  const blocks = [...form.querySelectorAll('[data-dept]')];
  const message = form.querySelector('textarea[name="message"]');
  let autoNote = '';

  const show = (type, animate = true) => {
    blocks.forEach((b) => {
      const on = b.dataset.dept === type;
      b.hidden = !on;
      b.disabled = !on;
      if (on && animate) gsap.from(b.querySelectorAll('.field'), { opacity: 0, y: 12, duration: 0.5, ease: 'expo.out', stagger: 0.03 });
    });
  };
  types.addEventListener('change', (e) => {
    show(e.target.value);
    track('contact_area_select', { area: e.target.value });
  });

  const api = {
    set(type, note, items) {
      const input = types.querySelector(`input[value="${type}"]`);
      if (input && !input.checked) {
        input.checked = true;
        show(type);
      }
      if (note && (!message.value.trim() || message.value === autoNote)) {
        message.value = note;
        autoNote = note;
      }
      if (items) form._quote = items;
    },
  };

  // Deep links: /contacto/?area=venues · #s-12-09 (the spec module of a department).
  const byHash = (hash) => {
    const input = types.querySelector(`input[data-n="${hash.replace(/^#s-(\d+)-(\d+)$/, '$1.$2')}"]`);
    if (!input) return false;
    api.set(input.value);
    goToRef?.('#s-12-02', { focus: false });
    return true;
  };
  const area = new URLSearchParams(location.search).get('area');
  if (CONTACT_TYPES.includes(area)) api.set(area);
  show(types.querySelector('input:checked')?.value ?? 'general', false);
  try {
    const carried = JSON.parse(sessionStorage.getItem('mdl-contact') || 'null');
    sessionStorage.removeItem('mdl-contact');
    if (carried && CONTACT_TYPES.includes(carried.type)) api.set(carried.type, carried.note, carried.items);
  } catch {
    /* nothing carried over */
  }
  if (location.hash) byHash(location.hash);
  window.addEventListener('hashchange', () => byHash(location.hash));
  window.addEventListener('mdl:hash', (e) => byHash(e.detail));
  return api;
}
