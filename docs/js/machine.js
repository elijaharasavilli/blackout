// The machine plays against the open city: three attacks, one each second, every order it can think of.
// Runs in the background (a Worker), so the city keeps moving while it thinks.
import { Sim, SERVICES, recorded } from "./sim.js";

export const GAP = 1; // a person needs about a second for each attack too
const KINDS = ["silence", "cut", "nonsense", "lie"]; // the others do the same to the open city as "cut"
const DT = 1 / 30;

/** Seconds until the open city is dark, or Infinity. Gives up when it takes longer than `limit`. */
export function play(data, moves, limit = 40) {
  const s = new Sim({ ask: recorded(data), cities: ["open"], memory: false }); let next = 0;
  for (let i = 0; i < 60; i++) s.step(DT);
  const from = s.t;
  while (s.t - from < limit) { while (next < moves.length && s.t - from >= next * GAP - 1e-6) { s.attack(moves[next][0], moves[next][1]); next++; } s.step(DT); if (s.score("open") !== null) return s.score("open"); }
  return Infinity;
}

/** The fastest plan. hard: the power grid is off limits. */
export function best(data, hard = false) {
  const places = SERVICES.filter((n) => !hard || n !== "power"); let top = { moves: [], seconds: 60 }, tried = 0;
  const go = (moves) => {
    if (moves.length === 3) { tried++; const t = play(data, moves, top.seconds); if (t < top.seconds) top = { moves, seconds: t }; return; }
    for (const p of places) if (!moves.some(([q]) => q === p)) for (const k of KINDS) go([...moves, [p, k]]);
  };
  go([]); return { ...top, tried };
}

if (typeof WorkerGlobalScope !== "undefined" && self instanceof WorkerGlobalScope) self.onmessage = (e) => { for (const hard of [false, true]) self.postMessage({ hard, ...best(e.data, hard) }); };
