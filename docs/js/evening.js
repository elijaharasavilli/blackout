// "Protect the city": an evening with six attacks, a few coins, and 64 ways to spend them. No graphics here.
// What a protection does comes from data/shields.json: the real app ran with every combination (see src/blackout/shield.py).
import { Sim, SERVICES } from "./sim.js";

export const LAST = 62; // seconds an evening takes
const EFFECT = { o: "ok", w: "waiting", c: "crashed", h: "harm", s: "stale" }, FIRST_DAY = Date.UTC(2026, 11, 24);
const dice = (seed) => { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };

/** Everybody in the world gets the same evening on the same day. */
export const tonight = (now = new Date()) => Math.max(1, Math.round((Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()) - FIRST_DAY) / 864e5));
export const cost = (data, set) => data.protections.reduce((sum, p, i) => sum + ((set >> i) & 1) * p.cost, 0);
export const names = (data, set) => data.protections.filter((_, i) => (set >> i) & 1).map((p) => p.title);

/** The answers for Sim: "open" has no protection, "mine" has the chosen set. */
export function shielded(data, set) {
  const calm = { effect: "ok", seconds: 0.4, attempts: [], decision: null, said: "" };
  return (city, service, attack, n) => {
    if (!attack) return calm; const [letters, story] = data.table[attack][city === "open" ? 0 : set], steps = story ? story.split(", ") : [];
    return { ...calm, effect: EFFECT[letters.split(" ")[SERVICES.indexOf(service)][Math.min(n, 3)]], seconds: 0.4 + 0.3 * Math.max(0, steps.length - 1), attempts: steps.map((s) => ({ target: s.startsWith("second") ? "spare" : s.split(" ")[0], result: s.split(" ")[1] })) };
  };
}
export const makeSim = (data, set) => new Sim({ ask: shielded(data, set), cities: ["open", "mine"], memory: false });

/** Plays a whole evening without pictures. light: how much of its light the city kept, 0 to 1. */
export function play(data, moves, set) { const s = new Sim({ ask: shielded(data, set), cities: ["mine"], memory: false }); let light = 0, k = 0; for (let i = 0; i < LAST * 15; i++) { k = due(s, moves, k); s.step(1 / 15); light += s.alive("mine"); } return light / (LAST * 15); }
/** Starts and ends the attacks. k: how many moves are done. */
export function due(sim, moves, k) { while (k < moves.length && sim.t >= moves[k].at) { const m = moves[k++]; if (m.stop) { if (sim.attacks[m.service] === m.attack) sim.attack(m.service, null); } else sim.attack(m.service, m.attack); } return k; }

/** Did the protections stop this attack completely ("yes"), a little ("half") or not at all ("no")? */
export function verdict(data, set, { attack, service }) { const l = data.table[attack][set][0].split(" ")[SERVICES.indexOf(service)]; return /^o+$/.test(l) ? "yes" : /^[os]+$/.test(l) ? "half" : "no"; }

/** All sets you can pay for, the best first. */
export function rank(data, evening) { const l = []; for (let set = 0; set < 1 << data.protections.length; set++) if (cost(data, set) <= evening.coins) l.push({ set, light: play(data, evening.moves, set) }); return l.sort((a, b) => b.light - a.light || cost(data, a.set) - cost(data, b.set)); }

/** Evening number n (poor, middle and rich evenings take turns): always the same attacks. It looks for one where the choice matters. */
export function evening(data, n) {
  for (let turn = 0; ; turn++) {
    const R = dice(n * 7919 + turn * 104729), pick = (l) => l.splice(Math.floor(R() * l.length), 1)[0], all = Object.keys(data.attacks), coins = [3, 5, 7][n % 3] + (n % 3 && R() < 0.5 ? 1 : 0), plan = []; let left = [];
    for (let i = 0; i < 6; i++) { if (!left.length) left = [...SERVICES]; plan.push({ attack: pick(all), service: i === 2 ? (left.includes("power") ? left.splice(left.indexOf("power"), 1)[0] : pick(left)) : pick(left), at: 3 + i * 8.5 + R() * 1.5 }); }
    const moves = plan.flatMap((a) => [a, { ...a, at: a.at + 15, stop: true }]).sort((a, b) => a.at - b.at), e = { n, coins, plan, moves };
    e.rank = rank(data, e); const best = e.rank[0].light, near = e.rank.filter((x) => x.light > best - 0.03).length, middle = e.rank[e.rank.length >> 1].light;
    if (turn > 30 || (best > (n % 3 ? 0.8 : 0.66) && best - middle > 0.08 && best - e.rank.at(-1).light > 0.2 && near <= 5)) return e;
  }
}

/** Why an attack got through, and what would have stopped it. */
export function advice(data, set, { attack }) {
  const has = (n) => (set >> data.protections.findIndex((p) => p.name === n)) & 1, help = has("second") || has("last");
  if (attack === "outage") return has("last") ? "Every AI was down. The old plan bought some time." : "Every AI was down. Only the last good plan buys some time.";
  if ((attack === "silence" || attack === "slow") && !has("limit")) return "The app waited and waited. A time limit ends that.";
  if (attack === "lie" && !has("rule")) return "The number looked normal. Only the safety rule can see that it is dangerous.";
  if ((attack === "nonsense" || attack === "type") && !has("check") && !has("rule")) return "The app obeyed. A check would have refused this answer.";
  if (attack === "sleepy" && !help) return "Asking a second time would have been enough.";
  if (!help) return "The bad answer was noticed, but there was nobody else to ask. A second AI or the last good plan helps.";
  return "The old plan worked for a while, then the city needed more. A second AI makes a new plan.";
}
/** 0 points: no better than a city without protection. 100 points: nobody can do better with these coins. */
export const points = (e, light, bare) => Math.round(100 * Math.min(1, Math.max(0, (light - bare) / Math.max(0.01, e.rank[0].light - bare - 0.004))));
/** The cheapest protections that stop each attack completely. null: nothing does. */
export const cheapest = (data) => Object.keys(data.attacks).map((attack) => { let best = null; data.table[attack].forEach(([l], set) => { if (/^[o ]+$/.test(l) && (best === null || cost(data, set) < cost(data, best))) best = set; }); return { attack, set: best, cost: best === null ? null : cost(data, best) }; });
export const share = (data, set, e, score) => `Blackout, evening ${e.n}\n${e.plan.map((a) => ({ yes: "🟩", half: "🟨", no: "🟥" })[verdict(data, set, a)]).join("")}\n${score} of 100 points with ${e.coins} coins. Can you protect the city better?`;
