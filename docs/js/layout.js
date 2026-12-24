// The map of the world city. Pure numbers, no three.js: every building, road, lamp and car starts here.
// Units are metres. North is -z. New York is north of the bay, Paris west, Tokyo east, London south west, Dubai south east.

export const DISTRICTS = ["tokyo", "dubai", "paris", "london", "newyork"]; // same order as the services: power, water, hospital, trains, bank
export const [TOKYO, DUBAI, PARIS, LONDON, NEWYORK] = [0, 1, 2, 3, 4];
export const STYLE = { glass: 0, deco: 1, brick: 2, stone: 3, zinc: 4, tokyo: 5, gulf: 6, plain: 7, gothic: 8, clinic: 9 };
export const SIZE = 1800; // the detailed map goes from -SIZE to SIZE

export function rng(seed) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

const channel = (x) => (x < 0 ? 30 + 60 * Math.sin((x + 600) / 260) : -20 - 70 * Math.sin((x - 600) / 300));
export const BAY = { a: 640, b: 430 };
/** Metres to the water: negative inside it (good enough close to the shore). */
export function shore(x, z) {
  const k = Math.hypot(x / BAY.a, z / BAY.b);
  const bay = (k - 1) * Math.min(BAY.a, BAY.b) * 1.05;
  const river = Math.abs(x) > 420 ? Math.abs(z - channel(x)) - 80 : 1e3;
  return Math.min(bay, river);
}
export { channel };

export function district(x, z) {
  if (z < channel(x)) return x < -500 - (z + 430) * 0.12 ? PARIS : x > 500 + (z + 430) * 0.12 ? TOKYO : NEWYORK;
  return x < 130 ? LONDON : DUBAI;
}

/** The elevated railway: a loop around the bay that visits all five districts. */
export function rail(t) {
  const a = t * Math.PI * 2;
  return [Math.cos(a) * 742, 15, Math.sin(a) * 532];
}

/** Is there a building at this point, or nearer than `room` metres? Quick: it looks only at the boxes around it. */
export function finder(boxes) {
  const S = 60, grid = new Map(); for (const b of boxes) { const r = Math.hypot(b.w, b.d) / 2 + 8; for (let i = Math.floor((b.x - r) / S); i <= Math.floor((b.x + r) / S); i++) for (let j = Math.floor((b.z - r) / S); j <= Math.floor((b.z + r) / S); j++) { const k = i * 4096 + j; (grid.get(k) ?? grid.set(k, []).get(k)).push(b); } }
  return (x, y, z, room = 0) => (grid.get(Math.floor(x / S) * 4096 + Math.floor(z / S)) ?? []).some((b) => { if (y > b.y + b.h + room || y < b.y - room) return false; const c = Math.cos(b.rot), s = Math.sin(b.rot), dx = x - b.x, dz = z - b.z, k = 1 + (b.taper - 1) * Math.min(1, Math.max(0, (y - b.y) / b.h)); return Math.max(Math.abs(dx * c - dz * s) - (b.w * k) / 2, Math.abs(dx * s + dz * c) - (b.d * k) / 2) < room; });
}

export const HUBS = { // where each service lives, and how high its AI link starts
  power: [960, 0, -285, 95], water: [610, 0, 640, 30], hospital: [-905, 0, -560, 48], trains: [-520, 0, 640, 40], bank: [-30, 0, -640, 372],
};
export const EIFFEL = [-590, -430], RED_TOWER = [640, -455], CLOCK = [-330, 452], WHEEL = [-120, 470], NEEDLE = [610, 760], PLANT = [960, -285],
  STAR = [-1120, -470], HOSPITAL = [-905, -560], STATION = [-520, 640], BANK = [-30, -640], LAKE = [610, 640];

const KEEP_CLEAR = [[EIFFEL, 88], [RED_TOWER, 58], [CLOCK, 62], [WHEEL, 60], [NEEDLE, 62], [PLANT, 150], [STAR, 46], [HOSPITAL, 74], [STATION, 92], [BANK, 40], [LAKE, 92], [[60, -520], 34], [[170, -760], 36], [[-210, -560], 30], [[250, 505], 48], [[-760, 760], 40]];

export function layout() {
  const boxes = [], roads = [], lamps = [], signs = [], beacons = [], squares = [];
  const clear = (x, z, r) => KEEP_CLEAR.every(([p, q]) => Math.hypot(x - p[0], z - p[1]) > q + r);
  const railGap = (x, z, r) => Math.abs(Math.hypot(x / 742, z / 532) - 1) * 560 > r + 9;
  /** One box of a building. rot turns it, taper shrinks its top, thr is the moment its block loses power. */
  const box = (x, y, z, w, h, d, o) => boxes.push({ x, y, z, w, h, d, rot: 0, taper: 1, style: 0, dist: 0, thr: 0.5, seed: Math.random(), ...o });
  const R = rng(20261224);
  const thr = (d, x, z) => { // power is lost block by block, starting far from the hub
    const h = [HUBS.power, HUBS.water, HUBS.hospital, HUBS.trains, HUBS.bank][d];
    const far = Math.min(1, Math.hypot(x - h[0], z - h[2]) / 900);
    const n = Math.sin(Math.round(x / 70) * 127.1 + Math.round(z / 70) * 311.7) * 43758.5453;
    return 0.06 + 0.86 * (0.62 * far + 0.38 * (n - Math.floor(n)));
  };
  const road = (d, x1, z1, x2, z2, w, o = {}) => { // cut into dry pieces
    const len = Math.hypot(x2 - x1, z2 - z1), n = Math.max(1, Math.round(len / 12));
    let from = null;
    for (let i = 0; i <= n; i++) {
      const t = i / n, x = x1 + (x2 - x1) * t, z = z1 + (z2 - z1) * t;
      const dry = shore(x, z) > 14 + w / 2 && Math.hypot(x - LAKE[0], z - LAKE[1]) > 105 + w / 2 && (o.any || district(x, z) === d);
      if (dry && from === null) from = [x, z];
      if ((!dry || i === n) && from !== null) {
        if (Math.hypot(x - from[0], z - from[1]) > 40) roads.push({ a: from, b: [x, z], w, d });
        from = null;
      }
    }
  };
  const roof = (x, z, y, w, d, rot, base) => { // small things on the roof
    const n = 1 + Math.floor(R() * 3);
    for (let i = 0; i < n; i++) {
      const s = 2 + R() * Math.min(w, d) * 0.3, ox = (R() - 0.5) * (w - s) * 0.8, oz = (R() - 0.5) * (d - s) * 0.8, c = Math.cos(rot), q = Math.sin(rot);
      box(x + ox * c + oz * q, y, z - ox * q + oz * c, s, 1.5 + R() * 4, s * (0.6 + R()), { ...base, style: STYLE.plain, taper: 1, seed: R() });
    }
  };

  // ---------------------------------------------------------------- buildings by kind
  const tower = (x, z, w, d, h, rot, dist, style) => {
    const base = { rot, dist, style, thr: thr(dist, x, z), seed: R() };
    if (style === STYLE.deco && h > 60) { // steps, like the towers of 1930
      const podium = 14 + R() * 12;
      box(x, 0, z, w, podium, d, base);
      let y = podium, s = 0.86;
      const parts = 2 + Math.floor(R() * 3);
      for (let i = 0; i < parts; i++) {
        const top = i === parts - 1 ? h : y + (h - y) * (0.45 + R() * 0.2);
        box(x, y, z, w * s, top - y, d * s, { ...base, seed: base.seed + i * 0.01 });
        y = top; s *= 0.72;
      }
      if (h > 130) { box(x, y, z, w * s * 0.8, 10 + R() * 14, d * s * 0.8, { ...base, taper: 0.1, style: STYLE.zinc }); beacons.push([x, y + 26, z]); }
      else roof(x, z, y, w * s, d * s, rot, base);
      return;
    }
    if (h > 70 && R() < 0.4) box(x, 0, z, w, 10 + R() * 8, d, { ...base, seed: R() });
    const s = h > 70 ? 0.8 : 1, taper = style === STYLE.glass && h > 120 && R() < 0.35 ? 0.62 + R() * 0.25 : 1;
    box(x, 0, z, w * s, h, d * s, { ...base, taper });
    if (taper === 1 && h > 90 && R() < 0.4) box(x, h, z, w * s * 0.7, 8 + R() * 20, d * s * 0.7, { ...base, seed: R() });
    else roof(x, z, h, w * s * taper, d * s * taper, rot, base);
    if (h > 150) { box(x, h, z, 1.6, 30 + R() * 25, 1.6, { ...base, style: STYLE.plain, taper: 0.2 }); beacons.push([x, h + 34, z]); }
  };

  // ---------------------------------------------------------------- New York: a hard grid, very tall
  for (let x = -520; x <= 520; x += 84) road(NEWYORK, x, -400, x, -1500, 18);
  for (let z = -446; z >= -1500; z -= 58) road(NEWYORK, -760, z, 760, z, 12);
  for (let bx = -478; bx <= 520; bx += 84) for (let bz = -475; bz > -1500; bz -= 58) {
    if (district(bx, bz) !== NEWYORK || shore(bx, bz) < 40) continue;
    const parts = R() < 0.35 ? 1 : 2;
    for (let i = 0; i < parts; i++) {
      const w = (66 / parts) * (0.92 + R() * 0.06), x = bx + (i - (parts - 1) / 2) * (66 / parts), d = 40 + R() * 4;
      if (!clear(x, bz, w * 0.6) || !railGap(x, bz, 26)) continue;
      const mid = Math.exp(-((bx / 420) ** 2)) * Math.exp(-(((bz + 660) / 330) ** 2));
      const front = bz > -560 ? 1 : 0;
      let h = 24 + R() * 46 + mid * (60 + R() * R() * 330) + front * (40 + R() * 75);
      if (bz > -600 && Math.abs(bx) < 500) h = Math.max(h, 118 + R() * 60);
      tower(x, bz, bz > -520 ? w * 1.12 : w, d, Math.min(h, 330), 0, NEWYORK, [STYLE.glass, STYLE.deco, STYLE.deco, STYLE.brick, STYLE.glass][Math.floor(R() * 5)]);
    }
  }

  // ---------------------------------------------------------------- Paris: twelve avenues and a star
  const [sx, sz] = STAR;
  for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2 + 0.13; road(PARIS, sx + Math.cos(a) * 40, sz + Math.sin(a) * 40, sx + Math.cos(a) * 900, sz + Math.sin(a) * 900, 22); }
  for (let r = 44; r < 760; r += 66) {
    const n = Math.max(12, Math.round((r * 6.283) / 60));
    for (let i = 0; i < n; i++) { const a = (i / n) * 6.2832, b = ((i + 1) / n) * 6.2832; road(PARIS, sx + Math.cos(a) * r, sz + Math.sin(a) * r, sx + Math.cos(b) * r, sz + Math.sin(b) * r, 11); }
  }
  for (let r = 44; r < 740; r += 66) {
    for (const side of [18, 48]) { // two rows of houses, a courtyard between them
      const rr = r + side, step = 19;
      const n = Math.floor((rr * 6.2832) / step);
      for (let i = 0; i < n; i++) {
        const a = (i / n) * 6.2832, x = sx + Math.cos(a) * rr, z = sz + Math.sin(a) * rr;
        const near = Math.abs((((a - 0.13) / 6.2832) * 12) % 1 - 0.5); // 0.5 = on an avenue
        if ((0.5 - near) * (6.2832 / 12) * rr < 20 || district(x, z) !== PARIS || shore(x, z) < 34 || !clear(x, z, 12) || !railGap(x, z, 12)) continue;
        const h = 18.5 + Math.floor(R() * 3) * 1.6, base = { rot: -a + Math.PI / 2, dist: PARIS, thr: thr(PARIS, x, z), seed: R() };
        box(x, 0, z, step * 1.0, h, 14, { ...base, style: STYLE.stone });
        box(x, h, z, step * 1.0, 6.2, 14, { ...base, style: STYLE.zinc, taper: 0.72 });
        if (R() < 0.5) box(x + (R() - 0.5) * 10, h + 5, z + (R() - 0.5) * 4, 1, 4, 3, { ...base, style: STYLE.brick });
      }
    }
  }

  // ---------------------------------------------------------------- Tokyo: small lots, no two houses alike
  const turn = 0.2, tc = Math.cos(turn), ts = Math.sin(turn), T = (u, v) => [1000 + u * tc - v * ts, -720 + u * ts + v * tc];
  for (let u = -900; u <= 900; u += 56) { const a = T(u, -900), b = T(u, 900); road(TOKYO, ...a, ...b, u % 168 === 60 ? 20 : 10); }
  for (let v = -900; v <= 900; v += 50) { const a = T(-900, v), b = T(900, v); road(TOKYO, ...a, ...b, 10); }
  for (let u = -872; u <= 900; u += 56) for (let v = -875; v <= 900; v += 50) {
    const lots = [[-11.5, -10], [11.5, -10], [-11.5, 10], [11.5, 10]], big = R() < 0.24;
    for (const [lu, lv] of big ? [[0, 0]] : lots) {
      const [x, z] = T(u + lu, v + lv), size = big ? 25 : 12;
      if (district(x, z) !== TOKYO || shore(x, z) < 26 + size || !clear(x, z, size) || !railGap(x, z, size)) continue;
      const mid = Math.exp(-(((x - 860) / 330) ** 2) - (((z + 640) / 260) ** 2));
      const h = big ? 45 + R() * 60 + mid * 130 * R() : 14 + R() * 26 + mid * 40 * R(), w = big ? 41 : 21 * (0.85 + R() * 0.14), d = big ? 37 : 18.5 * (0.85 + R() * 0.14);
      const base = { rot: -turn, dist: TOKYO, thr: thr(TOKYO, x, z), seed: R() };
      if (big && h > 70) tower(x, z, w, d, h, -turn, TOKYO, R() < 0.5 ? STYLE.glass : STYLE.tokyo);
      else { box(x, 0, z, w, h, d, { ...base, style: STYLE.tokyo }); roof(x, z, h, w, d, -turn, base); }
      if (R() < 0.5 + mid * 0.6) { // a tall sign on the corner
        const side = R() < 0.5 ? 1 : -1, face = R() < 0.5, hh = Math.min(h * 0.75, 11 + R() * 20), ww = hh * 0.26;
        const ou = face ? (w / 2 + 1.2) * side : (R() - 0.5) * w * 0.6, ov = face ? (R() - 0.5) * d * 0.6 : (d / 2 + 1.2) * side;
        signs.push({ x: x + ou * tc - ov * ts, y: 4 + R() * Math.max(1, h * 0.9 - hh), z: z + ou * ts + ov * tc, w: ww, h: hh, rot: -turn + (face ? Math.PI / 2 : 0) + (R() < 0.6 ? Math.PI / 2 : 0), cell: Math.floor(R() * 16), dist: TOKYO, thr: base.thr });
      }
    }
  }

  // ---------------------------------------------------------------- London: crooked streets, brick, a few new towers
  const L = (u, v) => { const a = 0.32, c = Math.cos(a), s = Math.sin(a), bu = u + 16 * Math.sin(v / 90), bv = v + 14 * Math.sin(u / 110); return [-620 + bu * c - bv * s, 760 + bu * s + bv * c]; };
  for (let u = -960; u <= 1080; u += 78) for (let v = -760; v < 820; v += 60) { const a = L(u, v), b = L(u, v + 60); road(LONDON, ...a, ...b, 11); }
  for (let v = -760; v <= 820; v += 60) for (let u = -960; u < 1080; u += 78) { const a = L(u, v), b = L(u + 78, v); road(LONDON, ...a, ...b, v % 180 === 20 ? 16 : 10); }
  for (let u = -921; u <= 1080; u += 78) for (let v = -730; v < 820; v += 60) {
    const [cx, cz] = L(u, v), city = Math.exp(-(((cx + 690) / 210) ** 2) - (((cz - 830) / 200) ** 2));
    const e = L(u + 4, v), rot = -Math.atan2(e[1] - cz, e[0] - cx);
    if (R() < 0.06) { squares.push([cx, cz]); continue; } // a green square
    if (city > 0.35 && R() < 0.75) {
      if (district(cx, cz) === LONDON && shore(cx, cz) > 50 && clear(cx, cz, 30) && railGap(cx, cz, 30)) tower(cx, cz, 44, 36, 60 + R() * 130 * city, rot, LONDON, R() < 0.8 ? STYLE.glass : STYLE.stone);
      continue;
    }
    for (const row of [-15, 15]) for (let i = -2; i <= 2; i++) {
      const [x, z] = L(u + i * 12.6, v + row);
      if (district(x, z) !== LONDON || shore(x, z) < 32 || !clear(x, z, 10) || !railGap(x, z, 12)) continue;
      const h = 11 + Math.floor(R() * 4) * 3.3, base = { rot, dist: LONDON, thr: thr(LONDON, x, z), seed: R() };
      box(x, 0, z, 12.4, h, 15, { ...base, style: R() < 0.7 ? STYLE.brick : STYLE.stone });
      box(x, h, z, 12.4, 4, 15, { ...base, style: STYLE.zinc, taper: 0.55 });
      if (R() < 0.6) box(x + 5, h + 1, z, 1.2, 5, 3, { ...base, style: STYLE.brick });
    }
  }

  // ---------------------------------------------------------------- Dubai: wide roads, very thin and very tall
  for (let x = 150; x <= 1700; x += 118) road(DUBAI, x, 300, x, 1700, x === 740 ? 34 : 16);
  for (let z = 470; z <= 1700; z += 104) road(DUBAI, 130, z, 1750, z, 16);
  for (let bx = 209; bx <= 1650; bx += 118) for (let bz = 418; bz < 1650; bz += 104) {
    for (const [ox, oz] of R() < 0.45 ? [[0, 0]] : [[-26, -20], [26, 20]]) {
      const x = bx + ox, z = bz + oz;
      if (district(x, z) !== DUBAI || shore(x, z) < 45 || !clear(x, z, 26) || !railGap(x, z, 24)) continue;
      const mid = Math.exp(-(((x - 640) / 420) ** 2) - (((z - 760) / 360) ** 2)), h = 26 + R() * 60 + mid * (60 + R() * 210), w = 26 + R() * 12;
      const base = { rot: R() < 0.3 ? 0.4 : 0, dist: DUBAI, thr: thr(DUBAI, x, z), seed: R(), style: STYLE.gulf };
      box(x, 0, z, w + 14, 9, w + 14, { ...base, seed: R() });
      const crown = R();
      box(x, 9, z, w, h, w, { ...base, taper: crown < 0.3 ? 0.55 : 1 });
      if (crown > 0.6 && h > 90) { box(x, 9 + h, z, w * 0.72, 22, w * 0.72, { ...base, taper: 0.1 }); box(x, h + 20, z, 1.6, 40, 1.6, { ...base, style: STYLE.plain }); }
      else if (crown >= 0.3) roof(x, z, 9 + h, w, w, base.rot, base);
      if (h > 140) beacons.push([x, h + 46, z]);
    }
  }

  // ---------------------------------------------------------------- suburbs out to the horizon
  for (let i = 0; i < 3400; i++) {
    const a = R() * 6.2832, r = 1500 + R() * 2300, x = Math.cos(a) * r, z = Math.sin(a) * r;
    if (shore(x, z) < 40 || (Math.abs(x) < 1500 && Math.abs(z) < 1500)) continue;
    const dist = district(x, z), h = 8 + R() * R() * (r < 2300 ? 70 : 34);
    box(x, 0, z, 18 + R() * 34, h, 18 + R() * 30, { rot: R() * 3, dist, thr: thr(dist, x, z), seed: R(), style: [STYLE.tokyo, STYLE.gulf, STYLE.stone, STYLE.brick, STYLE.brick][dist] });
  }

  // ---------------------------------------------------------------- landmarks that are made of boxes
  const lm = (d, x, z, o) => ({ dist: d, thr: 0.04, seed: 0.37, ...o });
  { // New York: the stepped tower of the bank, a needle top, a crown
    const [x, z] = BANK, b = lm(NEWYORK, x, z, { style: STYLE.deco });
    box(x, 0, z, 62, 24, 46, b); box(x, 24, z, 48, 70, 38, b); box(x, 94, z, 38, 178, 32, b); box(x, 272, z, 28, 34, 25, b); box(x, 306, z, 17, 22, 17, b);
    box(x, 328, z, 9, 22, 9, { ...b, taper: 0.7 }); box(x, 350, z, 3, 56, 3, { ...b, style: STYLE.plain, taper: 0.2 }); beacons.push([x, 408, z]);
    box(60, 0, -520, 46, 250, 42, lm(NEWYORK, 0, 0, { style: STYLE.glass, taper: 0.55, thr: 0.12 })); box(60, 250, -520, 2, 70, 2, lm(NEWYORK, 0, 0, { style: STYLE.plain, taper: 0.2 })); beacons.push([60, 322, -520]);
    const c = lm(NEWYORK, 0, 0, { style: STYLE.deco, thr: 0.09, seed: 0.71 }); // steel sunburst tower
    box(-210, 0, -560, 50, 40, 44, c); box(-210, 40, -560, 34, 160, 32, c);
    [30, 24, 18, 12].forEach((w, i) => box(-210, 200 + i * 15, -560, w, 15, w, { ...c, taper: 0.8 })); box(-210, 260, -560, 8, 44, 8, { ...c, style: STYLE.zinc, taper: 0.04 }); beacons.push([-210, 306, -560]);
    box(170, 0, -760, 30, 345, 30, lm(NEWYORK, 0, 0, { style: STYLE.stone, thr: 0.15 })); // the thin white one
  }
  { // Dubai: the needle, wings that step up in a spiral
    const [x, z] = NEEDLE, b = lm(DUBAI, x, z, { style: STYLE.gulf });
    box(x, 0, z, 90, 7, 90, b);
    for (let i = 0; i < 24; i++) {
      const wing = i % 3, a = (wing * 2 * Math.PI) / 3 + 0.5, h = 90 + i * 17.5, len = 40 - i * 1.25;
      box(x + Math.cos(a) * len * 0.42, 0, z - Math.sin(a) * len * 0.42, len, h, 15 - i * 0.2, { ...b, rot: a, seed: 0.1 + wing * 0.01 });
    }
    box(x, 0, z, 17, 525, 17, { ...b, rot: 0.5 }); box(x, 525, z, 11, 50, 11, { ...b, rot: 0.5, taper: 0.5 }); box(x, 575, z, 4, 90, 4, { ...b, style: STYLE.plain, taper: 0.1 }); beacons.push([x, 667, z]);
  }
  { // London: the clock tower and the long palace beside it, the glass splinter
    const [x, z] = CLOCK, b = lm(LONDON, x, z, { style: STYLE.gothic });
    box(x, 0, z, 11.6, 62, 11.6, b); for (const a of [-1, 1]) for (const c of [-1, 1]) { box(x + a * 6, 0, z + c * 6, 2.4, 63, 2.4, { ...b, seed: 0.5 }); box(x + a * 7.4, 77, z + c * 7.4, 1.8, 8, 1.8, { ...b, taper: 0.05 }); } for (const h of [20, 41, 60.5]) box(x, h, z, 14.8, 1.1, 14.8, { ...b, seed: 0.8 }); box(x, 62, z, 14.6, 15, 14.6, { ...b, style: STYLE.plain, seed: 0.9 }); box(x, 77, z, 13, 6, 13, { ...b, taper: 0.8 }); box(x, 83, z, 10.4, 17, 10.4, { ...b, style: STYLE.zinc, taper: 0.06 });
    box(x - 42, 0, z + 13, 66, 22, 24, b); box(x - 78, 0, z + 13, 17, 58, 17, b); box(x - 78, 58, z + 13, 15, 8, 15, { ...b, style: STYLE.zinc, taper: 0.4 });
    for (let i = 0; i < 9; i++) box(x - 12 - i * 7.4, 22, z + 2, 1.6, 9, 1.6, { ...b, taper: 0.1 });
    box(-760, 0, 760, 46, 292, 46, lm(LONDON, 0, 0, { style: STYLE.glass, taper: 0.07, thr: 0.1, rot: 0.3 })); beacons.push([-760, 296, 760]);
  }
  { // Paris: the hospital, two white wings with a helipad, and the arch in the star
    const [x, z] = HOSPITAL, b = lm(PARIS, x, z, { style: STYLE.clinic, rot: 0.3 });
    box(x, 0, z, 84, 30, 24, b); box(x + 24, 0, z + 34, 26, 46, 40, b); box(x - 30, 0, z + 30, 22, 22, 36, b); box(x + 24, 46, z + 34, 22, 2, 22, { ...b, style: STYLE.plain });
  }
  // The bay side of every road gets lamps
  for (const r of roads) {
    const len = Math.hypot(r.b[0] - r.a[0], r.b[1] - r.a[1]), n = Math.floor(len / 30), ux = (r.b[0] - r.a[0]) / len, uz = (r.b[1] - r.a[1]) / len;
    for (let i = 0; i < n; i++) { const s = i % 2 ? 1 : -1, t = 15 + i * 30, x = r.a[0] + ux * t - uz * s * (r.w / 2 - 0.7), z = r.a[1] + uz * t + ux * s * (r.w / 2 - 0.7); lamps.push([x, 7.5, z, r.d, thr(r.d, x, z)]); }
  }
  for (let i = 0; i < 230; i++) { // the promenade around the bay
    const a = (i / 230) * 6.2832, x = Math.cos(a) * (BAY.a + 12), z = Math.sin(a) * (BAY.b + 12);
    if (Math.abs(z - channel(x)) > 92 || Math.abs(x) < 420) { const d = district(x, z); lamps.push([x, 5, z, d, thr(d, x, z)]); }
  }
  // ---------------------------------------------------------------- trees and people, only seen from close by. They have their own dice, so the city stays the same
  const G = rng(77), solid = finder(boxes), trees = [], walks = [];
  const tree = (x, z, s, kind) => { const d = district(x, z); if (shore(x, z) > 9 && !solid(x, 3, z, 2.6) && railGap(x, z, 5) && !trees.some((t) => Math.abs(t[0] - x) + Math.abs(t[1] - z) < 5)) trees.push([x, z, s * (0.85 + G() * 0.35), d, thr(d, x, z), kind]); };
  for (const r of roads) {
    const len = Math.hypot(r.b[0] - r.a[0], r.b[1] - r.a[1]), ux = (r.b[0] - r.a[0]) / len, uz = (r.b[1] - r.a[1]) / len, side = (t, o) => [r.a[0] + ux * t - uz * o, r.a[1] + uz * t + ux * o];
    if ((r.d === PARIS && r.w > 20) || (r.d === DUBAI && r.w > 30)) for (let t = 8; t < len - 6; t += 13) for (const s of [-1, 1]) tree(...side(t, s * (r.w / 2 + (r.d === PARIS ? 3.2 : -4))), r.d === PARIS ? 8.5 : 9, r.d === PARIS ? 0 : 1);
    const crowd = [2.2, 0.8, 1.6, 1.1, 1.8][r.d];
    for (let i = 0; i < (len / 60) * crowd; i++) { const s = G() < 0.5 ? 1 : -1, o = s * (r.w / 2 - 0.8 - G() * 1.4), f = G() < 0.5, a = side(0, o), b = side(len, o); walks.push([...(f ? a : b), ...(f ? b : a), G(), (0.9 + G() * 0.6) / len, G()]); }
  }
  for (let i = 0; i < 250; i++) { const a = (i / 250) * 6.2832; if (i % 5) tree(Math.cos(a) * (BAY.a + 27), Math.sin(a) * (BAY.b + 27), 6.5, district(Math.cos(a) * 660, Math.sin(a) * 450) === DUBAI ? 1 : 0); }
  for (const [x, z] of squares) for (let i = 0; i < 9; i++) tree(x + (G() - 0.5) * 44, z + (G() - 0.5) * 30, 7.5, 0);
  for (let i = 0; i < 70; i++) { const a = G() * 6.2832, q = 78 + G() * 34; tree(EIFFEL[0] + Math.cos(a) * q, EIFFEL[1] + Math.sin(a) * q, 7, 0); }
  for (let i = 0; i < 26; i++) { const a = (i / 26) * 6.2832; tree(LAKE[0] + Math.cos(a) * 97, LAKE[1] + Math.sin(a) * 97, 9, 1); }
  for (let i = 0; i < 260; i++) { const a = G() * 6.2832, b = a + (G() < 0.5 ? 0.09 : -0.09), q = 15 + G() * 6, p = (t) => [Math.cos(t) * (BAY.a + q), Math.sin(t) * (BAY.b + q)]; if (Math.abs(p(a)[1] - channel(p(a)[0])) > 100) walks.push([...p(a), ...p(b), G(), 0.018, G()]); }
  for (let i = 0; i < 130; i++) { const c = [EIFFEL, LAKE, STAR, RED_TOWER][i % 4], q = [44, 94, 52, 52][i % 4] + G() * 8, a = G() * 6.2832, b = a + 0.35, p = (t) => [c[0] + Math.cos(t) * q, c[1] + Math.sin(t) * q]; walks.push([...p(a), ...p(b), G(), 0.05, G()]); }
  { // Tokyo's neon street: signs over both pavements, and people under them
    const inside = finder(boxes), u = [-0.2, 0.98], v = [0.98, 0.2]; let n = 0;
    for (const s of [-1, 1]) for (let t = 8; t < 230; t += 6.5 + G() * 4) {
      const p = (o) => [877 + u[0] * t + v[0] * o * s, -698 + u[1] * t + v[1] * o * s]; let o = 5; while (o < 18 && !inside(p(o)[0], 14, p(o)[1])) o += 0.25; if (o < 6 || o >= 18) continue;
      const small = G() < 0.45, h = small ? 5.5 + G() * 3 : 9 + G() * 8, w = small ? h * 0.3 : h * 0.26, y = small ? 5.2 + G() * 4 : 8 + G() * 9, c = p(o - w / 2 - 0.35); if (!inside(p(o + 1)[0], y + h, p(o + 1)[1])) continue;
      signs.push({ x: c[0], y, z: c[1], w, h, rot: -Math.atan2(v[1], v[0]), cell: (n++ * 5 + 3) % 16, dist: TOKYO, thr: thr(TOKYO, ...c) });
    }
    for (let i = 0; i < 70; i++) { const s = G() < 0.5 ? 1 : -1, o = s * (4.3 + G() * 1.3), f = G() < 0.5, p = (t) => [877 + u[0] * t + v[0] * o, -698 + u[1] * t + v[1] * o]; walks.push([...p(f ? -20 : 90), ...p(f ? 90 : -20), G(), 0.011 + G() * 0.005, G()]); }
  }
  const house = finder(boxes), free = ([x, z, a, b, r, speed, q]) => { // nobody walks through a wall: keep the longest free part of the way
    let from = 0, best = [0, 0]; for (let i = 0; i <= 24; i++) { const t = i / 24; if (house(x + (a - x) * t, 1, z + (b - z) * t, 0.4)) from = i + 1; else if (i - from > best[1] - best[0]) best = [from, i]; }
    const [u, v] = [best[0] / 24, best[1] / 24]; return (v - u) * Math.hypot(a - x, b - z) < 10 ? [] : [[x + (a - x) * u, z + (b - z) * u, x + (a - x) * v, z + (b - z) * v, r, speed / (v - u), q]];
  };
  return { boxes, roads, lamps, signs, beacons, trees: trees.filter((t) => !house(t[0], 3, t[1], 0)), walks: walks.flatMap(free), thr };
}
