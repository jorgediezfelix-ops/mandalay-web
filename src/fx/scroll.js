import { gsap } from 'gsap';
import { SplitText } from 'gsap/SplitText.js';

// Masked line reveals for headings, word-by-word exposure for statements,
// fade-ups and counters. Skipped entirely under prefers-reduced-motion.
export function initReveals({ reduced }) {
  if (reduced) return;

  document.querySelectorAll('[data-split]').forEach((el) => {
    SplitText.create(el, {
      type: 'lines',
      mask: 'lines',
      autoSplit: true,
      aria: 'none', // keep the real text readable by screen readers
      onSplit: (self) =>
        gsap.from(self.lines, {
          yPercent: 115,
          duration: 1.2,
          ease: 'expo.out',
          stagger: 0.08,
          scrollTrigger: { trigger: el, start: 'top 85%', once: true },
        }),
    });
  });

  document.querySelectorAll('[data-words]').forEach((el) => {
    const split = SplitText.create(el, { type: 'words', aria: 'none' });
    gsap.fromTo(
      split.words,
      { opacity: 0.14 },
      {
        opacity: 1,
        ease: 'none',
        stagger: 0.1,
        scrollTrigger: { trigger: el, start: 'top 82%', end: 'bottom 50%', scrub: true },
      },
    );
  });

  document.querySelectorAll('[data-reveal]').forEach((el) => {
    gsap.from(el, {
      y: 32,
      opacity: 0,
      duration: 1.2,
      ease: 'expo.out',
      delay: parseFloat(el.dataset.reveal) || 0,
      scrollTrigger: { trigger: el, start: 'top 85%', once: true },
    });
  });

  document.querySelectorAll('[data-stagger]').forEach((group) => {
    gsap.from(group.children, {
      y: 32,
      opacity: 0,
      duration: 1.1,
      ease: 'expo.out',
      stagger: 0.06,
      scrollTrigger: { trigger: group, start: 'top 85%', once: true },
    });
  });

  document.querySelectorAll('[data-count]').forEach((el) => {
    const end = parseFloat(el.dataset.count);
    const from = parseFloat(el.dataset.countFrom || 0);
    const obj = { v: from };
    gsap.to(obj, {
      v: end,
      duration: 2,
      ease: 'expo.out',
      scrollTrigger: { trigger: el, start: 'top 90%', once: true },
      onUpdate: () => (el.textContent = Math.round(obj.v)),
    });
  });

  document.querySelectorAll('[data-rule]').forEach((el) => {
    gsap.from(el, {
      scaleX: 0,
      transformOrigin: 'left center',
      duration: 1.6,
      ease: 'expo.inOut',
      scrollTrigger: { trigger: el, start: 'top 92%', once: true },
    });
  });
}

// Infinite marquee whose speed and direction follow the scroll velocity.
export function initMarquees({ lenis, reduced }) {
  document.querySelectorAll('[data-marquee]').forEach((m) => {
    const track = m.querySelector('[data-marquee-track]');
    track.innerHTML += track.innerHTML;
    if (reduced) return;
    const base = parseFloat(m.dataset.marquee) || 50;
    let half = track.scrollWidth / 2;
    let x = 0;
    let dir = -1;
    let visible = false;
    new ResizeObserver(() => (half = track.scrollWidth / 2)).observe(track);
    new IntersectionObserver(([e]) => (visible = e.isIntersecting)).observe(m);
    gsap.ticker.add((_, dt) => {
      if (!visible) return;
      const v = lenis?.velocity ?? 0;
      if (Math.abs(v) > 0.4) dir = v > 0 ? -1 : 1;
      const speed = base * (1 + Math.min(Math.abs(v) * 0.12, 8));
      x += (dir * speed * dt) / 1000;
      if (x <= -half) x += half;
      if (x > 0) x -= half;
      track.style.transform = `translate3d(${x}px,0,0)`;
    });
  });
}

// Full-bleed image breaks: a clip-path window that opens while the photo settles from 1.15×.
export function initBreaks({ reduced }) {
  if (reduced) return;
  document.querySelectorAll('[data-break]').forEach((el) => {
    const img = el.querySelector('img');
    gsap
      .timeline({ scrollTrigger: { trigger: el, start: 'top 90%', end: 'top 25%', scrub: true } })
      .fromTo(el, { clipPath: 'inset(14% 10% 14% 10%)' }, { clipPath: 'inset(0% 0% 0% 0%)', ease: 'none' }, 0)
      .fromTo(img, { scale: 1.15 }, { scale: 1, ease: 'none' }, 0);
  });
}
