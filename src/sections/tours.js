import { gsap } from 'gsap';

// Routing map (SVG rendered at build time): arcs draw themselves on scroll and the city list
// lights up stop by stop.
export function initTours({ reduced }) {
  const svg = document.querySelector('[data-tour-map]');
  const list = document.querySelector('[data-tour-list]');
  if (!svg || !list) return;
  const arcs = [...svg.querySelectorAll('.map__arc')];
  const cities = [...svg.querySelectorAll('.map__city')];
  const stops = [...list.querySelectorAll('.stop')];
  const lengths = arcs.map((a) => a.getTotalLength());

  const setActive = (n) => {
    cities.forEach((c, i) => c.classList.toggle('is-on', i <= n));
    stops.forEach((s, i) => {
      s.classList.toggle('is-on', i <= n);
      s.classList.toggle('is-current', i === n);
    });
  };
  if (reduced) {
    setActive(cities.length - 1);
    return;
  }
  arcs.forEach((a, i) => {
    a.style.strokeDasharray = `${lengths[i]} ${lengths[i]}`;
    a.style.strokeDashoffset = lengths[i];
  });

  const total = lengths.reduce((a, b) => a + b, 0);
  const state = { p: 0 };
  gsap.to(state, {
    p: 1,
    ease: 'none',
    scrollTrigger: { trigger: svg.closest('.tour'), start: 'top 70%', end: 'bottom 60%', scrub: 0.8 },
    onUpdate: () => {
      let remain = state.p * total;
      let reached = 0;
      arcs.forEach((a, i) => {
        const l = Math.max(0, Math.min(lengths[i], remain));
        a.style.strokeDashoffset = lengths[i] - l;
        if (l >= lengths[i] - 0.5) reached = i + 1;
        remain -= lengths[i];
      });
      setActive(state.p > 0.001 ? reached : -1);
    },
  });
  setActive(-1);
}
