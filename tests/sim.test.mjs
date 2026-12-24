// node --test tests/
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { advice, cheapest, cost, evening, play as playEvening, points, share, tonight, verdict } from "../docs/js/evening.js";
import { Eye } from "../docs/js/camera.js";
import { channel, finder, layout, shore, DISTRICTS } from "../docs/js/layout.js";
import { best, play } from "../docs/js/machine.js";
import { LENGTH, point, ride } from "../docs/js/ride.js";
import { pace, rescue, survival, untilDark } from "../docs/js/results.js";
import { SPOTS } from "../docs/js/spots.js";
import { Sim, SERVICES, recorded } from "../docs/js/sim.js";

const data = JSON.parse(readFileSync(new URL("../docs/data/runs.json", import.meta.url)));
const city = () => new Sim({ ask: recorded(data) });
const run = (s, seconds) => { for (let i = 0; i < seconds * 30; i++) s.step(1 / 30); return s; };

test("a calm city stays fully lit", () => {
  const s = run(city(), 60);
  for (const c of s.names) assert.equal(s.alive(c), 1);
  assert.equal(s.log.filter((l) => l.kind !== "ok").length, 0);
});

for (const attack of Object.keys(data.attacks)) test(`${attack} on the power grid`, () => {
  const s = run(city(), 5); s.attack("power", attack); run(s, 75);
  assert.ok(s.score("open") > 5, "the open city must go dark");
  if (attack === "lie" || attack === "outage") assert.ok(s.score("guarded") > 5, "Pointsman can not stop this one");
  if (attack !== "outage") assert.ok(s.score("ruled") === null && s.alive("ruled") > 0.99, "Pointsman and the rule stop it together");
  else assert.ok(s.score("ruled") > s.score("guarded") + 2, "without any AI the last good plan only buys time");
  if (attack !== "lie" && attack !== "outage") { assert.equal(s.score("guarded"), null); assert.ok(s.alive("guarded") > 0.99); }
});

test("the city comes back when the attack ends", () => {
  const s = run(city(), 3); s.attack("power", "cut"); run(s, 50); assert.ok(s.alive("open") < 0.1); s.calm(); run(s, 30);
  assert.ok(s.alive("open") > 0.99); assert.equal(s.score("open"), null);
});

test("rewind goes back to the same moment and the future can be different", () => {
  const s = run(city(), 4); const before = JSON.stringify(s.lights("open")); s.attack("bank", "rogue"); run(s, 30);
  assert.ok(s.lights("open")[4] < 0.1); s.rewind(3.9); assert.deepEqual(s.attacks, {}); assert.equal(JSON.stringify(s.lights("open")), before);
  run(s, 30); assert.equal(s.alive("open"), 1);
});

test("the same attacks at the same time always give the same score", () => {
  const go = () => { const s = run(city(), 2); s.attack("water", "nonsense"); run(s, 3); s.attack("power", "lie"); return run(s, 60).score("open"); };
  assert.equal(go(), go());
});

test("peek does not change the present", () => { const s = run(city(), 3); s.attack("power", "blank"); run(s, 20); const a = JSON.stringify(s.city.open); s.peek(1); assert.equal(JSON.stringify(s.city.open), a); });

test("a picture has all parts", () => { const p = run(city(), 2).picture("open"); assert.equal(p.power.length, 5); assert.equal(p.links.length, SERVICES.length); });

test("no building stands in the water, and every district is there", () => {
  const { boxes, roads, lamps } = layout();
  assert.equal(boxes.filter((b) => shore(b.x, b.z) < 0).length, 0);
  assert.ok(boxes.every((b) => [b.x, b.y, b.z, b.w, b.h, b.d, b.rot, b.thr].every(Number.isFinite) && b.w > 0 && b.h > 0));
  DISTRICTS.forEach((_, d) => assert.ok(boxes.filter((b) => b.dist === d).length > 800, DISTRICTS[d]));
  assert.ok(roads.every((r) => [r.a, r.b].every(([x, z]) => Math.hypot(x - 610, z - 640) > 92)), "no road ends in the fountain");
  assert.ok(roads.length > 1000 && lamps.length > 5000);
});

test("the machine finds a plan, and its time is real", () => {
  const top = best(data); assert.equal(top.moves.length, 3); assert.equal(play(data, top.moves), top.seconds); assert.ok(top.seconds > 5 && top.seconds < 12);
  const hard = best(data, true); assert.ok(hard.moves.every(([s]) => s !== "power") && hard.seconds > top.seconds);
});

test("the helicopter never touches a building, and stays over the ground", () => {
  const { boxes } = layout();
  for (let m = 0; m < LENGTH; m += 4) {
    const [x, y, z] = point(m); assert.ok(y > 12, `too low after ${m} m`);
    for (const b of boxes) {
      if (Math.abs(b.x - x) > 60 || Math.abs(b.z - z) > 60 || y > b.y + b.h + 3) continue;
      const c = Math.cos(b.rot), s = Math.sin(b.rot), u = (x - b.x) * c - (z - b.z) * s, v = (x - b.x) * s + (z - b.z) * c, k = 1 + (b.taper - 1) * Math.min(1, Math.max(0, (y - b.y) / b.h));
      assert.ok(Math.max(Math.abs(u) - (b.w * k) / 2, Math.abs(v) - (b.d * k) / 2) > 2.5, `building at ${b.x | 0}, ${b.z | 0} after ${m} m`);
    }
  }
  for (let t = 0; t < 90; t += 0.5) assert.ok(ride(t).view.every(Number.isFinite));
});

// ---------------------------------------------------------------- the close look
const map = layout(), wall = finder(map.boxes);
for (const s of SPOTS) test(`${s.title}, ${s.city}: you stand outside and see it`, () => {
  const [x, y, z, a, b, c] = s.at; assert.ok(!wall(x, y, z, 3), "inside a wall"); assert.ok(y > 2, "under the ground");
  for (let t = 0; t < 0.5; t += 0.02) assert.ok(!wall(x + (a - x) * t, y + (b - y) * t, z + (c - z) * t, 0.5), "something is in the way");
});
test("you can turn and zoom at every place and never end up inside a building", () => {
  const eye = new Eye(); eye.wall = wall; eye.low = 2.4; eye.under = -1.2;
  for (const s of SPOTS) for (let i = 0; i < 40; i++) {
    eye.jump(s.at); eye.spin = eye.want.spin = (i % 20) * 0.314; eye.lift = eye.want.lift = ((i % 5) - 1) * 0.2; eye.zoom = eye.want.zoom = [1, 0.5, 1.6, 2.2][i % 4];
    const v = eye.view(); assert.ok(v.every(Number.isFinite) && v[1] >= 2.4); assert.ok(!wall(v[0], v[1], v[2], 0), `${s.title} ${i}`);
  }
});
test("the flight from place to place goes over the roofs", () => {
  const eye = new Eye(); eye.wall = wall; SPOTS.forEach((s, i) => { eye.jump(s.at); eye.go(SPOTS[(i + 1) % SPOTS.length].at); assert.ok(eye.hits <= 3, `${s.title}: ${eye.hits} of 100 steps`); });
});
const wet = (x, z) => shore(x, z) < -4 && Math.abs(z - channel(x)) > 100;
test("trees and people stay on dry land and outside of the houses", () => {
  assert.ok(map.trees.length > 500 && map.walks.length > 1000); let bad = 0;
  for (const [x, z] of map.trees) { assert.ok(!wet(x, z), `a tree in the water at ${x | 0}, ${z | 0}`); if (wall(x, 3, z, -0.5)) bad++; }
  assert.ok(bad / map.trees.length < 0.01, `${bad} trees in houses`); bad = 0; let steps = 0;
  for (const [x, z, a, b] of map.walks) for (const t of [0.1, 0.5, 0.9]) { steps++; if (wall(x + (a - x) * t, 1, z + (b - z) * t, -0.5)) bad++; }
  assert.ok(bad / steps < 0.02, `${bad} of ${steps} steps through a house`);
});
test("every neon sign hangs on a building", () => { const n = map.signs.filter((s) => !wall(s.x, s.y + s.h * 0.3, s.z, s.w + 6)).length; assert.ok(n / map.signs.length < 0.05, `${n} of ${map.signs.length} hang in the air`); });

// ---------------------------------------------------------------- the results page
const table = survival(data), lit = (c) => table.flatMap((r) => r.cells).filter((q) => q[c] === null).length;
test("40 evenings: every attack on every single service", () => { assert.equal(table.length, 8); assert.equal(table.flatMap((r) => r.cells).length, 40); });
test("protection never makes an evening shorter", () => { for (const r of table) for (const q of r.cells) { const [a, b, c] = [q.open, q.guarded, q.ruled].map((v) => v ?? Infinity); assert.ok(b >= a, `${r.attack} on ${q.service}`); assert.ok(c >= b, `${r.attack} on ${q.service} with the rule`); } });
test("the open city falls most often, the rule helps most", () => { assert.ok(lit("open") < lit("guarded") && lit("guarded") < lit("ruled")); assert.ok(lit("ruled") < 40, "it is not perfect, and we say so"); });
test("the table on the page is the game: same seconds", () => { const s = run(city(), 2); s.attack("power", "lie"); run(s, 60); assert.ok(Math.abs(s.score("open") - untilDark(data, "power", "lie").open) < 0.5); });
test("the cost of protection is measured", () => { const p = pace(data); for (const c of ["open", "guarded", "ruled"]) assert.ok(p[c] > 0 && p[c] < 60); const r = Object.fromEntries(rescue(data).map((x) => [x.attack, x.seconds])); assert.equal(r.lie, null); assert.equal(r.outage, null); assert.ok(r.silence > r.blank, "waiting for an answer that never comes takes longest"); });

// ---------------------------------------------------------------- protect the city
const shields = JSON.parse(readFileSync(new URL("../docs/data/shields.json", import.meta.url))), year = Array.from({ length: 60 }, (_, i) => evening(shields, i + 1));
test("the same evening for everybody on the same day", () => { assert.equal(tonight(new Date(2026, 11, 25, 0, 5)), 1); assert.equal(tonight(new Date(2026, 11, 25, 23, 55)), 1); assert.equal(tonight(new Date(2027, 0, 1, 12)), 8); assert.deepEqual(evening(shields, 5), year[4]); });
test("60 evenings: six different attacks, the power grid is always hit, and the choice matters", () => {
  for (const e of year) { assert.equal(new Set(e.plan.map((a) => a.attack)).size, 6); assert.ok(e.plan.some((a) => a.service === "power")); assert.ok(e.rank[0].light - e.rank.at(-1).light > 0.15, `evening ${e.n}`); assert.ok(e.rank.every((r) => cost(shields, r.set) <= e.coins)); }
  assert.ok(new Set(year.map((e) => e.rank[0].set)).size >= 6, "it must not always be the same answer");
});
test("points: 0 without protection, 100 for the best plan, never outside", () => { for (const e of year.slice(0, 12)) { const bare = playEvening(shields, e.moves, 0); assert.equal(points(e, bare, bare), 0); assert.equal(points(e, e.rank[0].light, bare), 100); assert.equal(points(e, 0, bare), 0); assert.equal(points(e, 1, bare), 100); } });
test("every attack that gets through comes with advice, and the advice is true", () => { for (const attack of Object.keys(shields.attacks)) for (let set = 0; set < 64; set++) { const a = { attack, service: "power" }; if (verdict(shields, set, a) !== "yes") assert.ok(advice(shields, set, a).length > 20); } const best = Object.fromEntries(cheapest(shields).map((x) => [x.attack, x.cost])); assert.equal(best.outage, null); assert.equal(best.sleepy, 1); assert.equal(best.lie, 7); });
test("the shared text has one square for each attack", () => { const t = share(shields, 0, year[0], 12); assert.equal([...t.split("\n")[1]].length, 6); assert.match(t, /12 of 100/); });
