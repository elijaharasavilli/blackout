// The numbers on the "How it works" page. All of them are worked out from data/runs.json, nothing is typed in by hand.
import { Sim, SERVICES, recorded } from "./sim.js";

const CITIES = ["open", "guarded", "ruled"];
const middle = (l) => { const s = [...l].sort((a, b) => a - b); return s.length ? s[s.length >> 1] : 0; };

/** Seconds from the attack until each city is dark. null: it was still lit after `limit` seconds. */
export function untilDark(data, service, attack, limit = 90) {
  const s = new Sim({ ask: recorded(data), memory: false }); for (let i = 0; i < 60; i++) s.step(1 / 30); s.attack(service, attack);
  for (let i = 0; i < limit * 30 && CITIES.some((c) => s.score(c) === null); i++) s.step(1 / 30);
  return Object.fromEntries(CITIES.map((c) => [c, s.score(c)]));
}
/** Every attack on every single service: 40 evenings for each city. */
export const survival = (data) => Object.keys(data.attacks).map((attack) => ({ attack, cells: SERVICES.map((service) => ({ service, ...untilDark(data, service, attack) })) }));
/** How long one healthy call takes in each city, in seconds. */
export const pace = (data) => Object.fromEntries(CITIES.map((c) => [c, middle(Object.values(data.runs.calm[c]).flatMap((s) => s.during.map((o) => o.seconds)))]));
/** How long the first call takes when Pointsman has to save it. null: it was not saved. */
export const rescue = (data) => Object.keys(data.attacks).map((attack) => { const first = Object.values(data.runs[attack].guarded).map((s) => s.during[0]); return { attack, seconds: first.every((o) => o.effect === "ok") ? middle(first.map((o) => o.seconds)) : null }; });
