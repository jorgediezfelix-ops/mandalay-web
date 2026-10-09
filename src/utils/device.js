// Capability detection → one of three rendering tiers.
//   full   — desktop with a fine pointer: full flow-map, RGB split, DPR up to 1.5
//   lite   — touch or low-power hardware: DPR 1, smaller flow field, ghost pointer, 30 fps
//   static — reduced motion or no WebGL2: still image, no GPU loop
const mq = (q) => window.matchMedia(q).matches;

function hasWebGL2() {
  try {
    const c = document.createElement('canvas');
    const gl = c.getContext('webgl2');
    gl?.getExtension('WEBGL_lose_context')?.loseContext();
    return !!gl;
  } catch {
    return false;
  }
}

const reducedMotion = mq('(prefers-reduced-motion: reduce)');
const finePointer = mq('(hover: hover) and (pointer: fine)');
const cores = navigator.hardwareConcurrency || 4;
const memory = navigator.deviceMemory || 8;
const saveData = navigator.connection?.saveData === true;
const lowPower = cores < 4 || memory < 4 || saveData;
const webgl = hasWebGL2();

export const device = {
  reducedMotion,
  finePointer,
  touch: !finePointer,
  lowPower,
  webgl,
  tier: !webgl || reducedMotion ? 'static' : !finePointer || lowPower ? 'lite' : 'full',
};

// Yield so the loader can paint; the timeout keeps boot moving in background tabs,
// where requestAnimationFrame is paused.
export const nextFrame = () =>
  new Promise((r) => {
    requestAnimationFrame(() => r());
    setTimeout(r, 50);
  });
