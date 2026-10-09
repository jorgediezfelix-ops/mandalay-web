import { gsap } from 'gsap';

// "One network" — the artist's path through every division: a pinned horizontal journey on
// desktop, a vertical sequence on small screens (panels are rendered statically).
export function initEcosystem() {
  const root = document.querySelector('[data-eco]');
  const track = root?.querySelector('[data-eco-track]');
  if (!track) return;
  const bar = root.querySelector('[data-eco-bar]');
  const counter = root.querySelector('[data-eco-count]');
  const dot = root.querySelector('[data-eco-dot]');
  const panels = [...track.querySelectorAll('.eco-panel')];

  gsap.matchMedia().add('(min-width: 900px) and (prefers-reduced-motion: no-preference)', () => {
    const distance = () => track.scrollWidth - window.innerWidth;
    const tween = gsap.to(track, {
      x: () => -distance(),
      ease: 'none',
      scrollTrigger: {
        trigger: root,
        start: 'top top',
        end: () => `+=${distance()}`,
        pin: true,
        scrub: 1,
        invalidateOnRefresh: true,
        onUpdate: (self) => {
          const p = self.progress;
          bar.style.transform = `scaleX(${p})`;
          dot.style.left = `${p * 100}%`;
          counter.textContent = String(Math.min(panels.length, Math.max(1, Math.ceil(p * panels.length + 0.001)))).padStart(2, '0');
        },
      },
    });
    panels.forEach((panel) => {
      gsap.from(panel.querySelector('.eco-panel__name'), {
        xPercent: 18,
        opacity: 0.15,
        ease: 'none',
        scrollTrigger: { trigger: panel, containerAnimation: tween, start: 'left 95%', end: 'left 45%', scrub: true },
      });
    });
    return () => gsap.set(track, { clearProps: 'transform' });
  });
}
