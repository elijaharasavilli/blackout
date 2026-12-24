// What you only see from close by: roads with lines, lamp posts, trees, palms, people and cars with windows.
import * as THREE from "./vendor/three.js";
import { COMMON, ROAD_F, ROAD_V } from "./glsl.js";

/** Put simple shapes together into one geometry. `part` (0, 1, 2 …) tells the shader which one it draws. */
function join(list) {
  const pos = [], nor = [], part = [], index = [];
  for (const [g, m, k] of list) { const q = g.clone().applyMatrix4(m), base = pos.length / 3, p = q.attributes.position, n = q.attributes.normal; for (let i = 0; i < p.count; i++) { pos.push(p.getX(i), p.getY(i), p.getZ(i)); nor.push(n.getX(i), n.getY(i), n.getZ(i)); part.push(k); } if (q.index) for (let i = 0; i < q.index.count; i++) index.push(base + q.index.getX(i)); else for (let i = 0; i < p.count; i++) index.push(base + i); }
  const out = new THREE.BufferGeometry(); out.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); out.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3)); out.setAttribute("part", new THREE.Float32BufferAttribute(part, 1)); out.setIndex(index); return out;
}
const M = (x, y, z, sx = 1, sy = 1, sz = 1) => new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion(), new THREE.Vector3(sx, sy, sz));
const cube = new THREE.BoxGeometry(1, 1, 1);
const wedge = (y0, y1, z0, z1, t0, t1, w0, w1) => { // a box whose top is smaller, for the cabin of a car
  const g = cube.clone(), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const up = p.getY(i) > 0, front = p.getZ(i) > 0; p.setXYZ(i, p.getX(i) * (up ? w1 : w0), up ? y1 : y0, up ? (front ? t1 : t0) : front ? z1 : z0); } g.computeVertexNormals(); return g;
};
export const CAR = join([[wedge(0, 0.56, -0.5, 0.5, -0.485, 0.47, 1, 0.96), M(0, 0, 0), 0], [wedge(0.56, 1, -0.4, 0.27, -0.27, 0.07, 0.9, 0.74), M(0, 0, 0), 1]]);

export function buildStreet({ map, mat, put, inst, ground, half, small, R }) {
  const close = [], keep = (o) => { close.push(o); return o; }, quad = new THREE.PlaneGeometry(1, 1);
  const pack = (rows, n) => { const a = new Float32Array(rows.length * n); rows.forEach((r, i) => a.set(r, i * n)); return a; };

  // roads: one flat strip each, the wide ones on top
  const roads = [...map.roads].sort((a, b) => a.w - b.w), flat = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
  keep(put(inst(flat, [["iA", pack(roads.map((r) => [...r.a, ...r.b]), 4), 4], ["iB", pack(roads.map((r, i) => [r.w, r.d, R(), i / roads.length]), 4), 4]], roads.length), mat(ROAD_V, ROAD_F, { transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { uMap: { value: ground }, uHalf: { value: half } } }), 1.5));

  // lamp posts, turned to the middle of their road
  const posts = []; for (const r of map.roads) { const L = Math.hypot(r.b[0] - r.a[0], r.b[1] - r.a[1]), ux = (r.b[0] - r.a[0]) / L, uz = (r.b[1] - r.a[1]) / L; for (let i = 0; i < Math.floor(L / 30); i++) { const s = i % 2 ? 1 : -1, t = 15 + i * 30, o = r.w / 2 - 0.7; posts.push([r.a[0] + ux * t - uz * s * o, r.a[1] + uz * t + ux * s * o, Math.atan2(uz * s, -ux * s), r.d]); } }
  const pole = join([[new THREE.CylinderGeometry(0.05, 0.1, 7.6, 6), M(0, 3.8, 0), 0], [cube, M(0.42, 7.62, 0, 0.95, 0.07, 0.07), 0], [cube, M(0.75, 7.56, 0, 0.62, 0.1, 0.24), 1], [new THREE.CylinderGeometry(0.15, 0.18, 0.7, 6), M(0, 0.35, 0), 0]]);
  const SMALL = `const float FAR=__; vec3 stand(vec3 p, vec2 at, float turn){ float c=cos(turn),s=sin(turn); vec3 q=vec3(p.x*c+p.z*s,p.y,-p.x*s+p.z*c)+vec3(at.x,0.,at.y); return distance(cameraPosition.xz,at)>FAR?vec3(0.,-900.,0.):q; }`;
  keep(put(inst(pole, [["iA", pack(posts, 4), 4]], posts.length), mat(COMMON + SMALL.replace("__", "420.") + `in vec4 iA; in float part; out vec3 vW; out vec3 vN; flat out float vP; flat out int vD; void main(){ vW=stand(position,iA.xy,iA.z); vN=stand(normal,vec2(0.),iA.z); float c=cos(iA.z),s=sin(iA.z); vN=vec3(normal.x*c+normal.z*s,normal.y,-normal.x*s+normal.z*c); vP=part; vD=int(iA.w+.5); gl_Position=projectionMatrix*viewMatrix*vec4(vW,1.); }`,
    COMMON + `in vec3 vW; in vec3 vN; flat in float vP; flat in int vD; uniform sampler2D uMap; uniform float uHalf; layout(location=0) out vec4 o; void main(){ vec3 V=vW-cameraPosition; float D=length(V); V/=D; float on=isOn(vD,texture(uMap,vW.xz/(uHalf*2.)+.5).b); vec3 c=vec3(.02,.022,.024)*(.4+GLOW[vD]*on*2.5*exp(-(7.6-vW.y)*.3))+skyBase(reflect(V,vN))*.25+flashLight(vW,vN)*.03; if(vP>.5&&vN.y<-.5) c=GLOW[vD]*(5.*on+.02); o=vec4(fogged(c,D,V),1.); }`, { uniforms: { uMap: { value: ground }, uHalf: { value: half } } })));

  // trees: a trunk and a few clouds of leaves. The holes between the leaves are cut in the shader
  const ball = new THREE.IcosahedronGeometry(1, small ? 1 : 2), tree = join([[new THREE.CylinderGeometry(0.025, 0.04, 0.5, 6), M(0, 0.25, 0), 0], [ball, M(0, 0.68, 0, 0.27, 0.3, 0.27), 1], [ball, M(0.13, 0.55, 0.08, 0.2, 0.2, 0.2), 1], [ball, M(-0.12, 0.57, -0.1, 0.2, 0.21, 0.2), 1]]);
  const palm = join([[new THREE.CylinderGeometry(0.018, 0.028, 0.84, 6), M(0, 0.42, 0), 0], ...Array.from({ length: 9 }, (_, i) => { const g = new THREE.PlaneGeometry(0.10, 0.46, 1, 6), p = g.attributes.position; for (let k = 0; k < p.count; k++) { const t = p.getY(k) / 0.46 + 0.5; p.setXYZ(k, p.getX(k) * Math.sin(Math.min(1, t * 1.15 + 0.08) * 3), 0.84 + 0.13 * t - 0.30 * t * t, t * 0.42); } g.computeVertexNormals(); return [g, new THREE.Matrix4().makeRotationY((i / 9) * 6.2832), 2]; })]);
  const treeV = COMMON + SMALL.replace("__", small ? "420." : "800.") + `in vec4 iA; in vec4 iB; in float part; out vec3 vW; out vec3 vN; out vec3 vL; flat out float vP; flat out vec4 vI; void main(){ vec3 p=position; float sway=sin(uTime*(1.1+uStorm*2.6)+iA.x)*(.004+.022*uStorm)*p.y; p.x+=sway; if(part>.5&&part<1.5) p*=1.+(vnoise(p.xz*9.+iA.x)-.5)*.16; vL=p; p*=iA.z; vW=stand(p,iA.xy,iA.x); float c=cos(iA.x),s=sin(iA.x); vN=vec3(normal.x*c+normal.z*s,normal.y,-normal.x*s+normal.z*c); vP=part; vI=iB; gl_Position=projectionMatrix*viewMatrix*vec4(vW,1.); }`;
  const treeF = COMMON + `in vec3 vW; in vec3 vN; in vec3 vL; flat in float vP; flat in vec4 vI; layout(location=0) out vec4 o; void main(){ vec3 V=vW-cameraPosition; float D=length(V); V/=D; int d=int(vI.x+.5); float on=isOn(d,vI.y); vec3 N=normalize(vN); vec3 base=vec3(.055,.040,.028);
    if(vP>.5&&vP<1.5){ vec2 q=vL.xy*62.+vL.z*43.; float leaf=vnoise(q)*.6+vnoise(q*2.3+9.)*.4; float rim=1.-abs(dot(N,V)); if(leaf<.36+rim*.30&&D<420.) discard; base=mix(vec3(.010,.019,.007),vec3(.030,.040,.012),leaf); if(d==0) base=mix(vec3(.085,.034,.045),vec3(.17,.085,.10),leaf); N=normalize(N+vec3(leaf-.5)*1.1); }
    else if(vP>1.5){ float comb=fract(vL.z*70.+abs(vL.x)*40.); if(comb<.30&&D<160.) discard; base=vec3(.045,.070,.026); if(!gl_FrontFacing) N=-N; }
    vec3 L=vec3(.055,.075,.115)*(.6+.4*N.y)+vec3(.30,.38,.52)*max(dot(N,uMoon),0.)*.42*(1.-uStorm*.85)+GLOW[d]*on*(exp(-max(vW.y,0.)/7.)*(1.9-.7*N.y)+.10)+flashLight(vW,N); o=vec4(fogged(base*L*1.7,D,V),1.); }`;
  const wood = mat(treeV, treeF, { side: THREE.DoubleSide }), stand = map.trees.filter((t, i) => !small || i % 2 === 0);
  for (const [g, kind] of [[tree, 0], [palm, 1]]) { const l = stand.filter((t) => t[5] === kind); keep(put(inst(g, [["iA", pack(l.map((t) => [t[0], t[1], t[2], 0]), 4), 4], ["iB", pack(l.map((t) => [t[3], t[4], 0, 0]), 4), 4]], l.length), wood)); }

  // people: flat figures that walk along the pavement. In the storm they open umbrellas
  const folk = map.walks.filter((_, i) => !small || i % 3 === 0);
  keep(put(inst(quad.clone().translate(0, 0.5, 0), [["iA", pack(folk.map((w) => w.slice(0, 4)), 4), 4], ["iB", pack(folk.map((w) => w.slice(4)), 3), 3]], folk.length), mat(COMMON + `in vec4 iA; in vec3 iB; out vec2 vU; out vec3 vW; flat out vec3 vI; void main(){ float t=fract(iB.x+uTime*iB.y); vec2 at=mix(iA.xy,iA.zw,t); vec3 c=vec3(at.x,.12,at.y); vec3 to=cameraPosition-c; float D=length(to.xz); vec3 side=normalize(vec3(to.z,0.,-to.x)); float dir=sign(dot(side.xz,iA.zw-iA.xy)); vU=vec2(position.x*dir,position.y); vW=c+side*position.x*1.7+vec3(0.,position.y*2.5*(.93+iB.z*.12),0.); vI=vec3(iB.z,length(iA.zw-iA.xy)*(iB.x+uTime*iB.y),D); gl_Position=D>340.||D<3.?vec4(0.,0.,-9.,1.):projectionMatrix*viewMatrix*vec4(vW,1.); }`,
    COMMON + `in vec2 vU; in vec3 vW; flat in vec3 vI; uniform sampler2D uMap; uniform float uHalf; layout(location=0) out vec4 o;
    float limb(vec2 p,vec2 a,vec2 b,float r){ vec2 q=p-a,l=b-a; return length(q-l*clamp(dot(q,l)/dot(l,l),0.,1.))-r; }
    void main(){ vec2 p=vec2(vU.x*1.7,vU.y*2.5); float s=vI.x, st=sin(vI.y*4.2), g=min(limb(p,vec2(0.,.86),vec2(st*.26,.05),.075),limb(p,vec2(0.,.86),vec2(-st*.26,.05),.075)); float coat=step(.45,s); float body=limb(p,vec2(0.,.95-.15*coat),vec2(.02,1.38),.165); float head=length(p-vec2(.03,1.66))-.115; float arm=min(limb(p,vec2(0.,1.38),vec2(-st*.22,.92),.05),limb(p,vec2(0.,1.38),vec2(st*.22,.92),.05));
      float um=9.; if(uStorm>.35&&s>.22){ vec2 q=p-vec2(.05,1.86); um=max(length(q)-.60,-q.y); um=min(um,limb(p,vec2(.12,1.2),vec2(.05,2.4),.012)); }
      float all=min(min(min(g,body),min(head,arm)),um); if(all>0.) discard; int d=vW.z<(vW.x<0.?30.+60.*sin((vW.x+600.)/260.):-20.-70.*sin((vW.x-600.)/300.))?(vW.x<-500.-(vW.z+430.)*.12?2:vW.x>500.+(vW.z+430.)*.12?0:4):(vW.x<130.?3:1); float on=isOn(d,texture(uMap,vW.xz/(uHalf*2.)+.5).b);
      vec3 cloth=.045+.13*(.5+.5*cos(6.283*(hash(s*91.)+vec3(0.,.3,.6)))); cloth=mix(vec3(dot(cloth,vec3(.33))),cloth,.35)*(.25+.9*hash(s*37.)); vec3 c=head<0.?mix(vec3(.24,.15,.10),vec3(.05,.03,.02),hash(s*13.)):g<0.&&body>0.?vec3(.028,.030,.040):cloth; if(um<=all) c=.03+.16*(.5+.5*cos(6.283*(hash(s*57.)+vec3(.0,.33,.67)))); float round_=.65+.35*smoothstep(.0,-.09,all); vec3 V=vW-cameraPosition; float D=length(V);
      o=vec4(fogged(c*round_*(vec3(.09,.12,.17)+GLOW[d]*on*1.25+flashLight(vW,vec3(0.,1.,0.)))*1.5,D,V/D),1.); }`, { side: THREE.DoubleSide, uniforms: { uMap: { value: ground }, uHalf: { value: half } } })));
  return close;
}
