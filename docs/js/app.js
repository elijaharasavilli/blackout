import * as THREE from "./vendor/three.js";
import { buildCity } from "./city.js";
import { Lens } from "./render.js";
import { Sim, SERVICES, recorded } from "./sim.js";
import { HUBS } from "./layout.js";
import { Eye, HERO, PLACES } from "./camera.js";
import { Sound } from "./sound.js";
import { makeStory } from "./story.js";
import { proof } from "./proof.js";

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
  let sim = makeSim(false), mode = "load", view = "open", split = 0, weapon = null, paused = false, look = null, clock = 0, storyT = 0, act = 0, reel = null, hard = query.get("hard") === "1", shown = null, report = null, scored = false, logAt = 0, titleOn = 1, W = 1, H = 1;
  const beat = parseFloat(query.get("beat"));

  // ------------------------------------------------------------------ size and quality
  let quality = small ? 1 : 2, scale = Math.min(devicePixelRatio, small ? 1.6 : 1.25), slow = 0, fast = 0;
  const fit = () => {
    W = innerWidth; H = innerHeight; if (film) { scale = 1; quality = 3; }
    gl.setSize(Math.round(W * scale), Math.round(H * scale), false); lens.size(W, H, scale, { samples: quality > 1 ? 4 : quality ? 2 : 0, mirror: quality > 2 ? 0.75 : quality > 1 ? 0.5 : 0.36 }); city.U.uSimple.value = quality > 1 ? 0 : 1; paintTitle(); drawGraph();
  };
  const settle = (ms) => { // a slow computer gets fewer pixels, not fewer lights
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

  function arm(name) { weapon = name; for (const [n, b] of attacks) b.setAttribute("aria-pressed", String(n === name)); body.classList.toggle("armed", !!name); hint(); }
  function hint(text) {
    $("#hint").textContent = text ?? (report ? report.text : weapon ? `${data.attacks[weapon].what} Now hit a service.` : Object.keys(sim.attacks).length ? "Attack more, or click a service to see what really happened." : beat ? `Someone blacked out the open city in ${beat.toFixed(1)} seconds${hard ? " without touching the power grid" : ""}. Be faster.` : "Choose an attack. Both cities get it at the same moment.");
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
    if (!shown) return; const o = sim.city.open.s[shown.n].last, g = sim.city.guarded.s[shown.n].last, attack = sim.attacks[shown.n] ?? null;
    const first = (city) => (attack && !sim.live ? data.runs[attack][city][shown.n].during[0] : null), A = first("open") ?? o, B = first("guarded") ?? g, key = `${shown.n}${attack}${sim.live ? A?.effect + "" + B?.effect + B?.attempts?.length : ""}`;
    if (!A || !B || shown.key === key) return; shown.key = key; const p = $("#proof"); p.innerHTML = proof(data, shown.n, attack, A, B, !!sim.live); p.hidden = false; p.scrollTop = 0; p.querySelector(".x").onclick = closeProof;
  }
  function closeProof() { shown = null; $("#proof").hidden = true; }
  function setView(v) { view = v; $$("[data-view]").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.view === v))); }
  function go(on) { // leave the past: on = continue from the moment you are looking at
    if (look !== null && on) { sim.rewind(look); if (sim.live) { post("api/attack", { service: "*", attack: null }).then(() => Object.entries(sim.attacks).forEach(([service, attack]) => post("api/attack", { service, attack }))); } scored = sim.city.open.dark !== null; sound.back(); logAt = sim.log.length; }
    look = null; $("#scrub").value = 1; $("#onward").hidden = true; paused = false; $("#pause").textContent = "Pause"; hint();
  }
  function fresh() { if (sim.live) post("api/attack", { service: "*", attack: null }); sim.reset(); scored = false; look = null; logAt = 0; reel = null; $("#onward").hidden = true; $("#scrub").value = 1; arm(null); closeProof(); }
  function setMode(m) {
    if (m === mode) return; const was = mode; mode = m; body.dataset.mode = m; closeProof(); if (report) clearReport();
    if (m === "title") { sim = makeSim(false); setView("open"); eye.go(HERO, 3); }
    if (m === "story") { sim = makeSim(false); storyT = calmMotion ? 0.7 : 0; act = 0; reel = null; }
    if (m === "play") { sim = makeSim(!!local); fresh(); setView("both"); split = was === "load" ? 1 : split; was === "load" ? eye.jump(PLACES.over) : eye.go(PLACES.over, 3.2); $("#hard").setAttribute("aria-pressed", String(hard)); fuses[0][1].disabled = hard; }
    if (location.hash !== `#${m}`) history.replaceState(null, "", m === "title" ? location.pathname + location.search : `#${m}`);
  }
  $$("[data-go]").forEach((b) => { b.onclick = () => setMode(b.dataset.go); }); $$("[data-view]").forEach((b) => { b.onclick = () => setView(b.dataset.view); });
  $("#sound").onclick = () => { const on = sound.toggle(); $("#sound").textContent = on ? "Sound on" : "Sound off"; $("#sound").setAttribute("aria-pressed", String(on)); };
  $("#pause").onclick = () => { if (look !== null) return go(false); paused = !paused; $("#pause").textContent = paused ? "Play" : "Pause"; };
  $("#calm").onclick = () => { if (look !== null) go(false); if (sim.live) post("api/attack", { service: "*", attack: null }); sim.calm(); if (report) clearReport(); sound.back(); hint("The attacks stopped. Watch the lights come back."); };
  $("#scrub").oninput = (e) => { const k = +e.target.value, a = sim.past[0].t; if (k > 0.995) return go(false); look = a + (sim.t - a) * k; $("#pause").textContent = "Back to now"; $("#onward").hidden = false; hint(`${(sim.t - look).toFixed(1)} seconds ago`); };
  $("#onward").onclick = () => go(true); $("#more").onclick = () => { const m = $("#menu"); m.hidden = !m.hidden; $("#more").setAttribute("aria-expanded", String(!m.hidden)); };
  $("#again").onclick = () => { fresh(); $("#menu").hidden = true; hint(); };
  $("#hard").onclick = () => { hard = !hard; $("#hard").setAttribute("aria-pressed", String(hard)); fuses[0][1].disabled = hard; $("#menu").hidden = true; fresh(); hint(hard ? "Hard mode: black out the open city, but the power grid is off limits." : undefined); };
  addEventListener("keydown", (e) => { if (e.target.matches("input") || e.ctrlKey || e.metaKey) return; if (e.key === "Escape") { arm(null); closeProof(); $("#menu").hidden = true; } if (mode !== "play") return; const i = +e.key - 1; if (attacks[i]) arm(attacks[i][0]); if (e.key === " " && e.target === body) { e.preventDefault(); $("#pause").click(); } });
  addEventListener("pointerdown", (e) => { if (!e.target.closest("#menu, #more")) $("#menu").hidden = true; });

  // turning the city: drag, two fingers or the wheel
  const fingers = new Map(); let spread = 0, moved = 0;
  canvas.onpointerdown = (e) => { if (mode !== "play") return; canvas.setPointerCapture(e.pointerId); fingers.set(e.pointerId, [e.clientX, e.clientY]); spread = 0; moved = 0; };
  canvas.onpointermove = (e) => { const p = fingers.get(e.pointerId); if (!p) return; const dx = e.clientX - p[0], dy = e.clientY - p[1]; p[0] = e.clientX; p[1] = e.clientY; moved += Math.abs(dx) + Math.abs(dy); if (fingers.size === 1) eye.drag(dx, dy); else { const [a, b] = [...fingers.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]); if (spread) eye.wheel((spread - d) * 3); spread = d; } };
  canvas.onpointerup = canvas.onpointercancel = (e) => { fingers.delete(e.pointerId); if (moved < 5 && mode === "play" && !weapon) { closeProof(); } };
  canvas.addEventListener("wheel", (e) => { if (mode === "play") { e.preventDefault(); eye.wheel(e.deltaY); } }, { passive: false }); canvas.ondblclick = () => mode === "play" && eye.go(PLACES.over);

  // ------------------------------------------------------------------ your own ChaosLLM report as a city
  $("#report").onchange = async (e) => { const f = e.target.files[0]; e.target.value = ""; $("#menu").hidden = true; if (!f) return; try { showReport(JSON.parse(await f.text())); } catch { hint("That file is not a ChaosLLM report. Make one with: chaosllm run \"python app.py\" -o report.json"); } };
  function showReport(r) {
    if (!Array.isArray(r.results) || typeof r.score !== "number") throw Error("no report"); fresh(); setView("open"); const kind = (s) => (/rate|quota|context|overflow/.test(s) ? 4 : /slow|hang|stream/.test(s) ? 3 : /tool|empty|choices|reply/.test(s) ? 2 : /web|rag|mcp/.test(s) ? 1 : 0), all = [[], [], [], [], []];
    const counted = r.results.filter((x) => x.verdict !== "NOT_TRIGGERED"); for (const x of counted) all[/^(web|rag|mcp)/.test(x.name) ? 1 : kind(x.name)].push(x.passed ? 1 : 0);
    const power = all.map((l) => (l.length ? 0.03 + (0.97 * l.reduce((a, b) => a + b, 0)) / l.length : r.score / 100)); report = { power, now: [1, 1, 1, 1, 1], text: `Your app: score ${Math.round(r.score)} of 100. New York is limits, London is timing, Paris is answers, Dubai is tools, Tokyo is servers.` }; eye.go(PLACES.over); hint(); sound.dark();
  }
  function clearReport() { report = null; setView("both"); hint(); }

  // ------------------------------------------------------------------ the score card
  function card() {
    const c = $("#card"), g = c.getContext("2d"), secs = sim.score("open"), k = Math.max(1200 / canvas.width, 630 / canvas.height); g.fillStyle = "#07090d"; g.fillRect(0, 0, 1200, 630);
    render(0, true); g.drawImage(canvas, (1200 - canvas.width * k) / 2, (630 - canvas.height * k) / 2, canvas.width * k, canvas.height * k); const q = g.createLinearGradient(0, 240, 0, 630); q.addColorStop(0, "rgba(5,7,10,0)"); q.addColorStop(1, "rgba(5,7,10,.94)"); g.fillStyle = q; g.fillRect(0, 0, 1200, 630);
    g.fillStyle = "#f3ece0"; g.font = "680 78px Archivo"; g.fontStretch = "expanded"; g.fillText(`Dark in ${secs.toFixed(1)} seconds`, 48, 508); g.font = "400 28px Archivo"; g.fontStretch = "normal"; const lit = Math.round(sim.alive("guarded") * 100);
    g.fillText(`${hard ? "Without touching the power grid. " : ""}${lit > 90 ? `The same app behind Pointsman is still ${lit}% lit.` : "The guarded city fell too. No guard is perfect."}`, 50, 556); g.fillStyle = "#ffb75e"; g.fillText("elijaharasavilli.github.io/blackout", 50, 598); $("#score").dataset.secs = secs.toFixed(1);
  }
  $("#share").onclick = () => $("#card").toBlob(async (b) => { const f = new File([b], "blackout.jpg", { type: "image/jpeg" }); if (matchMedia("(pointer: coarse)").matches && navigator.canShare?.({ files: [f] })) return navigator.share({ files: [f], title: "Blackout" }).catch(() => {}); const a = Object.assign(document.createElement("a"), { href: URL.createObjectURL(b), download: "blackout.jpg" }); a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); }, "image/jpeg", 0.92);
  $("#copy").onclick = async () => { const u = new URL(location.pathname, location.origin); u.searchParams.set("beat", $("#score").dataset.secs); if (hard) u.searchParams.set("hard", "1"); u.hash = "play"; try { await navigator.clipboard.writeText(u); $("#copy").textContent = "Copied"; } catch { prompt("Copy this link:", u); } setTimeout(() => { $("#copy").textContent = "Copy a challenge link"; }, 1800); };
  $("#close").onclick = () => $("#score").close();

  // ------------------------------------------------------------------ the timeline
  function drawGraph() {
    const c = $("#graph"), w = c.clientWidth, h = c.clientHeight, d = devicePixelRatio; if (!w) return; c.width = w * d; c.height = h * d; const g = c.getContext("2d"); g.scale(d, d); const a = sim.past[0].t, span = Math.max(1, sim.t - a), x = (t) => ((t - a) / span) * w;
    for (const [i, name, col] of [[1, "guarded", "#54f0ac"], [0, "open", "#ffb75e"]]) { g.strokeStyle = col; g.lineWidth = 1.6; g.beginPath(); const n = sim.past.length, jump = Math.max(1, Math.floor(n / 300)); for (let k = 0; k < n; k += jump) { const p = sim.past[k]; p.alive ??= {}; p.alive[name] ??= (() => { const q = sim.peek(p.t).seen.city[name], keep = sim.city[name]; sim.city[name] = q; const v = sim.alive(name); sim.city[name] = keep; return v; })(); g.lineTo(x(p.t), h - 4 - p.alive[name] * (h - 9) + i * 1.5); } g.lineTo(w, h - 4 - sim.alive(name) * (h - 9) + i * 1.5); g.stroke(); }
    g.fillStyle = "#ff5138"; for (const l of sim.log) if (l.kind === "attack") g.fillRect(x(l.t) - 1, 0, 2, h);
  }

  // ------------------------------------------------------------------ one picture
  const game = { get sim() { return sim; }, sound, view: setView, start: () => sim.reset(), reel: (to, secs, from = sim.t) => { reel = { from, to, secs, t: 0, now: from }; } };
  const v3 = new THREE.Vector3();
  function render(dt, still) {
    const wide = W > H * 0.9; const two = split > 0.002, half = split * 0.5, rects = [];
    // the second city slides in from the side (or from below on a phone)
    if (view === "guarded" && split < 0.002) rects.push(["guarded", 0, 0, 1, 1]); else if (!two) rects.push(["open", 0, 0, 1, 1]); else if (wide) rects.push(["open", 0, 0, 1 - half, 1], ["guarded", 1 - half, 0, half, 1]); else rects.push(["open", 0, half, 1, 1 - half], ["guarded", 0, 0, 1, half]);
    const foot = !wide && mode === "play" ? Math.min(0.62, ($("#play .box").offsetHeight + $("#play .time").offsetHeight + 24) / H) : 0; // on a phone the cities stand above the controls
    if (foot) for (const q of rects) { q[2] = foot + q[2] * (1 - foot); q[4] *= 1 - foot; }
    const t = look ?? sim.t, past = look !== null ? sim.peek(look).seen : reel ? sim.peek(reel.now).seen : null, place = mode === "story" ? story.camera(storyT) : eye.view(), flash = Math.max(...rects.map(([c]) => { const p = past ? past.city[c] : sim.city[c]; const a = (past ? (reel?.now ?? look) : sim.t) - p.flash; return a > 0 && a < 0.5 ? 1 - a * 2 : 0; }));
    const views = rects.map(([c, x, y, w, h]) => {
      const now = reel ? reel.now : t, s = sim.picture(c, now, past ? past.city[c] : sim.city[c], past ? past.attacks : sim.attacks); if (s.flashAt) { const p = HUBS[s.flashAt]; s.flashAt = [p[0] + 30, 22, p[2] + 60]; } if (report) s.power = report.now;
      const camera = eye.aim(place, (w * W) / (h * H), flash && !calmMotion ? Math.sin(clock * 90) * flash * 1.6 : 0).clone(); return { rect: [x, y, w, h], camera, state: s, c };
    });
    city.U.uTitleOn.value = titleOn; city.U.uLinks.value = mode === "title" ? 1 - titleOn : 1;
    lens.draw(views, reel ? 400 + reel.now : 400 + t + (look !== null ? 0 : clock - t) , { split: two ? (wide ? 1 : 2) : 0 });
    if (!still) overlay(views, two, wide);
  }
  let hudAt = 0;
  function overlay(views, two, wide) {
    const show = mode === "play" || (mode === "story" && story.hud(storyT).names);
    for (const l of labels) {
      const v = views.find((q) => q.c === l.c && q.rect[2] > 0.2 && q.rect[3] > 0.2); let op = 0;
      if (v && show) { v3.copy(l.at).project(v.camera); let x = (v.rect[0] + (v3.x * 0.5 + 0.5) * v.rect[2]) * W; const y = (1 - v.rect[1] - (v3.y * 0.5 + 0.5) * v.rect[3]) * H, m = W < 760 ? 34 : 78; const left = v.rect[0] * W, top = (1 - v.rect[1] - v.rect[3]) * H; const inside = v3.z < 1 && x > left + 8 && x < left + v.rect[2] * W - 8; x = Math.min(left + v.rect[2] * W - m, Math.max(left + m, x)); if (inside && y > top + (W < 760 ? (wide || l.c === "guarded" ? 74 : 118) : 60) && y < top + v.rect[3] * H - 20) { op = 1; l.b.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px) translate(-50%,-100%)`; } }
      if (l.op !== op) { l.op = op; l.b.style.opacity = op; l.b.style.pointerEvents = op && mode === "play" ? "auto" : "none"; }
      const past = look !== null ? sim.peek(look).seen : null, s = (past ? past.city[l.c] : sim.city[l.c]).s[l.n], hit = (past ? past.attacks : sim.attacks)[l.n]; const st = s.health < 0.12 ? "dead" : hit && s.effect !== "ok" ? "bad" : hit && s.spare ? "saved" : hit ? "bad" : s.effect !== "ok" || s.health < 0.9 ? "bad" : "";
      const text = report ? TOWN[l.n] : st === "dead" ? "down" : st === "saved" ? "second AI took over" : st === "bad" ? ({ waiting: "still waiting", crashed: "app crashed", harm: "wrong order" }[s.effect] ?? (hit ? "under attack" : l.n === "hospital" ? "on generators" : "failing")) : TOWN[l.n]; if (l.was !== st + text) { l.was = st + text; l.b.className = `label ${report ? "" : st}`; l.small.textContent = text; }
    }
    for (const [i, c] of ["open", "guarded"].entries()) { const v = views.find((q) => q.c === c), g = $("#g" + i), on = v && v.rect[2] > 0.2 && v.rect[3] > 0.2 && !report; g.style.opacity = on && (mode === "play" || (mode === "story" && story.hud(storyT).numbers)) ? 1 : 0; if (on) { g.style.left = `${(v.rect[0] + v.rect[2] / 2) * W}px`; if (!wide && two) g.style.top = `${(1 - v.rect[1] - v.rect[3]) * H + (i ? 12 : 58)}px`; else g.style.top = ""; const keep = sim.city[c], past = look !== null ? sim.peek(look).seen : reel ? sim.peek(reel.now).seen : null; if (past) sim.city[c] = past.city[c]; const a = Math.round(sim.alive(c) * 100); sim.city[c] = keep; const s = a + "%"; if (g.firstChild.textContent !== s) { g.firstChild.textContent = s; g.classList.toggle("low", a < 50); } } }
    const seam = $("#seam"); seam.style.opacity = two && split > 0.02 ? 1 : 0; if (two) seam.style.cssText += wide ? `;left:${(1 - split / 2) * W - 1}px;top:0;width:2px;height:100%` : `;top:${(1 - views[0].rect[1]) * H - 1}px;left:0;height:2px;width:100%`;
    if (mode === "play" && clock > hudAt) { hudAt = clock + 0.2; drawGraph(); fuses.forEach(([n, b]) => { b.classList.toggle("hit", !!sim.attacks[n]); const e = b.querySelectorAll("em"); ["open", "guarded"].forEach((c, i) => { const s = sim.city[c].s[n]; e[i].className = (i ? "g " : "") + (s.health < 0.12 ? "off" : s.effect !== "ok" || s.health < 0.8 ? "sick" : ""); }); }); if (shown) fillProof(); }
  }
  function listen() { // sounds for what just happened
    for (; logAt < sim.log.length; logAt++) { const l = sim.log[logAt], heard = view === "both" || l.city === view; if (l.kind === "saved" && heard) sound.saved(); if (l.kind === "dark" && heard) sound.dark(); if (l.kind === "harm" && heard) sound.zap(); }
    if (logAt > sim.log.length) logAt = sim.log.length;
  }
  const STEP = 1 / 30; let rest = 0;
  function tick(dt) {
    clock += dt; const run = look === null && !paused && !reel && !document.hidden; if (run) { rest += dt; while (rest >= STEP) { sim.step(STEP); rest -= STEP; } }
    if (mode === "story") {
      storyT += dt; while (act < story.acts.length && storyT >= story.acts[act][0]) { story.acts[act][1](game); act++; }
      const l = story.line(storyT), key = l ? l[0] : ""; if (key !== $("#line").dataset.k) { $("#line").dataset.k = key; $("#line").style.opacity = l && l[2] ? 1 : 0; if (l?.[2]) $("#line").textContent = l[2]; $("#proofline").textContent = l?.[3] ?? ""; $("#proofline").className = l?.[4] ?? ""; }
      if (storyT > story.end && !film) setMode("play");
    }
    if (reel) { reel.t += dt / reel.secs; const k = Math.min(1, reel.t), e = k * k * (3 - 2 * k); reel.now = reel.from + (reel.to - reel.from) * e; if (k >= 1) { sim.rewind(reel.to); logAt = sim.log.length; reel = null; } }
    const want = view === "both" ? 1 : 0; split += (want - split) * (1 - Math.exp(-dt * 4.2)); if (Math.abs(want - split) < 0.002) split = want;
    const wantTitle = mode === "title" || mode === "load" ? 1 : mode === "story" ? story.title(storyT) : 0; titleOn += (wantTitle - titleOn) * (1 - Math.exp(-dt * 2.4)); if (titleOn < 0.003) titleOn = 0;
    if (report) report.now = report.now.map((v, i) => v + (report.power[i] - v) * (1 - Math.exp(-dt * 0.7)));
    eye.step(dt, mode === "play" && !calmMotion); if (mode === "title" && !eye.fly && !calmMotion) { eye.now = HERO.map((x, i) => x + (i === 0 ? Math.sin(clock * 0.16) * 9 : i === 1 ? Math.sin(clock * 0.11) * 3 : 0)); }
    listen(); sound.level(sim.alive(view === "guarded" ? "guarded" : "open"));
    if (mode === "play" && !scored && !report && look === null && sim.score("open") !== null && sim.t - sim.city.open.dark > 2.6) { scored = true; if (!film) { card(); $("#score").showModal(); } }
  }
  addEventListener("resize", () => { lens.w = 0; fit(); }); fit(); setView("open"); hint();
  gl.domElement.addEventListener("webglcontextlost", (e) => { e.preventDefault(); $("#sorry").hidden = false; });
  setMode(["#play", "#story"].includes(location.hash) ? location.hash.slice(1) : "title"); tick(0.0001); render(0);
  // for tests and for filming
  window.blackout = { get sim() { return sim; }, get mode() { return mode; }, get quality() { return [quality, scale]; }, arm, pick, setMode, setView, eye, story, game, tick, render, showReport, frame(dt) { tick(dt); render(dt); }, get storyT() { return storyT; } };
  if (film) return;
  let last = performance.now();
  const loop = (now) => { requestAnimationFrame(loop); const ms = now - last; last = now; if (document.hidden) return; tick(Math.min(0.1, ms / 1000)); render(ms / 1000); if (clock > 2 && ms < 1500) settle(ms); };
  requestAnimationFrame(loop);
}
start().catch((e) => { console.error(e); body.dataset.mode = "none"; $("#sorry").hidden = false; });
