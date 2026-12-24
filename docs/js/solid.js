// Landmarks, bridges and other steel and stone. All of it is collected into one mesh.
import * as THREE from "./vendor/three.js";

const UNIT = new THREE.BoxGeometry(1, 1, 1), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), UP = new THREE.Vector3(0, 1, 0);

export class Solid {
  constructor() { this.pos = []; this.nor = []; this.col = []; this.glow = []; this.zone = []; this.truss = []; this.index = []; }
  /** Add a geometry. look: {color, glow, d: district, thr} */
  add(geo, matrix, look, long = 0) {
    const flat = geo.attributes.position, side = geo.attributes.normal;
    const g = geo.clone().applyMatrix4(matrix), base = this.pos.length / 3, p = g.attributes.position, n = g.attributes.normal;
    const c = new THREE.Color(look.color ?? "#30343a"), e = look.glow ? new THREE.Color(look.glow) : new THREE.Color(0, 0, 0), k = look.power ?? 1;
    for (let i = 0; i < p.count; i++) {
      this.pos.push(p.getX(i), p.getY(i), p.getZ(i)); this.nor.push(n.getX(i), n.getY(i), n.getZ(i));
      this.col.push(c.r, c.g, c.b); this.glow.push(e.r * k, e.g * k, e.b * k); this.zone.push(look.d ?? 0, look.thr ?? 0.05);
      if (long && Math.abs(side.getY(i)) < 0.5) this.truss.push(flat.getY(i) * long, 2 * (Math.abs(side.getX(i)) > 0.5 ? flat.getZ(i) : flat.getX(i)), 1); else this.truss.push(0, 0, look.stone ? 2 : look.rail ? 3 : 0);
    }
    if (g.index) for (let i = 0; i < g.index.count; i++) this.index.push(base + g.index.getX(i)); else for (let i = 0; i < p.count; i++) this.index.push(base + i);
    return this;
  }
  box(x, y, z, w, h, d, look, rot = 0) { return this.add(UNIT, M.compose(new THREE.Vector3(x, y + h / 2, z), Q.setFromAxisAngle(UP, rot), new THREE.Vector3(w, h, d)), look); }
  /** A straight beam between two points. */
  beam(a, b, w, look) {
    const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), dir = B.clone().sub(A), len = dir.length();
    return this.add(UNIT, M.compose(A.add(B).multiplyScalar(0.5), Q.setFromUnitVectors(UP, dir.normalize()), new THREE.Vector3(w, len, w)), look, look.truss && w > 0.8 ? len / w : 0);
  }
  lathe(x, y, z, profile, look, seg = 40) { return this.add(new THREE.LatheGeometry(profile.map(([r, h]) => new THREE.Vector2(r, h)), seg), new THREE.Matrix4().makeTranslation(x, y, z), look); }
  geometry() {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(this.pos, 3)); g.setAttribute("normal", new THREE.Float32BufferAttribute(this.nor, 3));
    g.setAttribute("aCol", new THREE.Float32BufferAttribute(this.col, 3)); g.setAttribute("aGlow", new THREE.Float32BufferAttribute(this.glow, 3));
    g.setAttribute("aTruss", new THREE.Float32BufferAttribute(this.truss, 3)); g.setAttribute("aZone", new THREE.Float32BufferAttribute(this.zone, 2)); g.setIndex(this.index);
    return g;
  }
}

const lerp = (table, y) => { for (let i = 1; i < table.length; i++) if (y <= table[i][0]) { const [a, b] = [table[i - 1], table[i]], t = (y - a[0]) / (b[0] - a[0]); return b.length > 2 ? [a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t] : a[1] + (b[1] - a[1]) * t; } return table.at(-1).slice(1); };

/** An iron tower: four legs that lean in and join, braced like a railway bridge. */
export function latticeTower(S, x, z, { profile, join, top, decks, look, mast, step = 11, turn = 0, thick = 1 }) {
  const c = Math.cos(turn), s = Math.sin(turn), at = (px, y, pz) => [x + px * c + pz * s, y, z - px * s + pz * c];
  const levels = []; for (let y = 0; y < top; y += step * (y > join ? 0.92 : 1)) levels.push(y); levels.push(top);
  for (let i = 1; i < levels.length; i++) {
    const [y0, y1] = [levels[i - 1], levels[i]], [o0, n0] = lerp(profile, y0), [o1, n1] = lerp(profile, y1);
    const l = { ...look(y0), truss: true }, th = Math.max(0.9, 3 - y0 / 110) * thick;
    if (y0 < join) for (const [sx, sz] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) {
      const C0 = [[o0, o0], [o0, n0], [n0, n0], [n0, o0]], C1 = [[o1, o1], [o1, n1], [n1, n1], [n1, o1]];
      for (let k = 0; k < 4; k++) {
        const j = (k + 1) % 4, P = (q, y) => at(q[0] * sx, y, q[1] * sz);
        S.beam(P(C0[k], y0), P(C1[k], y1), th, l); S.beam(P(C0[k], y0), P(C1[j], y1), th * 0.45, l); S.beam(P(C0[j], y0), P(C1[k], y1), th * 0.45, l); S.beam(P(C1[k], y1), P(C1[j], y1), th * 0.5, l);
      }
    } else {
      const C = (o) => [[o, o], [o, -o], [-o, -o], [-o, o]];
      for (let k = 0; k < 4; k++) { const j = (k + 1) % 4, a = C(o0), b = C(o1), P = (q, y) => at(q[0], y, q[1]); S.beam(P(a[k], y0), P(b[k], y1), th, l); S.beam(P(a[k], y0), P(b[j], y1), th * 0.45, l); S.beam(P(a[j], y0), P(b[k], y1), th * 0.45, l); S.beam(P(b[k], y1), P(b[j], y1), th * 0.4, l); }
    }
  }
  for (const [y, w, h, o] of decks) S.box(x, y, z, w, h, w, { ...look(y), ...o }, turn);
  if (mast) S.beam([x, top, z], [x, top + mast, z], 1.4, look(top));
}

/** The low arches between the feet of the Paris tower. */
export function feetArches(S, x, z, r, look) {
  for (let side = 0; side < 4; side++) for (let i = 0; i < 14; i++) {
    const p = (t) => { const a = Math.PI * t, u = -Math.cos(a) * r, y = 14 + Math.sin(a) * 27; return side % 2 ? [x + (side - 2) * (r + 7), y, z + u] : [x + u, y, z + (side - 1) * (r + 7)]; };
    S.beam(p(i / 14), p((i + 1) / 14), 1.5, look);
  }
}

/** A suspension bridge from a to b (both [x, z]). */
export function hangingBridge(S, a, b, { deck = 17, tower = 84, look, stone, lights }) {
  const L = Math.hypot(b[0] - a[0], b[1] - a[1]), u = [(b[0] - a[0]) / L, (b[1] - a[1]) / L], v = [-u[1], u[0]], rot = -Math.atan2(u[1], u[0]);
  const P = (t, side, y) => [a[0] + u[0] * t * L + v[0] * side, y, a[1] + u[1] * t * L + v[1] * side];
  const mid = P(0.5, 0, 0); S.box(mid[0], deck - 2, mid[2], L, 2.4, 24, look, rot);
  const T = [0.24, 0.76];
  for (const t of T) { for (const s of [-11, 0, 11]) { const p = P(t, s, 0); S.box(p[0], -6, p[2], 9, tower, 6, stone, rot); } const p = P(t, 0, 0); S.box(p[0], tower - 16, p[2], 10, 14, 30, stone, rot); S.box(p[0], tower - 3, p[2], 12, 4, 33, stone, rot); }
  const cable = (t) => { const k = t < T[0] ? t / T[0] : t > T[1] ? (1 - t) / (1 - T[1]) : 0; return t < T[0] || t > T[1] ? deck + (tower - deck) * k * k * 0.6 + (tower - deck) * k * 0.4 : deck + 5 + (tower - deck - 5) * Math.pow((t - 0.5) / 0.26, 2); };
  const N = Math.round(L / 9);
  for (const s of [-11, 11]) for (let i = 0; i < N; i++) {
    const t0 = i / N, t1 = (i + 1) / N; S.beam(P(t0, s, cable(t0)), P(t1, s, cable(t1)), 0.9, look); S.beam(P(t0, s, deck), P(t0, s, cable(t0)), 0.22, look);
    const p = P(t0, s, cable(t0) + 1.2); lights.push([...p, look.d, look.thr ?? 0.05]);
  }
  return { a, b, y: deck };
}
