// Roster placeholders: rim-lit silhouettes painted on idle time, one per slot, only when the
// roster gets close to the viewport. Encoded with toBlob (async) to keep the main thread free.
const idle = window.requestIdleCallback || ((cb) => setTimeout(cb, 16));

export function initPortraits() {
  const imgs = [...document.querySelectorAll('[data-portrait]')];
  if (!imgs.length) return;
  new IntersectionObserver(
    async ([e], io) => {
      if (!e.isIntersecting) return;
      io.disconnect();
      const { paintPortrait } = await import('../hero/scenes.js');
      const next = (i) => {
        if (i >= imgs.length) return;
        idle(() => {
          const canvas = paintPortrait(i);
          canvas.toBlob(
            (blob) => {
              if (blob) imgs[i].src = URL.createObjectURL(blob);
              canvas.width = canvas.height = 0;
              next(i + 1);
            },
            'image/jpeg',
            0.82,
          );
        });
      };
      next(0);
    },
    { rootMargin: '100% 0px' },
  ).observe(imgs[0].closest('[data-roster]'));
}
