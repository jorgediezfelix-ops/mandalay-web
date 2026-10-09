import { gsap } from 'gsap';

// The label's record: 33⅓ rpm, nudged by the scroll.
export function initEditorial({ lenis, reduced }) {
  // 33⅓ rpm ≈ 200°/s, nudged gently by scroll direction.
  const record = document.querySelector('[data-record]');
  if (record && !reduced) {
    let angle = 0;
    let visible = false;
    new IntersectionObserver(([e]) => (visible = e.isIntersecting)).observe(record);
    gsap.ticker.add((_, dt) => {
      if (!visible) return;
      const v = lenis?.velocity ?? 0;
      angle += (dt / 1000) * (200 + Math.min(Math.abs(v) * 6, 120)) * (v < -0.5 ? -1 : 1);
      record.style.transform = `rotate(${angle % 360}deg)`;
    });
  }
}
