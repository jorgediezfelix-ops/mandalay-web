// Analytics hook. Elements with data-track="event_name" (and data-track-*="value" props)
// are reported on click. Works with GA4 (gtag) or Plausible if either is added later;
// until then events are only dispatched as a DOM event, so nothing leaves the browser.
export function track(name, props = {}) {
  window.gtag?.('event', name, props);
  window.plausible?.(name, { props });
  window.dispatchEvent(new CustomEvent('mdl:track', { detail: { name, props } }));
}

export function initTracking() {
  document.addEventListener('click', (e) => {
    const el = e.target.closest('[data-track]');
    if (!el) return;
    const props = {};
    for (const [k, v] of Object.entries(el.dataset)) {
      if (k.startsWith('track') && k !== 'track') props[k.slice(5).replace(/^./, (c) => c.toLowerCase())] = v;
    }
    track(el.dataset.track, props);
  });
}
