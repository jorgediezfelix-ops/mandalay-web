import { gsap } from 'gsap';

// Division index (rendered statically). On hover devices a cursor-following preview whose
// tilt follows the pointer's horizontal velocity; images load only when the list approaches.
export function initDivisions() {
  const list = document.querySelector('[data-div-list]');
  const preview = document.querySelector('[data-div-preview]');
  if (!list || !preview || !window.matchMedia('(hover: hover) and (pointer: fine)').matches) return;

  const rows = [...list.querySelectorAll('.div-row')];
  preview.innerHTML = rows
    .map((r) => `<img data-src="${r.querySelector('.div-row__thumb img')?.getAttribute('src') ?? ''}" alt="" decoding="async">`)
    .join('');
  const imgs = [...preview.querySelectorAll('img')];
  new IntersectionObserver(
    ([e], io) => {
      if (!e.isIntersecting) return;
      imgs.forEach((i) => i.dataset.src && !i.src && (i.src = i.dataset.src));
      io.disconnect();
    },
    { rootMargin: '50% 0px' },
  ).observe(list);

  gsap.set(preview, { xPercent: -50, yPercent: -50 });
  const xTo = gsap.quickTo(preview, 'x', { duration: 0.75, ease: 'power3' });
  const yTo = gsap.quickTo(preview, 'y', { duration: 0.75, ease: 'power3' });
  const rTo = gsap.quickTo(preview, 'rotation', { duration: 1, ease: 'power3' });
  let lastX = 0;
  let active = -1;

  list.addEventListener('pointermove', (e) => {
    xTo(e.clientX);
    yTo(e.clientY);
    rTo(gsap.utils.clamp(-14, 14, (e.clientX - lastX) * 0.7));
    lastX = e.clientX;
  });
  rows.forEach((row, i) => {
    row.addEventListener('pointerenter', (e) => {
      if (active === -1) {
        gsap.set(preview, { x: e.clientX, y: e.clientY });
        lastX = e.clientX;
      }
      preview.classList.add('is-on');
      imgs.forEach((img, j) => {
        img.classList.toggle('is-active', j === i);
        img.style.zIndex = j === i ? 2 : j === active ? 1 : 0;
      });
      active = i;
    });
  });
  list.addEventListener('pointerleave', () => {
    preview.classList.remove('is-on');
    active = -1;
  });
}
