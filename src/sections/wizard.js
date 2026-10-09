import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger.js';

const pad = (n) => String(n).padStart(2, '0');
const fill = (s, v) => s.replace(/\{(\w+)\}/g, (_, k) => v[k] ?? '');

// 02.08 — booking request in seven steps. The markup is one long form (it works without JS);
// here each step becomes a screen with validation, a progress rail and a review before sending.
export function initWizards({ L, reduced }) {
  document.querySelectorAll('form[data-wizard]').forEach((form) => {
    const steps = [...form.querySelectorAll('[data-step]')];
    const rail = [...form.querySelectorAll('[data-rail]')];
    const prev = form.querySelector('[data-wizard-prev]');
    const next = form.querySelector('[data-wizard-next]');
    const count = form.querySelector('[data-wizard-count]');
    const foot = form.querySelector('[data-form-foot]');
    const review = form.querySelector('[data-wizard-review]');
    const last = steps.length - 1;
    let i = 0;

    const labelOf = (el) => (el.closest('fieldset.field--pick')?.querySelector('legend') ?? form.querySelector(`label[for="${el.id}"]`))?.textContent.replace('*', '').trim() ?? el.name;

    const renderReview = () => {
      const rows = [];
      steps.slice(0, last).forEach((s, n) => {
        const seen = new Map();
        s.querySelectorAll('input, select, textarea').forEach((el) => {
          if ((el.type === 'radio' || el.type === 'checkbox') && !el.checked) return;
          if (!el.value) return;
          const k = labelOf(el);
          seen.set(k, seen.has(k) ? `${seen.get(k)}, ${el.value}` : el.value);
        });
        if (seen.size) rows.push(`<div><dt class="mono">${pad(n + 1)} — ${L.forms.steps[n]}</dt><dd>${[...seen].map(([k, v]) => `${k}: ${v}`).join(' · ').replace(/</g, '&lt;')}</dd></div>`);
      });
      review.querySelector('dl').innerHTML = rows.join('');
      review.hidden = !rows.length;
    };

    const go = (n, { focus = true } = {}) => {
      i = Math.max(0, Math.min(last, n));
      steps.forEach((s, j) => (s.hidden = j !== i));
      rail.forEach((r, j) => {
        r.classList.toggle('is-done', j < i);
        r.classList.toggle('is-current', j === i);
      });
      prev.disabled = i === 0;
      next.hidden = i === last;
      foot.hidden = i !== last;
      count.textContent = `${fill(L.forms.stepOf, { n: i + 1, total: steps.length })}`;
      if (i === last) renderReview();
      if (!reduced) gsap.fromTo(steps[i], { opacity: 0, x: 24 }, { opacity: 1, x: 0, duration: 0.6, ease: 'expo.out' });
      if (focus) {
        if (form.getBoundingClientRect().top < 0) form.scrollIntoView({ block: 'start' });
        steps[i].querySelector('input, select, textarea')?.focus({ preventScroll: true });
      }
      ScrollTrigger.refresh();
    };

    const valid = () => {
      for (const el of steps[i].querySelectorAll('input, select, textarea')) {
        if (!el.checkValidity()) {
          el.reportValidity();
          return false;
        }
      }
      return true;
    };

    next.addEventListener('click', () => valid() && go(i + 1));
    prev.addEventListener('click', () => go(i - 1));
    rail.forEach((r, j) =>
      r.addEventListener('click', () => {
        if (j < i || (j === i + 1 && valid())) go(j);
      }),
    );
    // Enter on a field moves forward instead of submitting half a request.
    form.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && i < last && e.target.matches('input:not([type="checkbox"]):not([type="radio"]), select')) {
        e.preventDefault();
        next.click();
      }
    });
    form.addEventListener('reset', () => setTimeout(() => go(0, { focus: false })));
    form._wizard = { show: (el) => go(steps.findIndex((s) => s.contains(el)), { focus: false }) };
    form.classList.add('is-stepped');
    go(0, { focus: false });
  });
}

// 07.13 / 08.10 — builders: the summary follows every choice.
export function initBuilders({ L }) {
  document.querySelectorAll('form[data-builder]').forEach((form) => {
    const rows = [...form.querySelectorAll('[data-sum]')];
    const count = form.querySelector('[data-builder-count]');
    const update = () => {
      let n = 0;
      rows.forEach((row) => {
        const vals = [...form.querySelectorAll(`[name="${row.dataset.sum}"]:checked`)].map((el) => el.value);
        n += vals.length;
        row.querySelector('dd').textContent = vals.join(' · ') || '—';
        row.classList.toggle('is-set', vals.length > 0);
      });
      count.textContent = fill(L.forms.selected, { n });
    };
    form.addEventListener('change', update);
    form.addEventListener('reset', () => setTimeout(update));
    update();
  });
}
