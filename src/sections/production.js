import { gsap } from 'gsap';
import { PRODUCTION_IDS } from '../data/shared.js';

const FG = '236,235,230';
const SIGNAL = '255,74,28';
const TAU = Math.PI * 2;

// 05.04–05.11 — technical production: eight disciplines (panels rendered statically), each with its
// own live visualiser (FFT, moving heads, LED wall, generative visuals, truss wireframe, 3-phase
// scope, FX particles, multi-camera). Each tab carries its spec anchor, so #s-05-08 opens Rigging.
export function initProduction({ audio, reduced, L }) {
  const root = document.querySelector('[data-production]');
  if (!root) return;
  const tabs = root.querySelector('[data-prod-tabs]');
  const canvas = root.querySelector('[data-prod-canvas]');
  const readout = root.querySelector('[data-prod-readout]');
  const label = root.querySelector('[data-prod-label]');
  const buttons = [...tabs.querySelectorAll('[role="tab"]')];
  const panels = PRODUCTION_IDS.map((id) => root.querySelector(`#prod-panel-${id}`));

  let current = 0;
  const select = (i, focus = false) => {
    if (i === current) return;
    current = i;
    const id = PRODUCTION_IDS[i];
    const p = L.production[id];
    buttons.forEach((b, j) => {
      b.setAttribute('aria-selected', String(j === i));
      b.tabIndex = j === i ? 0 : -1;
    });
    panels.forEach((el, j) => (el.hidden = j !== i));
    if (focus) buttons[i].focus();
    readout.innerHTML = p.readout.map((r) => `<span>${r}</span>`).join('');
    label.textContent = `${buttons[i].querySelector('.mono')?.textContent ?? String(i + 1).padStart(2, '0')} — ${p.name}`;
    buttons[i].scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: reduced ? 'auto' : 'smooth' });
    state.flash = 1;
    state.mode = id;
    gsap.fromTo(panels[i], { opacity: 0, y: 16 }, { opacity: 1, y: 0, duration: 0.7, ease: 'expo.out' });
    if (reduced) draw(0);
  };
  buttons.forEach((b, i) => b.addEventListener('click', () => select(i)));
  const byHash = (hash) => {
    const i = buttons.findIndex((b) => `#${b.id}` === hash);
    if (i >= 0) select(i);
  };
  tabs.addEventListener('keydown', (e) => {
    const n = buttons.length;
    const to = { ArrowRight: current + 1, ArrowLeft: current - 1, Home: 0, End: n - 1 }[e.key];
    if (to === undefined) return;
    e.preventDefault();
    select((to + n) % n, true);
  });

  // ── Visualiser ──────────────────────────────────────────────
  const ctx = canvas.getContext('2d');
  const state = { t: 0, mode: PRODUCTION_IDS[0], flash: 0, puffs: [], confetti: [] };
  let w = 0;
  let h = 0;
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  new ResizeObserver(() => {
    w = canvas.clientWidth;
    h = canvas.clientHeight;
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    if (reduced) draw(0);
  }).observe(canvas);

  const beatOf = (t) => (audio.on ? audio.level() : Math.exp(-((t * 124) / 60 % 1) * 6));

  const modes = {
    audio(t) {
      ctx.fillStyle = '#070707';
      ctx.fillRect(0, 0, w, h);
      const spec = audio.spectrum();
      const beat = beatOf(t);
      const n = 48;
      const padX = w * 0.06;
      const gap = Math.max(2, w * 0.004);
      const bw = (w - padX * 2 - gap * (n - 1)) / n;
      const base = h * 0.78;
      for (let i = 0; i < n; i++) {
        let v;
        if (spec) v = spec[Math.floor(Math.pow(i / n, 1.5) * 90) + 1] / 255;
        else v = 0.12 + 0.55 * Math.pow(1 - i / n, 1.6) * beat + 0.28 * (0.5 + 0.5 * Math.sin(i * 0.55 + t * 2.4)) * (0.5 + 0.5 * Math.sin(t * 0.8 + i * 0.13));
        const bh = Math.max(2, v * h * 0.62);
        const x = padX + i * (bw + gap);
        ctx.fillStyle = i > n * 0.82 && v > 0.5 ? `rgba(${SIGNAL},0.9)` : `rgba(${FG},${0.22 + v * 0.78})`;
        ctx.fillRect(x, base - bh, bw, bh);
        ctx.fillStyle = `rgba(${FG},0.05)`;
        ctx.fillRect(x, base + 6, bw, bh * 0.22);
      }
      ctx.strokeStyle = `rgba(${FG},0.35)`;
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (let x = 0; x <= w; x += 3) {
        const u = x / w;
        const y = h * 0.16 + Math.sin(u * 40 + t * 9) * Math.sin(u * 3.1 + t) * h * 0.05 * (0.4 + beat);
        x ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
      }
      ctx.stroke();
    },

    lighting(t) {
      ctx.fillStyle = 'rgba(5,5,5,0.5)';
      ctx.fillRect(0, 0, w, h);
      const beat = beatOf(t);
      ctx.globalCompositeOperation = 'lighter';
      const n = 6;
      for (let i = 0; i < n; i++) {
        const fx = w * (0.12 + (0.76 * i) / (n - 1));
        const fy = h * 0.93;
        const a = Math.PI + Math.sin(t * 0.9 + i * 0.8) * 0.5 + (i - (n - 1) / 2) * 0.06;
        const len = h * 1.25;
        const s = 0.045;
        const g = ctx.createLinearGradient(fx, fy, fx + Math.sin(a) * len, fy + Math.cos(a) * len);
        const al = 0.22 + beat * 0.25;
        g.addColorStop(0, `rgba(${FG},${al})`);
        g.addColorStop(1, `rgba(${FG},0)`);
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.moveTo(fx, fy);
        ctx.lineTo(fx + Math.sin(a - s) * len, fy + Math.cos(a - s) * len);
        ctx.lineTo(fx + Math.sin(a + s) * len, fy + Math.cos(a + s) * len);
        ctx.fill();
        const r = ctx.createRadialGradient(fx, fy, 0, fx, fy, 28);
        r.addColorStop(0, `rgba(255,255,255,${0.7 + beat * 0.3})`);
        r.addColorStop(1, 'rgba(255,255,255,0)');
        ctx.fillStyle = r;
        ctx.fillRect(fx - 28, fy - 28, 56, 56);
      }
      ctx.globalCompositeOperation = 'source-over';
      ctx.fillStyle = '#111';
      for (let i = 0; i < n; i++) ctx.fillRect(w * (0.12 + (0.76 * i) / (n - 1)) - 14, h * 0.95, 28, 10);
    },

    video(t) {
      ctx.fillStyle = '#050505';
      ctx.fillRect(0, 0, w, h);
      const cols = 48;
      const rows = 27;
      const cell = Math.min(w / cols, h / rows);
      const ox = (w - cell * cols) / 2;
      const oy = (h - cell * rows) / 2;
      const beat = beatOf(t);
      for (let i = 0; i < cols; i++) {
        for (let j = 0; j < rows; j++) {
          const u = i / cols;
          const v = j / rows;
          let val = Math.sin(u * 10 + t) + Math.sin(v * 8 - t * 1.3) + Math.sin((u + v) * 6 + t * 0.7) + Math.sin(Math.hypot(u - 0.5, v - 0.5) * 18 - t * 2.2);
          val = Math.round(((val / 4) * 0.5 + 0.5) * 6) / 6;
          const a = val * (0.65 + beat * 0.35);
          ctx.fillStyle = val > 0.95 ? `rgba(${SIGNAL},${a})` : `rgba(${FG},${a})`;
          ctx.fillRect(ox + i * cell + 1, oy + j * cell + 1, cell - 2, cell - 2);
        }
      }
    },

    stage(t) {
      ctx.fillStyle = '#060606';
      ctx.fillRect(0, 0, w, h);
      const ang = t * 0.25;
      const ca = Math.cos(ang);
      const sa = Math.sin(ang);
      const D = 11;
      const f = Math.min(w, h * 1.6) * 0.9;
      const P = (x, y, z) => {
        const xr = x * ca - z * sa;
        const zr = x * sa + z * ca;
        const k = f / (zr + D);
        return [w / 2 + xr * k, h * 0.74 - (y - 0.8) * k];
      };
      const line = (a, b, alpha = 0.7) => {
        const p1 = P(...a);
        const p2 = P(...b);
        ctx.strokeStyle = `rgba(${FG},${alpha})`;
        ctx.beginPath();
        ctx.moveTo(p1[0], p1[1]);
        ctx.lineTo(p2[0], p2[1]);
        ctx.stroke();
      };
      ctx.lineWidth = 1;
      // floor grid
      for (let i = -6; i <= 6; i++) {
        line([i, 0, -4], [i, 0, 4], 0.08);
        line([-6, 0, i * 0.66], [6, 0, i * 0.66], 0.08);
      }
      // ladder truss member between a and b, offset along o
      const member = (a, b, o) => {
        const a2 = [a[0] + o[0], a[1] + o[1], a[2] + o[2]];
        const b2 = [b[0] + o[0], b[1] + o[1], b[2] + o[2]];
        line(a, b);
        line(a2, b2);
        const seg = Math.max(2, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]) / 0.45));
        for (let k = 0; k < seg; k++) {
          const u0 = k / seg;
          const u1 = (k + 1) / seg;
          const L = (p, q, u) => [p[0] + (q[0] - p[0]) * u, p[1] + (q[1] - p[1]) * u, p[2] + (q[2] - p[2]) * u];
          line(k % 2 ? L(a, b, u0) : L(a2, b2, u0), k % 2 ? L(a2, b2, u1) : L(a, b, u1), 0.4);
        }
      };
      const X = 4.2;
      const Z = 2.4;
      const Y = 3.6;
      const o = 0.32;
      for (const [x, z] of [[-X, -Z], [X, -Z], [-X, Z], [X, Z]]) member([x, 0, z], [x, Y, z], [o, 0, 0]);
      member([-X, Y, -Z], [X, Y, -Z], [0, o, 0]);
      member([-X, Y, Z], [X, Y, Z], [0, o, 0]);
      member([-X, Y, -Z], [-X, Y, Z], [0, o, 0]);
      member([X, Y, -Z], [X, Y, Z], [0, o, 0]);
      // booth
      const bx = 1.1;
      const by = 1.1;
      const bz = 0.6;
      const c = [[-bx, 0, -bz], [bx, 0, -bz], [bx, 0, bz], [-bx, 0, bz]];
      c.forEach((p, i) => {
        const q = c[(i + 1) % 4];
        line(p, q, 0.5);
        line([p[0], by, p[2]], [q[0], by, q[2]], 0.9);
        line(p, [p[0], by, p[2]], 0.5);
      });
      // hanging fixtures
      for (let i = -3; i <= 3; i++) {
        const [px, py] = P(i * 1.1, Y - 0.25, -Z);
        ctx.fillStyle = `rgba(${SIGNAL},0.9)`;
        ctx.fillRect(px - 2, py - 2, 4, 4);
      }
    },

    fx(t, dt) {
      ctx.fillStyle = 'rgba(5,5,5,0.35)';
      ctx.fillRect(0, 0, w, h);
      const burst = t % 4 < 1.1;
      if (burst) {
        for (let j = 0; j < 4; j++) {
          const nx = w * (0.2 + j * 0.2);
          for (let k = 0; k < 3; k++) {
            state.puffs.push({ x: nx + (Math.random() - 0.5) * 6, y: h * 0.96, vx: (Math.random() - 0.5) * 30, vy: -(h * 0.9 + Math.random() * h * 0.5), r: 6, life: 1 });
          }
        }
      }
      if (state.confetti.length < 90) {
        state.confetti.push({ x: Math.random() * w, y: -10, vy: 30 + Math.random() * 60, a: Math.random() * TAU, va: (Math.random() - 0.5) * 6, s: 3 + Math.random() * 5, c: Math.random() < 0.18 ? SIGNAL : FG });
      }
      ctx.globalCompositeOperation = 'lighter';
      state.puffs = state.puffs.filter((p) => p.life > 0);
      if (state.puffs.length > 360) state.puffs.splice(0, state.puffs.length - 360);
      for (const p of state.puffs) {
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.vy *= 0.94;
        p.vx *= 0.97;
        p.r += 55 * dt;
        p.life -= dt * 0.9;
        const g = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, p.r);
        g.addColorStop(0, `rgba(${FG},${0.09 * p.life})`);
        g.addColorStop(1, `rgba(${FG},0)`);
        ctx.fillStyle = g;
        ctx.fillRect(p.x - p.r, p.y - p.r, p.r * 2, p.r * 2);
      }
      ctx.globalCompositeOperation = 'source-over';
      state.confetti = state.confetti.filter((c) => c.y < h + 20);
      for (const c of state.confetti) {
        c.y += c.vy * dt;
        c.x += Math.sin(c.a) * 14 * dt;
        c.a += c.va * dt;
        ctx.save();
        ctx.translate(c.x, c.y);
        ctx.rotate(c.a);
        ctx.scale(1, Math.cos(c.a * 1.7));
        ctx.fillStyle = `rgba(${c.c},0.85)`;
        ctx.fillRect(-c.s / 2, -c.s / 4, c.s, c.s / 2);
        ctx.restore();
      }
      ctx.fillStyle = '#1a1a1a';
      for (let j = 0; j < 4; j++) ctx.fillRect(w * (0.2 + j * 0.2) - 8, h * 0.96, 16, h * 0.04);
    },

    power(t) {
      ctx.fillStyle = '#060606';
      ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = `rgba(${FG},0.07)`;
      ctx.lineWidth = 1;
      for (let i = 0; i <= 10; i++) {
        ctx.beginPath();
        ctx.moveTo((w * i) / 10, 0);
        ctx.lineTo((w * i) / 10, h);
        ctx.stroke();
      }
      for (let j = 0; j <= 8; j++) {
        ctx.beginPath();
        ctx.moveTo(0, (h * j) / 8);
        ctx.lineTo(w, (h * j) / 8);
        ctx.stroke();
      }
      const colors = [`rgba(${FG},0.95)`, `rgba(${FG},0.45)`, `rgba(${SIGNAL},0.95)`];
      for (let ph = 0; ph < 3; ph++) {
        ctx.strokeStyle = colors[ph];
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        for (let x = 0; x <= w; x += 2) {
          const y = h / 2 + Math.sin((x / w) * TAU * 2.5 - t * 4 + (ph * TAU) / 3) * h * 0.3;
          x ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
        }
        ctx.stroke();
      }
      const sx = ((t * 0.25) % 1) * w;
      ctx.fillStyle = `rgba(${FG},0.12)`;
      ctx.fillRect(sx, 0, 1, h);
    },
  };

  // Rigging shares the truss wireframe; visuals and streaming have their own.
  modes.rigging = modes.stage;
  modes.visuals = (t) => {
    ctx.fillStyle = 'rgba(7,7,7,0.28)';
    ctx.fillRect(0, 0, w, h);
    const beat = beatOf(t);
    const cx = w / 2;
    const cy = h / 2;
    ctx.lineWidth = 1.2;
    for (let k = 0; k < 3; k++) {
      ctx.beginPath();
      for (let i = 0; i <= 240; i++) {
        const a = (i / 240) * TAU;
        const r = Math.min(w, h) * (0.16 + k * 0.08) * (1 + 0.25 * Math.sin(a * (5 + k) + t * (0.8 + k * 0.3)) + 0.16 * beat * Math.sin(a * 3 - t * 2));
        const x = cx + Math.cos(a + t * 0.12 * (k + 1)) * r * 1.35;
        const y = cy + Math.sin(a + t * 0.12 * (k + 1)) * r;
        if (i) ctx.lineTo(x, y);
        else ctx.moveTo(x, y);
      }
      ctx.strokeStyle = k === 1 ? `rgba(${SIGNAL},${0.5 + beat * 0.4})` : `rgba(${FG},${0.3 + k * 0.15})`;
      ctx.stroke();
    }
  };
  modes.streaming = (t) => {
    ctx.fillStyle = '#070707';
    ctx.fillRect(0, 0, w, h);
    const pad = Math.max(8, w * 0.012);
    const gw = (w - pad * 3) / 2;
    const gh = (h - pad * 3) / 2;
    const live = Math.floor(t / 2.5) % 4;
    const beat = beatOf(t);
    for (let i = 0; i < 4; i++) {
      const x = pad + (i % 2) * (gw + pad);
      const y = pad + Math.floor(i / 2) * (gh + pad);
      ctx.save();
      ctx.beginPath();
      ctx.rect(x, y, gw, gh);
      ctx.clip();
      const g = ctx.createLinearGradient(x, y, x, y + gh);
      g.addColorStop(0, '#16161a');
      g.addColorStop(1, '#050505');
      ctx.fillStyle = g;
      ctx.fillRect(x, y, gw, gh);
      for (let b = 0; b < 5; b++) {
        const bx = x + gw * (0.18 + 0.16 * b) + Math.sin(t * (0.7 + b * 0.2) + i) * gw * 0.06;
        ctx.fillStyle = `rgba(${b === 2 ? SIGNAL : FG},${0.05 + (b === 2 ? beat * 0.1 : 0)})`;
        ctx.beginPath();
        ctx.moveTo(bx, y);
        ctx.lineTo(bx - gw * 0.13, y + gh);
        ctx.lineTo(bx + gw * 0.13, y + gh);
        ctx.fill();
      }
      ctx.fillStyle = '#000';
      const r = gh * (0.07 + (i % 2) * 0.02);
      for (let c = 0; c < 16; c++) {
        ctx.beginPath();
        ctx.arc(x + (c / 15) * gw, y + gh - r * 0.5 + Math.sin(t * 4 + c * 1.7 + i) * r * 0.25 * beat, r, 0, TAU);
        ctx.fill();
      }
      ctx.restore();
      ctx.strokeStyle = i === live ? `rgba(${SIGNAL},0.95)` : `rgba(${FG},0.22)`;
      ctx.lineWidth = i === live ? 2 : 1;
      ctx.strokeRect(x + 0.5, y + 0.5, gw - 1, gh - 1);
      ctx.fillStyle = i === live ? `rgb(${SIGNAL})` : `rgba(${FG},0.6)`;
      ctx.font = '10px ui-monospace, Menlo, monospace';
      ctx.fillText(`CAM ${i + 1}${i === live ? ' · PGM' : ''}`, x + 8, y + 16);
    }
  };

  let last = performance.now();
  const draw = (dt) => {
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    modes[state.mode](state.t, dt);
    if (state.flash > 0.01) {
      ctx.fillStyle = `rgba(${FG},${state.flash * 0.35})`;
      ctx.fillRect(0, 0, w, h);
      state.flash *= 0.86;
    }
  };

  if (location.hash) byHash(location.hash);
  window.addEventListener('mdl:hash', (e) => byHash(e.detail));
  window.addEventListener('hashchange', () => byHash(location.hash));

  if (reduced) {
    state.t = 2.2;
    draw(0);
    return;
  }

  let raf = 0;
  const loop = (now) => {
    raf = requestAnimationFrame(loop);
    const dt = Math.min((now - last) / 1000, 0.05);
    last = now;
    state.t += dt;
    if (w && h) draw(dt);
  };
  new IntersectionObserver(([e]) => {
    if (e.isIntersecting && !raf) {
      last = performance.now();
      raf = requestAnimationFrame(loop);
    } else if (!e.isIntersecting && raf) {
      cancelAnimationFrame(raf);
      raf = 0;
    }
  }).observe(canvas);
}
