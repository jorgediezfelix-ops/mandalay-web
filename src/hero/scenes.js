// Generative cinematography: stage, warehouse and laser scenes painted on 2D canvas.
// They stand in for photography until real images from the MANDALAY archive are set
// in CONFIG.heroImages, and also feed the section thumbnails and roster portraits.
// Everything is seeded, so every visit paints the same frames.

const TAU = Math.PI * 2;

export function mulberry32(a) {
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function makeCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(w));
  c.height = Math.max(1, Math.round(h));
  return c;
}

// Progressive downscale/upscale gives a clean, cheap blur on every browser
// (ctx.filter is not available everywhere).
function resample(src, w, h) {
  let cur = src;
  while (cur.width / 2 > w || cur.height / 2 > h) {
    const next = makeCanvas(Math.max(w, cur.width / 2), Math.max(h, cur.height / 2));
    next.getContext('2d').drawImage(cur, 0, 0, next.width, next.height);
    if (cur !== src) cur.width = cur.height = 0;
    cur = next;
  }
  while (cur.width * 2 < w || cur.height * 2 < h) {
    const next = makeCanvas(Math.min(w, cur.width * 2), Math.min(h, cur.height * 2));
    const nx = next.getContext('2d');
    nx.imageSmoothingQuality = 'high';
    nx.drawImage(cur, 0, 0, next.width, next.height);
    if (cur !== src) cur.width = cur.height = 0;
    cur = next;
  }
  const out = makeCanvas(w, h);
  const ox = out.getContext('2d');
  ox.imageSmoothingQuality = 'high';
  ox.drawImage(cur, 0, 0, w, h);
  if (cur !== src) cur.width = cur.height = 0; // release intermediate buffers early (iOS canvas memory cap)
  return out;
}

function blurred(src, factor) {
  const small = resample(src, src.width / factor, src.height / factor);
  return resample(small, src.width, src.height);
}

// Multi-octave value noise → haze.
function fog(w, h, rand, cells = 10) {
  const out = makeCanvas(w, h);
  const o = out.getContext('2d');
  o.fillStyle = '#000';
  o.fillRect(0, 0, w, h);
  [
    [cells, 0.6],
    [cells * 3, 0.28],
    [cells * 8, 0.12],
  ].forEach(([n, a]) => {
    const gw = Math.max(2, Math.round(n));
    const gh = Math.max(2, Math.round((n * h) / w));
    const g = makeCanvas(gw, gh);
    const gc = g.getContext('2d');
    const img = gc.createImageData(gw, gh);
    for (let i = 0; i < gw * gh; i++) {
      const v = rand() * 255;
      img.data[i * 4] = img.data[i * 4 + 1] = img.data[i * 4 + 2] = v;
      img.data[i * 4 + 3] = 255;
    }
    gc.putImageData(img, 0, 0);
    o.globalAlpha = a;
    o.globalCompositeOperation = 'lighter';
    o.drawImage(resample(g, w, h), 0, 0);
  });
  o.globalAlpha = 1;
  o.globalCompositeOperation = 'source-over';
  return out;
}

function glow(ctx, x, y, r, rgb, a) {
  const g = ctx.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, `rgba(${rgb},${a})`);
  g.addColorStop(0.35, `rgba(${rgb},${a * 0.35})`);
  g.addColorStop(1, `rgba(${rgb},0)`);
  ctx.fillStyle = g;
  ctx.fillRect(x - r, y - r, r * 2, r * 2);
}

// angle 0 = straight down, π = straight up.
function beam(ctx, x, y, angle, spread, length, rgb, a) {
  const ex = x + Math.sin(angle) * length;
  const ey = y + Math.cos(angle) * length;
  const g = ctx.createLinearGradient(x, y, ex, ey);
  g.addColorStop(0, `rgba(${rgb},${a})`);
  g.addColorStop(0.3, `rgba(${rgb},${a * 0.5})`);
  g.addColorStop(1, `rgba(${rgb},0)`);
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.lineTo(x + Math.sin(angle - spread) * length, y + Math.cos(angle - spread) * length);
  ctx.lineTo(x + Math.sin(angle + spread) * length, y + Math.cos(angle + spread) * length);
  ctx.closePath();
  ctx.fill();
}

// Light layer textured by haze, composited additively: beams look like they cut smoke.
function hazeLight(ctx, w, h, rand, paint, { soft = 0.8, crisp = 0.35, haze = 0.85, blur = 5 } = {}) {
  const layer = makeCanvas(w, h);
  const lx = layer.getContext('2d');
  lx.globalCompositeOperation = 'lighter';
  paint(lx);
  const out = makeCanvas(w, h);
  const o = out.getContext('2d');
  o.globalAlpha = soft;
  o.drawImage(blurred(layer, blur), 0, 0);
  o.globalAlpha = crisp;
  o.globalCompositeOperation = 'lighter';
  o.drawImage(layer, 0, 0);
  // modulate by fog
  const f = fog(w, h, rand, 7);
  o.globalAlpha = haze;
  o.globalCompositeOperation = 'multiply';
  o.drawImage(f, 0, 0);
  o.globalAlpha = 0.5;
  o.globalCompositeOperation = 'lighter';
  o.drawImage(blurred(layer, 24), 0, 0);
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.drawImage(out, 0, 0);
  ctx.restore();
}

function bloom(canvas, strength = 0.45) {
  const ctx = canvas.getContext('2d');
  ctx.save();
  ctx.globalCompositeOperation = 'screen';
  ctx.globalAlpha = strength;
  ctx.drawImage(blurred(canvas, 10), 0, 0);
  ctx.globalAlpha = strength * 0.6;
  ctx.drawImage(blurred(canvas, 40), 0, 0);
  ctx.restore();
}

function hazeWash(ctx, w, h, rand, rgb, a, mode = 'screen') {
  const f = fog(w, h, rand, 5);
  const tint = makeCanvas(w, h);
  const t = tint.getContext('2d');
  t.drawImage(f, 0, 0);
  t.globalCompositeOperation = 'multiply';
  t.fillStyle = `rgb(${rgb})`;
  t.fillRect(0, 0, w, h);
  ctx.save();
  ctx.globalCompositeOperation = mode;
  ctx.globalAlpha = a;
  ctx.drawImage(tint, 0, 0);
  ctx.restore();
}

// ── Figures ──────────────────────────────────────────────────
function person(ctx, x, y, hr, rand, handsP, phoneP, phones) {
  ctx.beginPath();
  ctx.ellipse(x, y, hr * 0.8, hr, (rand() - 0.5) * 0.35, 0, TAU);
  ctx.fill();
  const sw = hr * (2.9 + rand() * 0.9);
  const top = y + hr * 1.2;
  ctx.beginPath();
  ctx.moveTo(x - hr * 0.42, y + hr * 0.55);
  ctx.lineTo(x + hr * 0.42, y + hr * 0.55);
  ctx.quadraticCurveTo(x + hr * 0.5, top, x + sw * 0.5, top + hr * 0.35);
  ctx.lineTo(x + sw * 0.62, top + hr * 14);
  ctx.lineTo(x - sw * 0.62, top + hr * 14);
  ctx.lineTo(x - sw * 0.5, top + hr * 0.35);
  ctx.quadraticCurveTo(x - hr * 0.5, top, x - hr * 0.42, y + hr * 0.55);
  ctx.fill();
  if (rand() < handsP) {
    const side = rand() < 0.5 ? -1 : 1;
    const arms = rand() < 0.3 ? [-1, 1] : [side];
    for (const sd of arms) {
      const sx = x + sd * sw * 0.4;
      const sy = top + hr * 0.45;
      const hx = sx + sd * hr * (0.1 + rand() * 1.7);
      const hy = y - hr * (2.4 + rand() * 3);
      const ex = (sx + hx) / 2 + sd * hr * 0.7;
      const ey = (sy + hy) / 2 + hr * 0.3;
      ctx.lineWidth = hr * 0.6;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.lineTo(ex, ey);
      ctx.lineTo(hx, hy);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(hx, hy - hr * 0.15, hr * 0.4, 0, TAU);
      ctx.fill();
      if (rand() < phoneP) phones.push([hx, hy - hr * 0.7, hr]);
    }
  }
}

function crowd(ctx, w, h, rand, { rows = 6, y0 = 0.64, y1 = 0.95, hands = 0.2, phones = 0.25, haze = '190,196,210', S = 1, density = 1 }) {
  for (let r = 0; r < rows; r++) {
    const t = r / (rows - 1);
    const y = h * (y0 + (y1 - y0) * Math.pow(t, 1.3));
    const head = 14 * S * (0.45 + t * 1.3);
    const spacing = (head * 3.0) / density;
    const n = Math.ceil(w / spacing) + 2;
    const shade = Math.round(2 + (1 - t) * 10);
    const fill = `rgb(${shade},${shade},${shade + 1})`;
    const glowQueue = [];
    ctx.fillStyle = fill;
    ctx.strokeStyle = fill;
    for (let i = 0; i < n; i++) {
      const px = (i - 1) * spacing + (rand() - 0.5) * spacing * 0.9;
      const py = y + (rand() - 0.5) * head * 1.3;
      person(ctx, px, py, head * (0.85 + rand() * 0.3), rand, hands * (1 - t * 0.3), t < 0.6 ? phones : phones * 0.15, glowQueue);
    }
    // phone screens: tiny cold rectangles with a halo
    for (const [px, py, hr] of glowQueue) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      glow(ctx, px, py, hr * 1.8, '200,215,255', 0.22);
      ctx.fillStyle = 'rgba(225,235,255,0.9)';
      ctx.fillRect(px - hr * 0.16, py - hr * 0.26, hr * 0.32, hr * 0.52);
      ctx.restore();
      ctx.fillStyle = fill;
    }
    // atmospheric perspective between rows
    if (r < rows - 1) {
      const top = y - head * 4;
      const g = ctx.createLinearGradient(0, top, 0, h);
      g.addColorStop(0, `rgba(${haze},0)`);
      g.addColorStop(0.25, `rgba(${haze},0.05)`);
      g.addColorStop(1, `rgba(${haze},0.01)`);
      ctx.fillStyle = g;
      ctx.fillRect(0, top, w, h - top);
      ctx.fillStyle = fill;
    }
  }
}

function truss(ctx, x0, x1, y, size, rgb = '40,40,44') {
  ctx.save();
  ctx.strokeStyle = `rgb(${rgb})`;
  ctx.lineWidth = Math.max(1, size * 0.07);
  ctx.beginPath();
  ctx.moveTo(x0, y);
  ctx.lineTo(x1, y);
  ctx.moveTo(x0, y + size);
  ctx.lineTo(x1, y + size);
  for (let x = x0, k = 0; x < x1; x += size, k++) {
    ctx.moveTo(x, k % 2 ? y : y + size);
    ctx.lineTo(x + size, k % 2 ? y + size : y);
  }
  ctx.stroke();
  ctx.restore();
}

// ── Scenes ───────────────────────────────────────────────────
function stage(w, h, seed) {
  const rand = mulberry32(seed);
  const c = makeCanvas(w, h);
  const x = c.getContext('2d');
  const S = h / 1080;
  x.fillStyle = '#030304';
  x.fillRect(0, 0, w, h);
  glow(x, w * 0.5, h * 0.44, w * 0.6, '190,198,215', 0.1);

  // LED wall
  const lw = w * 0.46;
  const lh = h * 0.25;
  const lx = w * 0.5 - lw / 2;
  const ly = h * 0.26;
  const cols = 46;
  const rows = 13;
  const cw = lw / cols;
  const ch = lh / rows;
  for (let i = 0; i < cols; i++) {
    for (let j = 0; j < rows; j++) {
      const u = i / cols;
      const v = j / rows;
      const bars = 0.5 + 0.5 * Math.sin(u * TAU * 2.5 - v * 3.2);
      const centre = Math.max(0, 1 - Math.abs(u - 0.5) * 1.5);
      const b = Math.pow(bars, 3) * centre * (0.6 + rand() * 0.4);
      x.fillStyle = `rgba(236,238,244,${(b * 0.5).toFixed(3)})`;
      x.fillRect(lx + i * cw + S, ly + j * ch + S, cw - 2 * S, ch - 2 * S);
    }
  }

  // Beams from the top truss and uplights behind the booth
  const fixtures = [];
  const n = 9;
  for (let i = 0; i < n; i++) {
    const off = i - (n - 1) / 2;
    fixtures.push([w * (0.08 + (0.84 * i) / (n - 1)), h * 0.115, off * -0.1 + (rand() - 0.5) * 0.2, 0.022 + rand() * 0.012, h * 1.25, 0.34]);
  }
  for (let i = 0; i < 6; i++) {
    const off = i - 2.5;
    fixtures.push([w * (0.36 + i * 0.056), h * 0.585, Math.PI + off * 0.16, 0.018, h * 0.9, 0.3]);
  }
  hazeLight(x, w, h, rand, (lx2) => {
    for (const [fx, fy, a, s, len, al] of fixtures) beam(lx2, fx, fy, a, s, len, '232,238,255', al);
  });
  truss(x, w * 0.04, w * 0.96, h * 0.1, 22 * S);
  x.save();
  x.globalCompositeOperation = 'lighter';
  for (const [fx, fy] of fixtures) {
    glow(x, fx, fy, 60 * S, '230,236,255', 0.55);
    glow(x, fx, fy, 10 * S, '255,255,255', 1);
  }
  x.restore();
  hazeWash(x, w, h, rand, '150,160,180', 0.14);

  // DJ booth and DJ: head with headphones, shoulders, one hand on the mixer, one raised
  const dx = w * 0.5;
  const top = h * 0.6;
  const u = 22 * S;
  x.fillStyle = '#050506';
  x.strokeStyle = '#050506';
  x.lineCap = 'round';
  x.lineJoin = 'round';
  x.beginPath();
  x.ellipse(dx, top - u * 3.1, u * 0.78, u * 0.95, -0.12, 0, TAU);
  x.fill();
  x.lineWidth = u * 0.22;
  x.beginPath();
  x.arc(dx, top - u * 3.15, u * 1.02, Math.PI * 1.05, Math.PI * 1.95);
  x.stroke();
  x.beginPath();
  x.ellipse(dx - u * 0.92, top - u * 2.95, u * 0.26, u * 0.4, 0, 0, TAU);
  x.fill();
  x.fillRect(dx - u * 0.3, top - u * 2.4, u * 0.6, u * 0.6);
  x.beginPath();
  x.moveTo(dx - u * 0.35, top - u * 1.95);
  x.quadraticCurveTo(dx - u * 1.6, top - u * 1.9, dx - u * 1.9, top - u * 1.2);
  x.lineTo(dx - u * 1.7, top + u);
  x.lineTo(dx + u * 1.7, top + u);
  x.lineTo(dx + u * 1.9, top - u * 1.2);
  x.quadraticCurveTo(dx + u * 1.6, top - u * 1.9, dx + u * 0.35, top - u * 1.95);
  x.fill();
  x.lineWidth = u * 0.62;
  x.beginPath();
  x.moveTo(dx - u * 1.55, top - u * 1.3);
  x.lineTo(dx - u * 2.2, top - u * 0.2);
  x.lineTo(dx - u * 1.2, top + u * 0.1);
  x.stroke();
  x.beginPath();
  x.moveTo(dx + u * 1.55, top - u * 1.35);
  x.lineTo(dx + u * 2.5, top - u * 2.6);
  x.lineTo(dx + u * 2.3, top - u * 4.1);
  x.stroke();
  x.beginPath();
  x.ellipse(dx + u * 2.28, top - u * 4.45, u * 0.34, u * 0.42, 0.1, 0, TAU);
  x.fill();
  x.fillRect(w * 0.4, top, w * 0.2, h * 0.08);
  x.save();
  x.globalCompositeOperation = 'lighter';
  x.fillStyle = 'rgba(255,255,255,0.5)';
  x.fillRect(w * 0.4, top, w * 0.2, 2 * S);
  glow(x, dx, top, w * 0.12, '220,228,255', 0.14);
  x.restore();

  crowd(x, w, h, rand, { rows: 7, y0: 0.63, y1: 0.97, S, hands: 0.24, phones: 0.3 });
  bloom(c, 0.3);
  return c;
}

function warehouse(w, h, seed) {
  const rand = mulberry32(seed);
  const c = makeCanvas(w, h);
  const x = c.getContext('2d');
  const S = h / 1080;
  const vx = w * 0.52;
  const vy = h * 0.43;
  x.fillStyle = '#040405';
  x.fillRect(0, 0, w, h);

  // Roof structure converging to the vanishing point
  x.strokeStyle = 'rgba(120,124,132,0.16)';
  x.lineWidth = 2 * S;
  for (let k = -9; k <= 9; k++) {
    x.beginPath();
    x.moveTo(vx + k * w * 0.13, 0);
    x.lineTo(vx, vy);
    x.stroke();
  }
  // Ceiling light rows
  x.save();
  x.globalCompositeOperation = 'lighter';
  for (let k = -3; k <= 3; k += 2) {
    for (let d = 0.08; d < 0.86; d += 0.075) {
      const px = vx + k * w * 0.13 * (1 - d);
      const py = vy * d;
      const sz = 26 * S * (1 - d);
      glow(x, px, py, sz * 4, '220,226,240', 0.3);
      x.fillStyle = 'rgba(255,255,255,0.9)';
      x.fillRect(px - sz, py - sz * 0.15, sz * 2, sz * 0.3);
    }
  }
  x.restore();

  // Strobe blast on the back wall + god rays toward camera
  hazeLight(
    x, w, h, rand,
    (l) => {
      l.fillStyle = 'rgba(255,255,255,0.95)';
      l.fillRect(vx - w * 0.09, vy - h * 0.12, w * 0.18, h * 0.2);
      for (let i = 0; i < 12; i++) {
        const a = Math.PI * 0.5 + (i / 11 - 0.5) * Math.PI * 1.7;
        beam(l, vx, vy, a, 0.05 + rand() * 0.05, w * 0.9, '240,244,255', 0.12 + rand() * 0.1);
      }
    },
    { soft: 0.9, crisp: 0.2, blur: 8 },
  );
  glow(x, vx, vy, w * 0.45, '230,236,255', 0.22);

  // Pillars receding on both sides
  for (let d = 0.1; d < 0.9; d += 0.14) {
    for (const side of [-1, 1]) {
      const px = vx + side * w * 0.62 * (1 - d);
      const top = vy * d;
      const bottom = vy + (h - vy) * (1 - d) + h * 0.05;
      const pw = 70 * S * (1 - d);
      x.fillStyle = '#060607';
      x.fillRect(px - pw / 2, top, pw, bottom - top);
      x.fillStyle = 'rgba(210,216,230,0.14)';
      x.fillRect(side > 0 ? px - pw / 2 : px + pw / 2 - 3 * S, top, 3 * S, bottom - top);
    }
  }
  hazeWash(x, w, h, rand, '170,178,196', 0.2);

  crowd(x, w, h, rand, { rows: 6, y0: 0.56, y1: 0.98, S: S * 1.15, hands: 0.34, phones: 0.2 });
  bloom(c, 0.35);
  return c;
}

function laser(w, h, seed) {
  const rand = mulberry32(seed);
  const c = makeCanvas(w, h);
  const x = c.getContext('2d');
  const S = h / 1080;
  const ox = w * 0.5;
  const oy = h * 0.3;
  x.fillStyle = '#030303';
  x.fillRect(0, 0, w, h);
  glow(x, ox, oy + h * 0.1, w * 0.55, '255,74,28', 0.08);

  hazeLight(
    x, w, h, rand,
    (l) => {
      l.lineCap = 'round';
      // fan
      for (let i = 0; i < 44; i++) {
        const a = -1.3 + (2.6 * i) / 43 + (rand() - 0.5) * 0.02;
        const len = h * 1.8;
        l.strokeStyle = `rgba(255,${60 + Math.round(rand() * 40)},30,${0.55 + rand() * 0.35})`;
        l.lineWidth = (1.2 + rand() * 1.2) * S;
        l.beginPath();
        l.moveTo(ox, oy);
        l.lineTo(ox + Math.sin(a) * len, oy + Math.cos(a) * len);
        l.stroke();
      }
      // sheet over the crowd
      const sy = h * 0.46;
      for (let i = 0; i < 160; i++) {
        const tx = -w * 0.3 + (w * 1.6 * i) / 159;
        l.strokeStyle = `rgba(255,90,40,${0.08 + rand() * 0.06})`;
        l.lineWidth = S;
        l.beginPath();
        l.moveTo(ox, sy);
        l.lineTo(tx, sy - h * 0.1 + rand() * h * 0.02);
        l.stroke();
      }
      // cold white verticals from the stage lip
      for (let i = 0; i < 7; i++) beam(l, w * (0.2 + i * 0.1), h * 0.52, Math.PI + (i - 3) * 0.06, 0.012, h * 0.5, '235,240,255', 0.18);
    },
    { soft: 1, crisp: 0.5, blur: 4, haze: 0.7 },
  );
  x.save();
  x.globalCompositeOperation = 'lighter';
  glow(x, ox, oy, 70 * S, '255,120,80', 0.9);
  glow(x, ox, oy, 14 * S, '255,255,255', 1);
  glow(x, ox, h * 0.46, 40 * S, '255,120,80', 0.6);
  x.fillStyle = 'rgba(255,255,255,0.55)';
  x.fillRect(w * 0.15, h * 0.52, w * 0.7, 2 * S);
  x.restore();
  hazeWash(x, w, h, rand, '255,110,70', 0.1);

  crowd(x, w, h, rand, { rows: 6, y0: 0.6, y1: 0.97, S, hands: 0.3, phones: 0.15, haze: '255,120,90' });
  bloom(c, 0.38);
  return c;
}

// Rim-lit silhouette for roster slots.
function portrait(w, h, seed) {
  const rand = mulberry32(seed);
  const c = makeCanvas(w, h);
  const x = c.getContext('2d');
  x.fillStyle = '#050505';
  x.fillRect(0, 0, w, h);
  const lxp = w * (0.35 + rand() * 0.3);
  glow(x, lxp, h * 0.36, w * 0.75, '236,238,244', 0.55);
  hazeWash(x, w, h, rand, '200,206,220', 0.5);

  const cx = w * (0.46 + rand() * 0.08);
  const cy = h * 0.43;
  const r = w * 0.13;
  const variant = Math.floor(rand() * 3);
  const tilt = (rand() - 0.5) * 0.14;
  const shape = (ctx) => {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(tilt);
    ctx.beginPath();
    ctx.ellipse(0, 0, r * 0.82, r, 0, 0, TAU);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(-r * 0.36, r * 0.7);
    ctx.lineTo(r * 0.36, r * 0.7);
    ctx.quadraticCurveTo(r * 0.45, r * 1.5, r * 2.9, r * 2.1);
    ctx.quadraticCurveTo(r * 3.6, r * 2.5, r * 3.9, h);
    ctx.lineTo(-r * 3.9, h);
    ctx.quadraticCurveTo(-r * 3.6, r * 2.5, -r * 2.9, r * 2.1);
    ctx.quadraticCurveTo(-r * 0.45, r * 1.5, -r * 0.36, r * 0.7);
    ctx.fill();
    if (variant === 0) {
      // headphones
      ctx.lineWidth = r * 0.16;
      ctx.beginPath();
      ctx.arc(0, -r * 0.05, r * 1.02, Math.PI * 1.08, Math.PI * 1.92);
      ctx.stroke();
      ctx.beginPath();
      ctx.ellipse(-r * 0.9, r * 0.12, r * 0.24, r * 0.36, 0, 0, TAU);
      ctx.ellipse(r * 0.9, r * 0.12, r * 0.24, r * 0.36, 0, 0, TAU);
      ctx.fill();
    } else if (variant === 1) {
      // cap
      ctx.beginPath();
      ctx.ellipse(0, -r * 0.45, r * 0.95, r * 0.62, 0, Math.PI, TAU);
      ctx.fill();
      ctx.beginPath();
      ctx.ellipse(r * 0.55, -r * 0.42, r * 0.85, r * 0.16, -0.1, 0, TAU);
      ctx.fill();
    } else {
      // hood
      ctx.beginPath();
      ctx.ellipse(0, r * 0.1, r * 1.22, r * 1.35, 0, 0, TAU);
      ctx.fill();
    }
    ctx.restore();
  };
  // rim light: bright blurred shape, then the black figure slightly offset over it
  const rim = makeCanvas(w, h);
  const rx = rim.getContext('2d');
  rx.fillStyle = 'rgba(255,255,255,0.9)';
  rx.strokeStyle = 'rgba(255,255,255,0.9)';
  shape(rx);
  x.save();
  x.globalCompositeOperation = 'lighter';
  x.globalAlpha = 0.55;
  x.drawImage(blurred(rim, 6), 0, 0);
  x.restore();
  x.fillStyle = '#040404';
  x.strokeStyle = '#040404';
  x.save();
  x.translate((cx - lxp) * 0.02, 3);
  shape(x);
  x.restore();
  bloom(c, 0.25);
  return c;
}

// ── Public API ───────────────────────────────────────────────
export const SCENES = [
  { id: 'stage', label: 'Main stage', paint: stage, seed: 2009 },
  { id: 'warehouse', label: 'Warehouse', paint: warehouse, seed: 2012 },
  { id: 'laser', label: 'Laser room', paint: laser, seed: 2026 },
];

export function paintScene(def, width) {
  const w = width;
  const h = Math.round(width * 0.5625);
  const canvas = def.paint(w, h, def.seed);
  return { id: def.id, label: def.label, image: canvas, width: w, height: h };
}

// Roster placeholder portrait (600×760), painted on demand.
export function paintPortrait(i) {
  return portrait(600, 760, 3100 + i * 17);
}
