// What an AI answer does to a city. No graphics here, so it can be tested with plain Node.
//
// Three cities get the same attacks: "open" trusts its AI, "guarded" has Pointsman, "ruled" has Pointsman and one rule.
// Every service asks its AI again and again. The answers are real: they come from data/runs.json (recorded with the real
// ChaosLLM and the real Pointsman) or, in live mode, from this computer right now. Only what follows from an answer,
// how fast a pump station runs dry or when a hospital generator stops, is this little model.

export const SERVICES = ["power", "water", "hospital", "trains", "bank"];
export const CITIES = ["open", "guarded", "ruled"];
export const EVERY = 2.2; // seconds between two questions of one service
const DARK = 0.08; // below this the city counts as blacked out

/** How long a service lives on its last good answer, and how fast it falls after that (both in seconds). */
const FALL = { waiting: [4, 15], crashed: [2.2, 12], harm: [0, 8], stale: [0, 17] }; // stale: an old plan, a little too small
/** What breaks because something else broke: [who needs it, whom, after how long without it, how fast it falls]. */
const NEEDS = [
  ["trains", "power", 0, 3], ["bank", "power", 1.5, 5], ["water", "power", 6, 8], ["hospital", "power", 13, 7], // generators last a while
  ["power", "water", 11, 10], // no cooling water, no power plant
  ["hospital", "water", 9, 14], ["hospital", "trains", 16, 22], ["bank", "trains", 18, 24],
];

/** Picks the right recorded call: how many calls has this attack lasted, or how many since it ended? */
export function recorded(data) {
  return (city, service, attack, n, ended, round) => {
    if (attack) { const d = data.runs[attack][city][service].during; return d[Math.min(n, d.length - 1)]; } // after a few calls nothing changes any more
    if (ended && n < 2) return data.runs[ended][city][service].after[n];
    const calm = data.runs.calm[city][service].during; return calm[round % calm.length];
  };
}

/** The power left when a district loses its last lamp: New York goes first, Tokyo stands next to the plant and goes last. */
const LAST = [0.04, 0.3, 0.17, 0.44, 0.58];

const freshService = (i) => ({ health: 1, effect: "ok", since: 0, need: 0, next: 0.3 + i * 0.43, n: 0, round: 0, call: null, last: null, pulse: -9, spare: false });
const freshCity = () => ({ s: Object.fromEntries(SERVICES.map((n, i) => [n, freshService(i)])), dark: null, lack: Object.fromEntries(NEEDS.map((_, i) => [i, 0])), train: 300, wheel: 0, traffic: 0, flash: -9, flashAt: null });

export class Sim {
  /** ask(city, service, attack, n, ended, round) gives the outcome of one call. live(city, service, round) a promise of it. */
  constructor({ ask, live = null, cities = CITIES, memory = true }) { this.ask = ask; this.live = live; this.names = cities; this.memory = memory; this.reset(); }

  reset() {
    this.t = 0; this.attacks = {}; this.ended = {}; this.first = null; this.log = []; this.past = []; this.id = 0; this.era = (this.era ?? 0) + 1;
    this.city = Object.fromEntries(this.names.map((c) => [c, freshCity()]));
    this.save();
  }

  attack(service, name) {
    const was = this.attacks[service] ?? null; if (was === name) return;
    if (name) { this.attacks[service] = name; delete this.ended[service]; this.first ??= this.t; } else { delete this.attacks[service]; this.ended[service] = was; }
    this.log.push({ t: this.t, kind: name ? "attack" : "stop", service, attack: name ?? was });
    for (const c of this.names) { const s = this.city[c].s[service]; s.n = 0; s.call = null; s.next = this.t + (name ? 0.35 : 0.5); }
  }
  calm() { for (const s of Object.keys(this.attacks)) this.attack(s, null); }

  step(dt) {
    this.t += dt;
    for (const c of this.names) { SERVICES.forEach((n) => this._calls(c, n)); this._city(c, dt); }
    if (this.memory && this.t - this.past.at(-1).t >= 0.25) this.save();
  }

  // ------------------------------------------------------------------ the calls
  _calls(c, name) {
    const s = this.city[c].s[name], t = this.t;
    if (!s.call && t >= s.next) {
      const attack = this.attacks[name] ?? null, call = { id: ++this.id, at: t, back: Infinity, out: null }; s.call = call; s.pulse = t;
      if (this.live) { const era = this.era; this.live(c, name, s.round).then((o) => { if (era === this.era) { call.out = o; call.back = this.t; } }, () => { call.back = this.t; call.out = { effect: "crashed", detail: "The local server is gone.", seconds: 0, attempts: [], said: "", decision: null }; }); }
      else { call.out = this.ask(c, name, attack, s.n, this.ended[name], s.round); call.back = call.out.effect === "waiting" ? t + 3 : t + call.out.seconds; }
    }
    if (s.call && s.call.out && t >= s.call.back) {
      const o = s.call.out; s.n++; s.round = (s.round + 1) % 6; s.call = null; s.next = Math.max(t + 0.4, t + EVERY - o.seconds); s.last = o;
      s.spare = (o.attempts ?? []).some((a) => a.result === "ok" && a.target.startsWith("spare"));
      if (o.effect !== s.effect) { s.effect = o.effect; s.since = t; }
      const saved = (o.attempts ?? []).length > 1 && o.effect === "ok";
      if (o.effect !== "ok" || saved || s.n === 1) this.log.push({ t, kind: o.effect === "ok" ? (saved ? "saved" : "ok") : o.effect, city: c, service: name, out: o });
      if (this.log.length > 400) this.log.splice(0, 100);
      if (o.effect === "harm" && t - this.city[c].flash > 3 && s.health > 0.3) this._flash(c, name);
    }
  }
  _flash(c, name) { this.city[c].flash = this.t; this.city[c].flashAt = name; }

  // ------------------------------------------------------------------ what follows from them
  _city(c, dt) {
    const w = this.city[c], h = (n) => w.s[n].health;
    for (const n of SERVICES) {
      const s = w.s[n]; let d = 0;
      if (s.effect !== "ok") { const [slack, secs] = FALL[s.effect]; if (this.t - s.since > slack) d -= dt / secs; }
      NEEDS.forEach(([who, whom, slack, secs], i) => { if (who !== n) return; const gone = h(whom) < 0.4 && !(who === "power" && w.s[whom].effect === "ok"); w.lack[i] = gone ? w.lack[i] + dt : Math.max(0, w.lack[i] - dt * 6); if (w.lack[i] > slack) d -= dt / secs; });
      if (d === 0 && s.effect === "ok") d = dt / 2.6;
      const before = s.health; s.health = Math.min(1, Math.max(0, s.health + d));
      if (before > 0.55 && s.health <= 0.55 && n === "power") this._flash(c, n);
    }
    const on = h("trains") > 0.25 && h("power") > 0.25 ? 1 : 0;
    w.go = (w.go ?? 1) + (on - (w.go ?? 1)) * Math.min(1, dt * 0.9); w.train += dt * 26 * w.go; w.wheel += dt * 0.05 * w.go; w.traffic += dt * (0.55 + 0.45 * h("trains"));
    const alive = this.alive(c); if (alive < DARK && w.dark === null) { w.dark = this.t; this.log.push({ t: this.t, kind: "dark", city: c }); } if (alive > 0.5) w.dark = null;
  }
  /** Light of the five districts, in the order of SERVICES. When power gets short, one district after the other is cut off. */
  lights(c) {
    const w = this.city[c], p = w.s.power.health, grid = (i) => Math.min(1, Math.max(0, (p - LAST[i]) / 0.38));
    return SERVICES.map((n, i) => { const own = w.s[n].health; return n === "hospital" ? Math.max(Math.min(own, grid(i)), Math.min(own, 0.3)) : Math.min(own, grid(i)); });
  }
  alive(c) { return this.lights(c).reduce((a, b) => a + b, 0) / SERVICES.length; }
  /** Seconds from the first attack until the city went dark. */
  score(c) { return this.city[c].dark === null || this.first === null ? null : this.city[c].dark - this.first; }

  // ------------------------------------------------------------------ rewind
  save() { this.past.push({ t: this.t, json: JSON.stringify({ city: this.city, attacks: this.attacks, ended: this.ended, first: this.first, log: this.log.length }, (k, v) => (v === Infinity ? "never" : v)) }); if (this.past.length > 2400) this.past.shift(); }
  _at(t) { let a = 0, b = this.past.length - 1; while (a < b) { const m = (a + b + 1) >> 1; if (this.past[m].t <= t) a = m; else b = m - 1; } return this.past[a]; }
  /** The city as it was at time t, to look at. */
  peek(t) { const p = this._at(t); p.seen ??= JSON.parse(p.json, (k, v) => (v === "never" ? Infinity : v)); return p; }
  /** Go back and go on from there. What came after is forgotten. */
  rewind(t) {
    const p = this._at(t), old = JSON.parse(p.json, (k, v) => (v === "never" ? Infinity : v)); this.t = p.t; this.city = old.city; this.attacks = old.attacks; this.ended = old.ended; this.first = old.first; this.log.length = Math.min(this.log.length, old.log); this.era++;
    this.past.length = this.past.indexOf(p) + 1; if (this.live) for (const c of this.names) for (const n of SERVICES) this.city[c].s[n].call = null;
  }

  /** Everything the 3D city needs for one picture. */
  picture(c, t = this.t, w = this.city[c], attacks = this.attacks) {
    const keep = this.city[c]; this.city[c] = w; const power = this.lights(c); this.city[c] = keep;
    const age = t - w.flash, flash = age >= 0 && age < 0.9 ? Math.exp(-age * 5) * (0.55 + 0.45 * Math.sin(age * 70)) : 0;
    return { power, flash: Math.max(0, flash), flashAt: w.flashAt, trainLit: Math.min(1, w.s.power.health * 1.5) * (w.s.trains.health > 0.1 ? 1 : 0.15), fountain: Math.min(w.s.water.health, power[1]), train: w.train, wheel: w.wheel, traffic: w.traffic, steam: t,
      links: SERVICES.map((n) => ({ bad: attacks[n] ? 1 : 0, spare: attacks[n] && w.s[n].spare && w.s[n].effect === "ok" ? 1 : 0, pulse: w.s[n].pulse })) };
  }
}
