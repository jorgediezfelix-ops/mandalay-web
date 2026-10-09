import * as THREE from 'three';
import { gsap } from 'gsap';
import { fullscreenVert, flowFrag, heroFrag } from './shaders.js';

const MAX_RIPPLES = 4;
const RIPPLE_LIFE = 4; // seconds
const SCENE_HOLD = 7; // seconds between scene changes

// GPU image surface for the hero: pointer flow-map, velocity-driven refraction and
// RGB split, click ripples, noise-dissolve between scenes, grain. Renders only while
// the hero is on screen and the tab is visible.
export class HeroDistortion {
  constructor({ canvas, root, scenes, tier, audio, onSceneChange, onFail }) {
    this.canvas = canvas;
    this.root = root;
    this.scenes = scenes;
    this.tier = tier;
    this.audio = audio;
    this.onSceneChange = onSceneChange;
    this.onFail = onFail;

    this.time = 0;
    this.last = performance.now();
    this.raf = 0;
    this.inView = true;
    this.pageVisible = !document.hidden;
    this.sceneIndex = 0;
    this.slowFrames = 0;
    this.minDt = tier === 'lite' ? 1 / 31 : 1 / 61; // lite ≈30 fps; never above 60 fps on 120 Hz screens

    // Pointer state: target (tx,ty) from events, smoothed (x,y) for the splat,
    // raw velocity from events, spring-smoothed velocity (svx,svy) for the shader.
    this.pointer = { x: 0.5, y: 0.5, tx: 0.5, ty: 0.5, vx: 0, vy: 0, svx: 0, svy: 0, lastMove: 0, inside: false };
    this.ghost = true; // autonomous pointer until the visitor moves (always on touch)
    this.ripples = Array.from({ length: MAX_RIPPLES }, () => ({ x: 0.5, y: 0.5, start: -99, amp: 0 }));
    this.rippleIndex = 0;

    this._setup();
    this._bind();
  }

  _setup() {
    const renderer = (this.renderer = new THREE.WebGLRenderer({
      canvas: this.canvas,
      antialias: false,
      alpha: false,
      depth: false,
      stencil: false,
      powerPreference: 'default',
    }));
    renderer.setClearColor(0x050505, 1);
    renderer.outputColorSpace = THREE.LinearSRGBColorSpace; // textures are authored in display space
    this.dpr = Math.min(window.devicePixelRatio || 1, this.tier === 'full' ? 1.5 : 1);
    renderer.setPixelRatio(this.dpr);

    this.camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    const geo = new THREE.PlaneGeometry(2, 2);

    this.textures = this.scenes.map((s) => {
      const tex = new THREE.Texture(s.image);
      tex.colorSpace = THREE.NoColorSpace;
      tex.minFilter = THREE.LinearFilter;
      tex.magFilter = THREE.LinearFilter;
      tex.generateMipmaps = false;
      tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping;
      tex.needsUpdate = true;
      renderer.initTexture(tex); // upload now, not in the middle of a dissolve
      return tex;
    });

    const size = this.tier === 'full' ? 160 : 96;
    const rtOpts = {
      type: THREE.HalfFloatType,
      format: THREE.RGBAFormat,
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
      wrapS: THREE.ClampToEdgeWrapping,
      wrapT: THREE.ClampToEdgeWrapping,
      depthBuffer: false,
      stencilBuffer: false,
    };
    this.flowRead = new THREE.WebGLRenderTarget(size, size, rtOpts);
    this.flowWrite = new THREE.WebGLRenderTarget(size, size, rtOpts);
    renderer.setClearColor(0x000000, 0);
    for (const rt of [this.flowRead, this.flowWrite]) {
      renderer.setRenderTarget(rt);
      renderer.clear();
    }
    renderer.setRenderTarget(null);
    renderer.setClearColor(0x050505, 1);

    this.flowMat = new THREE.ShaderMaterial({
      vertexShader: fullscreenVert,
      fragmentShader: flowFrag,
      depthTest: false,
      depthWrite: false,
      uniforms: {
        uPrev: { value: null },
        uMouse: { value: new THREE.Vector2(0.5, 0.5) },
        uVel: { value: new THREE.Vector2() },
        uAspect: { value: 1 },
        uRadius: { value: this.tier === 'full' ? 0.22 : 0.28 },
        uAlpha: { value: 0 },
        uDissipation: { value: 0.955 },
      },
    });
    this.flowScene = new THREE.Scene();
    const flowMesh = new THREE.Mesh(geo, this.flowMat);
    flowMesh.frustumCulled = false;
    this.flowScene.add(flowMesh);

    const a = this.scenes[0];
    const b = this.scenes[1 % this.scenes.length];
    this.mat = new THREE.ShaderMaterial({
      vertexShader: fullscreenVert,
      fragmentShader: heroFrag,
      depthTest: false,
      depthWrite: false,
      uniforms: {
        uTexA: { value: this.textures[0] },
        uTexB: { value: this.textures[1 % this.textures.length] },
        uFlow: { value: this.flowRead.texture },
        uImgA: { value: new THREE.Vector2(a.width, a.height) },
        uImgB: { value: new THREE.Vector2(b.width, b.height) },
        uRes: { value: new THREE.Vector2(1, 1) },
        uAspect: { value: 1 },
        uTime: { value: 0 },
        uMix: { value: 0 },
        uZoom: { value: 0.78 },
        uReveal: { value: 0 },
        uScroll: { value: 0 },
        uAudio: { value: 0 },
        uStrength: { value: 1 },
        uRGB: { value: this.tier === 'full' ? 1 : 0.6 },
        uGrain: { value: 0.055 },
        uAmbient: { value: 1 },
        uRipples: { value: Array.from({ length: MAX_RIPPLES }, () => new THREE.Vector4()) },
      },
    });
    this.scene = new THREE.Scene();
    const mesh = new THREE.Mesh(geo, this.mat);
    mesh.frustumCulled = false;
    this.scene.add(mesh);

    this._resize();
  }

  _bind() {
    this._onMove = (e) => {
      if (!this.raf) return;
      const rect = this.root.getBoundingClientRect();
      const x = (e.clientX - rect.left) / rect.width;
      const y = 1 - (e.clientY - rect.top) / rect.height;
      const inside = x >= 0 && x <= 1 && y >= 0 && y <= 1;
      const p = this.pointer;
      const now = performance.now();
      if (e.pointerType !== 'mouse' && e.pointerType !== 'pen') return; // touch drags scroll the page
      if (inside && this.ghost) {
        this.ghost = false;
        p.tx = p.x = x;
        p.ty = p.y = y;
      }
      if (inside && p.lastMove && now - p.lastMove < 100) {
        const dt = Math.max(4, now - p.lastMove) / 1000;
        p.vx = ((x - p.tx) * (rect.width / rect.height)) / dt;
        p.vy = (y - p.ty) / dt;
      }
      p.tx = x;
      p.ty = y;
      p.inside = inside;
      p.lastMove = now;
    };
    this._onDown = (e) => {
      this._downType = e.pointerType;
      if (e.pointerType === 'touch') return; // handled by click: a tap, not the start of a scroll
      this._rippleFromEvent(e, 1);
    };
    this._onClick = (e) => {
      if (this._downType !== 'touch') return;
      this._rippleFromEvent(e, 0.9);
    };
    window.addEventListener('pointermove', this._onMove, { passive: true });
    this.root.addEventListener('pointerdown', this._onDown);
    this.root.addEventListener('click', this._onClick);

    this._ro = new ResizeObserver(() => this._resize());
    this._ro.observe(this.root);

    this._io = new IntersectionObserver(([entry]) => {
      this.inView = entry.isIntersecting;
      this._updateRunning();
    });
    this._io.observe(this.root);

    this._onVis = () => {
      this.pageVisible = !document.hidden;
      this._updateRunning();
    };
    document.addEventListener('visibilitychange', this._onVis);

    this.canvas.addEventListener('webglcontextlost', (e) => {
      e.preventDefault();
      this.disposed = true;
      this.stop();
      this.onFail?.();
    });
  }

  _rippleFromEvent(e, amp) {
    const rect = this.root.getBoundingClientRect();
    const x = (e.clientX - rect.left) / rect.width;
    const y = 1 - (e.clientY - rect.top) / rect.height;
    this.ripple(x, y, amp);
  }

  ripple(x, y, amp = 1) {
    const r = this.ripples[this.rippleIndex];
    this.rippleIndex = (this.rippleIndex + 1) % MAX_RIPPLES;
    r.x = x;
    r.y = y;
    r.start = this.time;
    r.amp = amp;
  }

  _resize() {
    const w = this.root.clientWidth;
    const h = this.root.clientHeight;
    if (!w || !h) return;
    this.renderer.setSize(w, h, false);
    this.mat.uniforms.uRes.value.set(w, h);
    this.mat.uniforms.uAspect.value = w / h;
    this.flowMat.uniforms.uAspect.value = w / h;
  }

  // ── Loop ────────────────────────────────────────────────────
  start() {
    if (this.raf) return;
    this.last = performance.now();
    const loop = (now) => {
      this.raf = requestAnimationFrame(loop);
      this._tick(now);
    };
    this.raf = requestAnimationFrame(loop);
  }

  stop() {
    cancelAnimationFrame(this.raf);
    this.raf = 0;
  }

  _updateRunning() {
    const should = this.inView && this.pageVisible && !this.disposed;
    should ? this.start() : this.stop();
    this.cycle?.paused(!should);
  }

  _tick(now) {
    const rawDt = (now - this.last) / 1000;
    // rAF timestamps can precede start(); a zero/negative step would divide by zero below
    if (rawDt < this.minDt) return;
    const dt = Math.min(rawDt, 1 / 20);
    this.last = now;
    this.time += dt;
    this._adapt(rawDt);

    const p = this.pointer;
    if (this.ghost) this._ghost(dt);

    // Velocity: zero once events stop, spring-smoothed so strokes ease in and out.
    const idle = now - p.lastMove > 60 && !this.ghost;
    const k = 1 - Math.exp(-dt * 14);
    p.svx += ((idle ? 0 : p.vx) - p.svx) * k;
    p.svy += ((idle ? 0 : p.vy) - p.svy) * k;
    // ~3 screen heights per second ⇒ full strength
    let nx = p.svx / 3;
    let ny = p.svy / 3;
    const len = Math.hypot(nx, ny);
    if (len > 1) {
      nx /= len;
      ny /= len;
    }
    const speed = Math.min(len, 1);

    // Inertial splat position.
    const kp = 1 - Math.exp(-dt * 22);
    p.x += (p.tx - p.x) * kp;
    p.y += (p.ty - p.y) * kp;

    const fu = this.flowMat.uniforms;
    fu.uMouse.value.set(p.x, p.y);
    fu.uVel.value.set(nx, ny);
    const s = Math.min(1, Math.max(0, (speed - 0.004) / 0.056));
    fu.uAlpha.value = p.inside || this.ghost ? s * s * (3 - 2 * s) * (this.ghost ? 0.55 : 0.85) : 0;
    fu.uDissipation.value = Math.pow(0.955, dt * 60);
    fu.uPrev.value = this.flowRead.texture;

    this.renderer.setRenderTarget(this.flowWrite);
    this.renderer.render(this.flowScene, this.camera);
    [this.flowRead, this.flowWrite] = [this.flowWrite, this.flowRead];

    const u = this.mat.uniforms;
    u.uFlow.value = this.flowRead.texture;
    u.uTime.value = this.time;
    u.uAudio.value = this.audio?.level() ?? 0;
    this.ripples.forEach((r, i) => {
      const age = this.time - r.start;
      u.uRipples.value[i].set(r.x, r.y, age, age < RIPPLE_LIFE ? r.amp : 0);
    });

    this.renderer.setRenderTarget(null);
    this.renderer.render(this.scene, this.camera);
  }

  // Autonomous pointer: a slow Lissajous drift that keeps the surface alive before the
  // visitor moves, and on touch screens where there is no hover.
  _ghost(dt) {
    const t = this.time;
    const p = this.pointer;
    const aspect = this.mat.uniforms.uAspect.value;
    const x = 0.5 + 0.3 * Math.sin(t * 0.31) + 0.08 * Math.sin(t * 0.97);
    const y = 0.48 + 0.22 * Math.sin(t * 0.43 + 1.3) + 0.06 * Math.cos(t * 1.21);
    if (!this.ghostStarted) {
      // first sample: place it without a jump, or the leap reads as a violent stroke
      this.ghostStarted = true;
      p.tx = p.x = x;
      p.ty = p.y = y;
    }
    p.vx = ((x - p.tx) * aspect) / dt;
    p.vy = (y - p.ty) / dt;
    p.tx = x;
    p.ty = y;
    p.inside = true;
  }

  // Adaptive quality: if frames stay slow on the full tier, drop DPR once.
  _adapt(rawDt) {
    if (this.tier !== 'full' || this.adapted) return;
    this.slowFrames = rawDt > 0.024 ? this.slowFrames + 1 : Math.max(0, this.slowFrames - 2);
    if (this.slowFrames > 90) {
      this.adapted = true;
      this.dpr = 1;
      this.renderer.setPixelRatio(1);
      this._resize();
    }
  }

  // ── Choreography ────────────────────────────────────────────
  intro({ quick = false } = {}) {
    const u = this.mat.uniforms;
    gsap.to(u.uReveal, { value: 1, duration: quick ? 0.8 : 2.4, ease: 'power2.out' });
    gsap.fromTo(u.uZoom, { value: quick ? 0.9 : 0.74 }, { value: 0.94, duration: quick ? 1.2 : 3.2, ease: 'expo.out' });
    if (!quick) gsap.delayedCall(0.25, () => this.ripple(0.5, 0.42, 1.1));
    if (this.scenes.length > 1) this._scheduleNext();
  }

  _scheduleNext() {
    this.cycle = gsap.delayedCall(SCENE_HOLD, () => this.nextScene());
    this.cycle.paused(!(this.inView && this.pageVisible));
  }

  nextScene() {
    const u = this.mat.uniforms;
    const n = this.scenes.length;
    const incoming = (this.sceneIndex + 1) % n;
    gsap.delayedCall(1.1, () => this.onSceneChange?.(incoming, this.scenes[incoming]));
    gsap.to(u.uMix, {
      value: 1,
      duration: 2.6,
      ease: 'power2.inOut',
      onComplete: () => {
        this.sceneIndex = incoming;
        const following = (incoming + 1) % n;
        u.uTexA.value = this.textures[incoming];
        u.uImgA.value.set(this.scenes[incoming].width, this.scenes[incoming].height);
        u.uTexB.value = this.textures[following];
        u.uImgB.value.set(this.scenes[following].width, this.scenes[following].height);
        u.uMix.value = 0;
        this._scheduleNext();
      },
    });
  }

  setScroll(v) {
    this.mat.uniforms.uScroll.value = v;
  }

  dispose() {
    this.disposed = true;
    this.stop();
    this.cycle?.kill();
    window.removeEventListener('pointermove', this._onMove);
    this.root.removeEventListener('pointerdown', this._onDown);
    this.root.removeEventListener('click', this._onClick);
    document.removeEventListener('visibilitychange', this._onVis);
    this._ro.disconnect();
    this._io.disconnect();
    this.textures.forEach((t) => t.dispose());
    this.flowRead.dispose();
    this.flowWrite.dispose();
    this.renderer.dispose();
  }
}
