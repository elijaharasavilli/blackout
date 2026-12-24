// node --test tests/
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { layout, shore, DISTRICTS } from "../docs/js/layout.js";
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
  else { assert.equal(s.score("guarded"), null); assert.ok(s.alive("guarded") > 0.99); }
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
