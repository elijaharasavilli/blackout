// The buttons and texts of "Protect the city". What happens in an evening is in evening.js.
import { advice, cost, due, evening, LAST, makeSim, names, points, share, tonight, verdict } from "./evening.js";

const $ = (q) => document.querySelector(q), el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };
const percent = (x) => `${Math.round(x * 100)}%`, WORD = { yes: "stopped", half: "slowed down", no: "got through" };

export function makeProtect({ sound, services, swap, wanted }) {
  let data = null, e = null, set = 0, part = "choose", k = 0, light = 0, open = 0, steps = 0, sim = null, cards = [], coming = [], fast = false;
  const coins = () => e.coins - cost(data, set);
  function show() {
    document.body.dataset.part = part; $("#protect p").replaceChildren(part === "choose" ? `Evening ${e.n}${e.n === tonight() ? ", the same one for everybody today" : ", picked by chance"}. Six attacks are coming. Spend your ` : `Evening ${e.n}. `, ...(part === "choose" ? [el("b", { textContent: `${e.coins} coins` }), " and see if your city survives."] : [set ? names(data, set).join(", ") : "No protection at all. Brave."]));
    cards.forEach((c, i) => { const has = (set >> i) & 1, p = data.protections[i]; c.setAttribute("aria-pressed", String(!!has)); c.disabled = !has && p.cost > coins(); });
    $("#coins").textContent = part === "choose" ? `${coins()} of ${e.coins} coins left` : ""; $("#begin").textContent = part === "choose" ? "Start the evening" : fast ? "Normal speed" : "Faster"; $("#other").textContent = part === "choose" ? "Another evening" : "Stop";
  }
  function plan(n) {
    e = evening(data, n); set = 0; part = "choose"; coming = e.plan.map((a) => { const li = el("li", {}, el("b", { textContent: data.attacks[a.attack].title }), el("small", { textContent: services[a.service].title })); li.title = data.attacks[a.attack].what; return li; });
    $("#coming").replaceChildren(...coming); sim = makeSim(data, 0); swap(sim); show();
  }
  function start() { part = "run"; k = 0; light = open = steps = 0; fast = false; sim = makeSim(data, set); swap(sim); show(); }
  function finish() {
    part = "choose"; const mine = light / steps, best = e.rank[0], bare = open / steps, box = $("#result"), score = points(e, mine, bare), top = score === 100; sim.calm();
    box.dataset.score = score; $("#result h2").textContent = `${score} of 100 points`; const told = new Set();
    $("#result p").textContent = `Your city kept ${percent(mine)} of its light, the city without protection ${percent(bare)}. ${top ? "Nobody can do better with these coins." : `Best plan for ${e.coins} coins: ${names(data, best.set).join(", ")}.`}`;
    $("#result ul").replaceChildren(...e.plan.map((a) => { const v = verdict(data, set, a), why = advice(data, set, a); return el("li", { className: v }, el("b", { textContent: `${data.attacks[a.attack].title} on ${services[a.service].title.toLowerCase()}: ${WORD[v]}` }), ...(v === "yes" || told.has(why) ? [] : (told.add(why), [el("small", { textContent: why })]))); }));
    show(); box.showModal(); if (top) sound.back(); return top;
  }
  $("#begin").onclick = () => { sound.click(); if (part === "choose") start(); else { fast = !fast; show(); } };
  $("#other").onclick = () => { sound.click(); if (part === "choose") plan(1000 + Math.floor(Math.random() * 9000)); else { part = "choose"; sim = makeSim(data, 0); swap(sim); show(); coming.forEach((c) => { c.className = ""; }); } };
  $("#retry").onclick = () => { $("#result").close(); coming.forEach((c) => { c.className = ""; }); }; $("#another").onclick = () => { $("#result").close(); plan(1000 + Math.floor(Math.random() * 9000)); };
  $("#tell").onclick = async () => {
    const url = new URL(location.pathname, location.origin); url.searchParams.set("evening", e.n); url.hash = "protect"; const text = share(data, set, e, $("#result").dataset.score);
    if (matchMedia("(pointer: coarse)").matches && navigator.share) return navigator.share({ text, url: url.href }).catch(() => {});
    try { await navigator.clipboard.writeText(`${text}\n${url}`); $("#tell").textContent = "Copied, paste it anywhere"; } catch { prompt("Copy your result:", `${text}\n${url}`); } setTimeout(() => { $("#tell").textContent = "Share the result"; }, 2200);
  };
  return {
    async begin() {
      if (!data) {
        data = await fetch("data/shields.json").then((r) => r.json());
        cards = data.protections.map((p, i) => { const b = el("button", { type: "button" }, el("b", { textContent: p.title }), el("span", { textContent: p.what }), el("i", { textContent: `${p.cost} ${p.cost > 1 ? "coins" : "coin"}` })); b.onclick = () => { sound.click(); set ^= 1 << i; show(); }; return b; }); $("#shields").replaceChildren(...cards);
      }
      plan(wanted > 0 ? wanted : tonight());
    },
    get speed() { return part === "run" && fast ? 4 : 1; }, get part() { return part; }, get evening() { return e; }, get set() { return set; }, set set(v) { set = v; show(); }, start,
    /** Before each step of the simulation. */
    step() {
      if (part !== "run" || !sim) return null; const was = k; k = due(sim, e.moves, k); light += sim.alive("mine"); open += sim.alive("open"); steps++;
      for (const m of e.moves.slice(was, k)) { coming[e.plan.findIndex((a) => a.attack === m.attack)].className = m.stop ? `done ${verdict(data, set, m)}` : "now"; if (!m.stop) sound.attack(); }
      return sim.t >= LAST ? { top: finish() } : null;
    },
  };
}
