// Procedural surfaces. Every wall, trim and ground material is a MeshStandardMaterial
// whose colour, bump and roughness are computed in the fragment shader from uv in METRES.
import * as THREE from 'three';
import { markings } from './plan.js';
const gl = (v) => { const t = String(+v.toFixed(4)); return t.includes('.') ? t : t + '.'; };

export const FOG = { color: new THREE.Color('#8496a1'), density: 0.0072 };
// In a headset there is no post pass, so the colour grade runs per material (three's custom tone mapping hook).
THREE.ShaderChunk.tonemapping_pars_fragment = THREE.ShaderChunk.tonemapping_pars_fragment.replace('vec3 CustomToneMapping( vec3 color ) { return color; }', `vec3 CustomToneMapping( vec3 color ) {
  vec3 x=color*toneMappingExposure; vec3 c=clamp((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14),0.,1.);
  float l=dot(c,vec3(.2126,.7152,.0722)); c=mix(vec3(l),c,.92); return mix(c*vec3(.985,1.0,.995),c*vec3(1.02,1.,.97),smoothstep(.05,.6,l)); }`);
// fog pools in the streets and thins with height, so the towers stay readable
THREE.ShaderChunk.fog_pars_vertex = '#ifdef USE_FOG\n varying float vFogDepth; varying float vFogY;\n#endif';
THREE.ShaderChunk.fog_vertex = '#ifdef USE_FOG\n vFogDepth=-mvPosition.z; vFogY=(modelMatrix*vec4(transformed,1.)).y;\n#endif';
THREE.ShaderChunk.fog_pars_fragment = '#ifdef USE_FOG\n uniform vec3 fogColor; varying float vFogDepth; varying float vFogY; uniform float fogDensity;\n#endif';
THREE.ShaderChunk.fog_fragment = `#ifdef USE_FOG
  float fogK=mix(.0098,.0050,smoothstep(2.,42.,vFogY))*vFogDepth; float fogFactor=1.-exp(-fogK*fogK-fogK*.06);
  gl_FragColor.rgb=mix(gl_FragColor.rgb,fogColor*.92,fogFactor);
#endif`;

// ---------- one tileable noise texture shared by everything ----------
function tileNoise(size, period, seed) {
  const rnd = (x, y) => {
    let h = (x * 374761393 + y * 668265263 + seed * 1442695041) | 0;
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
  };
  const out = new Float32Array(size * size);
  let amp = 0.5, p = period, tot = 0;
  while (p <= size / 2) {
    const cell = size / p;
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
      const fx = x / cell, fy = y / cell;
      const ix = Math.floor(fx), iy = Math.floor(fy);
      let tx = fx - ix, ty = fy - iy;
      tx = tx * tx * (3 - 2 * tx); ty = ty * ty * (3 - 2 * ty);
      const a = rnd(ix % p, iy % p), b = rnd((ix + 1) % p, iy % p);
      const c = rnd(ix % p, (iy + 1) % p), d = rnd((ix + 1) % p, (iy + 1) % p);
      out[y * size + x] += amp * (a + (b - a) * tx + (c - a) * ty + (a - b - c + d) * tx * ty);
    }
    tot += amp; amp *= 0.55; p *= 2;
  }
  let lo = 1e9, hi = -1e9;
  for (const v of out) { if (v < lo) lo = v; if (v > hi) hi = v; }
  for (let i = 0; i < out.length; i++) out[i] = (out[i] - lo) / (hi - lo);
  return out;
}

function makeNoise() {
  const N = 512, a = tileNoise(N, 4, 1), b = tileNoise(N, 16, 7), c = tileNoise(N, 8, 23), d = tileNoise(N, 64, 41);
  const px = new Uint16Array(N * N * 4), H = THREE.DataUtils.toHalfFloat;
  for (let i = 0; i < N * N; i++) {
    px[i * 4] = H(a[i]); px[i * 4 + 1] = H(b[i]); px[i * 4 + 2] = H(c[i]); px[i * 4 + 3] = H(d[i]);
  }
  const t = new THREE.DataTexture(px, N, N, THREE.RGBAFormat, THREE.HalfFloatType);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true; t.anisotropy = 8; t.needsUpdate = true;
  return t;
}
export const noiseTex = makeNoise();

export const shared = {
  uNoise: { value: noiseTex },
  uTime: { value: 0 },
  uRefl: { value: null },
  uReflPV: { value: new THREE.Matrix4() },
  uReflOn: { value: 1 },
};

export const COMMON = /* glsl */`
uniform sampler2D uNoise; uniform float uTime;
varying vec3 vWP; varying vec2 vM; varying float vUp;
float gLod=-1.,gF=0.; // set while the texels of a near surface are worked out
vec4 N(vec2 p){ return gLod<0. ? texture2D(uNoise,p) : textureLod(uNoise,p,gLod); }
float hash(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
// 1 inside a joint of half width w around the edges of a cell of size s; fades to its average with distance
float joint(float x,float s,float w){
  float d=min(x,s-x), f=gF;
  return (1.-smoothstep(w-.004,w+f+.016,d))*clamp(1.6*s/(f*8.+s),0.,1.);
}
`;

// Photographic wear laid over every surface: about 80 texels per metre, bilinear, like a 2004 texture set.
export const WEAR = /* glsl */`
void wear(vec2 p,inout vec3 c,float amt){
  float up=vUp;
  float grain=N(p*.16).a, mid=N(p*.42+.37).g, blot=N(p*.085+.61).b, big=N(p*.019+.13).r;
  float drip=N(vec2(p.x*.85,p.y*.028)).g, thin=N(vec2(p.x*2.6,p.y*.05)+.5).b;
  c*=mix(1.,mix(.76,1.24,grain),amt);
  c*=mix(1.,mix(.84,1.13,mid),amt);
  float dirt=smoothstep(.40,.78,blot*.6+mid*.25+big*.3);
  c=mix(c,c*vec3(.50,.47,.42),dirt*.36*amt);
  float wall=(1.-smoothstep(.3,.7,up))*amt;
  c*=1.-wall*(.15*smoothstep(.55,.85,drip)+.04*smoothstep(.58,.8,thin)*smoothstep(.35,.7,big));
  c=mix(c,c*1.35+.012,wall*.2*smoothstep(.64,.86,N(vec2(p.x*.6+.3,p.y*.05)).r));
  c*=mix(1.,mix(.66,1.,smoothstep(0.,1.7,vWP.y+mid*1.4)),wall*.8);
}`;

// Each kind defines: void surf(vec2 p, inout vec3 c, out float h, out float r)
// c arrives as the vertex tint, h is height in metres, r roughness.
export const KIND = {
flat: `void surf(vec2 p,inout vec3 c,out float h,out float r){ h=0.; r=.78; }`,
rubber: `void surf(vec2 p,inout vec3 c,out float h,out float r){ vec4 a=N(p*.9); c*=mix(.8,1.2,a.g); c=mix(c,vec3(.10,.092,.08),smoothstep(.5,.85,a.b)*.16); h=0.; r=.62; }`,
cloth: `void surf(vec2 p,inout vec3 c,out float h,out float r){ vec4 a=N(p*1.3),b=N(p*6.); c*=mix(.72,1.2,a.g*.5+b.a*.5); c*=.92+.08*sin(p.x*420.)*sin(p.y*420.); h=.0008*b.a; r=.97; }`,
// old car paint, chalky on top and filthy below. p is in the car's own metres: along, and up from the road, so dirt and rust sit where they would.
enamel: `void surf(vec2 p,inout vec3 c,out float h,out float r){
  vec4 a=N(p*.35+3.1),b=N(p*1.3),d=N(p*4.1),s=N(vec2(p.x*1.7,p.y*.07)); float g=b.g*.5+d.r*.3+a.b*.2;
  vec2 w=vec2(abs(p.x-10.*step(5.,p.x))-1.25,p.y-.315); float wd=length(w), arch=smoothstep(.50,.375,wd)*step(p.y,.80);
  c*=mix(.74,1.14,a.r*.45+b.b*.55);                                            // faded unevenly
  c=mix(c,vec3(.27,.275,.26),smoothstep(.40,.75,g)*.30);                        // dried dust
  float run=smoothstep(.50,.80,s.g)*.55+smoothstep(.55,.8,N(vec2(p.x*5.1,p.y*.16)).b)*.35; c=mix(c,vec3(.115,.108,.09),run*.55*(1.-.92*vUp));  // dirty runs
  float mud=clamp(smoothstep(.66,.24,p.y+(g-.5)*.42)*.85+smoothstep(.72,.36,wd+(g-.5)*.2)*step(p.y,.95)*.45,0.,1.); c=mix(c,vec3(.098,.086,.066)*mix(.7,1.3,d.g),mud*.86);
  float rust=max(smoothstep(.66,.73,g+arch*.19+smoothstep(.34,.24,p.y)*.16-.08),smoothstep(.845,.87,b.a*.55+d.b*.45)*.7); c=mix(c,mix(vec3(.060,.030,.018),vec3(.17,.075,.032),d.g),rust*.9);
  float chip=smoothstep(.80,.84,d.a*.7+b.r*.3); c=mix(c,vec3(.25,.25,.235),chip*.5*(1.-mud));
  h=-.0006*rust+.0003*d.a*mud; r=mix(.50,.95,clamp(mud+rust+g*.5+run*.4,0.,1.)); }`,
glass: `void surf(vec2 p,inout vec3 c,out float h,out float r){
  float d=smoothstep(.35,.8,N(p*.5+vWP.xz*.1).g*.6+N(p*.16).a*.4); c=mix(c,vec3(.10,.10,.09),d*.55); c*=mix(.6,1.2,N(vWP.xz*.21+vWP.y*.17).r); h=.0015*N(p*.3).r; r=mix(.12,.62,d); }`,
plaster: /* glsl */`
void surf(vec2 p,inout vec3 c,out float h,out float r){
  vec4 a=N(p*.045), b=N(p*.31), s=N(vec2(p.x*.42,p.y*.02));
  float peel=smoothstep(.61,.655,a.r*.58+b.g*.26+a.b*.10+N(p*1.1).g*.09-.01);
  float blotch=a.b*.6+b.r*.4;
  vec3 under=mix(vec3(.30,.29,.26),vec3(.40,.37,.32),b.b);
  c*=mix(.62,1.18,blotch);
  c*=1.-.2*smoothstep(.45,.9,s.g)*smoothstep(.3,.7,a.b+.15); c*=mix(.84,1.08,N(p*.8).b);
  c=mix(c,under*.72,peel*.8);
  c*=mix(.55,1.,smoothstep(-.1,1.6,vWP.y+b.r*.8));
  h=-.012*peel+.004*b.a+.003*N(p*1.7).a; r=.92;
}`,
// Corner building: cream plaster falling away to banded stone lower down
corner: /* glsl */`
void surf(vec2 p,inout vec3 c,out float h,out float r){
  vec4 a=N(p*.05), b=N(p*.27), d=N(p*1.3);
  float ragged=(a.r-.5)*5.5+(b.g-.5)*1.3+(d.g-.5)*.25;
  float lost=smoothstep(-.05,.10,8.7+ragged-p.y);
  // the bare patch between the two window columns of the drum
  float w=.62*smoothstep(13.3,12.3,p.y)+.16*smoothstep(11.9,11.5,p.y)+(d.g-.5)*.12+(b.g-.5)*.3;
  lost=max(lost,smoothstep(-.02,.05,w-abs(p.x-24.98))*step(p.y,13.3));
  float y=mod(p.y+.1,.62), row=floor((p.y+.1)/.62), strip=1.-smoothstep(.19,.215,y);
  float jx=joint(mod(p.x+mod(row,2.)*.6,1.2),1.2,.006)*(1.-strip), jy=joint(y,.62,.008)+(smoothstep(.17,.2,y)-smoothstep(.21,.24,y));
  vec3 pale=vec3(.275,.262,.215)*mix(.86,1.1,b.r), dark=vec3(.185,.178,.145)*mix(.78,1.2,b.b*.6+hash(vec2(row,floor((p.x+mod(row,2.)*.6)/1.2)))*.4);
  vec3 stone=mix(dark*mix(.86,1.12,d.r),pale,strip)*(1.-.3*clamp(jy,0.,1.)-.2*jx);
  stone=mix(stone,vec3(.205,.215,.180)*mix(.85,1.1,b.b)*(1.-.2*clamp(jy,0.,1.)),smoothstep(9.4,10.4,p.y)*.8);
  vec3 pl=c*mix(.84,1.07,a.b*.55+b.r*.45)*mix(.93,1.04,d.b);
  float rim=smoothstep(0.,.5,lost)*(1.-smoothstep(.5,1.,lost));
  c=mix(pl,stone,lost)*(1.-.4*rim);
  h=mix(.022,.012*strip-.012*jx+.012*(1.-strip)*d.r,lost)+.003*d.a; r=.93;
}`,
rock: /* glsl */`
void surf(vec2 p,inout vec3 c,out float h,out float r){
  p+=(N(p*.33).gb-.5)*.05; float H=.335,row=floor(p.y/H),W=.62+.42*hash(vec2(row,3.));
  float x=p.x+hash(vec2(row,9.))*W,col=floor(x/W); vec2 q=vec2(mod(x,W),mod(p.y,H)); float id=hash(vec2(col,row));
  float j=max(joint(q.x,W,.012),joint(q.y,H,.012));
  vec4 a=N(p*.55+id),b=N(p*1.9+id*3.),g=N(p*.06);
  float pil=smoothstep(0.,.05+.04*a.g,min(q.x,W-q.x))*smoothstep(0.,.045+.04*b.r,min(q.y,H-q.y));
  h=pil*(.02+.055*a.r+.03*b.g+.010*N(p*4.3).a);
  c*=mix(.72,1.28,a.g*.45+id*.55)*mix(.82,1.12,g.b)*mix(vec3(1.),vec3(.96,1.02,.99),id);
  c=mix(c,vec3(.150,.156,.148),j*.5); r=.88;
}`,
ply: /* glsl */`
void surf(vec2 p,inout vec3 c,out float h,out float r){
  vec4 a=N(p*vec2(.5,.22)),b=N(p*vec2(3.1,.55)),d=N(p*.33+.2);
  c*=mix(.72,1.25,b.r*.5+a.g*.5); c=mix(c,c*vec3(.5,.48,.46),smoothstep(.5,.75,d.r)*.7); c=mix(c,vec3(.24,.22,.19),smoothstep(.62,.8,a.b)*.3);
  h=.004*b.a; r=.92;
}`,
ashlar: /* glsl */`
void surf(vec2 p,inout vec3 c,out float h,out float r){
  float H=.52,W=1.25,row=floor(p.y/H),x=p.x+mod(row,2.)*W*.5;
  vec2 q=vec2(mod(x,W),mod(p.y,H)); float id=hash(vec2(floor(x/W),row));
  float j=joint(q.y,H,.016), k=joint(q.x,W,.008);
  vec4 a=N(p*.07),b=N(p*.4),s=N(vec2(p.x*.5,p.y*.03));
  c*=mix(.68,1.18,b.r*.4+a.b*.35+id*.25);c*=1.-.4*smoothstep(.45,.8,s.g);
  c*=1.-.6*j-.3*k; c*=mix(.6,1.,smoothstep(0.,1.4,p.y+b.r));
  h=-.045*j-.015*k+.006*b.a; r=.9;
}`,
brick: /* glsl */`
void surf(vec2 p,inout vec3 c,out float h,out float r){
  float H=.125,W=.40,row=floor(p.y/H),x=p.x+mod(row,2.)*W*.5;
  vec2 q=vec2(mod(x,W),mod(p.y,H)); float id=hash(vec2(floor(x/W),row));
  float j=max(joint(q.x,W,.006),joint(q.y,H,.006));
  float far=smoothstep(.02,.07,gF);
  vec4 a=N(p*.06),b=N(p*.5),s=N(vec2(p.x*.4,p.y*.03));
  vec3 br=c*mix(vec3(.45,.46,.5),vec3(1.75,1.4,1.12),mix(id,.5,far));
  br=mix(br,vec3(.05,.05,.055),step(.86,id)*.6*(1.-far));
  c=mix(br,vec3(.20,.185,.165),j*.7); c*=mix(.6,1.25,a.b*.6+b.r*.4);
  c*=1.-.35*smoothstep(.5,.85,s.g);
  h=-.014*j+.004*b.a+.006*id*(1.-far); r=.92;
}`,
concrete: /* glsl */`
void surf(vec2 p,inout vec3 c,out float h,out float r){
  vec2 S=vec2(3.6,2.95),q=mod(p,S); vec2 id=floor(p/S);
  float j=max(joint(q.x,S.x,.012),joint(q.y,S.y,.014));
  vec4 a=N(p*.028),b=N(p*.21),s=N(vec2(p.x*.27,p.y*.011)),s2=N(vec2(p.x*.9,p.y*.03));
  c*=mix(.82,1.12,hash(id)); c*=mix(.66,1.2,a.b*.6+b.r*.4);
  float st=smoothstep(.45,.9,s.g)*.26+smoothstep(.5,.9,s2.r)*.12; c*=1.-st;
  c*=mix(vec3(1.),vec3(.94,.98,1.02),b.b);
  vec2 t=abs(mod(q+vec2(0.,0.),vec2(1.8,1.475))-vec2(.9,.737));
  float hole=1.-smoothstep(.035,.05,length(t)); c*=1.-.4*hole-.34*j; c*=mix(.8,1.1,N(p*.62).r); c=mix(c,c*vec3(1.06,.98,.86),smoothstep(.5,.8,b.g)*.7);
  h=-.03*j-.02*hole+.006*b.a; r=.94;
}`,
stone: /* glsl */`
void surf(vec2 p,inout vec3 c,out float h,out float r){
  vec4 a=N(p*.11+vWP.xz*.03),b=N(p*.7),s=N(vec2(p.x*.6,p.y*.05));
  c*=mix(.62,1.2,a.b*.5+b.r*.5); c*=1.-.35*smoothstep(.5,.85,s.g);
  h=.007*b.a+.004*b.g; r=.88;
}`,
copper: /* glsl */`
void surf(vec2 p,inout vec3 c,out float h,out float r){
  vec4 a=N(p*.2+vWP.xz*.05),b=N(p*.9);
  c=mix(c*.45,c*1.35,a.r*.5+b.r*.5); c=mix(c,vec3(.05,.045,.035),smoothstep(.55,.8,b.b)*.55);
  h=.004*b.a; r=.7;
}`,
metal: /* glsl */`
void surf(vec2 p,inout vec3 c,out float h,out float r){
  vec4 a=N(p*.33+vWP.xz*.07),b=N(p*1.1),s=N(vec2(p.x*.37,p.y*.06));
  float rust=smoothstep(.60,.78,a.r*.55+b.g*.35+s.r*.12);
  c*=mix(.7,1.2,b.r); c=mix(c,mix(vec3(.055,.034,.024),vec3(.115,.062,.036),b.b),rust*.7);
  c*=1.-.35*smoothstep(.5,.8,s.g);
  h=.003*b.a-.002*rust; r=mix(.48,.9,rust);
}`,
wood: /* glsl */`
void surf(vec2 p,inout vec3 c,out float h,out float r){
  float W=.62,x=mod(p.x,W); vec2 id=vec2(floor(p.x/W),floor((p.y+hash(vec2(floor(p.x/W),1.))*1.2)/1.7));
  float k=hash(id),j=joint(x,W,.008),jy=joint(mod(p.y+hash(vec2(id.x,1.))*1.2,1.7),1.7,.008);
  vec4 g=N(vec2(p.x*1.6+k,p.y*.12)),b=N(p*.35+k);
  c*=mix(.55,1.45,k)*mix(.55,1.35,g.r*.6+b.b*.4); c*=1.-.65*max(j,jy);
  c*=mix(.5,1.,smoothstep(0.,1.1,p.y+b.r*.5));
  h=-.02*max(j,jy)+.006*g.a+.01*k; r=.93;
}`,
roof: /* glsl */`
void surf(vec2 p,inout vec3 c,out float h,out float r){
  float j=joint(mod(p.x,.62),.62,.02); vec4 b=N(p*.3);
  c*=mix(.6,1.25,b.r)*(1.-.3*j); h=.03*j+.004*b.a; r=.62;
}`,
ground: /* glsl */`
float wetness(vec2 p){
  vec4 a=N(p*.031),b=N(p*.13);
  return a.r*.62+b.g*.26+a.b*.12;
}
float rect(vec2 p,vec4 q){ vec2 f=vec2(gF*.5+.02); vec2 a=smoothstep(q.xy-f,q.xy+f,p)*(1.-smoothstep(q.zw-f,q.zw+f,p)); return a.x*a.y; }
void surf(vec2 p,inout vec3 c,out float h,out float r){
  vec2 P=vec2(p.x,p.y); // x east, y north
  vec4 a=N(p*.05),b=N(p*.6),d=N(p*2.3);
  c=mix(vec3(.062,.064,.062),vec3(.118,.120,.114),b.r*.5+a.b*.5)*mix(.7,1.3,d.a);
  // repaired trench + crack network
  float tr=rect(P,vec4(5.6,-40.,6.7,12.6))+rect(P,vec4(4.,11.9,48.,12.9)); c*=1.-.28*tr*step(.2,a.g);
  float cr=1.-smoothstep(.0,.016,abs(N(p*.09).g-.5)); c*=1.-.5*cr;
  // markings
  float m=0.;
${markings.map((k) => `  m+=rect(P,vec4(${k.rect.map(gl)}))*step(${gl(k.on)},fract(P.${k.axis}/${gl(k.per)}+${gl(k.off)}));`).join('\n')}
  m*=smoothstep(.26,.50,b.g*.5+d.r*.3+a.r*.25);
  c=mix(c,vec3(.50,.51,.49),clamp(m,0.,1.)*.85);
  float w=smoothstep(.575,.70,wetness(p));
  c*=1.-.45*smoothstep(.42,.58,wetness(p));
  h=(.012*d.a+.006*b.a)*(1.-w)-.004*cr; r=mix(.62,.05,w);
}`,
paving: /* glsl */`
float wetness(vec2 p){ vec4 a=N(p*.037+.31),b=N(p*.17); return a.r*.6+b.g*.26+a.b*.10; }
void surf(vec2 p,inout vec3 c,out float h,out float r){
  vec2 S=vec2(1.05,.70); float row=floor(p.y/S.y); vec2 q=vec2(mod(p.x+mod(row,2.)*.52,S.x),mod(p.y,S.y));
  float id=hash(vec2(floor((p.x+mod(row,2.)*.52)/S.x),row));
  float j=max(joint(q.x,S.x,.008),joint(q.y,S.y,.008));
  vec4 a=N(p*.06),b=N(p*.5),d=N(p*2.);
  c*=mix(.68,1.22,id*.5+b.r*.5)*mix(.75,1.15,a.b); c*=1.-.6*j; c*=mix(.85,1.12,d.a);
  float w=smoothstep(.62,.72,wetness(p)); c*=1.-.4*smoothstep(.42,.6,wetness(p));
  h=(-.012*j+.01*(id-.5)+.004*d.a)*(1.-w); r=mix(.6,.09,w);
}`,
};

// Texels per metre. Closer than this every surface is made of blended texels, like a 2004 game, instead of staying sharp for ever.
const TEXELS = { enamel: 120, cloth: 150, rubber: 150, glass: 64, metal: 110, ground: 72, paving: 84 };
function patch(mat, kind, wet) {
  const AMT = { glass: '.35', enamel: '.55', cloth: '.5', rubber: '.4', flat: '.6', ground: '.7', paving: '.8' }[kind] || '1.';
  mat.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, shared);
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec2 muv; varying vec3 vWP; varying vec2 vM; varying float vUp;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvWP=(modelMatrix*vec4(position,1.)).xyz; vM=muv; vUp=abs(normal.y);');
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>\n${COMMON}\n${WEAR}\n${KIND[kind]}
        float gH,gR,gW; vec2 gG=vec2(0.); ${wet ? 'uniform sampler2D uRefl; uniform mat4 uReflPV; uniform float uReflOn;' : ''}`)
      .replace('#include <color_fragment>', /* glsl */`
        { vec3 c0=vColor.rgb; c0=mix(vec3(dot(c0,vec3(.3,.6,.1))),c0,.62); gF=fwidth(vM.x)+fwidth(vM.y);
          const float TPM=${(TEXELS[kind] || 96).toFixed(1)}; float px=max(length(dFdx(vM)),length(dFdy(vM)))*TPM; gW=smoothstep(.55,1.05,px); vec3 cf=c0,cn=vec3(0.); float rf=0.,rn=0.;
          if(gW>0.){ surf(vM,cf,gH,rf); wear(vM,cf,AMT); }
          if(gW<1.){ gLod=1.5; gF=max(gF,1./TPM); vec2 q=vM*TPM,i=floor(q),t=q-i-.5; // nine texels: colour blends between the nearest four, relief runs smoothly through all
            vec3 lx=vec3(max(0.,-t.x),1.-abs(t.x),max(0.,t.x)),ly=vec3(max(0.,-t.y),1.-abs(t.y),max(0.,t.y));
            vec3 bx=vec3(.5*(.5-t.x)*(.5-t.x),.75-t.x*t.x,.5*(.5+t.x)*(.5+t.x)),by=vec3(.5*(.5-t.y)*(.5-t.y),.75-t.y*t.y,.5*(.5+t.y)*(.5+t.y)),ex=vec3(t.x-.5,-2.*t.x,t.x+.5),ey=vec3(t.y-.5,-2.*t.y,t.y+.5);
            vec2 p0=(i-.5)/TPM; float u=1./TPM;
            ${[0, 1, 2].flatMap((y) => [0, 1, 2].map((x) => { const X = 'xyz'[x], Y = 'xyz'[y]; return `{ vec2 p=p0+vec2(${x}.,${y}.)*u; vec3 c=c0; float h,r,w=lx.${X}*ly.${Y}; surf(p,c,h,r); gG+=h*vec2(ex.${X}*by.${Y},bx.${X}*ey.${Y}); cn+=c*w; rn+=r*w; }`; })).join('\n            ')}
            gG*=TPM; wear(vM,cn,AMT);
            gLod=-1.; }
          gR=mix(rn,rf,gW); diffuseColor.rgb=mix(cn,cf,gW); }`.replaceAll('AMT', AMT))
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=gR;')
      .replace('#include <normal_fragment_maps>', /* glsl */`
        { vec2 dx=dFdx(vM),dy=dFdy(vM); float hx,hy,rr; vec3 cc=vec3(1.);
          hx=dot(gG,dx); hy=dot(gG,dy); if(gW>0.){ float ax,ay; surf(vM+dx,cc,ax,rr); surf(vM+dy,cc,ay,rr); hx=mix(hx,ax-gH,gW); hy=mix(hy,ay-gH,gW); }
          vec3 sx=dFdx(vWP),sy=dFdy(vWP); vec3 Nw=inverseTransformDirection(normal,viewMatrix);
          vec3 R1=cross(sy,Nw),R2=cross(Nw,sx); float det=dot(sx,R1);
          float fade=1./(1.+dot(dx,dx)*60.+dot(dy,dy)*60.);
          vec3 g=sign(det)*(hx*R1+hy*R2)*.95*fade;
          vec3 n2=normalize(abs(det)*Nw-g+Nw*1e-9);
          normal=normalize((viewMatrix*vec4(n2,0.)).xyz); }`);
    // an overcast sky has no hard sun to glint in the panes
    if (kind === 'glass') s.fragmentShader = s.fragmentShader.replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\nreflectedLight.directSpecular*=.03;');
    if (wet) s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', /* glsl */`
        outgoingLight-=reflectedLight.indirectSpecular*.8;
        if(uReflOn>.5){
          vec4 q=uReflPV*vec4(vWP.x,0.,vWP.z,1.); vec2 u=q.xy/q.w*.5+.5;
          vec3 V=normalize(cameraPosition-vWP); vec3 Nw=inverseTransformDirection(normal,viewMatrix);
          float w=smoothstep(.6,.08,roughnessFactor);
          u+=Nw.xz*vec2(.05,.10)*mix(1.,.5,w)+ (N(vM*.8+uTime*.012).rg-.5)*.006*w;
          float F=.035+.965*pow(1.-max(dot(V,vec3(0.,1.,0.)),0.),5.);
          vec3 R=textureLod(uRefl,u,mix(4.6,.4,w)).rgb;
          outgoingLight=mix(outgoingLight,R*vec3(.74,.76,.76),clamp(mix(F*.2,F*.55+.03,w),0.,.5));
        }
        #include <opaque_fragment>`);
  };
  mat.customProgramCacheKey = () => 'ang-' + kind;
  return mat;
}

const cache = {};
export function material(name) {
  if (cache[name]) return cache[name];
  let m;
  const std = (o) => new THREE.MeshStandardMaterial({ vertexColors: true, ...o });
  if (name === 'ground' || name === 'paving') m = patch(std({ envMapIntensity: 0.25 }), name, true);
  else if (name === 'enamel') m = patch(std({ metalness: 0, envMapIntensity: 0.75 }), name, false);
  else if (KIND[name] && name !== 'glass') m = patch(std({ metalness: name === 'metal' ? 0.25 : 0 }), name, false);
  else if (name === 'glass') {
    m = patch(std({ metalness: 0.5, envMapIntensity: 2.0 }), 'glass', false);
  }
  else if (name === 'glow') m = new THREE.MeshBasicMaterial({ vertexColors: true });
  m.name = name;
  return (cache[name] = m);
}

export function makeSky() {
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: { ...shared, uFog: { value: FOG.color } },
    vertexShader: 'varying vec3 d; void main(){ d=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    fragmentShader: /* glsl */`
      varying vec3 d; uniform sampler2D uNoise; uniform float uTime; uniform vec3 uFog;
      void main(){ vec3 v=normalize(d); float y=max(v.y,0.); vec2 p=v.xz/(y+.32);
        float t=uTime*.0012;
        float n=texture2D(uNoise,p*.075+t).r*.6+texture2D(uNoise,p*.21-t*.7).b*.27+texture2D(uNoise,p*.55+t).g*.13;
        vec3 hi=mix(vec3(.235,.30,.345),vec3(.44,.525,.58),smoothstep(.25,.8,n));
        vec3 c=mix(uFog,hi,smoothstep(.02,.42,y));
        gl_FragColor=vec4(c,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const m = new THREE.Mesh(new THREE.SphereGeometry(400, 32, 20), mat);
  m.renderOrder = -10; m.frustumCulled = false;
  return m;
}
