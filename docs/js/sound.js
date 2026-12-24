// All sound is made here, there are no audio files. Off until the visitor asks for it.
export class Sound {
  constructor() { this.on = false; }
  toggle() {
    this.on = !this.on; if (this.on && !this.ac) this._build();
    if (this.ac) { this.ac.resume(); this.main.gain.linearRampToValueAtTime(this.on ? 0.8 : 0, this.ac.currentTime + 0.3); } return this.on;
  }
  _build() {
    const ac = (this.ac = new (window.AudioContext || window.webkitAudioContext)()), out = (this.main = ac.createGain()); out.gain.value = 0; out.connect(ac.destination);
    const len = ac.sampleRate * 3, buf = (this.noise = ac.createBuffer(1, len, ac.sampleRate)), d = buf.getChannelData(0); let b = 0; for (let i = 0; i < len; i++) { b = b * 0.985 + (Math.random() * 2 - 1) * 0.12; d[i] = b; }
    const air = ac.createBufferSource(); air.buffer = buf; air.loop = true; const f = ac.createBiquadFilter(); f.type = "lowpass"; f.frequency.value = 520; this.city = ac.createGain(); this.city.gain.value = 0.5; air.connect(f).connect(this.city).connect(out); air.start();
    this.hum = ac.createGain(); this.hum.gain.value = 0.05; for (const [q, g] of [[50, 1], [100, 0.7], [150, 0.25], [200, 0.2]]) { const o = ac.createOscillator(), v = ac.createGain(); o.frequency.value = q; v.gain.value = g; o.connect(v).connect(this.hum); o.start(); } this.hum.connect(out);
  }
  /** The sound of a living city: it gets quiet with the light. */
  level(alive) { if (!this.on) return; const t = this.ac.currentTime; this.city.gain.setTargetAtTime(0.1 + 0.42 * alive, t, 0.4); this.hum.gain.setTargetAtTime(0.055 * alive, t, 0.25); }
  _tone(f0, f1, secs, gain, type = "sine", delay = 0) { if (!this.on) return; const ac = this.ac, t = ac.currentTime + delay, o = ac.createOscillator(), g = ac.createGain(); o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + secs); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(gain, t + 0.008); g.gain.exponentialRampToValueAtTime(0.0008, t + secs); o.connect(g).connect(this.main); o.start(t); o.stop(t + secs + 0.05); }
  _burst(freq, secs, gain, q = 1) { if (!this.on) return; const ac = this.ac, t = ac.currentTime, s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain(); s.buffer = this.noise; f.type = "bandpass"; f.frequency.value = freq; f.Q.value = q; g.gain.setValueAtTime(gain, t); g.gain.exponentialRampToValueAtTime(0.001, t + secs); s.connect(f).connect(g).connect(this.main); s.start(t, Math.random() * 2, secs); }
  attack() { this._tone(190, 46, 0.5, 0.5, "triangle"); this._burst(1900, 0.18, 1.4); }
  zap() { this._burst(3200, 0.35, 2.4, 0.6); this._burst(700, 0.7, 2.6, 0.5); this._tone(120, 38, 1.1, 0.55); }
  dark() { this._tone(98, 24, 2.6, 0.8); this._tone(49, 22, 3.2, 0.6, "triangle"); }
  saved() { this._tone(523, 523, 0.5, 0.12); this._tone(784, 784, 0.8, 0.11, "sine", 0.09); }
  back() { this._tone(60, 240, 1.4, 0.2, "triangle"); }
}
