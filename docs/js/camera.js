// Where the camera stands. A place is [x, y, z, look x, look y, look z, field of view].
import * as THREE from "./vendor/three.js";

export const HERO = [0, 46, 470, 0, 95, -500, 45];
export const PLACES = {
  over: [-60, 690, 1640, 0, -120, 40, 48], power: [1330, 215, 60, 900, 60, -340, 45], water: [250, 190, 930, 640, 130, 610, 52], hospital: [-1230, 190, -330, -850, 50, -545, 45],
  trains: [-150, 120, 330, -450, 40, 620, 52], bank: [150, 330, -290, -40, 235, -650, 50],
};
export const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
export const ease = (t) => { t = Math.min(1, Math.max(0, t)); return t * t * t * (t * (6 * t - 15) + 10); };

export class Eye {
  constructor() { this.cam = new THREE.PerspectiveCamera(45, 1, 3, 9000); this.now = [...HERO]; this.fly = null; this.spin = 0; this.lift = 0; this.zoom = 1; this.want = { spin: 0, lift: 0, zoom: 1 }; this.idle = 0; this.wall = null; this.low = 9; this.under = -0.12; }
  go(to, secs = 3.4) { const from = this.view(); this.fly = { from, to: [...to], t: 0, secs, hop: this._hop(from, to) }; this._still(); }
  /** Where the camera is on its way from a to b. k: 0 to 1, hop: how high the way goes. */
  static way(a, b, k, hop) { const p = mix(a, b, k), up = Math.sin(Math.PI * k) ** 0.6; p[1] += hop * up; return p; }
  /** The lowest way over the roofs. */
  _hop(a, b) { const far = Math.hypot(b[0] - a[0], b[2] - a[2]), low = far * 0.16; if (!this.wall) return low; let best = low, least = Infinity; for (let h = low; h < 620; h += 20) { let hits = 0; for (let k = 0.01; k < 1; k += 0.01) { const p = Eye.way(a, b, k, h); if (this.wall(p[0], p[1], p[2], 2)) hits++; } if (hits < least) { least = hits; best = h; } if (!hits) break; } this.hits = least; return best; }
  jump(to) { this.fly = null; this.now = [...to]; this._still(); }
  _still() { this.want = { spin: 0, lift: 0, zoom: 1 }; this.spin = this.lift = 0; this.zoom = 1; this.idle = 0; }
  drag(dx, dy) { this.want.spin -= dx * 0.0042; this.want.lift += dy * 0.0032; this.idle = 0; }
  wheel(d) { this.want.zoom = Math.min(2.4, Math.max(0.35, this.want.zoom * Math.exp(d * 0.0011))); this.idle = 0; }
  /** The place with the visitor's own turning added. */
  view() {
    const [x, y, z, a, b, c, f] = this.now, dx = x - a, dy = y - b, dz = z - c, flat = Math.hypot(dx, dz), r = Math.hypot(flat, dy) * this.zoom, el = Math.min(1.45, Math.max(this.under, Math.atan2(dy, flat) + this.lift)), az = Math.atan2(dx, dz) + this.spin;
    const at = (q) => [a + Math.sin(az) * Math.cos(el) * r * q, Math.max(this.low, b + Math.sin(el) * r * q), c + Math.cos(az) * Math.cos(el) * r * q]; let p = at(1);
    if (this.wall && !this.fly && this.wall(...p, 3)) { let q = 1; do { q *= 0.94; p = at(q); } while (q > 0.12 && this.wall(...p, 3)); if (q <= 0.12) { p = at(1); while (this.wall(...p, 3)) p[1] += 4; } } // never inside a building
    return [...p, a, b, c, f];
  }
  step(dt, drift) {
    if (this.fly) { this.fly.t += dt / this.fly.secs; const k = ease(this.fly.t), a = this.fly.from, b = this.fly.to; this.now = Eye.way(a, b, k, this.fly.hop); if (this.fly.t >= 1) { this.now = [...b]; this.fly = null; } }
    this.idle += dt; if (drift && !this.fly && this.idle > 4) this.want.spin += this.wall ? dt * 0.012 * Math.cos((this.idle - 4) * 0.22) : dt * 0.012 * Math.min(1, (this.idle - 4) / 3); // close to houses it only sways
    this.want.lift = Math.min(1.2, Math.max(-0.7, this.want.lift)); const k = 1 - Math.exp(-dt * 7); this.spin += (this.want.spin - this.spin) * k; this.lift += (this.want.lift - this.lift) * k; this.zoom += (this.want.zoom - this.zoom) * k;
  }
  /** Set the camera for a picture with this shape. Narrow pictures get a wider lens, so the same things stay in view. */
  aim(v, aspect, shake = 0, lean = 0) { this.cam.position.set(v[0], v[1], v[2]); this.cam.up.set(0, 1, 0); if (lean) { const dx = v[3] - v[0], dz = v[5] - v[2], l = Math.hypot(dx, dz) || 1; this.cam.up.set((dz / l) * Math.sin(lean), Math.cos(lean), (-dx / l) * Math.sin(lean)); } this.cam.lookAt(v[3] + shake, v[4] + shake * 0.6, v[5]); const wide = 2 * Math.atan(Math.tan((v[6] * Math.PI) / 360) * 1.72); this.cam.fov = Math.min(76, Math.max(v[6], ((2 * Math.atan(Math.tan(wide / 2) / aspect)) * 180) / Math.PI)); this.cam.aspect = aspect; this.cam.updateProjectionMatrix(); this.cam.updateMatrixWorld(); return this.cam; }
}
