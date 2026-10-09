// Generative techno, synthesised live with WebAudio — no audio files.
// Kick, hats, rolling bass and a side-chained pad. Exposes the kick envelope and an
// FFT so the hero surface and the production visualiser can react to the music.

const A1 = 55;
const BASS = [0, 0, 0, 3, 0, 0, 7, 5]; // semitone offsets, one per bar step group
const PAD = [0, 3, 7, 10, 14]; // A minor 9 voicing, from A2

export class AudioEngine {
  constructor({ bpm = 124 } = {}) {
    this.bpm = bpm;
    this.ctx = null;
    this.on = false;
    this.kicks = [];
    this.step = 0;
    this.gen = 0; // bumps on every start/stop so a late resume() can't restart stopped audio
  }

  get supported() {
    return !!(window.AudioContext || window.webkitAudioContext);
  }

  _build() {
    const ctx = (this.ctx = new (window.AudioContext || window.webkitAudioContext)());
    this.master = ctx.createGain();
    this.master.gain.value = 0;
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -16;
    comp.ratio.value = 4;
    comp.attack.value = 0.004;
    comp.release.value = 0.18;
    this.analyser = ctx.createAnalyser();
    this.analyser.fftSize = 256;
    this.analyser.smoothingTimeConstant = 0.8;
    this.master.connect(comp).connect(this.analyser).connect(ctx.destination);
    this.fft = new Uint8Array(this.analyser.frequencyBinCount);

    // shared noise
    const len = ctx.sampleRate;
    this.noise = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = this.noise.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;

    // space: generated impulse response
    this.verb = ctx.createConvolver();
    const ir = ctx.createBuffer(2, ctx.sampleRate * 2.8, ctx.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const data = ir.getChannelData(ch);
      for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / data.length, 3.2);
    }
    this.verb.buffer = ir;
    const verbGain = ctx.createGain();
    verbGain.gain.value = 0.35;
    this.verb.connect(verbGain).connect(this.master);

    // pad: detuned saws → slow-moving low-pass → side-chain gain
    this.padGain = ctx.createGain();
    this.padGain.gain.value = 0.05;
    const padFilter = ctx.createBiquadFilter();
    padFilter.type = 'lowpass';
    padFilter.frequency.value = 700;
    padFilter.Q.value = 3;
    const lfo = ctx.createOscillator();
    const lfoAmt = ctx.createGain();
    lfo.frequency.value = 0.045;
    lfoAmt.gain.value = 450;
    lfo.connect(lfoAmt).connect(padFilter.frequency);
    lfo.start();
    PAD.forEach((semi) => {
      [-7, 7].forEach((cents) => {
        const o = ctx.createOscillator();
        o.type = 'sawtooth';
        o.frequency.value = A1 * 2 * Math.pow(2, semi / 12);
        o.detune.value = cents;
        o.connect(padFilter);
        o.start();
      });
    });
    padFilter.connect(this.padGain);
    this.padGain.connect(this.master);
    this.padGain.connect(this.verb);
  }

  async start() {
    if (!this.supported) return false;
    if (!this.ctx) this._build();
    const gen = ++this.gen;
    await this.ctx.resume();
    if (gen !== this.gen) return false;
    try {
      if (navigator.audioSession) navigator.audioSession.type = 'playback';
    } catch {
      /* not supported */
    }
    const t = this.ctx.currentTime;
    this.on = true;
    this.master.gain.cancelScheduledValues(t);
    this.master.gain.setValueAtTime(this.master.gain.value, t);
    this.master.gain.linearRampToValueAtTime(0.5, t + 2);
    if (!this.timer) {
      this.next = t + 0.08;
      this.timer = setInterval(() => this._schedule(), 25);
    }
    return true;
  }

  stop() {
    this.gen++;
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this.on = false;
    this.master.gain.cancelScheduledValues(t);
    this.master.gain.setValueAtTime(this.master.gain.value, t);
    this.master.gain.linearRampToValueAtTime(0, t + 0.8);
    clearTimeout(this.suspendTimer);
    this.suspendTimer = setTimeout(() => {
      if (this.on) return;
      clearInterval(this.timer);
      this.timer = null;
      this.ctx.suspend();
    }, 900);
  }

  _schedule() {
    const sixteenth = 60 / this.bpm / 4;
    // after a throttled background timer, skip ahead instead of firing a burst of stacked notes
    if (this.next < this.ctx.currentTime) this.next = this.ctx.currentTime + 0.05;
    while (this.next < this.ctx.currentTime + 0.12) {
      this._play(this.step, this.next);
      this.next += sixteenth;
      this.step = (this.step + 1) % 128;
    }
  }

  _play(step, t) {
    const s = step % 16;
    const bar = Math.floor(step / 16);
    if (s % 4 === 0) this._kick(t);
    if (s % 4 === 2) this._hat(t, 0.22, 0.09);
    else this._hat(t, s % 2 ? 0.05 : 0.08, 0.03);
    if (s === 4 || s === 12) this._rim(t);
    if (s % 4 !== 0) this._bass(t, A1 * Math.pow(2, BASS[bar % 8] / 12) * (s % 4 === 3 ? 2 : 1));
  }

  _kick(t) {
    const ctx = this.ctx;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.frequency.setValueAtTime(155, t);
    o.frequency.exponentialRampToValueAtTime(44, t + 0.11);
    g.gain.setValueAtTime(1, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.48);
    o.connect(g).connect(this.master);
    o.start(t);
    o.stop(t + 0.5);
    // side-chain the pad
    this.padGain.gain.setValueAtTime(0.012, t);
    this.padGain.gain.linearRampToValueAtTime(0.05, t + 0.32);
    this.kicks.push(t);
    if (this.kicks.length > 8) this.kicks.shift();
  }

  _noise(t, dur, type, freq, gain, dest = this.master) {
    const ctx = this.ctx;
    const src = ctx.createBufferSource();
    src.buffer = this.noise;
    const f = ctx.createBiquadFilter();
    f.type = type;
    f.frequency.value = freq;
    const g = ctx.createGain();
    g.gain.setValueAtTime(gain, t);
    g.gain.exponentialRampToValueAtTime(0.0008, t + dur);
    src.connect(f).connect(g).connect(dest);
    src.start(t, Math.random() * 0.5);
    src.stop(t + dur + 0.02);
    return g;
  }

  _hat(t, gain, dur) {
    const g = this._noise(t, dur, 'highpass', 7800, gain);
    if (dur > 0.05) g.connect(this.verb);
  }

  _rim(t) {
    const g = this._noise(t, 0.12, 'bandpass', 1900, 0.18);
    g.connect(this.verb);
  }

  _bass(t, freq) {
    const ctx = this.ctx;
    const o = ctx.createOscillator();
    const f = ctx.createBiquadFilter();
    const g = ctx.createGain();
    o.type = 'sawtooth';
    o.frequency.value = freq;
    f.type = 'lowpass';
    f.Q.value = 6;
    f.frequency.setValueAtTime(520, t);
    f.frequency.exponentialRampToValueAtTime(140, t + 0.1);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(0.16, t + 0.006);
    g.gain.exponentialRampToValueAtTime(0.0008, t + 0.12);
    o.connect(f).connect(g).connect(this.master);
    o.start(t);
    o.stop(t + 0.14);
  }

  // Kick envelope 0‥1, sampled by render loops.
  level() {
    if (!this.on || !this.ctx) return 0;
    const now = this.ctx.currentTime;
    let last = -1;
    for (const k of this.kicks) if (k <= now) last = k;
    return last < 0 ? 0 : Math.exp(-(now - last) * 7);
  }

  spectrum() {
    if (!this.on || !this.analyser) return null;
    this.analyser.getByteFrequencyData(this.fft);
    return this.fft;
  }
}
