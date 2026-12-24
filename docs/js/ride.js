// Changed the way or the map? tests/sim.test.mjs checks that no building stands in it.
// The helicopter ride: a loop through all five cities, between the towers, under both iron towers and over the water.
import { BANK, CLOCK, EIFFEL, HUBS, LAKE, NEEDLE, RED_TOWER, STAR } from "./layout.js";

const TURN = 0.12, ex = (u, v) => [EIFFEL[0] + u * Math.cos(TURN) + v * Math.sin(TURN), EIFFEL[1] - u * Math.sin(TURN) + v * Math.cos(TURN)];
const rt = (u, v) => [RED_TOWER[0] + u * Math.cos(0.3) + v * Math.sin(0.3), RED_TOWER[1] - u * Math.sin(0.3) + v * Math.cos(0.3)];
const at = ([x, z], y) => [x, y, z];
export const WAY = [ // [x, height, z]
  [-60, 40, 330], [-96, 34, 60], [-100, 40, -240], [-100, 52, -440], [-100, 62, -640], [-100, 78, -860], [-118, 128, -1040], [-260, 176, -1110], [-470, 170, -1010], [-720, 140, -860],
  [-960, 104, -690], [STAR[0] + 60, 88, STAR[1] - 80], [STAR[0] + 20, 84, STAR[1] + 110], [-960, 70, -330], at(ex(-250, 8), 44), at(ex(-120, 0), 21), at(ex(0, 0), 16), at(ex(110, 0), 17), at(ex(230, 10), 40),
  [-250, 34, -250], [-130, 18, 30], [-190, 34, 260], [-232, 58, 400], [-262, 84, 520], [-330, 104, 640], [-210, 118, 760], [20, 128, 720], [240, 206, 670], [430, 262, 600], [LAKE[0] - 30, 250, LAKE[1] - 106], [738, 296, 610], [797, 336, 720], [760, 346, 890], [600, 360, 940], [450, 372, 800], [470, 350, 600], [610, 276, 420],
  [760, 170, 220], [860, 96, 20], [890, 78, -110], [860, 92, -210], [850, 122, -330], at(rt(135, 40), 104), at(rt(66, 4), 47), at(rt(0, 0), 19), at(rt(-62, 0), 36), at(rt(-130, -4), 68), [410, 42, -330], [250, 40, -130], [90, 46, 120],
];
export const SECONDS = 88;

const N = WAY.length, spline = (a, b, c, d, t) => 0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t);
const raw = (u) => { const i = Math.floor(u), t = u - i, p = (k) => WAY[(((i + k) % N) + N) % N]; return [0, 1, 2].map((k) => spline(p(-1)[k], p(0)[k], p(1)[k], p(2)[k], t)); };
const table = (() => { const out = [0]; let last = raw(0), sum = 0; for (let i = 1; i <= N * 40; i++) { const p = raw(i / 40); sum += Math.hypot(p[0] - last[0], p[1] - last[1], p[2] - last[2]); out.push(sum); last = p; } return out; })();
export const LENGTH = table.at(-1);
/** The point after this many metres. */
export function point(m) { m = ((m % LENGTH) + LENGTH) % LENGTH; let a = 0, b = table.length - 1; while (b - a > 1) { const c = (a + b) >> 1; if (table[c] <= m) a = c; else b = c; } return raw((a + (m - table[a]) / (table[b] - table[a])) / 40); }
/** Where the pilot is after t seconds, where he looks, and how far the machine leans into the turn. */
export function ride(t) {
  const m = (t / SECONDS) * LENGTH, p = point(m), f = point(m + 60), g = point(m + 130), b = point(m - 40);
  const turn = Math.atan2(g[0] - p[0], g[2] - p[2]) - Math.atan2(p[0] - b[0], p[2] - b[2]), lean = Math.max(-0.42, Math.min(0.42, Math.atan2(Math.sin(turn), Math.cos(turn)) * 0.5));
  const look = [0, 1, 2].map((k) => f[k] * 0.45 + g[k] * 0.55); return { view: [...p, look[0], look[1] + 4, look[2], 58], lean };
}
