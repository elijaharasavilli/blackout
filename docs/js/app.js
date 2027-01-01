import * as THREE from "./vendor/three.js";
import { buildCity } from "./city.js";
import { Lens } from "./render.js";
import { Sim, SERVICES, recorded } from "./sim.js";
import { finder, HUBS, rail } from "./layout.js";
import { Eye, HERO, PLACES } from "./camera.js";
import { Sound } from "./sound.js";
import { makeStory } from "./story.js";
import { proof } from "./proof.js";
import { ride } from "./ride.js";
import { makeProtect } from "./protect.js";
import { CITIES as TOWNS, SPOTS } from "./spots.js";

const $ = (q) => document.querySelector(q), $$ = (q) => [...document.querySelectorAll(q)], body = document.body;
const query = new URLSearchParams(location.search), calmMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;
const TOWN = { power: "Tokyo", water: "Dubai", hospital: "Paris", trains: "London", bank: "New York" };
const film = query.has("film"); // used to film the page: nothing moves by itself, tools/film.py asks for each picture

async function start() {
  const canvas = $("#view"); let gl; try { gl = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: "high-performance", preserveDrawingBuffer: film }); } catch { gl = null; }
  const [data] = await Promise.all([fetch("data/runs.json").then((r) => r.json()), document.fonts.load("900 80px Archivo")]);
  if (!gl) { body.dataset.mode = "none"; $("#sorry").hidden = false; return; }
  gl.setPixelRatio(1);
  const small = Math.min(innerWidth, innerHeight) < 600, city = buildCity(gl, { small }), lens = new Lens(gl, city), eye = new Eye(), sound = new Sound(), story = makeStory(data);
  const local = ["localhost", "127.0.0.1"].includes(location.hostname) && !film ? await fetch("api/info").then((r) => (r.ok ? r.json() : null)).catch(() => null) : null;
  const post = (path, b) => fetch(path, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(b) }).then((r) => { if (!r.ok) throw Error(r.status); return r.json(); });
  if (local) { $("#live").hidden = false; $("#live").title = local.models.join(", "); }
  const makeSim = (live) => new Sim({ ask: recorded(data), live: live ? (c, s, r) => post("api/call", { city: c, service: s, round: r }) : null });
  let sim = makeSim(false), mode = "load", view = "open", split = 0, weapon = null, paused = false, look = null, clock = 0, storyT = 0, act = 0, reel = null, hard = query.get("hard") === "1", shown = null, report = null, scored = false, logAt = 0, titleOn = 1, W = 1, H = 1, rule = false, flight = 0, storm = 0, wantStorm = 0, bolt = { at: -9, next: 4, az: 0 }, machine = {}, demo = null, dawn = calmMotion || film ? 9 : 0, fireAt = -99, popped = 0;
  const hand = { x: 0.5, y: 0.5, k: 0, tx: 0.5, ty: 0.5, moved: -9 };
  const real = (c) => (c !== "guarded" ? c : mode === "protect" && sim.city.mine ? "mine" : rule ? "ruled" : c); // the second city, with or without the safety rule
  const beat = parseFloat(query.get("beat"));

  // ------------------------------------------------------------------ size and quality
  let quality = small ? 1 : 2, scale = Math.min(devicePixelRatio, small ? 1.6 : 1.25), slow = 0, fast = 0;
  const fit = () => {
    W = innerWidth; H = innerHeight; if (film) { scale = 1; quality = 3; }
    gl.setSize(Math.round(W * scale), Math.round(H * scale), false); lens.size(W, H, scale, { samples: quality > 1 ? 4 : quality ? 2 : 0, mirror: quality > 2 ? 0.75 : quality > 1 ? 0.5 : 0.36 }); city.U.uSimple.value = quality > 1 ? 0 : 1; paintTitle(); drawGraph();
  };
  const QUALITY = { auto: null, high: [3, Math.min(devicePixelRatio, 1.5)], medium: [2, 1], low: [0, 0.75] }; let fixed = null, fps = 60;
  function setQuality(name) { fixed = QUALITY[name]; [quality, scale] = fixed ?? [small ? 1 : 2, Math.min(devicePixelRatio, small ? 1.6 : 1.25)]; slow = 0; lens.w = 0; $("#quality").dataset.now = name; $("#quality").textContent = `Quality: ${name}`; try { localStorage.setItem("blackout-quality", name); } catch { /* private window */ } fit(); }
  const settle = (ms) => { // a slow computer gets fewer pixels, not fewer lights
    fps += (1000 / Math.max(1, ms) - fps) * Math.min(1, ms / 1000); if (fixed) return;
    if (ms > 26) { slow += ms > 70 ? 4 : 1; fast = 0; } else { slow = Math.max(0, slow - 0.5); fast++; }
    if (slow > 40) { slow = 0; if (scale > 0.62) scale = Math.max(0.6, scale * 0.82); else if (quality > 0) quality--; else return; lens.w = 0; fit(); }
  };
  function paintTitle() { // the word is thrown on the skyline like a slide, from the place of the first camera
    const tall = H > W, w = 2048, h = Math.round((2048 * H) / W), c = document.createElement("canvas"); c.width = w; c.height = Math.min(4096, h); const g = c.getContext("2d"); g.fillStyle = "#000"; g.fillRect(0, 0, c.width, c.height); g.fillStyle = "#fff"; g.textAlign = "center"; g.textBaseline = "alphabetic";
    const cam = eye.aim(HERO, W / H).clone(); cam.updateMatrixWorld(); const y = (wy, wz) => (0.5 - new THREE.Vector3(0, wy, wz).project(cam).y / 2) * c.height, x = (wx) => (0.5 + new THREE.Vector3(wx, 60, -470).project(cam).x / 2) * w;
    const rows = tall ? [["BLACK", 92, 74], ["OUT", 8, 74]] : [["BLACKOUT", 18, 104]], width = x(tall ? 172 : 452) - x(tall ? -172 : -452);
    for (const [word, base, high] of rows) { g.save(); const bottom = y(base, -470), size = (bottom - y(base + high, -470)) / 0.69; g.font = `900 ${size}px Archivo`; g.fontStretch = "expanded"; const m = g.measureText(word).width; g.translate(w / 2, bottom); g.scale(Math.min(1.5, width / m), 1); g.fillText(word, 0, 0); g.restore(); }
    city.U.uTitle.value?.dispose(); const t = new THREE.CanvasTexture(c); t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; city.U.uTitle.value = t; city.U.uTitleM.value.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse);
  }

  // ------------------------------------------------------------------ controls
  const attacks = Object.entries(data.attacks).map(([name, a], i) => { const b = Object.assign(document.createElement("button"), { className: "attack", textContent: a.title, title: `${a.what} (key ${i + 1})`, type: "button" }); b.setAttribute("aria-pressed", "false"); b.onclick = () => arm(weapon === name ? null : name); $("#attacks").append(b); return [name, b]; });
  const fuses = SERVICES.map((n) => { const b = Object.assign(document.createElement("button"), { className: "fuse", type: "button" }); b.innerHTML = `<i></i>${data.services[n].title}<u><em></em><em class="g"></em></u>`; b.setAttribute("aria-label", `${data.services[n].title} in ${TOWN[n]}`); b.onclick = () => pick(n); $("#fuses").append(b); return [n, b]; });
  const labels = ["open", "guarded"].flatMap((c) => SERVICES.map((n) => { const b = Object.assign(document.createElement("button"), { className: "label", type: "button", tabIndex: -1 }); b.innerHTML = `${data.services[n].title}<small>${TOWN[n]}</small>`; b.onclick = () => (mode === "play" ? pick(n, true) : null); $("#labels").append(b); return { b, small: b.querySelector("small"), c, n, at: new THREE.Vector3(HUBS[n][0], HUBS[n][3] + 34, HUBS[n][2]), was: "" }; }));

  function arm(name) { if (name) sound.click(); weapon = name; for (const [n, b] of attacks) b.setAttribute("aria-pressed", String(n === name)); body.classList.toggle("armed", !!name); hint(); }
  function hint(text) {
    $("#hint").textContent = text ?? (report ? report.text : weapon ? `${data.attacks[weapon].what} Now hit a service.` : Object.keys(sim.attacks).length ? "Attack more, or click a service to see what really happened." : beat ? `Someone blacked out the open city in ${beat.toFixed(1)} seconds${hard ? " without touching the power grid" : ""}. Be faster.` : machine[hard] && !sim.live ? `${hard ? "Hard mode: the power grid is off limits. " : ""}The machine blacks out the open city in ${machine[hard].seconds.toFixed(1)} seconds with three attacks. Can you beat it?` : "Choose an attack. Both cities get it at the same moment.");
  }
  function pick(n, far) {
    if (look !== null) { go(false); }
    if (weapon) {
      if (hard && n === "power") return hint("Hard mode: the power grid is off limits. Find another way.");
      if (report) clearReport();
      if (sim.live) post("api/attack", { service: n, attack: weapon }); sim.attack(n, weapon); sound.attack(); arm(null); hint(`${data.services[n].title} is under attack in both cities. Click it to see what really happened.`); return;
    }
    openProof(n); if (far) eye.go(PLACES[n]);
  }
  function openProof(n) { shown = { n }; fillProof(); }
  function fillProof() {
    if (!shown) return; const o = sim.city.open.s[shown.n].last, g = sim.city[real("guarded")].s[shown.n].last, attack = sim.attacks[shown.n] ?? null;
    const first = (city) => (attack && !sim.live ? data.runs[attack][city][shown.n].during[0] : null), A = first("open") ?? o, B = first(real("guarded")) ?? g, key = `${shown.n}${attack}${rule}${sim.live ? A?.effect + "" + B?.effect + B?.attempts?.length : ""}`;
    // reporound: ok, proof() sends every text through its esc()
    if (!A || !B || shown.key === key) return; shown.key = key; const p = $("#proof"); p.innerHTML = proof(data, shown.n, attack, A, B, !!sim.live); p.hidden = false; p.scrollTop = 0; p.querySelector(".x").onclick = closeProof;
  }
  function closeProof() { shown = null; $("#proof").hidden = true; }
  function setRule(on) { rule = on; const b = $("#rule"); b.setAttribute("aria-pressed", String(on)); b.textContent = on ? "Safety rule on" : "Safety rule off"; $("#g1 span").textContent = mode === "protect" ? "Your city" : on ? "Guarded city with a rule" : "Guarded city"; }
  function setStorm(on) { wantStorm = on ? 1 : 0; for (const q of ["#storm", "#rainy", "#rainy2"]) $(q).setAttribute("aria-pressed", String(on)); }
  function setView(v) { view = v; $$("[data-view]").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.view === v))); }
  function go(on) { // leave the past: on = continue from the moment you are looking at
    if (look !== null && on) { sim.rewind(look); if (sim.live) { post("api/attack", { service: "*", attack: null }).then(() => Object.entries(sim.attacks).forEach(([service, attack]) => post("api/attack", { service, attack }))); } scored = sim.city.open.dark !== null; sound.back(); logAt = sim.log.length; }
    look = null; $("#scrub").value = 1; $("#onward").hidden = true; play(); hint();
  }
  const play = () => { paused = false; for (const q of ["#pause", "#hold"]) $(q).textContent = "Pause"; }; // a pause ends with the screen it was made in
  function menu(open) { $("#menu").hidden = !open; $("#more").setAttribute("aria-expanded", String(open)); $("#more").textContent = open ? "Close" : "More"; }
  function fresh() { play(); if (sim.live) post("api/attack", { service: "*", attack: null }); sim.reset(); scored = false; look = null; logAt = 0; reel = null; demo = null; $("#onward").hidden = true; $("#scrub").value = 1; arm(null); closeProof(); }
  function setMode(m) {
    if (m === mode) return; const was = mode; mode = m; body.dataset.mode = m; play(); look = null; menu(false); closeProof(); if (report) clearReport();
    if (m === "title") { sim = makeSim(false); setView("open"); eye.go(HERO, 3); }
    if (m === "protect") { setView("both"); ["load", "ride", "visit"].includes(was) ? eye.jump(PLACES.over) : eye.go(PLACES.over, 3.2); protect.begin(); }
    setRule(false); if (!["play", "visit"].includes(m) || !["ride", "visit", "play"].includes(was)) setStorm(false);
    eye.wall = m === "visit" ? wall : null; eye.low = m === "visit" ? 2.4 : 9; eye.under = m === "visit" ? -1.2 : -0.12; if (m === "visit") { sim = makeSim(false); setView("open"); $("#cut2").textContent = "Cut the power"; visit(0, was === "load"); }
    if (m === "ride") { sim = makeSim(false); setView("open"); flight = 0; $("#cut").textContent = "Cut the power"; }
    if (m === "story") { sim = makeSim(false); storyT = calmMotion ? 0.7 : 0; act = 0; reel = null; }
    if (m === "play") { sim = makeSim(!!local); fresh(); setView("both"); split = was === "load" ? 1 : split; ["load", "ride", "visit"].includes(was) ? eye.jump(PLACES.over) : eye.go(PLACES.over, 3.2); $("#hard").setAttribute("aria-pressed", String(hard)); fuses[0][1].disabled = hard; }
    if (location.hash !== `#${m}`) history.replaceState(null, "", m === "title" ? location.pathname + location.search : `#${m}`);
  }
  $$("[data-go]").forEach((b) => { b.onclick = () => { if (mode === "title" && $("#ears").checked && !sound.on) hear(true); else sound.click(); setMode(b.dataset.go); }; }); $$("[data-view]").forEach((b) => { b.onclick = () => setView(b.dataset.view); });
  const hear = (want) => { const on = sound.toggle(want); try { localStorage.setItem("blackout-sound", on ? "1" : "0"); } catch { /* private window */ } $("#ears").checked = on; $("#sound").textContent = on ? "Sound on" : "Sound off"; $("#sound").setAttribute("aria-pressed", String(on)); };
  $("#sound").onclick = () => hear(!sound.on); try { $("#ears").checked = localStorage.getItem("blackout-sound") !== "0"; } catch { /* keep the default */ }
  document.addEventListener("visibilitychange", () => { if (sound.ac && sound.on) document.hidden ? sound.ac.suspend() : sound.ac.resume(); });
  $("#ears").onchange = (e) => { if (sound.on || e.target.checked) hear(e.target.checked); else try { localStorage.setItem("blackout-sound", "0"); } catch { /* fine */ } };
  $("#rule").onclick = () => { setRule(!rule); if (view === "open") setView("both"); hint(rule ? "The guarded app now checks each plan before it obeys. Try the confident lie." : "The rule is off. Pointsman is alone again."); };
  $("#storm").onclick = $("#rainy").onclick = $("#rainy2").onclick = () => { setStorm(!wantStorm); menu(false); };
  $("#cut").onclick = $("#cut2").onclick = () => { const off = !!sim.attacks.power; if (off) { sim.calm(); sound.back(); } else { sim.attack("power", "nonsense"); sound.attack(); } for (const q of ["#cut", "#cut2"]) $(q).textContent = off ? "Cut the power" : "Bring back the light"; if (!arriving) $("#spot p").textContent = off ? SPOTS[spot].line : "The power is failing. The lights go out district by district, wait a few seconds."; };
  // look closer: from place to place, turn and zoom as you like
  let spot = 0, arriving = false; const wall = finder(city.map.boxes);
  const towns = TOWNS.map((t) => { const b = Object.assign(document.createElement("button"), { type: "button", textContent: t }); b.onclick = () => visit(SPOTS.findIndex((s) => s.city === t)); $("#towns").append(b); return b; });
  function visit(i, jump) { spot = (i + SPOTS.length) % SPOTS.length; const s = SPOTS[spot]; sound.click(); if (jump) eye.jump(s.at); else eye.go(s.at, 3.6); towns.forEach((b, k) => b.setAttribute("aria-pressed", String(TOWNS[k] === s.city))); arriving = true; $("#spot").classList.add("off"); $("#spot h2").textContent = `On the way to ${s.city}`; $("#spot p").textContent = "\u00a0"; if (jump) arrive(); }
  function arrive() { arriving = false; const s = SPOTS[spot]; $("#spot h2").textContent = `${s.title}, ${s.city}`; $("#spot p").textContent = s.line; $("#spot").classList.remove("off"); } // the name comes when the camera is there
  $("#next").onclick = () => visit(spot + 1); $("#prev").onclick = () => visit(spot - 1);
  // protect the city: spend a few coins, then watch the evening
  const protect = makeProtect({ sound, services: data.services, wanted: Math.floor(+query.get("evening")) || 0, swap: (s) => { sim = s; logAt = 0; } });
  $("#quality").onclick = () => { const all = Object.keys(QUALITY); setQuality(all[(all.indexOf($("#quality").dataset.now ?? "auto") + 1) % all.length]); }; setInterval(() => { $("#quality").title = `${Math.round(fps)} pictures a second at the moment`; }, 1000);
  $("#party").onclick = () => { menu(false); party(); };
  $("#watch").onclick = () => { menu(false); const m = machine[hard]; if (!m) return hint("The machine is still thinking. Try again in a few seconds."); fresh(); if (sim.live) { sim = makeSim(false); fresh(); } setView("both"); demo = { moves: m.moves, from: sim.t + 2, next: 0, seconds: m.seconds }; hint("The machine is about to attack."); };
  $("#pause").onclick = () => { if (look !== null) return go(false); paused = !paused; $("#pause").textContent = paused ? "Play" : "Pause"; };
  $("#hold").onclick = () => { paused = !paused; $("#hold").textContent = paused ? "Go on" : "Pause"; };
  $("#calm").onclick = () => { if (look !== null) go(false); if (sim.live) post("api/attack", { service: "*", attack: null }); sim.calm(); if (report) clearReport(); sound.back(); hint("The attacks stopped. Watch the lights come back."); };
  $("#scrub").oninput = (e) => { const k = +e.target.value, a = sim.past[0].t; if (k > 0.995) return go(false); look = a + (sim.t - a) * k; $("#pause").textContent = "Back to now"; $("#onward").hidden = false; hint(`${(sim.t - look).toFixed(1)} seconds ago`); };
  $("#onward").onclick = () => go(true); $("#more").onclick = () => menu($("#menu").hidden);
  $("#again").onclick = () => { fresh(); menu(false); hint(); };
  $("#hard").onclick = () => { hard = !hard; $("#hard").setAttribute("aria-pressed", String(hard)); fuses[0][1].disabled = hard; menu(false); fresh(); hint(hard ? "New evening. Hard mode: black out the open city, but the power grid is off limits." : "New evening. Hard mode is off."); };
  addEventListener("keydown", (e) => { if (e.target.matches("input") || e.ctrlKey || e.metaKey) return; if (e.key === "Escape") { arm(null); closeProof(); menu(false); } if (mode === "visit" && ["ArrowRight", "ArrowLeft"].includes(e.key)) visit(spot + (e.key === "ArrowRight" ? 1 : -1)); if (mode !== "play") return; const i = +e.key - 1; if (attacks[i]) arm(attacks[i][0]); if (e.key === " " && e.target === body) { e.preventDefault(); $("#pause").click(); } });
  addEventListener("pointerdown", (e) => { if (!e.target.closest("#menu, #more")) menu(false); });

  // turning the city: drag, two fingers or the wheel
  const fingers = new Map(); let spread = 0, moved = 0;
  canvas.onpointerdown = (e) => { if (!["play", "visit", "protect"].includes(mode)) return; canvas.setPointerCapture(e.pointerId); fingers.set(e.pointerId, [e.clientX, e.clientY]); spread = 0; moved = 0; };
  canvas.onpointermove = (e) => { const p = fingers.get(e.pointerId); if (!p) return; const dx = e.clientX - p[0], dy = e.clientY - p[1]; p[0] = e.clientX; p[1] = e.clientY; moved += Math.abs(dx) + Math.abs(dy); if (fingers.size === 1) eye.drag(dx, dy); else { const [a, b] = [...fingers.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]); if (spread) eye.wheel((spread - d) * 3); spread = d; } };
  canvas.onpointerup = canvas.onpointercancel = (e) => { fingers.delete(e.pointerId); if (moved < 5 && mode === "play" && !weapon) { closeProof(); } };
  canvas.addEventListener("wheel", (e) => { if (["play", "visit", "protect"].includes(mode)) { e.preventDefault(); eye.wheel(e.deltaY); } }, { passive: false }); canvas.ondblclick = () => mode === "play" && eye.go(PLACES.over);

  // ------------------------------------------------------------------ the machine looks for the fastest blackout
  if (!film) try { const w = new Worker(new URL("./machine.js", import.meta.url), { type: "module" }); w.onmessage = (e) => { machine[e.data.hard] = e.data; if (e.data.hard) w.terminate(); if (mode === "play" && !weapon && !Object.keys(sim.attacks).length && !demo && !beat) hint(); }; w.postMessage(data); } catch { /* no worker, no opponent */ }

  // ------------------------------------------------------------------ your own ChaosLLM report as a city
  $("#report").onchange = async (e) => { const f = e.target.files[0]; e.target.value = ""; menu(false); if (!f) return; try { showReport(JSON.parse(await f.text())); } catch { hint("That file is not a ChaosLLM report. Make one with: chaosllm run \"python app.py\" -o report.json"); } };
  function showReport(r) {
    if (!Array.isArray(r.results) || typeof r.score !== "number") throw Error("no report"); fresh(); setView("open"); const kind = (s) => (/rate|quota|context|overflow/.test(s) ? 4 : /slow|hang|stream/.test(s) ? 3 : /tool|empty|choices|reply/.test(s) ? 2 : /web|rag|mcp/.test(s) ? 1 : 0), all = [[], [], [], [], []];
    const counted = r.results.filter((x) => x.verdict !== "NOT_TRIGGERED"); for (const x of counted) all[/^(web|rag|mcp)/.test(x.name) ? 1 : kind(x.name)].push(x.passed ? 1 : 0);
    const power = all.map((l) => (l.length ? 0.03 + (0.97 * l.reduce((a, b) => a + b, 0)) / l.length : r.score / 100)); report = { power, now: [1, 1, 1, 1, 1], text: `Your app: score ${Math.round(r.score)} of 100. New York is limits, London is timing, Paris is answers, Dubai is tools, Tokyo is servers.` }; eye.go(PLACES.over); hint(); sound.dark();
  }
  function clearReport() { report = null; setView("both"); hint(); }

  // ------------------------------------------------------------------ the score card
  function card() {
    const c = $("#card"), g = c.getContext("2d"), secs = sim.score("open"), rival = machine[hard], won = rival && secs < rival.seconds - 0.05, k = Math.max(1200 / canvas.width, 630 / canvas.height); g.fillStyle = "#07090d"; g.fillRect(0, 0, 1200, 630);
    render(0, true); g.drawImage(canvas, (1200 - canvas.width * k) / 2, (630 - canvas.height * k) / 2, canvas.width * k, canvas.height * k); const q = g.createLinearGradient(0, 240, 0, 630); q.addColorStop(0, "rgba(5,7,10,0)"); q.addColorStop(1, "rgba(5,7,10,.94)"); g.fillStyle = q; g.fillRect(0, 0, 1200, 630);
    g.fillStyle = "#f3ece0"; g.font = "680 78px Archivo"; g.fontStretch = "expanded"; g.fillText(`Dark in ${secs.toFixed(1)} seconds`, 48, 508); if (rival) { g.font = "500 30px Archivo"; g.fontStretch = "normal"; g.textAlign = "right"; g.fillStyle = won ? "#54f0ac" : "#b3ab9d"; g.fillText(won ? `Faster than the machine (${rival.seconds.toFixed(1)} s)` : `The machine: ${rival.seconds.toFixed(1)} s`, 1152, 598); g.textAlign = "left"; g.fillStyle = "#f3ece0"; } g.font = "400 28px Archivo"; g.fontStretch = "normal"; const lit = Math.round(sim.alive(real("guarded")) * 100);
    g.fillText(`${hard ? "Without touching the power grid. " : ""}${lit > 90 ? `The same app behind Pointsman is still ${lit}% lit.` : "The guarded city fell too. A gateway alone is not enough."}`, 50, 556); g.fillStyle = "#ffb75e"; g.fillText("elijaharasavilli.github.io/blackout", 50, 598); $("#score").dataset.secs = secs.toFixed(1);
  }
  $("#share").onclick = () => $("#card").toBlob(async (b) => { const f = new File([b], "blackout.jpg", { type: "image/jpeg" }); if (matchMedia("(pointer: coarse)").matches && navigator.canShare?.({ files: [f] })) return navigator.share({ files: [f], title: "Blackout" }).catch(() => {}); const a = Object.assign(document.createElement("a"), { href: URL.createObjectURL(b), download: "blackout.jpg" }); a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); }, "image/jpeg", 0.92);
  $("#copy").onclick = async () => { const u = new URL(location.pathname, location.origin); u.searchParams.set("beat", $("#score").dataset.secs); if (hard) u.searchParams.set("hard", "1"); u.hash = "play"; try { await navigator.clipboard.writeText(u); $("#copy").textContent = "Copied"; } catch { prompt("Copy this link:", u); } setTimeout(() => { $("#copy").textContent = "Copy a challenge link"; }, 1800); };
  $("#close").onclick = () => $("#score").close();

  // ------------------------------------------------------------------ the timeline
  function drawGraph() {
    const c = $("#graph"), w = c.clientWidth, h = c.clientHeight, d = devicePixelRatio; if (!w) return; c.width = w * d; c.height = h * d; const g = c.getContext("2d"); g.scale(d, d); const a = sim.past[0].t, span = Math.max(1, sim.t - a), x = (t) => ((t - a) / span) * w;
    for (const [i, name, col] of [[1, real("guarded"), "#54f0ac"], [0, "open", "#ffb75e"]]) { g.strokeStyle = col; g.lineWidth = 1.6; g.beginPath(); const n = sim.past.length, jump = Math.max(1, Math.floor(n / 300)); for (let k = 0; k < n; k += jump) { const p = sim.past[k]; p.alive ??= {}; p.alive[name] ??= (() => { const q = sim.peek(p.t).seen.city[name], keep = sim.city[name]; sim.city[name] = q; const v = sim.alive(name); sim.city[name] = keep; return v; })(); g.lineTo(x(p.t), h - 4 - p.alive[name] * (h - 9) + i * 1.5); } g.lineTo(w, h - 4 - sim.alive(name) * (h - 9) + i * 1.5); g.stroke(); }
    g.fillStyle = "#ff5138"; for (const l of sim.log) if (l.kind === "attack") g.fillRect(x(l.t) - 1, 0, 2, h);
  }

  // ------------------------------------------------------------------ one picture
  const game = { get sim() { return sim; }, sound, view: setView, start: () => sim.reset(), rule: setRule, reel: (to, secs, from = sim.t) => { reel = { from, to, secs, t: 0, now: from }; } };
  const v3 = new THREE.Vector3();
  function render(dt, still) {
    const wide = W > H * 0.9; const two = split > 0.002, half = split * 0.5, rects = [];
    // the second city slides in from the side (or from below on a phone)
    if (view === "guarded" && split < 0.002) rects.push(["guarded", 0, 0, 1, 1]); else if (!two) rects.push(["open", 0, 0, 1, 1]); else if (wide) rects.push(["open", 0, 0, 1 - half, 1], ["guarded", 1 - half, 0, half, 1]); else rects.push(["open", 0, half, 1, 1 - half], ["guarded", 0, 0, 1, half]);
    const foot = wide ? 0 : mode === "play" ? Math.min(0.62, ($("#play .box").offsetHeight + $("#play .time").offsetHeight + 24) / H) : mode === "protect" ? Math.min(0.62, ($("#protect").offsetHeight + 10) / H) : 0; // on a phone the cities stand above the controls
    if (foot) for (const q of rects) { q[2] = foot + q[2] * (1 - foot); q[4] *= 1 - foot; }
    const t = look ?? sim.t, past = look !== null ? sim.peek(look).seen : reel ? sim.peek(reel.now).seen : null, fly = mode === "ride" ? ride(flight) : null, place = fly ? fly.view : mode === "story" ? story.camera(storyT) : eye.view(), flash = Math.max(...rects.map(([c]) => { const p = (past ?? sim).city[real(c)]; const a = (past ? (reel?.now ?? look) : sim.t) - p.flash; return a > 0 && a < 0.5 ? 1 - a * 2 : 0; }));
    const views = rects.map(([c, x, y, w, h]) => {
      const now = reel ? reel.now : t, s = sim.picture(real(c), now, (past ?? sim).city[real(c)], past ? past.attacks : sim.attacks); if (s.flashAt) { const p = HUBS[s.flashAt]; s.flashAt = [p[0] + 30, 22, p[2] + 60]; } if (report) s.power = report.now; if (dawn < 5 && mode === "title") { s.power = dawnLight(); s.trainLit = s.power[3]; s.fountain = s.power[1]; }
      const camera = eye.aim(place, (w * W) / (h * H), flash && !calmMotion ? Math.sin(clock * 90) * flash * 1.6 : 0, fly?.lean ?? 0).clone(); return { rect: [x, y, w, h], camera, state: s, c };
    });
    city.U.uTitleOn.value = titleOn; city.U.uLinks.value = mode === "title" ? 1 - titleOn : mode === "ride" ? 0.55 : 1; const age = clock - bolt.at, lit = age >= 0 && age < 0.7 ? Math.exp(-age * 5.5) * (age > 0.09 && age < 0.15 ? 0.25 : 1) : 0;
    city.U.uStorm.value = storm; city.U.uBolt.value = lit * storm; city.U.uBoltAt.value.set(bolt.az, bolt.seed ?? 1); city.rain.visible = storm > 0.01; const f = clock - fireAt; city.fire.visible = f < 14; city.U.uFire.value = f < 14 ? f : -1; city.U.uHand.value.set(hand.x, hand.y, hand.k, W / H);
    lens.draw(views, reel ? 400 + reel.now : 400 + t + (look !== null ? 0 : clock - t) , { split: two ? (wide ? 1 : 2) : 0 });
    if (!still) overlay(views, two, wide);
  }
  let hudAt = 0;
  function overlay(views, two, wide) {
    const show = mode === "play" || mode === "protect" || (mode === "story" && story.hud(storyT).names);
    for (const l of labels) {
      const v = views.find((q) => q.c === l.c && q.rect[2] > 0.2 && q.rect[3] > 0.2); let op = 0;
      if (v && show) { v3.copy(l.at).project(v.camera); let x = (v.rect[0] + (v3.x * 0.5 + 0.5) * v.rect[2]) * W; const y = (1 - v.rect[1] - (v3.y * 0.5 + 0.5) * v.rect[3]) * H, m = W < 760 ? 34 : 78; const left = v.rect[0] * W, top = (1 - v.rect[1] - v.rect[3]) * H; const inside = v3.z < 1 && x > left + 8 && x < left + v.rect[2] * W - 8; x = Math.min(left + v.rect[2] * W - m, Math.max(left + m, x)); if (inside && y > top + (W < 760 ? (wide || l.c === "guarded" ? 74 : 118) : 60) && y < top + v.rect[3] * H - 20) { op = 1; l.b.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px) translate(-50%,-100%)`; } }
      if (l.op !== op) { l.op = op; l.b.style.opacity = op; l.b.style.pointerEvents = op && mode === "play" ? "auto" : "none"; }
      const past = look !== null ? sim.peek(look).seen : null, s = (past ?? sim).city[real(l.c)].s[l.n], hit = (past ? past.attacks : sim.attacks)[l.n]; const st = s.health < 0.12 ? "dead" : hit && s.effect !== "ok" ? "bad" : hit && (s.spare || (s.n && s.effect === "ok")) ? "saved" : hit ? "bad" : s.effect !== "ok" || s.health < 0.9 ? "bad" : "";
      const text = report ? TOWN[l.n] : st === "dead" ? "down" : st === "saved" ? (s.spare ? "second AI took over" : "protected") : st === "bad" ? ({ waiting: "still waiting", crashed: "app crashed", harm: "wrong order", stale: "old plan" }[s.effect] ?? (hit ? "under attack" : l.n === "hospital" ? "on generators" : "failing")) : TOWN[l.n]; if (l.was !== st + text) { l.was = st + text; l.b.className = `label ${report ? "" : st}`; l.small.textContent = text; }
    }
    for (const [i, c] of ["open", "guarded"].entries()) { const v = views.find((q) => q.c === c), g = $("#g" + i), on = v && v.rect[2] > 0.2 && v.rect[3] > 0.2 && !report; g.style.opacity = on && (mode === "play" || mode === "protect" || (mode === "story" && story.hud(storyT).numbers)) ? 1 : 0; if (on) { g.style.left = `${(v.rect[0] + v.rect[2] / 2) * W}px`; if (!wide && two) g.style.top = `${(1 - v.rect[1] - v.rect[3]) * H + (i ? 12 : 58)}px`; else g.style.top = ""; const rc = real(c), keep = sim.city[rc], past = look !== null ? sim.peek(look).seen : reel ? sim.peek(reel.now).seen : null; if (past) sim.city[rc] = past.city[rc]; const a = Math.round(sim.alive(rc) * 100); sim.city[rc] = keep; const s = a + "%"; if (g.firstChild.textContent !== s) { g.firstChild.textContent = s; g.classList.toggle("low", a < 50); } } }
    const seam = $("#seam"); seam.style.opacity = two && split > 0.02 ? 1 : 0; if (two) seam.style.cssText += wide ? `;left:${(1 - split / 2) * W - 1}px;top:0;width:2px;height:100%` : `;top:${(1 - views[0].rect[1]) * H - 1}px;left:0;height:2px;width:100%`;
    if (mode === "play" && clock > hudAt) { hudAt = clock + 0.2; drawGraph(); fuses.forEach(([n, b]) => { b.classList.toggle("hit", !!sim.attacks[n]); const e = b.querySelectorAll("em"); ["open", "guarded"].forEach((c, i) => { const s = sim.city[real(c)].s[n]; e[i].className = (i ? "g " : "") + (s.health < 0.12 ? "off" : s.effect !== "ok" || s.health < 0.8 ? "sick" : ""); }); }); if (shown) fillProof(); }
  }
  function listen() { // sounds for what just happened
    for (; logAt < sim.log.length; logAt++) { const l = sim.log[logAt], heard = l.city === "open" ? view !== "guarded" : l.city === real("guarded") && view !== "open";
      if (l.kind === "dark" && l.city === "guarded" && !rule && view !== "open" && mode === "play") setTimeout(() => mode === "play" && !rule && hint("Pointsman could not stop this one. Rewind, turn on the safety rule, and try again."), 400); const pan = view === "both" ? (l.city === "open" ? -0.7 : 0.7) : 0; if (l.kind === "saved" && heard) sound.saved(pan); if (l.kind === "dark" && heard) sound.dark(pan); if (l.kind === "harm" && heard) sound.zap(pan); }
    if (logAt > sim.log.length) logAt = sim.log.length;
  }
  function party() { fireAt = clock; popped = 0; if (mode === "play") eye.go([0, 130, 760, 0, 125, -430, 50], 2.2); }
  addEventListener("pointermove", (e) => { hand.tx = e.clientX / innerWidth; hand.ty = 1 - e.clientY / innerHeight; hand.moved = clock; }, { passive: true });
  function moments(dt) {
    // the opening: a black city, one strike of lightning, then the light comes back
    if (dawn < 5.2) { const was = dawn; dawn += dt; if (dawn < 1.3) storm = 1; if (was === 0) { document.body.classList.add("dawn"); } if (was < 0.55 && dawn >= 0.55) { bolt = { at: clock, next: clock + 99, az: 0.16, seed: 4.2 }; sound.thunder(); } if (was < 1.6 && dawn >= 1.6) document.body.classList.remove("dawn"); if (mode !== "title") { dawn = 9; document.body.classList.remove("dawn"); } }
    const on = mode === "title" && clock - hand.moved < 1.6 && dawn > 4 ? 1 : 0; hand.k += (on - hand.k) * (1 - Math.exp(-dt * (on ? 9 : 2.2))); const q = 1 - Math.exp(-dt * 8); hand.x += (hand.tx - hand.x) * q; hand.y += (hand.ty - hand.y) * q;
    const f = clock - fireAt, n = Math.floor((f - 1.1) / 0.46) + 1; if (f < 14 && n > popped && popped < 20) { popped = n; sound.pop(Math.sin(n * 2.3) * 0.7); }
  }
  /** How much light each district has during the opening: one after the other, Tokyo first. */
  const dawnLight = () => [1.5, 2.3, 1.9, 2.1, 2.5].map((t) => Math.min(1, Math.max(0, (dawn - t) / 1.5)));
  function hearCity() {
    const c = view === "guarded" ? real("guarded") : "open", w = (look !== null ? sim.peek(look).seen : reel ? sim.peek(reel.now).seen : sim).city, lit = (n) => { const keep = sim.city[n]; sim.city[n] = w[n]; const v = sim.alive(n); sim.city[n] = keep; return v; }, a = dawn < 5 && mode === "title" ? Math.min(1, dawn / 4) : report ? report.now.reduce((x, y) => x + y) / 5 : lit(c), g = view === "both" ? lit(real("guarded")) : a, s = w[c].s;
    const cam = eye.cam, right = new THREE.Vector3(1, 0, 0).applyQuaternion(cam.quaternion), hurt = mode !== "title" && Object.keys(sim.attacks).some((n) => s[n].effect !== "ok") && a > 0.1, best = Math.min(...[0, 1, 2, 3, 4].map((i) => { const p = rail(((w[c].train / 4000 + i / 5) % 1)); return Math.hypot(p[0] - cam.position.x, p[2] - cam.position.z); })), at = [0, 1, 2, 3, 4].map((i) => rail(((w[c].train / 4000 + i / 5 + 0.018) % 1))).sort((p, q) => Math.hypot(p[0] - cam.position.x, p[2] - cam.position.z) - Math.hypot(q[0] - cam.position.x, q[2] - cam.position.z))[0];
    sound.update({ alive: view === "both" ? Math.max(a, g * 0.45) : a, tense: hurt ? 1 : 0, storm, ride: mode === "ride", split: view === "both", two: [a, g], eye: cam.position.toArray(), right: [right.x, right.z], trains: s.trains.health > 0.2 && s.power.health > 0.2 && best < 500 ? 1 : 0, fountain: s.water.health * Math.min(1, s.power.health * 2), power: s.power.health, rail: [at[0], at[2]] });
  }
  function weather(dt) {
    moments(dt);
    storm += (wantStorm - storm) * (1 - Math.exp(-dt * 0.8)); if (storm < 0.004 && !wantStorm) storm = 0;
    if (storm > 0.5 && clock > bolt.next && !calmMotion) { const v = eye.cam, d = new THREE.Vector3(); v.getWorldDirection(d); bolt = { at: clock, next: clock + 4.5 + Math.abs(Math.sin(clock * 12.9)) * 6, az: Math.atan2(d.x, -d.z) + Math.sin(clock * 7.7) * 0.45, seed: 1 + Math.abs(Math.sin(clock * 3.3)) * 9 }; sound.thunder(Math.sin(clock * 7.7) * 0.8, 0.25 + Math.abs(Math.sin(clock * 5.1)) * 0.75); }
  }
  const STEP = 1 / 30; let rest = 0;
  function tick(dt) {
    clock += dt; const run = look === null && !paused && !reel && !document.hidden; if (run && !(mode === "protect" && !sim.city.mine)) { rest += dt * (mode === "protect" ? protect.speed : 1); while (rest >= STEP) { const end = mode === "protect" ? protect.step() : null; sim.step(STEP); rest -= STEP; if (end?.top) party(); } }
    weather(dt); if (mode === "ride") { const was = flight; flight += dt; if (was < 16 && flight >= 16) setStorm(true); }
    if (demo && look === null) { while (demo.next < demo.moves.length && sim.t >= demo.from + demo.next) { const [s, a] = demo.moves[demo.next++]; sim.attack(s, a); sound.attack(); hint(`The machine: ${data.attacks[a].title.toLowerCase()} on ${data.services[s].title.toLowerCase()}.`); } if (sim.score("open") !== null) { hint(`The machine needed ${sim.score("open").toFixed(1)} seconds. Press More and start a new evening to try it yourself.`); demo = null; scored = true; } }
    if (mode === "story") {
      if (!paused) storyT += dt; $("#far").style.width = `${Math.min(100, (storyT / story.end) * 100)}%`; while (act < story.acts.length && storyT >= story.acts[act][0]) { story.acts[act][1](game); act++; }
      const l = story.line(storyT), key = l ? l[0] : ""; if (key !== $("#line").dataset.k) { $("#line").dataset.k = key; $("#line").style.opacity = l && l[2] ? 1 : 0; if (l?.[2]) $("#line").textContent = l[2]; $("#proofline").textContent = l?.[3] ?? ""; $("#proofline").className = l?.[4] ?? ""; }
      if (storyT > story.end && !film) setMode("play");
    }
    if (reel && !paused) { reel.t += dt / reel.secs; const k = Math.min(1, reel.t), e = k * k * (3 - 2 * k); reel.now = reel.from + (reel.to - reel.from) * e; if (k >= 1) { sim.rewind(reel.to); logAt = sim.log.length; reel = null; } }
    const want = view === "both" ? 1 : 0; split += (want - split) * (1 - Math.exp(-dt * 4.2)); if (Math.abs(want - split) < 0.002) split = want;
    const wantTitle = mode === "title" || mode === "load" ? 1 : mode === "story" ? story.title(storyT) : 0; titleOn += (wantTitle - titleOn) * (1 - Math.exp(-dt * 2.4)); if (titleOn < 0.003) titleOn = 0;
    if (report) report.now = report.now.map((v, i) => v + (report.power[i] - v) * (1 - Math.exp(-dt * 0.7)));
    eye.step(dt, ["play", "visit", "protect"].includes(mode) && !calmMotion); if (mode === "title" && !eye.fly && !calmMotion) { eye.now = HERO.map((x, i) => x + (i === 0 ? Math.sin(clock * 0.16) * 9 : i === 1 ? Math.sin(clock * 0.11) * 3 : 0)); }
    if (arriving && !eye.fly) arrive();
    listen(); if (sound.on) hearCity();
    if (mode === "play" && !scored && !report && !demo && look === null && sim.score("open") !== null && sim.t - sim.city.open.dark > 2.6) { scored = true; if (!film) { const m = machine[hard]; card(); if (m && !beat && sim.score("open") < m.seconds - 0.05 || beat && sim.score("open") < beat) { party(); hint("You were faster! Look at the sky."); setTimeout(() => $("#score").showModal(), 7000); } else $("#score").showModal(); } }
  }
  addEventListener("resize", () => { lens.w = 0; fit(); }); fit(); setView("open"); hint(); try { const q = localStorage.getItem("blackout-quality"); if (q && q !== "auto" && QUALITY[q] && !film) setQuality(q); } catch { /* keep auto */ }
  gl.domElement.addEventListener("webglcontextlost", (e) => { e.preventDefault(); $("#sorry").hidden = false; });
  setMode(["#play", "#story", "#ride", "#visit", "#protect"].includes(location.hash) ? location.hash.slice(1) : "title"); tick(0.0001); render(0);
  // for tests and for filming
  window.blackout = { get sim() { return sim; }, get mode() { return mode; }, get quality() { return [quality, scale]; }, arm, pick, setMode, setView, eye, story, game, tick, render, showReport, setRule, setStorm, party, hand, visit, protect, setQuality, sound, get spot() { return spot; }, set dawn(v) { dawn = v; if (v < 5) { document.body.classList.add("dawn"); storm = 1; } }, get machine() { return machine; }, get bolt() { return clock - bolt.at; }, get flight() { return flight; }, set flight(v) { flight = v; }, frame(dt) { tick(dt); render(dt); }, get storyT() { return storyT; } };
  if (film) return;
  let last = performance.now();
  const loop = (now) => { requestAnimationFrame(loop); const ms = now - last; last = now; if (document.hidden) return; tick(Math.min(0.1, ms / 1000)); render(ms / 1000); if (clock > 2 && ms < 1500) settle(ms); };
  requestAnimationFrame(loop);
}
start().catch((e) => { console.error(e); body.dataset.mode = "none"; $("#sorry").hidden = false; });
