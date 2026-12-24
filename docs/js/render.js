// The camera work: mirror the city in the water, draw it, then add the glow a real lens would add.
import * as THREE from "./vendor/three.js";

const FULL = `out vec2 vU; void main(){ vU=position.xy*.5+.5; gl_Position=vec4(position.xy,0.,1.); }`;

export class Lens {
  constructor(renderer, city) {
    this.r = renderer; this.city = city; this.cam2 = new THREE.PerspectiveCamera(); this.cam2.matrixAutoUpdate = false; this.cam2.matrixWorldAutoUpdate = false;
    this.quad = new THREE.Mesh(new THREE.BufferGeometry().setAttribute("position", new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3))); this.quad.frustumCulled = false; this.flat = new THREE.Camera();
    const m = (f, u) => new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: FULL, fragmentShader: `precision highp float; in vec2 vU; layout(location=0) out vec4 o;` + f, uniforms: u, depthTest: false, depthWrite: false });
    this.down = m(`uniform sampler2D a; uniform vec2 p; uniform float first; vec3 s(vec2 d){ vec3 c=texture(a,vU+d*p).rgb; if(first>.5){ c=min(c,vec3(9.)); float l=max(c.r,max(c.g,c.b)); c*=smoothstep(.55,1.5,l); c/=1.+l*.12; } return c; }
      void main(){ o=vec4(s(vec2(0.))*.25+(s(vec2(-1.,-1.))+s(vec2(1.,-1.))+s(vec2(-1.,1.))+s(vec2(1.,1.)))*.125+(s(vec2(-2.,0.))+s(vec2(2.,0.))+s(vec2(0.,-2.))+s(vec2(0.,2.)))*.0625,1.); }`, { a: { value: null }, p: { value: new THREE.Vector2() }, first: { value: 0 } });
    this.up = m(`uniform sampler2D a; uniform sampler2D b; uniform vec2 p; void main(){ vec3 c=vec3(0.); for(int x=-1;x<=1;x++) for(int y=-1;y<=1;y++) c+=texture(a,vU+vec2(x,y)*p).rgb*(x==0?2.:1.)*(y==0?2.:1.); o=vec4(texture(b,vU).rgb+c/16.*.92,1.); }`, { a: { value: null }, b: { value: null }, p: { value: new THREE.Vector2() } });
    this.end = m(`uniform sampler2D a; uniform sampler2D b; uniform float t; uniform float split; uniform vec2 res; uniform float expo; uniform float fade; uniform float hurt;
      vec3 aces(vec3 x){ return clamp((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14),0.,1.); }
      void main(){ vec2 q=vU; vec2 v=q-.5; if(split>.5&&split<1.5) v.x=(fract(q.x*2.)-.5)*.8; if(split>1.5) v.y=(fract(q.y*2.)-.5)*.8; float vig=1.-dot(v,v)*.95;
        vec3 c=texture(a,q).rgb; c+=texture(b,q).rgb*.17; c*=expo*vig; c=aces(c); c=pow(c,vec3(1./2.2));
        float lum=dot(c,vec3(.3,.6,.1)); c=mix(vec3(lum),c,1.12); c=mix(c,c*vec3(.96,1.,1.05),1.-lum);
        float n=fract(sin(dot(gl_FragCoord.xy+fract(t)*91.,vec2(12.9898,78.233)))*43758.5453)-.5; c+=n*.022*(1.-lum*.6); o=vec4(c*fade,1.); }`, { a: { value: null }, b: { value: null }, t: { value: 0 }, split: { value: 0 }, res: { value: new THREE.Vector2() }, expo: { value: 1.25 }, fade: { value: 1 }, hurt: { value: 0 } });
  }
  size(w, h, scale, { samples = 4, mirror = 0.5 } = {}) {
    w = Math.max(2, Math.round(w * scale)); h = Math.max(2, Math.round(h * scale));
    if (this.w === w && this.h === h) return;
    this.w = w; this.h = h; this.main?.dispose(); this.mir?.dispose(); this.chain?.forEach((t) => t.dispose()); this.back?.forEach((t) => t.dispose());
    const o = { type: THREE.HalfFloatType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false };
    this.main = new THREE.WebGLRenderTarget(w, h, { ...o, depthBuffer: true, samples });
    this.mir = new THREE.WebGLRenderTarget(Math.round(w * mirror), Math.round(h * mirror), { ...o, depthBuffer: true });
    this.chain = []; this.back = []; for (let i = 0, a = w >> 1, b = h >> 1; i < 7 && Math.min(a, b) > 6; i++, a >>= 1, b >>= 1) { this.chain.push(new THREE.WebGLRenderTarget(a, b, o)); this.back.push(new THREE.WebGLRenderTarget(a, b, o)); }
  }
  pass(mat, target) { this.quad.material = mat; this.r.setRenderTarget(target); this.r.render(this.quad, this.flat); }
  /** views: [{rect: [x, y, w, h] in parts of the screen, camera, state}] */
  draw(views, t, look = {}) {
    const { r, city } = this, U = city.U; r.autoClear = false; r.setScissorTest(true);
    for (const v of views) {
      const [x, y, w, h] = v.rect, cam = v.camera; cam.aspect = (w * this.w) / (h * this.h); cam.updateProjectionMatrix(); cam.updateMatrixWorld();
      city.pose(v.state, t); U.uPx.value = (2 * Math.tan((cam.fov * Math.PI) / 360)) / (h * this.h) ;
      const inWater = cam.position.y < 900 && look.mirror !== false; U.uMirrorOn.value = inWater ? 1 : 0;
      if (inWater) { // the same camera, but the world is upside down below the water line
        const c2 = this.cam2, Y = city.WATER_Y; c2.projectionMatrix.copy(cam.projectionMatrix); c2.projectionMatrixInverse.copy(cam.projectionMatrixInverse);
        const flip = new THREE.Matrix4().set(1, 0, 0, 0, 0, -1, 0, 2 * Y, 0, 0, 1, 0, 0, 0, 0, 1); c2.matrixWorld.copy(flip).multiply(cam.matrixWorld); c2.matrixWorldInverse.copy(c2.matrixWorld).invert();
        const m = this.mir, S = U.uSimple.value, L = U.uLinks.value; const wet = city.rain.visible; city.rain.visible = false; city.water.visible = false; for (const o of city.street) o.visible = false; city.materials[0].side = THREE.BackSide; U.uSimple.value = 1; m.viewport.set(x * m.width, y * m.height, w * m.width, h * m.height); m.scissor.copy(m.viewport); m.scissorTest = true;
        r.setRenderTarget(m); r.clear(); r.render(city.scene, c2); city.water.visible = true; city.rain.visible = wet; for (const o of city.street) o.visible = true; city.materials[0].side = THREE.FrontSide; U.uSimple.value = S; U.uLinks.value = L;
      }
      U.uMirror.value = this.mir.texture; U.uFull.value.set(this.w, this.h); U.uView.value.set(x + 0.002, y + 0.002, x + w - 0.002, y + h - 0.002);
      const m = this.main; m.viewport.set(x * this.w, y * this.h, w * this.w, h * this.h); m.scissor.copy(m.viewport); m.scissorTest = true; r.setRenderTarget(m); r.clear(); r.render(city.scene, cam);
    }
    r.setScissorTest(false);
    let src = this.main; this.down.uniforms.first.value = 1;
    for (const c of this.chain) { this.down.uniforms.a.value = src.texture; this.down.uniforms.p.value.set(1 / src.width, 1 / src.height); this.pass(this.down, c); this.down.uniforms.first.value = 0; src = c; }
    for (let i = this.chain.length - 2; i >= 0; i--) { const u = this.up.uniforms; u.a.value = src.texture; u.b.value = this.chain[i].texture; u.p.value.set(1 / src.width, 1 / src.height); this.pass(this.up, this.back[i]); src = this.back[i]; }
    const e = this.end.uniforms; e.a.value = this.main.texture; e.b.value = src.texture; e.t.value = t; e.split.value = look.split ?? 0; e.expo.value = look.expo ?? 1.25; e.fade.value = look.fade ?? 1;
    this.pass(this.end, null);
  }
}
