// The city in three.js. Everything that glows depends on one thing: the power of its district.
import * as THREE from "./vendor/three.js";
import { COMMON, FACADE_V, FACADE_F, GROUND_F, SKY_F, WATER_F } from "./glsl.js";
import { layout, rail, shore, channel, district, rng, SIZE, BAY, HUBS, EIFFEL, RED_TOWER, CLOCK, WHEEL, NEEDLE, PLANT, LAKE, HOSPITAL, STATION, BANK, STAR, TOKYO, DUBAI, PARIS, LONDON, NEWYORK } from "./layout.js";
import { Solid, latticeTower, feetArches, hangingBridge } from "./solid.js";

const WATER_Y = -4;
const ADD = { transparent: true, depthWrite: false, blending: THREE.AdditiveBlending };

export function buildCity(renderer, { small = false } = {}) {
  const scene = new THREE.Scene(), map = layout(), R = rng(7);
  const U = {
    uTime: { value: 0 }, uP: { value: [1, 1, 1, 1, 1] }, uAll: { value: 1 }, uMoon: { value: new THREE.Vector3(-0.42, 0.46, -0.78).normalize() },
    uFlash: { value: 0 }, uFlashAt: { value: new THREE.Vector3() }, uTitle: { value: null }, uTitleM: { value: new THREE.Matrix4() }, uTitleOn: { value: 0 }, uSimple: { value: small ? 1 : 0 },
    uMirror: { value: null }, uView: { value: new THREE.Vector4() }, uFull: { value: new THREE.Vector2() }, uMirrorOn: { value: 1 }, uPx: { value: 1 },
    uTrain: { value: 0 }, uWheel: { value: 0 }, uFountain: { value: 1 }, uSteam: { value: 0 }, uLink: { value: Array.from({ length: 5 }, () => new THREE.Vector4(1, 0, -9, 0)) }, uLinks: { value: 1 }, uTraffic: { value: 0 },
  };
  const mat = (v, f, o = {}) => { const { uniforms, ...rest } = o; return new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: v, fragmentShader: f, uniforms: { ...U, ...uniforms }, ...rest }); };
  const put = (geo, m, order = 0) => { const o = new THREE.Mesh(geo, m); o.frustumCulled = false; o.renderOrder = order; scene.add(o); return o; };
  const inst = (base, attrs, count) => { const g = new THREE.InstancedBufferGeometry(); g.index = base.index; for (const k in base.attributes) g.setAttribute(k, base.attributes[k]); for (const [k, a, n] of attrs) g.setAttribute(k, new THREE.InstancedBufferAttribute(a, n)); g.instanceCount = count; return g; };
  const PASS = /* glsl */ `out vec3 vW; void main(){ vec4 w=modelMatrix*vec4(position,1.); vW=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }`;

  // ---------------------------------------------------------------- sky
  const sky = put(new THREE.SphereGeometry(1, 40, 24), mat(`out vec3 vDir; void main(){ vDir=position; vec4 p=projectionMatrix*mat4(mat3(viewMatrix))*vec4(position,1.); gl_Position=p.xyww; }`, SKY_F, { side: THREE.DoubleSide, depthWrite: false }), -10);

  // ---------------------------------------------------------------- buildings, in tiles so that the camera can skip what it does not see
  const cube = new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0);
  { // no bottoms
    const i = [...cube.index.array], keep = []; for (let k = 0; k < i.length; k += 3) if (cube.attributes.normal.getY(i[k]) > -0.5) keep.push(i[k], i[k + 1], i[k + 2]); cube.setIndex(keep);
  }
  const facade = mat(FACADE_V, FACADE_F), tiles = new Map(), T = 700;
  for (const b of map.boxes) { const k = Math.floor(b.x / T) + "," + Math.floor(b.z / T); (tiles.get(k) ?? tiles.set(k, []).get(k)).push(b); }
  for (const list of tiles.values()) {
    const A = new Float32Array(list.length * 4), B = A.slice(), C = A.slice(), bb = new THREE.Box3();
    list.forEach((b, i) => { A.set([b.x, b.y, b.z, b.rot], i * 4); B.set([b.w, b.h, b.d, b.taper], i * 4); C.set([b.style, b.dist, b.thr, b.seed], i * 4); const r = Math.hypot(b.w, b.d) / 2; bb.expandByPoint(new THREE.Vector3(b.x - r, b.y, b.z - r)); bb.expandByPoint(new THREE.Vector3(b.x + r, b.y + b.h, b.z + r)); });
    const g = inst(cube, [["iA", A, 4], ["iB", B, 4], ["iC", C, 4]], list.length); g.boundingSphere = bb.getBoundingSphere(new THREE.Sphere());
    put(g, facade).frustumCulled = true;
  }

  // ---------------------------------------------------------------- ground: roads, pools of lamp light and the order of the blackout, painted into one picture
  const px = small ? 2048 : 4096, half = SIZE, k = px / (half * 2), at = (v) => (v + half) * k;
  const paint = (size, fn) => { const c = document.createElement("canvas"); c.width = c.height = size; const g = c.getContext("2d", { willReadFrequently: true }); fn(g); return c; };
  const chan = (name, fn) => paint(px, (g) => { g.fillStyle = "#000"; g.fillRect(0, 0, px, px); fn(g, name); });
  const canvas = chan("all", (g) => {
    g.globalCompositeOperation = "lighter"; g.lineCap = "round";
    for (const r of map.roads) { g.strokeStyle = "rgb(255,0,0)"; g.lineWidth = Math.max(1, r.w * k); g.beginPath(); g.moveTo(at(r.a[0]), at(r.a[1])); g.lineTo(at(r.b[0]), at(r.b[1])); g.stroke(); }
    const spot = paint(64, (s) => { const q = s.createRadialGradient(32, 32, 0, 32, 32, 32); q.addColorStop(0, "rgba(0,190,0,1)"); q.addColorStop(0.35, "rgba(0,88,0,1)"); q.addColorStop(0.7, "rgba(0,22,0,1)"); q.addColorStop(1, "rgba(0,0,0,1)"); s.fillStyle = q; s.fillRect(0, 0, 64, 64); });
    const s = 54 * k; for (const [x, , z] of map.lamps) g.drawImage(spot, at(x) - s / 2, at(z) - s / 2, s, s);
    const cell = 70 * k; for (let i = 0; i < px / cell; i++) for (let j = 0; j < px / cell; j++) { const x = (i + 0.5) * 70 - half, z = (j + 0.5) * 70 - half; g.fillStyle = `rgb(0,0,${Math.round(255 * map.thr(district(x, z), x, z))})`; g.fillRect(i * cell, j * cell, cell + 1, cell + 1); }
  });
  const ground = new THREE.CanvasTexture(canvas); ground.flipY = false; ground.anisotropy = renderer.capabilities.getMaxAnisotropy(); ground.generateMipmaps = true;
  put(new THREE.PlaneGeometry(14000, 14000).rotateX(-Math.PI / 2), mat(PASS, GROUND_F, { uniforms: { uMap: { value: ground }, uHalf: { value: half } } }), 1);
  const water = put(new THREE.PlaneGeometry(14000, 14000).rotateX(-Math.PI / 2).translate(0, WATER_Y, 0), mat(PASS, WATER_F), 2);

  // ---------------------------------------------------------------- steel and stone
  const S = new Solid(), chain = [];
  { // quay walls
    const wall = { color: "#5a5348", d: LONDON }, ring = (pts) => { for (let i = 1; i < pts.length; i++) { const a = pts[i - 1], b = pts[i]; if (a && b) S.box((a[0] + b[0]) / 2, -5, (a[1] + b[1]) / 2, Math.hypot(b[0] - a[0], b[1] - a[1]) + 0.6, 5.6, 1.6, wall, -Math.atan2(b[1] - a[1], b[0] - a[0])); } };
    const e = []; for (let i = 0; i <= 260; i++) { const a = (i / 260) * 6.2832, x = Math.cos(a) * BAY.a, z = Math.sin(a) * BAY.b; e.push(Math.abs(x) > 420 && Math.abs(z - channel(x)) < 82 ? null : [x, z]); } ring(e);
    for (const dir of [-1, 1]) for (const side of [-80, 80]) { const l = []; for (let x = 540; x < 3400; x += x < 1800 ? 14 : 60) { const q = x * dir, z = channel(q) + side; l.push(Math.hypot(q / BAY.a, z / BAY.b) < 1 ? null : [q, z]); } ring(l); }
  }
  const gold = (y) => ({ color: "#6b4a26", glow: "#ffad4e", power: 1.0 + 0.2 * Math.sin(y * 0.055 + 1) + (y > 270 ? 0.4 : 0), d: PARIS, thr: 0.5 });
  latticeTower(S, ...EIFFEL, { profile: [[0, 62, 37], [57, 34, 17], [115, 19, 6], [150, 13, 5], [200, 8.6, 3], [276, 4.6, 2], [300, 3, 1]], join: 115, top: 300, mast: 26, look: gold, turn: 0.12,
    decks: [[55, 72, 5, { glow: "#ffb45e", power: 1.1 }], [113, 42, 4.5, { glow: "#ffb45e", power: 1.1 }], [274, 13, 5, { glow: "#ffd9a0", power: 1.6 }], [0, 0.1, 0.1, {}]] });
  feetArches(S, ...EIFFEL, 31, gold(20));
  for (const [a, b] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) S.box(EIFFEL[0] + a * 50, 0, EIFFEL[1] + b * 50, 30, 4, 30, { color: "#6d6353", glow: "#ff9a35", power: 0.12, d: PARIS, thr: 0.5 }, 0.12);
  const red = (y) => ({ color: Math.floor(y / 42) % 2 ? "#d8d2c8" : "#a5301a", glow: Math.floor(y / 42) % 2 ? "#ffc890" : "#ff5a24", power: 1.05, d: TOKYO, thr: 0.4 });
  latticeTower(S, ...RED_TOWER, { profile: [[0, 40, 27], [60, 22, 13], [118, 12, 5], [180, 7.5, 3], [240, 4.2, 2], [262, 3.2, 1]], join: 88, top: 262, mast: 62, look: red, turn: 0.3, decks: [[118, 29, 13, { color: "#e8e4dc", glow: "#ffe2b8", power: 1 }], [214, 13, 8, { color: "#e8e4dc", glow: "#ffe2b8", power: 1 }]] });

  { // the power plant of Tokyo: two cooling towers, a hall, three chimneys
    const [x, z] = PLANT, tower = { color: "#7d8288", d: TOKYO, thr: 0.03 };
    const prof = []; for (let i = 0; i <= 16; i++) { const t = i / 16; prof.push([33 - 14 * Math.sin(Math.min(1, t * 1.28) * 1.5708) + (t > 0.78 ? (t - 0.78) * 16 : 0), t * 96]); } prof.push([20, 96], [18, 60]);
    for (const o of [[-44, -52], [42, -62]]) { S.lathe(x + o[0], 0, z + o[1], prof, tower, 56); for (let i = 0; i < 10; i++) { const a = i * 0.6283; chain.push([x + o[0] + Math.cos(a) * 23, 97, z + o[1] + Math.sin(a) * 23, TOKYO, 0.03]); } }
    S.box(x - 10, 0, z + 34, 120, 27, 38, { color: "#4c545c", glow: "#ffc27a", power: 0.03, d: TOKYO }); for (let i = 0; i < 11; i++) S.box(x - 62 + i * 10.4, 5, z + 53.4, 6.4, 17, 0.6, { color: "#222", glow: "#ffb45e", power: 1.5, d: TOKYO, thr: 0.03 });
    for (let i = 0; i < 3; i++) { S.lathe(x + 62 + i * 13, 0, z + 34, [[4.2, 0], [3, 74], [2.4, 74]], { color: i % 2 ? "#b9b2a6" : "#9d3a28", d: TOKYO }, 18); chain.push([x + 62 + i * 13, 75, z + 34, TOKYO, 0.03]); }
    for (let i = 0; i < 6; i++) { const p = [x - 60 + i * 24, 0, z + 78]; S.box(p[0], 0, p[2], 9, 7, 7, { color: "#59626a", d: TOKYO }); for (const q of [-2.5, 0, 2.5]) S.beam([p[0] + q, 7, p[2]], [p[0] + q, 12, p[2]], 0.6, { color: "#b9a58a", d: TOKYO }); }
  }
  { // pylons carry the power out of the plant
    const steel = { color: "#6f767d", d: TOKYO }; let last = null;
    for (let i = 0; i < 9; i++) { const x = PLANT[0] + 130 + i * 95, z = PLANT[1] - 30 - i * 34; if (shore(x, z) < 12) { last = null; continue; } for (const [a, b] of [[4, 4], [4, -4], [-4, 4], [-4, -4]]) S.beam([x + a, 0, z + b], [x + a * 0.15, 46, z + b * 0.15], 0.6, steel); const arms = [26, 34, 42].map((y) => { S.beam([x, y, z - 9], [x, y, z + 9], 0.7, steel); return [[x, y - 1, z - 9], [x, y - 1, z + 9]]; }); if (last) arms.forEach((A, m) => A.forEach((p, n) => { const q = last[m][n]; for (let s = 0; s < 6; s++) { const f = (t) => [q[0] + (p[0] - q[0]) * t, q[1] + (p[1] - q[1]) * t - Math.sin(t * 3.1416) * 5, q[2] + (p[2] - q[2]) * t]; S.beam(f(s / 6), f((s + 1) / 6), 0.18, steel); } })); last = arms; }
  }
  const spanW = (x) => [[x, channel(x) - 150], [x, channel(x) + 150]];
  hangingBridge(S, ...spanW(-880), { look: { color: "#8f8a80", glow: "#ffb870", power: 0.05, d: LONDON }, stone: { color: "#9a7f5f", glow: "#ff9a4a", power: 0.5, d: LONDON }, lights: chain });
  hangingBridge(S, ...spanW(1120), { tower: 118, look: { color: "#a03524", glow: "#ff5a30", power: 0.32, d: DUBAI }, stone: { color: "#8e3423", glow: "#ff6a3a", power: 0.55, d: DUBAI }, lights: chain });
  { // the railway on its pillars
    const deck = { color: "#5c6066", d: LONDON }, N = 300; let p = rail(0);
    for (let i = 1; i <= N; i++) { const q = rail(i / N), w = shore(q[0], q[2]) < 0; S.beam([p[0], p[1] - 1.6, p[2]], [q[0], q[1] - 1.6, q[2]], 0.01, deck); const L = Math.hypot(q[0] - p[0], q[2] - p[2]), rot = -Math.atan2(q[2] - p[2], q[0] - p[0]); S.box((p[0] + q[0]) / 2, 12.4, (p[2] + q[2]) / 2, L + 0.5, 1.8, 9, deck, rot); S.box((p[0] + q[0]) / 2, 14.2, (p[2] + q[2]) / 2, L + 0.5, 1, 0.4, { ...deck, color: "#777" }, rot); if (i % 3 === 0) S.box(q[0], w ? -6 : 0, q[2], 2.6, w ? 19 : 13, 5, deck, rot); p = q; }
  }
  { // London station: a glass vault. Dubai: the sail at the shore
    const [x, z] = STATION; for (let i = 0; i <= 12; i++) { for (let j = 0; j < 12; j++) { const f = (t) => [x - 60 + i * 10, 8 + Math.sin(t * Math.PI) * 26, z - 33 + t * 66]; S.beam(f(j / 12), f((j + 1) / 12), 0.9, { color: "#cfd3d6", glow: "#ffd9a8", power: 0.35, d: LONDON }); } }
    S.box(x, 0, z, 124, 8, 68, { color: "#7a5a44", glow: "#ffb870", power: 0.12, d: LONDON }); S.box(x, 8, z, 118, 0.5, 60, { color: "#222", glow: "#ffd9a8", power: 0.8, d: LONDON });
    const sx = 250, sz = 505, N = 58; for (let i = 0; i < N; i++) { const t = i / N, w = 38 * Math.sqrt(Math.max(0, 1 - t * t)) + 1.5, dz = 26 * (1 - t * 0.55), lit = 0.35 + 0.65 * Math.abs(Math.sin(i * 12.9898) * 43758.5453 % 1); S.box(sx + w * 0.5 - 16, t * 184, sz, w, 2.3, dz, { color: "#c9d0d8", glow: t > 0.93 ? "#bfe6ff" : "#ffd9a4", power: 0.85 * lit, d: DUBAI, thr: 0.05 + t * 0.1 }); S.box(sx + w * 0.5 - 16, t * 184 + 2.3, sz, w + 0.8, 0.95, dz + 0.8, { color: "#e9edf2", glow: "#5fb4ff", power: 0.45, d: DUBAI, thr: 0.05 }); }
    S.beam([sx - 17, 0, sz], [sx - 10, 210, sz], 2.4, { color: "#eee", glow: "#cfeaff", power: 0.8, d: DUBAI });
    S.lathe(...[HOSPITAL[0] + 24, 48.1, HOSPITAL[1] + 34], [[9.4, 0], [8.4, 0.3], [0, 0.3]], { color: "#1f5d3b", glow: "#2bd67a", power: 0.35, d: PARIS }, 32);
    const h = [HOSPITAL[0], 40, HOSPITAL[1] + 12.6]; for (const [w, q] of [[3.6, 13], [13, 3.6]]) S.box(h[0] - 14, h[1] - q / 2 - 6, h[2] + 4, w, q, 1, { color: "#ff3b30", glow: "#ff2a22", power: 3, d: PARIS }, 0.3);
    S.lathe(LAKE[0], 0.2, LAKE[1], [[86, 0], [88, 1.6], [90, 0]], { color: "#8a7c66", glow: "#ffd9a0", power: 0.5, d: DUBAI }, 90);
  }
  const solidF = COMMON + `in vec3 vW; in vec3 vN; in vec3 vC; in vec3 vG; flat in vec2 vZ; layout(location=0) out vec4 o;
    void main(){ vec3 V=vW-cameraPosition; float dist=length(V); V/=dist; vec3 N=normalize(vN); if(!gl_FrontFacing) N=-N; int d=int(vZ.x+.5); float on=isOn(d,vZ.y);
    vec3 L=vec3(.055,.075,.115)*(.55+.45*N.y)+vec3(.30,.38,.52)*max(dot(N,uMoon),0.)*.42+GLOW[d]*(exp(-max(vW.y,0.)/15.)*1.2+.05)*on+flashLight(vW,N);
    vec3 c=vC*vC*L*1.4; float shape=.30+.75*pow(.5+.5*dot(N,normalize(vec3(.4,-.55,.6))),1.4)+.35*max(-N.y,0.); vec3 lamp=pow(vG,vec3(1.45))*on*(.55+.75*vnoise(vW.xy*.11+vW.z*.07))*mix(shape,1.,smoothstep(1.2,1.8,max(vG.r,vG.g))); c+=lamp; vec3 r=reflect(V,N); c+=skyBase(r)*.10; o=vec4(fogged(c,dist,V),1.); }`;
  const solidV = `in vec3 aCol; in vec3 aGlow; in vec2 aZone; out vec3 vW; out vec3 vN; out vec3 vC; out vec3 vG; flat out vec2 vZ; void main(){ vec4 w=modelMatrix*vec4(position,1.); vW=w.xyz; vN=mat3(modelMatrix)*normal; vC=aCol; vG=aGlow; vZ=aZone; gl_Position=projectionMatrix*viewMatrix*w; }`;
  const steel = mat(solidV, solidF, { side: THREE.DoubleSide }); put(S.geometry(), steel);

  // ---------------------------------------------------------------- the wheel: its cabins stay upright
  const W = new Solid(), rim = { color: "#e6e9ec", glow: "#6fb8ff", power: 1.15, d: LONDON, thr: 0.06 };
  for (let i = 0; i < 64; i++) { const a = (i / 64) * 6.2832, b = ((i + 1) / 64) * 6.2832; for (const zz of [-2, 2]) W.beam([Math.cos(a) * 58, Math.sin(a) * 58, zz], [Math.cos(b) * 58, Math.sin(b) * 58, zz], 0.9, rim); if (i % 2 === 0) { W.beam([0, 0, 0], [Math.cos(a) * 58, Math.sin(a) * 58, 0], 0.18, { ...rim, power: 0.12 }); W.box(Math.cos(a) * 62.5, Math.sin(a) * 62.5 - 1.8, 0, 3.6, 3.6, 5.5, { color: "#dfe7ee", glow: "#d8ecff", power: 1.1, d: LONDON, thr: 0.06 }); } }
  const wheel = new THREE.Mesh(W.geometry(), steel); wheel.position.set(WHEEL[0], 70, WHEEL[1] - 6); wheel.frustumCulled = false; scene.add(wheel);
  const legs = new Solid(); for (const s of [-1, 1]) { legs.beam([WHEEL[0] + s * 26, 0, WHEEL[1] + 26], [WHEEL[0], 70, WHEEL[1]], 2.6, { ...rim, power: 0.25 }); } legs.beam([WHEEL[0], 70, WHEEL[1] + 6], [WHEEL[0], 70, WHEEL[1] - 10], 4, rim); put(legs.geometry(), steel);

  // ---------------------------------------------------------------- the four faces of the clock
  const clockCanvas = document.createElement("canvas"); clockCanvas.width = clockCanvas.height = 256; const clockTex = new THREE.CanvasTexture(clockCanvas); clockTex.colorSpace = THREE.SRGBColorSpace;
  const setClock = (h) => { const g = clockCanvas.getContext("2d"), c = 128; g.fillStyle = "#fff2d2"; g.fillRect(0, 0, 256, 256); g.strokeStyle = "#191511"; g.lineWidth = 9; g.beginPath(); g.arc(c, c, 118, 0, 7); g.stroke(); for (let i = 0; i < 60; i++) { const a = i * 0.10472, r = i % 5 ? 104 : 90; g.lineWidth = i % 5 ? 2 : 8; g.beginPath(); g.moveTo(c + Math.sin(a) * r, c - Math.cos(a) * r); g.lineTo(c + Math.sin(a) * 112, c - Math.cos(a) * 112); g.stroke(); } const hand = (a, l, w) => { g.lineWidth = w; g.lineCap = "round"; g.beginPath(); g.moveTo(c - Math.sin(a) * 16, c + Math.cos(a) * 16); g.lineTo(c + Math.sin(a) * l, c - Math.cos(a) * l); g.stroke(); }; hand((h % 12) * 0.5236, 58, 13); hand((h % 1) * 6.2832, 92, 8); clockTex.needsUpdate = true; };
  setClock(18.2);
  const faceM = mat(`out vec2 vU; out vec3 vW; void main(){ vU=uv; vec4 w=modelMatrix*vec4(position,1.); vW=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }`, COMMON + `in vec2 vU; in vec3 vW; uniform sampler2D uFace; layout(location=0) out vec4 o; void main(){ if(length(vU-.5)>.5) discard; vec3 V=vW-cameraPosition; vec3 t=texture(uFace,vU).rgb; o=vec4(fogged(t*(1.7*isOn(3,.04)+.05),length(V),normalize(V)),1.); }`, { uniforms: { uFace: { value: clockTex } }, side: THREE.DoubleSide });
  for (let i = 0; i < 4; i++) { const m = put(new THREE.PlaneGeometry(11.4, 11.4), faceM), a = (i * Math.PI) / 2; m.position.set(CLOCK[0] + Math.sin(a) * 7.42, 69.6, CLOCK[1] + Math.cos(a) * 7.42); m.rotation.y = a; }

  // ---------------------------------------------------------------- neon signs
  const signs = map.signs.concat([[-0.5, 1], [0.5, 1]].map(([o]) => ({ x: BANK[0] + o * 40, y: 26, z: BANK[1] + 23.6, w: 0.1, h: 0.1, rot: 0, cell: 0, dist: NEWYORK, thr: 0.05 })));
  const signTex = new THREE.TextureLoader().load("img/signs.webp"); signTex.colorSpace = THREE.SRGBColorSpace; signTex.anisotropy = 8;
  { const A = new Float32Array(signs.length * 4), B = A.slice(), C = A.slice(); signs.forEach((s, i) => { A.set([s.x, s.y, s.z, s.rot], i * 4); B.set([s.w, s.h, s.cell, 0], i * 4); C.set([s.dist, s.thr, R(), 0], i * 4); });
    put(inst(new THREE.PlaneGeometry(1, 1).translate(0, 0.5, 0), [["iA", A, 4], ["iB", B, 4], ["iC", C, 4]], signs.length), mat(`in vec4 iA; in vec4 iB; in vec4 iC; out vec2 vU; out vec3 vW; flat out vec4 vC; void main(){ float c=cos(iA.w),s=sin(iA.w); vec3 p=vec3(position.x*iB.x,position.y*iB.y,0.); vW=iA.xyz+vec3(p.x*c,p.y,-p.x*s); vec2 cell=vec2(mod(iB.z,4.),3.-floor(iB.z/4.)); vec2 u=uv; vU=(cell+u)/4.; vC=iC; gl_Position=projectionMatrix*viewMatrix*vec4(vW,1.); }`,
      COMMON + `in vec2 vU; in vec3 vW; flat in vec4 vC; uniform sampler2D uSigns; layout(location=0) out vec4 o; void main(){ vec2 u=vU; if(!gl_FrontFacing){ float cx=floor(u.x*4.)/4.; u.x=cx+.25-(u.x-cx); } vec3 V=vW-cameraPosition; vec3 t=texture(uSigns,u).rgb; float on=isOn(int(vC.x+.5),vC.y); float buzz=vC.z>.93?step(.2,hash(floor(uTime*9.)+vC.z*50.)):1.; o=vec4(fogged(t*(1.9*on*buzz+.035),length(V),normalize(V)),1.); }`, { side: THREE.DoubleSide, uniforms: { uSigns: { value: signTex } } })); }

  // ---------------------------------------------------------------- small lights: lamps, chains on the bridges, red beacons on batteries
  const dots = [], quad = new THREE.PlaneGeometry(1, 1);
  for (const [x, y, z, d, thr] of map.lamps) dots.push([x, y, z, 2.6, d, thr, 0]);
  for (const [x, y, z, d, thr] of chain) dots.push([x, y, z, 2.4, d, thr, 1]);
  for (const [x, y, z] of map.beacons) dots.push([x, y, z, 5.5, 0, 0, 2]); dots.push([EIFFEL[0], 327, EIFFEL[1], 6, 0, 0, 2], [RED_TOWER[0], 325, RED_TOWER[1], 6, 0, 0, 2]);
  { const A = new Float32Array(dots.length * 4), B = new Float32Array(dots.length * 3); dots.forEach((d, i) => { A.set(d.slice(0, 4), i * 4); B.set(d.slice(4), i * 3); });
    put(inst(quad, [["iA", A, 4], ["iB", B, 3]], dots.length), mat(COMMON + `in vec4 iA; in vec3 iB; uniform float uPx; out vec2 vU; out vec3 vCol; void main(){ vU=uv*2.-1.; vec4 v=viewMatrix*vec4(iA.xyz,1.); float dist=max(-v.z,1.); float s=max(iA.w,dist*uPx*2.6); float dim=min(1.,pow(iA.w*1.6/s,1.35)); int d=int(iB.x+.5); vec3 c=iB.z<.5?GLOW[d]*1.6:iB.z<1.5?vec3(1.,.86,.62)*1.5:vec3(1.,.05,.03)*2.6*(.25+.75*smoothstep(.0,.25,sin(uTime*2.1+iA.x)));
      float on=iB.z>1.5?1.:isOn(d,iB.y); vCol=c*on*max(dim,.10)*exp(-dist*.00022); v.xy+=position.xy*s*(on>.0?1.:0.); gl_Position=projectionMatrix*v; }`, `precision highp float; in vec2 vU; in vec3 vCol; layout(location=0) out vec4 o; void main(){ float r=length(vU); float a=exp(-r*r*9.)*1.4+max(0.,1.-r)*.16; if(r>1.) discard; o=vec4(vCol*a,1.); }`, ADD), 5); }

  // ---------------------------------------------------------------- cars: white when they come, red when they go. They keep their light in the dark
  const cars = []; for (const r of map.roads) { const L = Math.hypot(r.b[0] - r.a[0], r.b[1] - r.a[1]), n = Math.round(L / (r.w > 15 ? 26 : 54) * (0.6 + R() * 0.8)); for (let i = 0; i < n; i++) { const f = R() < 0.5, side = (r.w > 15 ? 2.6 + Math.floor(R() * 2) * 3.2 : 2.4) * 1, a = f ? r.a : r.b, b = f ? r.b : r.a, ux = (b[0] - a[0]) / L, uz = (b[1] - a[1]) / L; cars.push([a[0] - uz * side, a[1] + ux * side, b[0] - uz * side, b[1] + ux * side, R(), (7 + R() * 7) / L, R(), 0]); } }
  for (const x of [-880, 1120]) for (let i = 0; i < 30; i++) { const f = i % 2, s = f ? 6 : -6, z = channel(x); cars.push([x + s, z + (f ? -150 : 150), x + s, z + (f ? 150 : -150), R(), 0.04, R(), 17]); }
  { const A = new Float32Array(cars.length * 4), B = A.slice(); cars.forEach((c, i) => { A.set(c.slice(0, 4), i * 4); B.set(c.slice(4), i * 4); });
    const move = `in vec4 iA; in vec4 iB; uniform float uTraffic; float along; vec3 place(){ along=fract(iB.x+uTraffic*iB.y); vec2 p=mix(iA.xy,iA.zw,along); return vec3(p.x,iB.w,p.y); }`;
    put(inst(cube, [["iA", A, 4], ["iB", B, 4]], cars.length), mat(COMMON + move + `out vec3 vW; out vec3 vN; flat out float vS; void main(){ vec3 c=place(); vec2 f=normalize(iA.zw-iA.xy); vec3 p=vec3(position.x*1.9,position.y*1.45+.25,position.z*4.6); if(position.y>.5) p.z*=.55; mat3 R=mat3(f.y,0.,-f.x,0.,1.,0.,f.x,0.,f.y); vW=c+R*p; vN=R*normal; vS=iB.z; gl_Position=projectionMatrix*viewMatrix*vec4(vW,1.); }`,
      COMMON + `in vec3 vW; in vec3 vN; flat in float vS; layout(location=0) out vec4 o; void main(){ vec3 V=vW-cameraPosition; float D=length(V); V/=D; vec3 paint=vS<.35?vec3(.02):vS<.6?vec3(.32):vS<.75?vec3(.42,.30,.03):vec3(.10,.03,.03); vec3 r=reflect(V,vN); o=vec4(fogged(paint*(.12+.5*uAll)+skyBase(r)*.6,D,V),1.); }`));
    put(inst(quad, [["iA", A, 4], ["iB", B, 4]], cars.length), mat(COMMON + move + `uniform float uPx; out vec2 vU; out vec3 vCol; void main(){ vec3 c=place(); vec2 f=normalize(iA.zw-iA.xy); vec3 to=normalize(cameraPosition-c); float face=dot(vec2(to.x,to.z),f); c+=vec3(f.x,0.,f.y)*sign(face)*2.4+vec3(0.,.8,0.); vU=uv*2.-1.; vec4 v=viewMatrix*vec4(c,1.); float dist=max(-v.z,1.); float base=face>0.?3.8:2.7; float s=max(base,dist*uPx*2.4); float dim=min(1.,pow(base*1.5/s,1.25)); float ends=smoothstep(0.,.06,along)*smoothstep(1.,.94,along); vCol=(face>0.?vec3(1.,.93,.80)*2.4*smoothstep(-.1,.7,face)+.12:vec3(1.,.05,.03)*1.7)*max(dim,.12)*ends*exp(-dist*.00025); v.xy+=position.xy*s*vec2(1.35,.8); v.z+=1.; gl_Position=projectionMatrix*v; }`,
      `precision highp float; in vec2 vU; in vec3 vCol; layout(location=0) out vec4 o; void main(){ vec2 a=vec2(abs(vU.x)-.34,vU.y); float r=dot(a,a)*vec2(1.,1.).x; float g=exp(-r*26.)*1.3+exp(-dot(vU,vU)*5.)*.22; if(length(vU)>1.) discard; o=vec4(vCol*g,1.); }`, ADD), 5); }

  // ---------------------------------------------------------------- trains with lit windows
  const TR = 5, CAR = 7, trainN = TR * CAR, tA = new Float32Array(trainN * 4), trainG = inst(cube, [["iA", tA, 4]], trainN);
  put(trainG, mat(COMMON + `in vec4 iA; out vec3 vW; out vec3 vN; out vec3 vP; void main(){ float c=cos(iA.w),s=sin(iA.w); mat3 R=mat3(c,0.,-s,0.,1.,0.,s,0.,c); vP=position; vW=iA.xyz+R*(position*vec3(20.5,3.9,3.1)); vN=R*normal; gl_Position=projectionMatrix*viewMatrix*vec4(vW,1.); }`,
    COMMON + `in vec3 vW; in vec3 vN; in vec3 vP; uniform float uTrainLit; layout(location=0) out vec4 o; void main(){ vec3 V=vW-cameraPosition; float D=length(V); V/=D; float side=step(abs(vN.y),.5); float u=vP.x*20.5; float w=step(.44,vP.y)*step(vP.y,.80)*step(.16,abs(fract(u/2.5)-.5)*2.-.0)*step(abs(u),9.4)*side; vec3 body=mix(vec3(.30,.31,.33),vec3(.42,.03,.05),step(vP.y,.2)); vec3 c=body*(vec3(.10,.13,.19)+.25*uAll)+skyBase(reflect(V,vN))*.3; c=mix(c,vec3(1.,.90,.70)*(1.55*uTrainLit+.02),w); o=vec4(fogged(c,D,V),1.); }`, { uniforms: { uTrainLit: (U.uTrainLit = { value: 1 }) } }));

  // ---------------------------------------------------------------- steam over the cooling towers
  { const n = 46, A = new Float32Array(n * 4); for (let i = 0; i < n; i++) A.set([PLANT[0] + (i % 2 ? 42 : -44), 94, PLANT[1] + (i % 2 ? -62 : -52), i / n + R() * 0.01], i * 4);
    put(inst(quad, [["iA", A, 4]], n), mat(COMMON + `in vec4 iA; uniform float uSteam; out vec2 vU; out float vA; out float vS; void main(){ float t=fract(iA.w*7.+uSteam*.045); vU=uv*2.-1.; vS=iA.w*40.; vec3 p=iA.xyz+vec3(t*t*150.,t*190.,-t*46.); float s=34.+t*120.; vA=smoothstep(0.,.08,t)*pow(1.-t,1.6); vec4 v=viewMatrix*vec4(p,1.); v.xy+=position.xy*s; gl_Position=projectionMatrix*v; }`,
      COMMON + `in vec2 vU; in float vA; in float vS; layout(location=0) out vec4 o; void main(){ float r=length(vU); float n=vnoise(vU*2.2+vS)*.6+vnoise(vU*5.+vS*2.)*.4; float a=smoothstep(1.,.15,r+n*.55-.12)*vA*.34; o=vec4((vec3(.075,.095,.13)+vec3(.55,.34,.24)*uP[0]*(.55-vU.y*.35))*1.1,a); }`, { transparent: true, depthWrite: false }), 6); }

  // ---------------------------------------------------------------- the fountain in Dubai
  { const n = small ? 1600 : 3600, A = new Float32Array(n * 4); for (let i = 0; i < n; i++) { const ring = i % 3, a = Math.floor(R() * [40, 26, 14][ring]) / [40, 26, 14][ring] * 6.2832, r = [68, 44, 20][ring]; A.set([LAKE[0] + Math.cos(a) * r, LAKE[1] + Math.sin(a) * r, a + ring * 2, R()], i * 4); }
    put(new THREE.CircleGeometry(87, 72).rotateX(-Math.PI / 2).translate(LAKE[0], 0.5, LAKE[1]), mat(PASS, COMMON + `in vec3 vW; uniform float uFountain; layout(location=0) out vec4 o; void main(){ vec3 V=normalize(vW-cameraPosition); float n=vnoise(vW.xz*.6+uTime)*.5+vnoise(vW.xz*1.7-uTime*1.3)*.5; vec3 r=reflect(V,normalize(vec3((n-.5)*.4,1.,(n-.4)*.4))); o=vec4(fogged(vec3(.004,.03,.045)+skyBase(r)+vec3(.10,.42,.55)*isOn(1,.05)*(.16+.35*pow(n,3.)*uFountain),length(vW-cameraPosition),V),1.); }`));
    put(inst(quad, [["iA", A, 4]], n), mat(COMMON + `in vec4 iA; uniform float uFountain; uniform float uPx; out vec2 vU; out vec3 vCol; void main(){ float t=fract(iA.w*13.+uTime*.42); float wave=.45+.55*sin(uTime*.8+iA.z*2.)*sin(uTime*.31+iA.z); float h=(22.+70.*wave*wave)*uFountain; float y=h*4.*t*(1.-t); vec3 p=vec3(iA.x+(iA.w-.5)*7.*t+sin(iA.z)*t*5.,.6+y,iA.y+(fract(iA.w*91.)-.5)*7.*t); vU=uv*2.-1.; vec4 v=viewMatrix*vec4(p,1.); float D=max(-v.z,1.); float s=max(1.5+t*2.2,D*uPx*1.6); v.xy+=position.xy*s*vec2(.7,1.4); vCol=mix(vec3(.75,.93,1.),vec3(1.,.84,.6),.5+.5*sin(iA.z+uTime*.3))*.20*isOn(1,.05)*step(.02,uFountain)*exp(-D*.0003); gl_Position=projectionMatrix*v; }`, `precision highp float; in vec2 vU; in vec3 vCol; layout(location=0) out vec4 o; void main(){ float r=dot(vU,vU); if(r>1.) discard; o=vec4(vCol*exp(-r*4.),1.); }`, ADD), 5); }

  // ---------------------------------------------------------------- the line from each service to its AI: a thin beam into the sky
  { const names = ["power", "water", "hospital", "trains", "bank"], A = new Float32Array(10 * 4), B = new Float32Array(10 * 2); names.forEach((n, i) => { const h = HUBS[n]; A.set([h[0], h[3], h[2], i], i * 8); A.set([h[0] + 15, h[3], h[2], i], i * 8 + 4); B.set([0, 0, 1, 0], i * 4); });
    put(inst(new THREE.PlaneGeometry(1, 1, 1, 1).translate(0, 0.5, 0), [["iA", A, 4], ["iB", B, 2]], 10), mat(COMMON + `in vec4 iA; in vec2 iB; uniform float uPx; out vec2 vU; flat out int vI; flat out float vK; out float vY; out float vFar; void main(){ vec3 p=iA.xyz; float D=length(cameraPosition-p); vec3 r=normalize(cross(vec3(0.,1.,0.),cameraPosition-p)); float w=max(7.,D*uPx*9.); vY=position.y*1500.; vU=vec2(uv.x*2.-1.,uv.y); p+=r*position.x*w+vec3(0.,vY,0.); vI=int(iA.w+.5); vK=iB.x; vFar=D; gl_Position=projectionMatrix*viewMatrix*vec4(p,1.); }`,
      COMMON + `in vec2 vU; flat in int vI; flat in float vK; in float vY; in float vFar; uniform vec4 uLink[5]; uniform float uLinks; layout(location=0) out vec4 o;
      void main(){ vec4 L=uLink[vI]; float core=exp(-vU.x*vU.x*60.), halo=exp(-vU.x*vU.x*7.)*.20; vec3 c; float a;
        if(vK<.5){ float bad=L.x; vec3 calm=vec3(.62,.80,1.), red=vec3(1.,.10,.05); float gl=bad>.5?step(.32,vnoise(vec2(vY*.05-uTime*22.,uTime*9.)))*(.6+.6*hash(floor(uTime*24.))):1.; c=mix(calm,red,bad); a=(bad>.5?1.7:.42)*gl; }
        else { c=vec3(.16,1.,.62); a=1.5*L.y; }
        float age=uTime-L.z, up=age*1500., q=exp(-pow((vY-up)/60.,2.))+exp(-pow((vY-(1500.-(age-1.)*1500.))/60.,2.))*step(1.,age); if((vK<.5)==(L.y<.5)) a+=q*2.6*step(0.,age);
        a*=pow(1.-vU.y,1.7)*smoothstep(0.,12.,vY); o=vec4(c*(core*1.2+halo)*a*uLinks*exp(-vFar*.00018),1.); }`, { ...ADD, side: THREE.DoubleSide }), 7); }

  // ---------------------------------------------------------------- blue light when a transformer dies
  put(quad.clone(), mat(COMMON + `out vec2 vU; void main(){ vU=uv*2.-1.; vec4 v=viewMatrix*vec4(uFlashAt+vec3(0.,14.,0.),1.); v.xy+=position.xy*mix(60.,300.,uFlash)*step(.01,uFlash); gl_Position=projectionMatrix*v; }`, COMMON + `in vec2 vU; layout(location=0) out vec4 o; void main(){ float r=length(vU); if(r>1.) discard; float ray=pow(abs(sin(atan(vU.y,vU.x)*5.+uTime*3.)),18.)*.5; o=vec4(vec3(.5,.8,1.)*uFlash*(exp(-r*r*14.)*7.+exp(-r*4.)*(.8+ray)*(1.-r)*2.),1.); }`, ADD), 8);

  // ---------------------------------------------------------------- a helicopter with a search light
  const heli = new THREE.Group(); { const H = new Solid(), k2 = { color: "#22262b" }; H.box(0, 0, 0, 8, 2.8, 2.6, k2); H.box(-7, 1.4, 0, 8, 0.8, 0.7, k2); H.box(-11, 1.2, 0, 1, 3, 0.3, k2); H.box(0, 3.1, 0, 15, 0.15, 0.6, k2); H.box(0, 3.1, 0, 0.6, 0.15, 15, k2); heli.add(new THREE.Mesh(H.geometry(), steel));
    const cone = new THREE.CylinderGeometry(0.6, 13, 110, 28, 1, true).translate(0, -55, 0); const cm = mat(`out vec2 vU; out vec3 vN; out vec3 vV; void main(){ vU=uv; vec4 w=modelMatrix*vec4(position,1.); vN=normalize(mat3(modelMatrix)*normal); vV=normalize(cameraPosition-w.xyz); gl_Position=projectionMatrix*viewMatrix*w; }`, `precision highp float; in vec2 vU; in vec3 vN; in vec3 vV; layout(location=0) out vec4 o; void main(){ float e=pow(abs(dot(normalize(vN),normalize(vV))),2.); o=vec4(vec3(.75,.88,1.)*e*vU.y*vU.y*.16,1.); }`, { ...ADD, side: THREE.DoubleSide }); const m = new THREE.Mesh(cone, cm); m.renderOrder = 6; m.name = "cone"; heli.add(m); }
  heli.traverse((o) => { o.frustumCulled = false; }); scene.add(heli);

  /** Move everything that moves. `s` is one picture of the simulation, t a running time in seconds. */
  function pose(s, t) {
    U.uTime.value = t; U.uP.value = s.power; U.uAll.value = s.power.reduce((a, b) => a + b) / 5; U.uTraffic.value = s.traffic; U.uSteam.value = s.steam;
    U.uFlash.value = s.flash; if (s.flashAt) U.uFlashAt.value.set(...s.flashAt); U.uTrainLit.value = s.trainLit; U.uFountain.value = s.fountain; wheel.rotation.z = -s.wheel;
    wheel.children.length; s.links.forEach((l, i) => U.uLink.value[i].set(l.bad, l.spare, l.pulse, 0));
    for (let i = 0; i < TR; i++) for (let j = 0; j < CAR; j++) { const p = (((s.train / 4000 + i / TR + (j * 21.2) / 4020) % 1) + 1) % 1, a = rail(p), b = rail(p + 0.0006), n = i * CAR + j; tA.set([a[0], 14.6, a[2], -Math.atan2(b[2] - a[2], b[0] - a[0])], n * 4); }
    trainG.attributes.iA.needsUpdate = true;
    const h = t * 0.09, hx = HOSPITAL[0] + 24 + Math.cos(h) * 300, hz = HOSPITAL[1] + 34 + Math.sin(h) * 230; heli.position.set(hx, 128 + Math.sin(t * 0.4) * 5, hz); heli.rotation.y = -h - Math.PI / 2 + Math.PI; heli.children[0].rotation.y = 0; heli.children[1].rotation.set(Math.sin(t * 0.7) * 0.25, 0, 0.25 + Math.cos(t * 0.5) * 0.2);
  }
  return { scene, U, sky, water, pose, setClock, materials: [facade, steel], WATER_Y, map };
}
