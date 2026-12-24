// All sound is made here with code: the music, the cities, the storm. There is not a single audio file.
// The visitor decides with a switch on the first page. Browsers only allow sound after a click anyway.
import { CLOCK, EIFFEL, HOSPITAL, LAKE, PLANT, STAR } from "./layout.js";

const midi = (n) => 440 * 2 ** ((n - 69) / 12), BEAT = 60 / 76, STEP = BEAT / 4;
const CHORDS = [[45, 52, 59, 60, 64], [41, 48, 55, 57, 64], [48, 55, 59, 62, 64], [43, 50, 57, 59, 62]]; // A minor 9, F major 9, C major 9, G 6/9
/** Sounds that live at one place: [name, x, y, z, how far they carry]. */
const PLACES = [["plant", PLANT[0], 40, PLANT[1], 260], ["fountain", LAKE[0], 10, LAKE[1], 190], ["crowd", STAR[0], 4, STAR[1], 260], ["crowd2", EIFFEL[0], 4, EIFFEL[1], 190], ["neon", 860, 10, -640, 240], ["clock", CLOCK[0], 68, CLOCK[1], 150], ["ward", HOSPITAL[0], 20, HOSPITAL[1], 150]];
const dice = (seed) => () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };

export class Sound {
  constructor() { this.on = false; this.mood = { alive: 1, tense: 0, dark: 0 }; this.step = 0; this.next = 0; this.beat = 0; this.R = dice(4711); }
  toggle(on = !this.on) {
    this.on = on; if (on && !this.ac) this.build(new (window.AudioContext || window.webkitAudioContext)({ latencyHint: "playback" }));
    if (this.ac) { if (on) this.ac.resume(); const g = this.out.gain, t = this.ac.currentTime; g.cancelScheduledValues(t); g.setValueAtTime(g.value, t); g.linearRampToValueAtTime(on ? 1 : 0, t + 0.6); this.next = Math.max(this.next, t + 0.1); } return on;
  }

  // ------------------------------------------------------------------ the instruments
  build(ac) {
    this.ac = ac; const R = dice(99), sr = ac.sampleRate, gain = (v, to) => { const g = ac.createGain(); g.gain.value = v; g.connect(to); return g; }; this.gain = gain;
    const make = (secs, fn) => { const b = ac.createBuffer(2, sr * secs, sr); for (let c = 0; c < 2; c++) { const d = b.getChannelData(c); fn(d, c); } return b; };
    const limit = ac.createDynamicsCompressor(); limit.threshold.value = -10; limit.ratio.value = 8; limit.attack.value = 0.004; limit.release.value = 0.2; this.out = gain(0, ac.destination); const soft = ac.createWaveShaper(); soft.curve = Float32Array.from({ length: 2049 }, (_, i) => { const x = (i / 1024 - 1) * 1.6; return Math.tanh(x) * 0.96; }); limit.connect(gain(0.62, soft)); soft.connect(this.out); const low = ac.createBiquadFilter(); low.type = "highpass"; low.frequency.value = 38; low.connect(limit); this.sum = gain(0.95, low);
    const hall = ac.createConvolver(); hall.buffer = make(3.2, (d) => { let low = 0; for (let i = 0; i < d.length; i++) { low += ((R() * 2 - 1) - low) * 0.32; d[i] = low * Math.exp((-3.1 * i) / sr) * Math.min(1, i / 300); } }); hall.connect(gain(0.9, this.sum)); this.hall = gain(1, hall);
    this.white = make(4, (d) => { for (let i = 0; i < d.length; i++) d[i] = R() * 2 - 1; }); this.brown = make(4, (d) => { let b = 0; for (let i = 0; i < d.length; i++) { b = b * 0.985 + (R() * 2 - 1) * 0.12; d[i] = b; } });
    this.music = gain(0.62, this.sum); this.musicHall = gain(0.5, this.hall); this.music.connect(this.musicHall); this.fx = gain(1, this.sum); this.fxHall = gain(0.35, this.hall); this.fx.connect(this.fxHall);
    const loop = (buf, type, f, q, to, v = 0, rate = 1) => { const s = ac.createBufferSource(), l = ac.createBiquadFilter(), g = gain(v, to); s.buffer = buf; s.loop = true; s.playbackRate.value = rate; l.type = type; l.frequency.value = f; l.Q.value = q; s.connect(l).connect(g); s.start(); g.tone = l; return g; }; this.loop = loop;
    this.air = loop(this.brown, "lowpass", 480, 0.5, this.sum, 0.3); this.wind = loop(this.brown, "bandpass", 420, 1.6, this.sum, 0); this.rain = loop(this.white, "bandpass", 2600, 0.35, this.sum, 0); this.rainLow = loop(this.brown, "lowpass", 900, 0.3, this.sum, 0);
    // two halves of the city: in the split view the open city is left and the guarded one right
    this.half = [-0.75, 0.75].map((p) => { const pan = ac.createStereoPanner(); pan.pan.value = 0; pan.connect(this.sum); const g = gain(0, pan), tone = [[50, 0.22], [100, 0.26], [200, 0.12], [300, 0.05]]; for (const [f, v] of tone) { const o = ac.createOscillator(); o.frequency.value = f; o.connect(gain(v * 0.12, g)); o.start(); } loop(this.brown, "lowpass", 900, 0.4, g, 0.08); g.pan = pan; g.side = p; return g; });
    // sounds with a place
    this.near = Object.fromEntries(PLACES.map(([name]) => { const pan = ac.createStereoPanner(); pan.connect(this.sum); const g = gain(0, pan); g.pan = pan; return [name, g]; }));
    for (const f of [50, 100.4, 149.6, 251]) { const o = ac.createOscillator(); o.type = f < 60 ? "sine" : "triangle"; o.frequency.value = f; o.connect(gain(0.16, this.near.plant)); o.start(); } loop(this.brown, "lowpass", 260, 1, this.near.plant, 0.3);
    loop(this.white, "bandpass", 1500, 0.3, this.near.fountain, 0.34); loop(this.white, "highpass", 5200, 0.3, this.near.fountain, 0.12); loop(this.brown, "bandpass", 420, 0.6, this.near.fountain, 0.14);
    for (const n of ["crowd", "crowd2"]) for (const [f, r] of [[310, 1], [520, 1.13], [860, 0.9]]) { const g = loop(this.brown, "bandpass", f, 3.2, this.near[n], 0.32, r), o = ac.createOscillator(); o.frequency.value = 2.1 + r * 1.7; o.connect(gain(0.22, g.gain)); o.start(); }
    for (const f of [120, 240.6, 480.9, 3150]) { const o = ac.createOscillator(); o.type = "sawtooth"; o.frequency.value = f; const l = ac.createBiquadFilter(); l.type = "bandpass"; l.frequency.value = f > 1000 ? f : 900; l.Q.value = 2; o.connect(l).connect(gain(f > 1000 ? 0.006 : 0.055, this.near.neon)); o.start(); } loop(this.brown, "bandpass", 640, 1, this.near.neon, 0.12);
    // trains and the helicopter you sit in
    this.rails = (() => { const pan = ac.createStereoPanner(); pan.connect(this.sum); const g = gain(0, pan); g.pan = pan; loop(this.brown, "bandpass", 190, 1.2, g, 0.6); loop(this.white, "bandpass", 1900, 3, g, 0.09); return g; })();
    this.blades = gain(0, this.sum); { const beat = loop(this.brown, "lowpass", 260, 1.2, this.blades, 0.45), o = ac.createOscillator(); o.type = "sawtooth"; o.frequency.value = 11.4; o.connect(gain(0.75, beat.gain)); o.start(); loop(this.white, "bandpass", 1300, 0.6, this.blades, 0.06); }
    this.next = ac.currentTime + 0.1; this.beat = ac.currentTime + 0.3;
  }
  _note(f, at, long, vol, { type = "triangle", cut = 2400, pan = 0, attack = 0.01, to = this.music } = {}) {
    const ac = this.ac, o = ac.createOscillator(), l = ac.createBiquadFilter(), g = ac.createGain(), p = ac.createStereoPanner(); o.type = type; o.frequency.value = f; l.type = "lowpass"; l.frequency.setValueAtTime(cut, at); l.frequency.exponentialRampToValueAtTime(Math.max(120, cut * 0.35), at + long); p.pan.value = pan;
    g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(vol, at + attack); g.gain.exponentialRampToValueAtTime(0.0004, at + long); o.connect(l).connect(g).connect(p).connect(to); o.start(at); o.stop(at + long + 0.05);
  }
  _pad(notes, at, long, vol, cut) { for (const [i, n] of notes.entries()) for (const d of [-5, 5]) { const ac = this.ac, o = ac.createOscillator(), l = ac.createBiquadFilter(), g = ac.createGain(), p = ac.createStereoPanner(); o.type = "sawtooth"; o.frequency.value = midi(n); o.detune.value = d + i; l.type = "lowpass"; l.Q.value = 0.4; l.frequency.setValueAtTime(cut * 0.6, at); l.frequency.linearRampToValueAtTime(cut, at + long * 0.5); l.frequency.linearRampToValueAtTime(cut * 0.55, at + long); p.pan.value = (d / 5) * 0.55; g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(vol, at + 1.4); g.gain.setValueAtTime(vol, at + long - 0.6); g.gain.linearRampToValueAtTime(0, at + long + 1.6); o.connect(l).connect(g).connect(p).connect(this.music); o.start(at); o.stop(at + long + 1.7); } }
  _burst(freq, secs, vol, { q = 1, at = this.ac.currentTime, type = "bandpass", to = this.fx, pan = 0, end = freq } = {}) { const ac = this.ac, s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain(), p = ac.createStereoPanner(); s.buffer = this.white; f.type = type; f.Q.value = q; f.frequency.setValueAtTime(freq, at); f.frequency.exponentialRampToValueAtTime(end, at + secs); g.gain.setValueAtTime(vol, at); g.gain.exponentialRampToValueAtTime(0.0005, at + secs); p.pan.value = pan; s.connect(f).connect(g).connect(p).connect(to); s.start(at, this.R() * 3, secs); }
  _drop(f0, f1, secs, vol, { type = "sine", at = this.ac.currentTime, pan = 0 } = {}) { const ac = this.ac, o = ac.createOscillator(), g = ac.createGain(), p = ac.createStereoPanner(); o.type = type; o.frequency.setValueAtTime(f0, at); o.frequency.exponentialRampToValueAtTime(f1, at + secs * 0.7); g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(vol, at + 0.006); g.gain.exponentialRampToValueAtTime(0.0005, at + secs); p.pan.value = pan; o.connect(g).connect(p).connect(this.fx); o.start(at); o.stop(at + secs + 0.05); }

  // ------------------------------------------------------------------ the music listens to the city
  /** Write the music a little ahead of time. mood: alive 0..1, tense 0..1 */
  play(until) {
    while (this.next < until) {
      const at = this.next, s = this.step, bar = Math.floor(s / 16), in16 = s % 16, c = CHORDS[Math.floor(bar / 2) % 4], { alive, tense } = this.mood, light = Math.max(0, (alive - 0.12) / 0.88), R = this.R; this.next += STEP; this.step++;
      if (light > 0.05) {
        if (s % 32 === 0) this._pad(c, at, STEP * 32, 0.026 * (0.35 + 0.65 * light), 700 + 1700 * light * (1 - tense * 0.4));
        if (tense < 0.5 && (in16 % 4 === 0 ? R() < 0.62 : R() < 0.20)) this._note(midi(c[1 + Math.floor(R() * 4)] + (R() < 0.4 ? 24 : 12)), at, 2.4, 0.13 * light * (0.6 + R() * 0.4), { type: "sine", cut: 5200, pan: R() * 1.2 - 0.6 });
        if (in16 === 0) this._note(midi(c[0] - 12), at, BEAT * 3.4, 0.13 * light, { type: "triangle", cut: 700 });
      }
      if (tense > 0.35 && light > 0.05) { // an attack: a pulse, a clock, a low string
        if (s % 2 === 0) this._note(midi(33 + (in16 === 14 ? 3 : 0)), at, 0.20, 0.34 * tense, { type: "sawtooth", cut: 400 + 1500 * tense, attack: 0.004 });
        if (s % 4 === 2) this._burst(7800, 0.035, 0.34 * tense, { q: 1.2, at, to: this.music, pan: s % 8 === 2 ? -0.4 : 0.4 });
        if (in16 === 0) this._note(midi(57), at, BEAT * 3.6, 0.09 * tense, { type: "sawtooth", cut: 2200, attack: 0.5 });
      }
    }
    if (this.mood.alive < 0.12 && this.beat < until) { this.beat = Math.max(this.beat, this.ac.currentTime); for (const [d, v] of [[0, 0.5], [0.26, 0.32]]) this._drop(98, 46, 0.3, v, { at: this.beat + d, type: "triangle" }); this.beat += 1.25; } else if (this.mood.alive >= 0.12) this.beat = until;
  }
  /** Once per picture. w: { alive, tense, storm, ride, split, two: [open, guarded], eye: [x, y, z], right: [x, z], trains, fountain, power, rail: [x, z] } */
  update(w) {
    if (!this.on || !this.ac) return; const t = this.ac.currentTime, go = (p, v, k = 0.25) => p.setTargetAtTime(v, t, k); this.mood.alive = w.alive; this.mood.tense += (w.tense - this.mood.tense) * 0.05; this.play(t + 0.35);
    const high = Math.min(1, Math.max(0, (w.eye[1] - 30) / 700)), dead = 1 - w.alive;
    go(this.air.gain, (0.03 + 0.07 * w.alive) * (1 - high * 0.5)); go(this.wind.gain, 0.02 + high * 0.05 + dead * 0.17 + w.storm * 0.13, 0.8); go(this.wind.tone.frequency, 330 + 160 * Math.sin(t * 0.37) + 90 * Math.sin(t * 1.1), 0.4); go(this.rain.gain, 0.13 * w.storm); go(this.rainLow.gain, 0.10 * w.storm); go(this.blades.gain, w.ride ? 0.4 : 0, 0.5);
    this.half.forEach((g, i) => { go(g.gain, w.split ? w.two[i] * 0.5 : i ? 0 : w.alive * 0.6); go(g.pan.pan, w.split ? g.side : 0); });
    const place = (g, x, y, z, reach, vol) => { const dx = x - w.eye[0], dy = y - w.eye[1], dz = z - w.eye[2], d = Math.hypot(dx, dy, dz); go(g.gain, vol / (1 + (d / (reach * 0.42)) ** 2) * (d > reach * 6 ? 0 : 1)); go(g.pan.pan, Math.max(-0.9, Math.min(0.9, ((dx * w.right[0] + dz * w.right[1]) / (d + 20)) * 0.95))); };
    const power = { plant: w.power, fountain: w.fountain, crowd: 0.45, crowd2: 0.45, neon: w.power, clock: 0, ward: 0 }; for (const [n, x, y, z, r] of PLACES) place(this.near[n], x, y, z, r, 0.85 * power[n]); place(this.rails, w.rail[0], 16, w.rail[1], 150, 0.8 * w.trains);
  }

  // ------------------------------------------------------------------ single moments. pan: -1 left, 1 right
  attack() { if (!this.on) return; this._burst(2400, 0.09, 1.1, { q: 0.8 }); this._drop(230, 44, 0.75, 0.75, { type: "triangle" }); this._burst(900, 0.5, 0.5, { end: 120 }); }
  click() { if (!this.on) return; this._burst(3100, 0.03, 0.6, { q: 2.5 }); this._drop(520, 180, 0.07, 0.22); }
  zap(pan = 0) { if (!this.on) return; const t = this.ac.currentTime; for (let i = 0; i < 9; i++) this._burst(2200 + this.R() * 5200, 0.03 + this.R() * 0.06, 0.9, { q: 1.4, at: t + this.R() * 0.55, pan }); this._burst(1200, 0.8, 0.7, { end: 160, pan }); this._drop(130, 34, 1.2, 0.7, { pan }); }
  /** The turbines run down and the last light clicks off. */
  dark(pan = 0) { if (!this.on) return; const t = this.ac.currentTime; this._drop(310, 26, 3.4, 0.30, { type: "sawtooth", pan }); this._drop(98, 22, 3.8, 0.95, { pan }); this._drop(49, 20, 4.2, 0.6, { type: "triangle", pan }); for (let i = 0; i < 4; i++) this._burst(1900, 0.05, 0.75, { q: 2, at: t + 0.15 + i * 0.34, pan }); }
  saved(pan = 0.3) { if (!this.on) return; const t = this.ac.currentTime; for (const [i, n] of [69, 76, 81, 88].entries()) this._note(midi(n), t + i * 0.085, 1.5, 0.15, { type: "sine", cut: 7000, pan, to: this.fx }); }
  back() { if (!this.on) return; const t = this.ac.currentTime; this._drop(46, 210, 1.7, 0.34, { type: "triangle" }); this._burst(300, 1.6, 0.35, { end: 5200, q: 0.7 }); for (const [i, n] of [57, 64, 69, 72, 76].entries()) this._note(midi(n), t + 0.5 + i * 0.13, 2.6, 0.13, { type: "triangle", cut: 4200, to: this.fx, pan: i * 0.25 - 0.5 }); }
  pop(pan = 0) { if (!this.on) return; const t = this.ac.currentTime + 0.12; this._drop(170, 36, 0.8, 0.8, { at: t, pan }); this._burst(1300, 0.6, 0.8, { at: t, end: 220, q: 0.5, pan }); for (let i = 0; i < 16; i++) this._burst(5200 + this.R() * 3000, 0.025, 0.22, { at: t + 0.45 + this.R() * 1.1, q: 4, pan: pan + this.R() * 0.5 - 0.25 }); }
  /** near: 0 far away (a late, deep roll) to 1 (a hard crack first). */
  thunder(pan = 0, near = 0.6) { if (!this.on) return; const ac = this.ac, t = ac.currentTime + 0.9 - near * 0.75; if (near > 0.35) { this._burst(5200, 0.22, 1.3 * near, { at: t, end: 700, q: 0.4, pan }); for (let i = 0; i < 5; i++) this._burst(2600, 0.07, 0.9 * near, { at: t + 0.05 + this.R() * 0.3, q: 0.7, pan }); }
    const s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain(), p = ac.createStereoPanner(); s.buffer = this.brown; s.loop = true; f.type = "lowpass"; f.frequency.setValueAtTime(260 + near * 420, t); f.frequency.exponentialRampToValueAtTime(60, t + 4.5); p.pan.setValueAtTime(pan, t); p.pan.linearRampToValueAtTime(pan * 0.2, t + 4); g.gain.setValueAtTime(0, t); for (const [d, v] of [[0.05, 1.3], [0.4, 0.5], [0.7, 1.0], [1.4, 0.4], [1.9, 0.7], [2.8, 0.25], [5, 0.001]]) g.gain.linearRampToValueAtTime(v * (0.45 + near * 0.4), t + d); s.connect(f).connect(g).connect(p).connect(this.fx); s.start(t); s.stop(t + 5.1); }
}
