// GLSL for the hero surface.
// Two passes: a ping-pong flow field that remembers the pointer's velocity, and the
// image pass that reads it to displace, refract, split and grain the photograph.

export const fullscreenVert = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}
`;

// Flow field — rg: velocity (height-normalised, signed), b: presence.
// Each frame the field is advected along itself (inertia), dissipated (spring back
// to rest) and a soft splat is stamped under the pointer.
export const flowFrag = /* glsl */ `
uniform sampler2D uPrev;
uniform vec2 uMouse;
uniform vec2 uVel;
uniform float uAspect;
uniform float uRadius;
uniform float uAlpha;
uniform float uDissipation;
varying vec2 vUv;

void main() {
  vec2 v = texture2D(uPrev, vUv).rg;
  vec2 back = vUv - v * vec2(1.0 / uAspect, 1.0) * 0.006;
  vec3 prev = texture2D(uPrev, back).rgb * uDissipation;

  vec2 d = vUv - uMouse;
  d.x *= uAspect;
  float f = 1.0 - smoothstep(0.0, uRadius, length(d));
  float a = f * f * uAlpha;

  prev.rg = mix(prev.rg, uVel, a);
  prev.b = mix(prev.b, 1.0, a);
  gl_FragColor = vec4(prev, 1.0);
}
`;

export const heroFrag = /* glsl */ `
uniform sampler2D uTexA;
uniform sampler2D uTexB;
uniform sampler2D uFlow;
uniform vec2 uImgA;
uniform vec2 uImgB;
uniform vec2 uRes;
uniform float uAspect;
uniform float uTime;
uniform float uMix;
uniform float uZoom;
uniform float uReveal;
uniform float uScroll;
uniform float uAudio;
uniform float uStrength;
uniform float uRGB;
uniform float uGrain;
uniform float uAmbient;
uniform vec4 uRipples[4]; // xy: centre (uv) · z: age (s) · w: amplitude
varying vec2 vUv;

// 2D simplex noise — Ian McEwan, Ashima Arts (MIT)
vec3 permute(vec3 x) { return mod(((x * 34.0) + 1.0) * x, 289.0); }
float snoise(vec2 v) {
  const vec4 C = vec4(0.211324865405187, 0.366025403784439, -0.577350269189626, 0.024390243902439);
  vec2 i = floor(v + dot(v, C.yy));
  vec2 x0 = v - i + dot(i, C.xx);
  vec2 i1 = (x0.x > x0.y) ? vec2(1.0, 0.0) : vec2(0.0, 1.0);
  vec4 x12 = x0.xyxy + C.xxzz;
  x12.xy -= i1;
  i = mod(i, 289.0);
  vec3 p = permute(permute(i.y + vec3(0.0, i1.y, 1.0)) + i.x + vec3(0.0, i1.x, 1.0));
  vec3 m = max(0.5 - vec3(dot(x0, x0), dot(x12.xy, x12.xy), dot(x12.zw, x12.zw)), 0.0);
  m = m * m;
  m = m * m;
  vec3 x = 2.0 * fract(p * C.www) - 1.0;
  vec3 h = abs(x) - 0.5;
  vec3 ox = floor(x + 0.5);
  vec3 a0 = x - ox;
  m *= 1.79284291400159 - 0.85373472095314 * (a0 * a0 + h * h);
  vec3 g;
  g.x = a0.x * x0.x + h.x * x0.y;
  g.yz = a0.yz * x12.xz + h.yz * x12.yw;
  return 130.0 * dot(m, g);
}

float hash12(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}

// object-fit: cover, around the centre, with an extra zoom factor (<1 = closer).
vec2 cover(vec2 uv, vec2 img, float zoom) {
  float rs = uRes.x / uRes.y;
  float ri = img.x / img.y;
  vec2 s = rs < ri ? vec2(rs / ri, 1.0) : vec2(1.0, ri / rs);
  return (uv - 0.5) * s * zoom + 0.5;
}

vec3 scene(vec2 uv, vec2 offA, vec2 offB, float zA, float zB, float mask) {
  vec3 a = texture2D(uTexA, cover(uv + offA, uImgA, zA)).rgb;
  if (mask <= 0.0) return a;
  vec3 b = texture2D(uTexB, cover(uv + offB, uImgB, zB)).rgb;
  return mix(a, b, mask);
}

void main() {
  vec2 uv = vUv;
  float t = uTime;
  vec2 iso = vec2(uAspect, 1.0);

  // ── Pointer flow ─────────────────────────────────────────────
  vec3 flow = texture2D(uFlow, uv).rgb;
  vec2 vel = flow.rg;
  float speed = length(vel);
  float presence = clamp(flow.b, 0.0, 1.0);

  vec2 disp = vec2(0.0); // height-normalised; x is divided by aspect at the end

  // Slow gestures: a soft refractive lens made of noise, only where the pointer has been.
  if (presence > 0.002) {
    vec2 q = uv * iso * 3.2;
    vec2 n = vec2(snoise(q + vec2(t * 0.12, 0.0)), snoise(q + vec2(11.7, -t * 0.1)));
    disp += n * presence * 0.011 * uStrength;
  }
  // Fast gestures: directional drag along the stroke.
  disp -= vel * 0.075 * uStrength;

  // ── Click ripples ────────────────────────────────────────────
  float crest = 0.0;
  vec2 rippleCA = vec2(0.0);
  for (int i = 0; i < 4; i++) {
    vec4 r = uRipples[i];
    if (r.w <= 0.0) continue;
    vec2 d = (uv - r.xy) * iso;
    float dist = length(d);
    float age = r.z;
    float band = dist - age * 0.55;
    float ring = exp(-band * band * 70.0);
    float amp = r.w * exp(-age * 1.15) * smoothstep(0.0, 0.08, age);
    float wave = sin(band * 42.0 - age * 2.0) * ring * amp;
    vec2 dir = d / max(dist, 1e-4);
    disp += dir * wave * 0.028;
    rippleCA += dir * ring * amp;
    crest += wave;
  }

  // Ambient breathing — barely perceptible, keeps the surface alive.
  disp += vec2(snoise(uv * 1.3 + t * 0.03), snoise(uv * 1.3 - t * 0.03 + 5.2)) * 0.0022 * uAmbient;
  disp.x /= uAspect;

  // ── Scene interpolation (noise dissolve + counter-drift) ─────
  float tn = snoise(uv * iso * 1.6 + 3.0) * 0.5 + 0.5;
  float p = uMix;
  float mask = smoothstep(tn - 0.18, tn + 0.18, p * 1.36 - 0.18);
  float bell = sin(p * 3.14159265);
  vec2 drift = vec2(tn - 0.5, 0.5 - tn) * 0.06 * bell;
  float zoom = uZoom * (1.0 - uAudio * 0.012);
  float zA = zoom * (1.0 - 0.08 * p);
  float zB = zoom * (0.92 + 0.08 * p);

  // ── Chromatic aberration: quadratic in speed → only fast strokes split ─
  vec2 ca = vel * speed * 0.022 + rippleCA * 0.0018;
  ca.x /= uAspect;
  ca *= uRGB;

  vec2 s = uv + disp;
  vec3 col;
  col.r = scene(s + ca, drift, -drift, zA, zB, mask).r;
  col.g = scene(s, drift, -drift, zA, zB, mask).g;
  col.b = scene(s - ca, drift, -drift, zA, zB, mask).b;

  // Specular glint on ripple crests sells the idea of a physical surface.
  col += crest * 0.06 * (0.35 + col);
  col *= 1.0 + presence * 0.035 + uAudio * 0.1;

  // Grade: gentle S-curve, vignette, intro and scroll-out exposure.
  col = clamp((col - 0.025) * 1.04, 0.0, 1.0);
  col = mix(col, col * col * (3.0 - 2.0 * col), 0.38);
  float vig = smoothstep(1.25, 0.2, length((uv - 0.5) * iso));
  col *= mix(0.45, 1.0, vig);
  col *= (1.0 - uScroll * 0.65) * uReveal;

  // Film grain.
  float g = hash12(gl_FragCoord.xy + fract(t * 13.37) * 719.0) - 0.5;
  col += g * uGrain;

  gl_FragColor = vec4(max(col, 0.0), 1.0);
}
`;
