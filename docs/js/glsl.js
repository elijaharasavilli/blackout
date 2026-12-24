// Pieces of shader code that all materials of the city share.
export const COMMON = /* glsl */ `
precision highp float;
uniform float uTime;
uniform float uP[5];       // power of each district, 0 to 1
uniform float uAll;        // power of the whole city
uniform vec3 uMoon;
uniform float uFlash;      // a transformer explodes: light for a moment
uniform vec3 uFlashAt;
uniform float uStorm;      // rain, low clouds, no stars
uniform float uBolt;       // light of a lightning strike
uniform vec2 uBoltAt;      // its direction and its shape
const vec3 GLOW[5] = vec3[5](vec3(1.0,.66,.62), vec3(1.0,.80,.55), vec3(1.0,.70,.36), vec3(1.0,.62,.30), vec3(1.0,.74,.46));
float hash(float n){ return fract(sin(n)*43758.5453); }
float hash2(vec2 p){ p=fract(p*vec2(.1031,.1030)); p+=dot(p,p.yx+33.33); return fract((p.x+p.y)*p.x); }
float vnoise(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(hash2(i),hash2(i+vec2(1,0)),f.x),mix(hash2(i+vec2(0,1)),hash2(i+vec2(1,1)),f.x),f.y); }
float sq(float x){ return x*x; }
float power(int d){ return uP[d]; }
/** Is the block with this threshold still lit? It fights for a moment before it goes. */
float isOn(int d, float thr){
  float p=uP[d]*1.05, k=smoothstep(thr-.012,thr+.012,p);
  float fight=1.-smoothstep(.0,.07,abs(p-thr));
  float n=step(.45,hash(floor(uTime*17.)+floor(thr*977.)));
  return k*mix(1.,.35+.65*n,fight*step(p,.995));
}
vec3 skyBase(vec3 d){
  float h=max(d.y,0.);
  vec3 night=mix(vec3(.018,.030,.058),vec3(.0035,.0065,.016),pow(h,.42));
  vec3 haze=mix(vec3(.016,.026,.046),vec3(.026,.032,.056),uAll);
  night+=haze*exp(-h*5.)+vec3(.066,.040,.022)*uAll*exp(-h*20.);
  night=mix(night,vec3(.0075,.0105,.016)+haze*.85*exp(-h*2.2),uStorm*.8)+vec3(.13,.16,.25)*uBolt*(.3+.7*exp(-h*2.4));
  return night;
}
vec3 fogged(vec3 c, float dist, vec3 dir){
  float f=1.-exp(-pow(dist*.00021*(1.+uStorm*.9),1.5))*(1.-smoothstep(4200.,6900.,dist)); float hz=1.-smoothstep(2500.,6000.,dist);
  vec3 fogc=skyBase(vec3(dir.x,max(dir.y,.0)*.6+.045*hz,dir.z));
  return mix(c,fogc,f);
}
vec3 flashLight(vec3 p, vec3 n){
  vec3 l=uFlashAt-p; float d=length(l);
  return vec3(.45,.75,1.)*uFlash*900./(d*d*.02+60.)*(.35+.65*max(dot(n,l/d),0.))+vec3(.42,.54,.85)*uBolt*(.10+.75*max(dot(n,normalize(vec3(sin(uBoltAt.x),.55,-cos(uBoltAt.x)))),0.));
}
`;

export const FACADE_V = /* glsl */ `
in vec4 iA; in vec4 iB; in vec4 iC;
uniform mat4 uTitleM;
out vec3 vW; out vec3 vN; out vec3 vT; out vec2 vUV; out float vWide; out float vTop; out float vUp;
flat out vec4 vC; flat out float vH; flat out float vY0;
void main(){
  float tp=mix(1.,iB.w,position.y);
  vec3 p=vec3(position.x*iB.x*tp, position.y*iB.y, position.z*iB.z*tp);
  float c=cos(iA.w), s=sin(iA.w);
  mat3 R=mat3(c,0.,-s, 0.,1.,0., s,0.,c);
  vec3 n=normal;
  float lean=abs(n.x)>.5?iB.x*(1.-iB.w)*.5/iB.y:iB.z*(1.-iB.w)*.5/iB.y;
  if(n.y<.5) n=normalize(vec3(n.x,lean,n.z));
  vec3 t=abs(normal.x)>.5?vec3(0.,0.,-normal.x):vec3(normal.z,0.,0.);
  float wide=(abs(normal.x)>.5?iB.z:iB.x)*tp;
  vW=R*p+vec3(iA.x,iA.y,iA.z); vN=R*n; vT=R*t;
  vUV=vec2(dot(p,t), p.y+iA.y); vWide=wide; vTop=normal.y>.5?1.:0.; vUp=position.y;
  vC=iC; vH=iB.y+iA.y; vY0=iA.y;
  gl_Position=projectionMatrix*viewMatrix*vec4(vW,1.);
}`;

export const FACADE_F = COMMON + /* glsl */ `
in vec3 vW; in vec3 vN; in vec3 vT; in vec2 vUV; in float vWide; in float vTop; in float vUp;
flat in vec4 vC; flat in float vH; flat in float vY0;
uniform sampler2D uTitle; uniform mat4 uTitleM; uniform float uTitleOn; uniform vec4 uHand; uniform float uSimple;
layout(location=0) out vec4 o;

struct Look { vec3 wall; vec2 cell; vec2 win; float lit; float cool; float glass; float flood; };
Look look(int s, float seed){
  if(s==0) return Look(mix(vec3(.035,.045,.058),vec3(.05,.055,.06),seed), vec2(1.9,3.7), vec2(.93,.80), .40, .62, 1., 0.);
  if(s==1) return Look(mix(vec3(.16,.135,.11),vec3(.13,.12,.115),seed),   vec2(2.5,3.6), vec2(.50,.62), .42, .22, .25, .55);
  if(s==2) return Look(mix(vec3(.105,.052,.038),vec3(.12,.075,.055),seed), vec2(2.9,3.3), vec2(.40,.52), .40, .10, .15, .0);
  if(s==3) return Look(mix(vec3(.225,.195,.155),vec3(.20,.175,.145),seed), vec2(2.7,3.35), vec2(.40,.72), .38, .05, .15, .35);
  if(s==4) return Look(vec3(.055,.062,.075), vec2(3.2,3.4), vec2(.30,.46), .30, .05, .10, 0.);
  if(s==5) return Look(mix(vec3(.13,.125,.12),vec3(.075,.08,.09),seed),   vec2(3.1,3.1), vec2(.74,.50), .50, .55, .35, 0.);
  if(s==6) return Look(mix(vec3(.05,.06,.075),vec3(.09,.082,.07),seed),   vec2(2.2,3.6), vec2(.90,.66), .34, .34, .9, .16);
  if(s==8) return Look(vec3(.23,.175,.105), vec2(1.62,5.2), vec2(.36,.80), .07, .0, .1, 1.25);
  if(s==9) return Look(vec3(.24,.25,.26), vec2(3.0,3.6), vec2(.78,.52), .80, .85, .4, .5);
  return Look(vec3(.05,.052,.056), vec2(1e4), vec2(0.), 0., 0., .0, 0.);
}

/** A real room behind the glass: the ray goes in, and hits a wall, the floor or the ceiling. */
vec3 room(vec2 f, vec2 cell, vec3 dir, float id, vec3 lamp){
  vec3 size=vec3(cell, 4.5+hash(id*3.1)*3.);
  vec3 p=vec3(f*cell,0.);
  vec3 inv=1./(abs(dir)+1e-4)*sign(dir+1e-6);
  vec3 far=(max(sign(dir),0.)*size-p)*inv; far.z=(size.z)/max(dir.z,1e-3);
  float t=min(far.x,min(far.y,far.z));
  vec3 h=p+dir*t, q=h/size;
  vec3 paint=mix(vec3(.75,.68,.6),vec3(.6,.66,.72),hash(id*7.7));
  float shade=.55;
  if(t==far.y) { if(dir.y>0.){ shade=.75; float strip=step(.36,q.x)*step(q.x,.64)*step(.15,fract(q.z*2.)); paint=mix(paint,vec3(5.),strip*.8);} else {shade=.42; paint*=vec3(.55,.45,.38);} }
  else if(t==far.z){ shade=.72; float pic=step(.22,q.x)*step(q.x,.62)*step(.42,q.y)*step(q.y,.72); paint=mix(paint,paint*(.25+hash(id*9.3)),pic); }
  float desk=step(q.y,.26+.14*hash(id*5.1+floor(q.x*3.)))*step(.25,q.z);
  paint*=mix(1.,.28,desk);
  shade*=mix(1.15,.55,q.z);
  return paint*lamp*shade;
}

void main(){
  vec3 V=normalize(vW-cameraPosition); float dist=length(vW-cameraPosition);
  int style=int(vC.x+.5), d=int(vC.y+.5); float thr=vC.z, seed=vC.w;
  Look L=look(style,seed);
  vec3 N=normalize(vN);
  float on=isOn(d,thr);
  vec3 glow=GLOW[d];
  float grime=.82+.36*vnoise(vec2(vUV.x*.35+seed*91.,vUV.y*.12));
  vec3 wall=L.wall*grime;

  // light that falls on the walls: moon, sky, and the street below
  float moon=max(dot(N,uMoon),0.)*(1.-uStorm*.85);
  vec3 light=vec3(.055,.075,.115)*(.55+.45*N.y)+vec3(.30,.38,.52)*moon*.42;
  float street=exp(-max(vW.y,0.)/15.)*(1.-vTop);
  light+=glow*(street*1.35+exp(-vW.y/90.)*.10)*on;
  light+=glow*.035*uAll;
  float up=clamp(vUp,0.,1.);
  light+=glow*L.flood*on*(1.-vTop)*exp(-(vW.y-vY0)/(style==1?26.:34.))*1.5;
  light+=flashLight(vW,N);

  vec3 c;
  if(vTop>.5||style==7){
    float gravel=.7+.5*vnoise(vW.xz*.9);
    c=wall*light*(style==7?1.:.55)*gravel;
  } else {
    vec2 cell=L.cell; float cols=max(1.,floor(vWide/cell.x)); cell.x=vWide/cols;
    vec2 g=vec2(vUV.x/cell.x+cols*.5, vUV.y/cell.y);
    vec2 px=max(fwidth(vUV)/cell,1e-4);
    float far=max(px.x,px.y);
    vec2 id=floor(g), f=fract(g);
    float face=floor(dot(N.xz,vec2(3.1,7.3))*2.+.5);
    float ground=step(vUV.y,cell.y*1.15);
    vec2 win=L.win; if(ground>.5&&style!=8){ win=vec2(.86,.78); }
    vec2 a=abs(f-.5)*2.;
    vec2 aa=px*1.3;
    float glassMask=(1.-smoothstep(win.x-aa.x,win.x+aa.x,a.x))*(1.-smoothstep(win.y-aa.y,win.y+aa.y,a.y));
    glassMask=mix(glassMask,win.x*win.y,smoothstep(.55,1.3,far));
    // far away several windows become one light, so the city never flickers
    float lod=exp2(max(0.,ceil(log2(far*.95)))); vec2 big=floor(id/lod);
    float key=hash2(big+seed*317.+face*13.7);
    float floorKey=hash2(vec2(big.y*1.7+seed*77.,face+3.));
    float slow=floor(uTime*.02+key*9.); 
    float lively=hash2(big+slow*.37+seed*51.);
    float open=(style==0||style==6)?mix(.25,1.45,step(.42,floorKey)):1.;
    float lit=step(lively,L.lit*open);
    if(ground>.5) lit=step(key,style==4?0.:.82);
    lit=mix(lit,.45*L.lit+.55*lit,smoothstep(1.,4.,lod)*.6);
    vec3 warm=vec3(1.,.63,.30), white=vec3(.86,.93,1.), mid=vec3(1.,.82,.58);
    vec3 lampc=key*1.37<L.cool?mix(white,mid,hash(key*77.)*.7):mix(warm,mid,hash(key*51.)*.6);
    if(ground>.5) lampc=mix(lampc,style==5?vec3(.75+hash(key*9.)*.5,.8,1.05):vec3(1.05,.8,.5),.6);
    float bright=.35+1.15*pow(hash(key*131.),1.6); if(ground>.5) bright=1.35;
    float power=lit*on*bright;
    // after the blackout: a few candles and battery lamps
    float candle=step(.985,hash2(big*1.31+seed*19.))*(1.-on)*(.7+.3*sin(uTime*7.+key*60.));
    vec3 inside=lampc;
    if(far<.42&&uSimple<.5){
      vec3 dir=vec3(dot(V,vT),V.y,max(dot(V,-N),.04));
      vec3 deep=room(f,cell,dir,key+seed,lampc);
      float curtain=step(.62,hash(key*17.3))*(style==0?0.:1.);
      vec3 cloth=lampc*(.34+.10*sin(f.x*cell.x*26.))*mix(vec3(1.),vec3(1.,.8,.62),hash(key*3.));
      deep=mix(deep,cloth,curtain*step(abs(f.x-.5),.5)*step(.18+.3*hash(key*2.2),abs(f.x-.5)*2.));
      inside=mix(deep*1.05,lampc*.52,smoothstep(.18,.42,far));
    } else inside=lampc*.52;
    vec3 r=reflect(V,N);
    vec3 refl=skyBase(r)*1.2;
    refl+=GLOW[d]*uP[d]*.10*exp(-abs(r.y)*7.)*(.4+.6*vnoise(vec2(atan(r.x,r.z)*22.,r.y*16.)+seed*9.));
    refl+=vec3(.9,.95,1.)*pow(max(dot(r,uMoon),0.),260.)*1.2;
    float fres=mix(.05,.75,pow(1.-max(dot(-V,N),0.),4.))*(.35+.65*L.glass);
    vec3 pane=vec3(.006,.008,.011)+refl*fres+inside*power*1.7+vec3(1.,.5,.16)*candle*.35;
    // the frame, the sill, the balcony
    vec3 stone=wall*light;
    if(style==1){ float rib=smoothstep(.55,.7,a.x); stone*=mix(.62,1.18,rib); }
    if(style==3){ float bal=smoothstep(.86,.9,f.y)*step(1.,mod(id.y,5.)); stone*=1.-.45*smoothstep(.04,.0,abs(f.y-.08)); stone=mix(stone,stone*1.25,bal); pane*=1.-.55*step(f.y,.32)*step(.5,fract(f.x*cell.x*5.))*step(far,.3)*step(3.,4.-abs(mod(id.y,4.)-1.)); }
    if(style==8) stone*=.75+.5*smoothstep(.5,.75,a.x);
    if(style==0||style==6) stone=mix(stone,refl*fres*.7+stone,.5);
    if(far<.35&&uSimple<.5){ // close by: bricks, stone blocks, joints, dirt under the sills
      float near_=1.-smoothstep(.10,.35,far); vec2 q=vUV; float line=1., tone=1.;
      if(style==2){ vec2 b=q/vec2(.46,.15); b.x+=.5*mod(floor(b.y),2.); vec2 e=abs(fract(b)-.5); float pw=max(fwidth(b.x),fwidth(b.y)); float show=1.-smoothstep(.3,.8,pw); line=1.-.38*show*max(smoothstep(.42,.48,e.x),smoothstep(.34,.46,e.y)); tone=1.+(hash2(floor(b)+seed*9.)-.5)*.5*show; }
      else if(style==3||style==8||style==1){ vec2 b=q/vec2(1.5,.62); b.x+=.5*mod(floor(b.y),2.); vec2 e=abs(fract(b)-.5); float pw=max(fwidth(b.x),fwidth(b.y)); float show=1.-smoothstep(.25,.7,pw); line=1.-.30*show*max(smoothstep(.475,.495,e.x),smoothstep(.45,.49,e.y)); tone=1.+(hash2(floor(b)+seed*5.)-.5)*.16*show; }
      else if(style==5||style==9){ vec2 e=abs(fract(q/vec2(1.55,3.1))-.5); line=1.-.22*max(smoothstep(.485,.498,e.x),smoothstep(.485,.498,e.y)); }
      float streak=vnoise(vec2(q.x*2.6+seed*40.,q.y*.10))*vnoise(vec2(q.x*7.+seed*9.,q.y*.3)); stone*=mix(1.,line*tone*(1.12-.55*streak),near_);
      vec2 m=abs(f-.5)*cell; float bar=max(style==0||style==6?0.:1.-smoothstep(.025,.045,m.x),(style==3||style==2||style==8)?1.-smoothstep(.02,.04,abs(m.y-cell.y*.10)):0.); pane=mix(pane,stone*.75+vec3(.01),bar*near_*(ground>.5?0.:1.));
      if(ground>.5&&style!=8){ float board=smoothstep(.70,.74,f.y)*(1.-smoothstep(.90,.93,f.y)); float hs=hash(floor(id.x/2.)*7.1+seed*31.); vec3 paintc=.5+.5*cos(6.283*(hs+vec3(0.,.33,.67))); if(style!=5) paintc=mix(vec3(dot(paintc,vec3(.33))),paintc,.30)*mix(vec3(1.,.72,.42),vec3(.85,.9,1.),step(.7,hs))*.8; board*=step(.35,hash(hs*77.)); pane=mix(pane,paintc*paintc*(on*1.5*(.6+.4*step(.3,vnoise(vec2(q.x*3.4,floor(q.y*9.)))))+.03),board*near_*.85); }
    }
    float edge=smoothstep(win.y+.22,win.y,a.y)*smoothstep(win.x+.2,win.x,a.x); stone*=1.-.35*edge*(1.-glassMask);
    c=mix(stone,pane,glassMask);
    // BLACKOUT written across the skyline, one window at a time
    if(uTitleOn>.001&&d>=0){
      vec3 mid3=vW+vT*((.5-f.x)*cell.x)+vec3(0.,(.5-f.y)*cell.y,0.);
      vec4 tp=uTitleM*vec4(mid3,1.); vec2 tuv=tp.xy/tp.w*.5+.5;
      float ink=(tp.w>0.&&all(greaterThan(tuv,vec2(0.)))&&all(lessThan(tuv,vec2(1.))))?texture(uTitle,tuv).r:-1.;
      if(ink>=0.&&ground<.5){
        float m=smoothstep(.35,.65,ink);
        vec3 plain=mix(stone,vec3(.006,.008,.011)+refl*fres+inside*power*.22,glassMask);
        vec3 letter=mix(stone*1.3,vec3(1.,.72,.40)*(1.9+.8*hash(key*5.))*on,glassMask);
        // the hand of darkness: windows near the pointer go out, one by one
        float reach=length((tuv-uHand.xy)*vec2(uHand.w,1.)); float gone=uHand.z*(1.-smoothstep(.10,.23,reach+hash(key*23.)*.07)); letter*=1.-gone*.97; plain=mix(plain,stone*.6,gone*glassMask);
        c=mix(c,mix(plain,letter,m),uTitleOn);
      }
    }
  }
  if(style==4&&vTop<.5) c*=1.;
  c=fogged(c,dist,V);
  o=vec4(c,1.);
}`;

export const GROUND_F = COMMON + /* glsl */ `
in vec3 vW; uniform sampler2D uMap; uniform sampler2D uZone; uniform float uHalf; uniform float uSimple;
layout(location=0) out vec4 o;
float ch(float x){ return x<0.?30.+60.*sin((x+600.)/260.):-20.-70.*sin((x-600.)/300.); }
float shoreF(vec2 p){ float k=length(p/vec2(640.,430.)); float bay=(k-1.)*430.*1.05; float riv=abs(p.x)>420.?abs(p.y-ch(p.x))-80.:1000.; return min(bay,riv); }
int zone(vec2 p){ return p.y<ch(p.x)?(p.x<-500.-(p.y+430.)*.12?2:p.x>500.+(p.y+430.)*.12?0:4):(p.x<130.?3:1); }
void main(){
  float s=shoreF(vW.xz); if(s<0.) discard;
  vec3 V=vW-cameraPosition; float dist=length(V); V/=dist;
  int d=zone(vW.xz); vec2 uv=vW.xz/(uHalf*2.)+.5;
  float inMap=step(max(abs(vW.x),abs(vW.z)),uHalf-4.);
  vec4 m=inMap>.5?texture(uMap,uv):vec4(0.,.0,.5,1.);
  float road=m.r, lamp=m.g, thr=m.b;
  float n=vnoise(vW.xz*.23), fine=vnoise(vW.xz*2.1);
  vec3 dirt=mix(vec3(.036,.038,.034),vec3(.060,.055,.048),n), tar=vec3(.058,.054,.052)*(.75+.5*fine);
  vec3 c=mix(dirt,tar,road);
  float on=isOn(d,thr);
  vec3 moon=vec3(.10,.13,.19)*(.5+.5*uMoon.y);
  vec3 L=moon+flashLight(vW,vec3(0.,1.,0.));
  float pool=lamp*lamp*8.+lamp*2.6+road*.55; pool=mix(pool,pool/(1.+pool*.55),1.-smoothstep(150.,700.,dist));
  L+=GLOW[d]*GLOW[d]*pool*on;
  c*=L*1.6;
  if(dist<260.){ vec2 b=vW.xz/1.2; vec2 e=abs(fract(b)-.5); float pw=max(fwidth(b.x),fwidth(b.y)); float show=(1.-smoothstep(.2,.7,pw))*(1.-road); c*=1.-.25*show*max(smoothstep(.47,.495,e.x),smoothstep(.47,.495,e.y)); c*=1.+(hash2(floor(b))-.5)*.22*show; }
  // wet tarmac: it mirrors the sky and smears the lamps
  float wet=mix(road*(.35+.65*smoothstep(.35,.75,vnoise(vW.xz*.045))),road*.9+.35,uStorm); wet*=1.+uStorm*.8*(fine-.5);
  float fr=pow(1.-max(-V.y,0.),4.);
  c+=wet*(skyBase(reflect(V,vec3(0.,1.,0.)))*(.10+fr)+GLOW[d]*GLOW[d]*on*lamp*(.16+.8*fr)*(.6+.5*fine));
  // the promenade
  float quay=smoothstep(9.,8.,s); c=mix(c,vec3(.085,.08,.072)*L*(.8+.3*step(.5,fract(s*.5))),quay*.8);
  // suburbs: thousands of small lamps
  if(inMap<.5){ // streets of the suburbs, turned a little differently every few kilometres
    vec2 big=floor(vW.xz/900.); float a=hash2(big)*1.5; vec2 q=mat2(cos(a),-sin(a),sin(a),cos(a))*vW.xz; float px=max(length(fwidth(q)),.01);
    vec2 g=abs(fract(q/vec2(96.,62.))-.5)*vec2(96.,62.); float lane=min(48.-g.x,31.-g.y); float line=smoothstep(7.+px,0.,lane)*min(1.,9./(px+4.));
    vec2 st=q/vec2(24.,31.); float dotv=smoothstep(.32,.0,length(fract(st)-.5))*step(.35,hash2(floor(st)));
    float live=isOn(d,.08+.84*hash2(floor(q/vec2(192.,186.))));
    c+=GLOW[d]*GLOW[d]*live*(line*.34*(.5+hash2(floor(q/96.)))+mix(dotv*.55,.05,smoothstep(4.,16.,px))); }
  o=vec4(fogged(c,dist,V),1.);
}`;

export const SKY_F = COMMON + /* glsl */ `
in vec3 vDir; layout(location=0) out vec4 o;
float star(vec2 p,float cut){ vec2 i=floor(p),f=fract(p)-.5; float h=hash2(i); vec2 off=(vec2(hash2(i+3.1),hash2(i+8.7))-.5)*.7; float d=length(f-off); return step(cut,h)*smoothstep(.11,.0,d)*(.18+2.2*pow(fract(h*91.7),3.)); }
void main(){
  vec3 d=normalize(vDir); vec3 c=skyBase(d);
  float dark=1.-uAll; float up=smoothstep(.02,.35,d.y);
  vec2 sp=vec2(atan(d.x,-d.z),asin(clamp(d.y,-1.,1.)));
  vec2 q=d.y>.72?d.xz*2.2+9.:sp*vec2(cos(min(sp.y,1.2)),1.);
  float s=star(q*46.,.955)*1.5+star(q*110.+17.,.90)*.42*mix(.4,1.,dark)+star(q*230.+5.,.80)*.22*dark+star(q*380.+3.,.70)*.13*dark*(.4+1.8*exp(-pow(dot(d,normalize(vec3(.62,.50,.25)))*3.,2.)));
  float tw=.75+.25*sin(uTime*2.3+hash2(floor(q*95.))*60.);
  vec3 band=normalize(vec3(.62,.50,.25)); float mw=exp(-pow(dot(d,band)*3.4,2.));
  float cloud=vnoise(q*3.+4.)*.55+vnoise(q*8.)*.3+vnoise(q*19.)*.15; float lane=smoothstep(.35,.75,vnoise(q*4.6+20.));
  c+=dark*up*mw*(vec3(.052,.056,.090)*cloud*2.2+vec3(.075,.045,.042)*pow(cloud,3.)*3.4)*(1.-lane*.8);
  c+=vec3(.85,.92,1.)*s*tw*up*mix(.18,1.5+mw*1.4,dark);
  float m=dot(d,uMoon); float disc=smoothstep(.99972,.99980,m);
  vec2 mp=(d-uMoon*m).xy*60.; float mare=.72+.4*vnoise(mp*3.4+2.);
  c=mix(c,vec3(1.35,1.32,1.22)*mare,disc); c+=vec3(.30,.36,.46)*(pow(max(m,0.),1500.)*.8+pow(max(m,0.),90.)*.10);
  { // the storm: heavy clouds, lit from below by the city and from inside by the lightning
    vec2 q2=d.xz/(d.y+.16)*.9+uTime*.02; float n=vnoise(q2*1.1)*.5+vnoise(q2*2.7+3.)*.3+vnoise(q2*6.3)*.2; vec3 heavy=mix(vec3(.004,.006,.010),vec3(.030,.036,.050),n*n*1.5)+vec3(.060,.040,.026)*uAll*n*exp(-d.y*2.2);
    float az=atan(sin(sp.x-uBoltAt.x),cos(sp.x-uBoltAt.x)); heavy+=vec3(.34,.42,.72)*uBolt*(n*.8+.1)*exp(-az*az*2.2);
    c=mix(c,heavy,uStorm*smoothstep(-.02,.10,d.y)*.96);
    float s1=uBoltAt.y, y=sp.y, w1=abs(az-(vnoise(vec2(y*8.+s1,s1))-.5)*.34*y*2.-(vnoise(vec2(y*46.,s1+4.))-.5)*.030), w2=abs(az-.10*s1/(s1+3.)-(.36-y)*(hash(s1)-.5)*1.5-(vnoise(vec2(y*60.,s1+9.))-.5)*.026);
    float k=step(.01,uBolt)*uStorm; c+=vec3(.80,.88,1.25)*k*uBolt*step(y,.62)*(smoothstep(.0032,.0,w1)*9.+exp(-w1*46.)*.55)+vec3(.7,.8,1.2)*k*uBolt*step(y,.36)*step(.05,y)*smoothstep(.0020,.0,w2)*4.;
  }
  vec2 cl=d.xz/(d.y+.12)*1.1+uTime*.004; float w=smoothstep(.52,.95,vnoise(cl*1.3)*.6+vnoise(cl*3.1)*.28+vnoise(cl*7.)*.12)*smoothstep(.03,.22,d.y);
  c=mix(c,vec3(.028,.036,.055)+vec3(.085,.050,.034)*uAll*(1.-d.y)+vec3(.25,.3,.4)*pow(max(m,0.),12.)*.25,w*.55*(1.-uStorm));
  o=vec4(c,1.);
}`;

export const WATER_F = COMMON + /* glsl */ `
in vec3 vW; uniform sampler2D uMirror; uniform vec4 uView; uniform vec2 uFull; uniform float uMirrorOn; layout(location=0) out vec4 o;
void main(){
  vec3 V=vW-cameraPosition; float dist=length(V); V/=dist;
  vec2 p=vW.xz; float t=uTime;
  float k=1./(1.+dist*.0022); float rough=1.+uStorm*1.1;
  vec2 g=vec2(vnoise(p*.055+vec2(t*.22,t*.1))-.5,vnoise(p*.055+vec2(40.-t*.15,t*.2))-.5)*.9
        +vec2(vnoise(p*.21+vec2(-t*.5,t*.33))-.5,vnoise(p*.21+vec2(90.+t*.42,-t*.3))-.5)*.8*k
        +vec2(vnoise(p*.9+vec2(t*1.1,0.))-.5,vnoise(p*.9+vec2(0.,t))-.5)*.5*k*k;
  g*=rough; g+=uStorm*k*k*.8*(vec2(vnoise(p*2.6+t*5.),vnoise(p*2.6+40.-t*4.))-.5);
  vec3 N=normalize(vec3(g.x*.11,1.,g.y*.11));
  vec2 uv=gl_FragCoord.xy/uFull;
  vec3 r=vec3(0.); float w=0.;
  for(int i=0;i<9;i++){ float a=(float(i)-3.)/9.; float q=exp(-a*a*3.); vec2 o2=vec2(g.x*.016,g.y*.05+a*(.075*mix(.35,1.,k)))*mix(.6,1.,k); r+=min(texture(uMirror,clamp(uv+o2,uView.xy,uView.zw)).rgb,vec3(6.))*q; w+=q; }
  r/=w;
  float fr=.035+.965*pow(1.-max(dot(-V,N),0.),5.); fr=mix(fr,1.,.10);
  vec3 deep=vec3(.0025,.007,.012);
  vec3 c=deep+mix(skyBase(reflect(V,N)),r,uMirrorOn)*fr*.95;
  vec3 nn=normalize(vec3(g.x*.20,1.,g.y*.20)); vec3 h=normalize(uMoon-V); c+=vec3(.8,.9,1.)*pow(max(dot(nn,h),0.),2600.)*.55*step(.55,vnoise(p*vec2(1.3,1.3)+t*1.4))*k*(1.-uStorm)+flashLight(vW,N)*.02;
  o=vec4(fogged(c,dist,V),1.);
}`;

/** One road, seen from close by: tarmac, lines, a zebra crossing, the pavement and a pool of light under every lamp. */
export const ROAD_V = /* glsl */ `
in vec4 iA; in vec4 iB; out vec3 vW; out vec2 vR; flat out vec4 vI; flat out float vL;
void main(){ vec2 d=iA.zw-iA.xy; float L=length(d); d/=L; vec2 n=vec2(-d.y,d.x); float t=position.x+.5, o=position.z*iB.x; vec2 p=iA.xy+d*t*L+n*o; vW=vec3(p.x,.05+iB.w*.09,p.y); vR=vec2(t*L,o); vI=iB; vL=L; gl_Position=projectionMatrix*viewMatrix*vec4(vW,1.); }`;
export const ROAD_F = COMMON + /* glsl */ `
in vec3 vW; in vec2 vR; flat in vec4 vI; flat in float vL; uniform sampler2D uMap; uniform float uHalf; layout(location=0) out vec4 o;
void main(){
  vec3 V=vW-cameraPosition; float dist=length(V); V/=dist; float a=1.-smoothstep(420.,760.,dist); if(a<.01) discard;
  int d=int(vI.y+.5); float w=vI.x, walk=w>15.?3.:2.; float half_=w*.5, kerb=half_-walk, x=abs(vR.y), u=vR.x;
  float on=isOn(d,texture(uMap,vW.xz/(uHalf*2.)+.5).b); float px=max(fwidth(vR.x),fwidth(vR.y));
  float pave=smoothstep(kerb-.02-px,kerb+.02+px,x);
  float grain=vnoise(vW.xz*7.)*.5+vnoise(vW.xz*23.)*.5, patch_=vnoise(vW.xz*.31);
  vec3 tar=vec3(.034,.034,.037)*(.62+.45*grain+.5*patch_); tar*=1.-.35*exp(-sq((abs(x-kerb*.5)-.75)/.28));
  vec2 tile=vR/vec2(.9,.6); vec2 e=abs(fract(tile)-.5); float show=1.-smoothstep(.2,.7,px/.6);
  vec3 slab=mix(vec3(.105,.100,.092),vec3(.12,.105,.085),float(d==2))*(1.+(hash2(floor(tile))-.5)*.3*show)*(1.-.3*show*max(smoothstep(.46,.49,e.x),smoothstep(.45,.49,e.y)));
  float line=0.; float mid=smoothstep(12.,14.,min(u,vL-u));
  if(w>15.){ line=max(line,(1.-smoothstep(.09,.09+px,abs(vR.y-.18)))+(1.-smoothstep(.09,.09+px,abs(vR.y+.18)))); line=max(line*mid,mid*(1.-smoothstep(.07,.07+px,abs(x-kerb*.5)))*step(fract(u/9.),.38)); }
  else line=mid*(1.-smoothstep(.06,.06+px,x))*step(fract(u/7.),.42);
  float end=min(u,vL-u); line=max(line,step(6.,end)*step(end,9.6)*step(x,kerb-.35)*step(fract(vR.y/1.05),.52));
  line=max(line,.8*step(10.6,end)*step(end,10.95)*step(x,kerb-.2)); line*=.55+.45*grain;
  vec3 paint=(w>15.&&d==4&&x<.4)?vec3(.55,.38,.06):vec3(.42); vec3 c=mix(mix(tar,paint,min(line,1.)*.8),slab,pave);
  float edge=exp(-sq((x-kerb)/.10)); c=mix(c,vec3(.17,.165,.155),edge*.7);
  // lamps stand every 30 metres, left and right in turns, exactly like in layout.js
  float i0=floor(u/30.), lamp=0.; vec3 r=reflect(V,normalize(vec3((grain-.5)*.05,1.,(patch_-.5)*.04)));
  for(int k=-1;k<=1;k++){ float i=i0+float(k), at=15.+i*30.; if(i<0.||at>vL) continue; float s=mod(i,2.)>.5?1.:-1.; vec3 p=vec3(u-at,7.5,vR.y-s*(half_-.7)); float q=dot(p,p); lamp+=62./(q+6.)*7.5/sqrt(q);
 }
  vec3 L=vec3(.075,.10,.15)*(1.-uStorm*.5)+GLOW[d]*GLOW[d]*on*(lamp*1.15+.10)+flashLight(vW,vec3(0.,1.,0.));
  c*=L*1.55; float wet=mix(.35*smoothstep(.45,.8,patch_),1.,uStorm)*(1.-pave*.7); float fr=.04+.96*pow(1.-max(-V.y,0.),5.);
  c+=wet*fr*(skyBase(r)*.7+GLOW[d]*on*(.10+lamp*.55)); c*=1.-.4*exp(-sq((x-kerb+.12)/.16));
  o=vec4(fogged(c,dist,V),a);
}`;
