// オープンワールドの材質。時刻で変わる光と空気の色を、全部の材質で共有する。
// 建物=solid 葉=leaf 文字の板=board 地面=ground 水=water 空=sky 草=grass
import * as THREE from 'three';
import { LAY, SIZE } from './roam-tex.js';
import { HALF, WATER } from './field.js';

const v3 = (x = 0, y = 0, z = 0) => ({ value: new THREE.Vector3(x, y, z) }), c3 = () => ({ value: new THREE.Color() }), f1 = (v = 0) => ({ value: v }), K = (1 / (HALF * 2)).toFixed(7);
// 共有する値。t=時間 night=夜の深さ fog=[遠くのかすみ, 低い所のもや, 雲の量]
export const U = { tLay: f1(null), tNrm: f1(null), tNoi: f1(null), tCtl: f1(null), tLit: f1(null), tWay: f1(null), tHgt: f1(null), uT: f1(0), uNight: f1(0), uGlow: f1(1), uFog: v3(0.0052, 0.004, 0.5), uHor: c3(), uGlo: c3(), uMid: c3(), uZen: c3(), uSunC: c3(), uSunD: v3(0, 1, 0), uMoon: v3(0, 1, 0), uEye: v3(), uLow: f1(0), uCast: f1(1) };
export const AIR = `uniform vec3 uHor,uGlo,uSunD,uFog;
vec3 airy(vec3 c,vec3 w){vec3 v=w-cameraPosition;float L=length(v);v/=L;float a=L*uFog.x,f=exp(-a*a)*exp(-L*uFog.y*smoothstep(6.,-1.,w.y)),s=.5+.5*dot(v,uSunD);return mix(mix(uHor,uGlo,s*s*s*s),c,f);}`;
export const HASH = `float hs(vec2 p){p=fract(p*vec2(.1031,.1030));p+=dot(p,p.yx+33.33);return fract((p.x+p.y)*p.x);}`;
export const SKY = `uniform vec3 uMid,uZen;
vec3 heaven(vec3 q){float y=max(q.y,0.),w=clamp(.5+.5*dot(normalize(q.xz+vec2(1e-4)),normalize(uSunD.xz+vec2(1e-4))),0.,1.);vec3 h=mix(uHor,uGlo,w*w);return mix(mix(h,uMid,smoothstep(0.,.26,y)),uZen,smoothstep(.14,.86,y));}`;
// 仕上げ。かすみをかけてから、画面の色に直す。three.js のかすみは使わない
const finish = (s, w = 'vW') => { s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', `#include <opaque_fragment>\ngl_FragColor.rgb=airy(gl_FragColor.rgb,${w});`).replace('#include <fog_fragment>', ''); };

// 動く部品の置き場所。1行が1つの部品で、[行列の3行, 色と光の強さ, 頭の上のふさがり]
const PART = 'attribute float part;uniform highp sampler2D tPart;vec4 pq(int i){return texelFetch(tPart,ivec2(i,int(part+.5)),0);}mat4 pm(){vec4 a=pq(0),b=pq(1),c=pq(2);return mat4(a.x,b.x,c.x,0.,a.y,b.y,c.y,0.,a.z,b.z,c.z,0.,a.w,b.w,c.w,1.);}';
export function partDepth(tPart) { const m = new THREE.MeshDepthMaterial(); m.onBeforeCompile = s => { s.uniforms.tPart = tPart; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\n' + PART).replace('#include <begin_vertex>', 'vec3 transformed=(pm()*vec4(position,1.)).xyz;'); }; m.customProgramCacheKey = () => 'roam-part'; return m; }
// 建物、岩、乗り物など、光を通さないもの全部。頂点の skin=[模様の番号, ざらつき, 金属, 光] tone=[色3つ, 足もとの高さ] normal4=[法線, 頭の上のふさがり]
export function solid(low, tPart) {
  const m = low ? new THREE.MeshLambertMaterial() : new THREE.MeshStandardMaterial(); m.onBeforeCompile = s => {
    Object.assign(s.uniforms, U, tPart && { tPart }); s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>
attribute vec4 tone,skin,normal4;varying vec2 vU,vH;varying vec3 vT,vW;flat varying vec4 vS;${tPart ? PART : ''}`).replace('#include <beginnormal_vertex>', tPart ? 'mat4 pM=pm();vec3 objectNormal=mat3(pM)*normal4.xyz;' : 'vec3 objectNormal=normal4.xyz;').replace('#include <begin_vertex>', tPart ? 'vec3 transformed=(pM*vec4(position,1.)).xyz;' : '#include <begin_vertex>')
      .replace('#include <fog_vertex>', 'vU=uv;vT=tone.rgb*tone.rgb*2.;vS=skin;vH=vec2(tone.a*51.,normal4.w);vW=(modelMatrix*vec4(transformed,1.)).xyz;' + (tPart ? '{vec4 q=pq(3);vT*=q.rgb;vH.y=pq(4).x;vS.w=vS.w<.5?0.:vS.w<127.5?clamp(vS.w*q.a,.6,127.):128.+clamp((vS.w-128.)*q.a,0.,127.);}' : ''));
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
uniform sampler2DArray tLay,tNrm;uniform sampler2D tLit,tNoi;uniform float uNight,uGlow,uCast;varying vec2 vU,vH;varying vec3 vT,vW;flat varying vec4 vS;float gA,gC;vec3 gN;${AIR}${HASH}`)
      .replace('#include <map_fragment>', `gN=inverseTransformDirection(normalize(vNormal),viewMatrix);vec4 tx=texture(tLay,vec3(vU,vS.x));diffuseColor.rgb*=tx.rgb*vT;
float up=smoothstep(.4,.85,gN.y),lo=1.-smoothstep(0.,1.7,vH.x);gA=(1.-.5*lo*lo*(1.-up))*(1.-.42*smoothstep(-.3,-.9,gN.y));gC=clamp(vH.y,0.,1.);
{float n=texture2D(tNoi,vec2(vW.x+vW.z,vW.y*.8+vW.z*.3)*.045).r;diffuseColor.rgb*=.84+.32*n;diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*vec3(.62,.54,.42),lo*(1.-up)*smoothstep(.25,.75,n)*.8);}`)
      .replace('#include <emissivemap_fragment>', `{float g=vS.w,e=g<.5?0.:g<127.5?g/32.:(g-128.)/32.*uNight;if(e>0.){totalEmissiveRadiance+=vT*tx.rgb*e*uGlow;diffuseColor.rgb*=g>127.5?1.:.4;}
if(vS.x>${LAY.f0 - 0.5}&&vS.x<${LAY.f2 + 0.5}){vec2 c=floor(vU*vec2(6.,4.));float r=hs(c+floor(vS.w)+.5);vec3 k=r<.5?vec3(1.,.62,.28):r<.72?vec3(1.,.82,.56):r<.9?vec3(.36,.8,1.):vec3(1.,.42,.78);totalEmissiveRadiance+=k*tx.a*tx.a*uNight*(1.1+r);}
vec4 lamp=texture2D(tLit,(vW.xz+gN.xz*.5)*${K}+.5);float tp=lamp.a*76.5;totalEmissiveRadiance+=diffuseColor.rgb*lamp.rgb*lamp.rgb*4.*mix(.12+.88*uNight,1.,gC*.6)*smoothstep(tp,tp-.5,vH.x)/(1.+vH.x*vH.x*.05);}`)
      .replace('#include <aomap_fragment>', `reflectedLight.indirectDiffuse*=gA*(1.-.5*gC);reflectedLight.directDiffuse*=(.55+.45*gA)*(1.-gC*uCast);
#ifdef STANDARD
reflectedLight.indirectSpecular*=gA*(1.-.75*gC);reflectedLight.directSpecular*=1.-gC*uCast;
#endif`);
    if (!low) s.fragmentShader = s.fragmentShader.replace('#include <roughnessmap_fragment>', 'vec4 nr=texture(tNrm,vec3(vU,vS.x));float roughnessFactor=clamp(vS.y/255.*(.55+nr.b*.62),.05,1.);').replace('#include <metalnessmap_fragment>', 'float metalnessFactor=vS.z/255.;')
      .replace('#include <normal_fragment_maps>', `{vec3 dp=dFdx(-vViewPosition),dq=dFdy(-vViewPosition);vec2 du=dFdx(vU),dv=dFdy(vU);vec3 a=cross(dq,normal),b=cross(normal,dp),t=a*du.x+b*dv.x,c=a*du.y+b*dv.y;float d=max(dot(t,t),dot(c,c)),k=d==0.?0.:inversesqrt(d);vec2 q=(nr.xy*2.-1.)*faceDirection;normal=normalize(t*k*q.x+c*k*q.y+normal*sqrt(max(1.-dot(q,q),.05)));}`);
    finish(s);
  }; m.customProgramCacheKey = () => 'roam-solid' + low + !!tPart; return m;
}
// 葉。風でゆれ、逆光で透ける。遠くでも葉が痩せないよう、縮小した絵ほど濃くする
export function leaf(low, map) {
  const m = low ? new THREE.MeshLambertMaterial({ map, side: THREE.DoubleSide, alphaTest: 0.42 }) : new THREE.MeshStandardMaterial({ map, side: THREE.DoubleSide, alphaTest: 0.42, roughness: 0.8 }); m.onBeforeCompile = s => {
    Object.assign(s.uniforms, U); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 tone,skin,normal4;varying vec3 vT,vW;uniform float uT;').replace('#include <beginnormal_vertex>', 'vec3 objectNormal=normal4.xyz;')
      .replace('#include <begin_vertex>', `vec3 transformed=position;float sw=smoothstep(.5,6.,tone.a*51.);vec3 o=(modelMatrix*vec4(position,1.)).xyz;transformed.x+=(sin(uT*1.3+o.x*.5+o.z*.8)*.08+sin(uT*3.1+o.x*2.3+o.y*1.7)*.02)*sw;transformed.z+=cos(uT*1.05+o.x*.7-o.y*.6)*.07*sw;`).replace('#include <fog_vertex>', 'vT=tone.rgb*tone.rgb*2.;vW=(modelMatrix*vec4(transformed,1.)).xyz;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vT,vW;uniform sampler2D tLit;uniform float uNight;uniform vec3 uSunC;${AIR}`)
      .replace('#include <map_fragment>', '#include <map_fragment>\ndiffuseColor.rgb=min(diffuseColor.rgb/max(sampledDiffuseColor.a,.3),vec3(1.))*vT;{vec2 g=fwidth(vMapUv)*vec2(1024.,512.);diffuseColor.a*=1.+max(0.,log2(g.x*g.y)*.5)*.3;}')
      .replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nnormal=normalize(vNormal);')
      .replace('#include <emissivemap_fragment>', `{float b=max(dot(normalize(vW-cameraPosition),uSunD),0.);totalEmissiveRadiance+=diffuseColor.rgb*uSunC*(.07+.34*b*b*b);vec3 l=texture2D(tLit,vW.xz*${K}+.5).rgb;totalEmissiveRadiance+=diffuseColor.rgb*l*l*2.6*uNight;}`);
    finish(s);
  }; m.customProgramCacheKey = () => 'roam-leaf' + low; return m;
}
// 文字の板。skin.x=いつも光る強さ（32 で 1） skin.y=夜に強まるネオン
export function board(low, map, o = {}) {
  const m = new THREE.MeshLambertMaterial({ map, alphaTest: 0.35, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, ...o }); m.onBeforeCompile = s => {
    Object.assign(s.uniforms, U); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 tone,skin,normal4;varying vec3 vT,vW;flat varying vec2 vS;').replace('#include <beginnormal_vertex>', 'vec3 objectNormal=normal4.xyz;').replace('#include <fog_vertex>', 'vT=tone.rgb*tone.rgb*2.;vS=skin.xy;vW=(modelMatrix*vec4(transformed,1.)).xyz;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vT,vW;flat varying vec2 vS;uniform float uNight;uniform sampler2D tLit;${AIR}`).replace('#include <map_fragment>', '#include <map_fragment>\ndiffuseColor.rgb*=vT;')
      .replace('#include <emissivemap_fragment>', `totalEmissiveRadiance+=diffuseColor.rgb*vS.x/32.*mix(1.,mix(.55,1.35,uNight),vS.y);{vec3 l=texture2D(tLit,vW.xz*${K}+.5).rgb;totalEmissiveRadiance+=diffuseColor.rgb*l*l*3.*uNight*(1.-step(1.,vS.x));}if(vS.x>0.)diffuseColor.rgb*=.35;`); finish(s);
  }; m.customProgramCacheKey = () => 'roam-board' + low; return m;
}
// 足して光らせるもの。明かりの下の丸い光、光の柱
export function air(map) {
  return new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, uniforms: { ...U, map: { value: map } },
    vertexShader: 'attribute vec4 tone,skin;varying vec2 u;varying vec3 c,w;uniform float uNight;void main(){u=uv;w=(modelMatrix*vec4(position,1.)).xyz;c=tone.rgb*tone.rgb*2.*(skin.y>.5?uNight:mix(.35,1.,uNight));gl_Position=projectionMatrix*viewMatrix*vec4(w,1.);}',
    fragmentShader: 'varying vec2 u;varying vec3 c,w;uniform sampler2D map;uniform vec3 uFog;void main(){float d=length(w-cameraPosition),L=d*uFog.x;gl_FragColor=vec4(c*texture2D(map,u).a*exp(-L*L)*(.25+.75*smoothstep(2.,14.,d)),1.);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}' });
}

// 地面。草、林の土、砂、岩、道を、地図の絵(tCtl, tWay)と傾きで混ぜる
export function ground(low) {
  const L = k => LAY[k] + '.', S = k => (1 / SIZE[LAY[k]]).toFixed(4), m = low ? new THREE.MeshLambertMaterial() : new THREE.MeshStandardMaterial({ roughness: 0.95, metalness: 0 }); m.onBeforeCompile = s => {
    Object.assign(s.uniforms, U); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vW,vG;').replace('#include <fog_vertex>', 'vW=(modelMatrix*vec4(transformed,1.)).xyz;vG=normal;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
uniform sampler2DArray tLay,tNrm;uniform sampler2D tCtl,tLit,tWay,tNoi;uniform float uNight,uT;varying vec3 vW,vG;vec4 gCt;vec3 gE;vec2 gB;float gR;${AIR}${HASH}
vec4 lay(float l,vec2 p){return texture(tLay,vec3(p,l));}
#ifdef STANDARD
vec2 bump(float l,vec2 p){return texture(tNrm,vec3(p,l)).xy*2.-1.;}
#else
vec2 bump(float l,vec2 p){return vec2(0.);}
#endif`).replace('#include <map_fragment>', `
vec2 P=vW.xz,M=P*${K}+.5;vec3 Ng=normalize(vG);gCt=texture2D(tCtl,M);vec4 rd=texture2D(tWay,M);{vec2 e=step(abs(M-.5),vec2(.4985));float q=e.x*e.y;gCt=mix(vec4(.8,smoothstep(1.,-.6,vW.y),1.,.9),gCt,q);rd=mix(vec4(50.,0.,0.,0.),rd,q);}vec3 nz=texture2D(tNoi,P*.0137).rgb,nf=texture2D(tNoi,P*.083+.3).rgb;gE=vec3(0.);
float big=nz.r,mid=nf.g,far=smoothstep(14.,70.,length(vViewPosition));
vec3 c=lay(${L('grass')},P*${S('grass')}).rgb;c=mix(c,lay(${L('grass')},P*${(1 / 11.3).toFixed(4)}+.37).rgb*1.02,.35+.4*far);
c=mix(c,vec3(dot(c,vec3(.33,.55,.12))),.22)*mix(vec3(.86,.96,.66),vec3(1.34,1.1,.74),smoothstep(.25,.8,big*.7+mid*.45))*mix(.92,1.1,nz.g);gB=bump(${L('grass')},P*${S('grass')})*.8;gR=.95;
float bare=1.-gCt.a;
{float k=smoothstep(.3,.62,gCt.r+(mid-.5)*.5);if(k>.01){c=mix(c,lay(${L('needle')},P*${S('needle')}).rgb*mix(vec3(.86,.9,.7),vec3(1.2,1.,.8),big),k);gB=mix(gB,bump(${L('needle')},P*${S('needle')}),k);}}
{float k=smoothstep(.42,.7,bare+(mid-.5)*.55);if(k>.01){c=mix(c,lay(${L('dirt')},P*${S('dirt')}).rgb*vec3(1.02,.98,.9),k);gB=mix(gB,bump(${L('dirt')},P*${S('dirt')}),k);}}
{float k=smoothstep(.35,.6,gCt.g+(mid-.5)*.3);if(k>.01){float wet=smoothstep(.75,-.35,vW.y+.35*mid);vec3 g=mix(lay(${L('sand')},P*${S('sand')}).rgb,lay(${L('gravel')},P*${S('gravel')}).rgb*.9,smoothstep(.1,.4,length(rd.ba)));c=mix(c,g*mix(1.,.5,wet),k);gB=mix(gB,bump(${L('sand')},P*${S('sand')}),k);gR=mix(gR,.35,k*wet);}}
{float k=smoothstep(.83,.7,Ng.y+(mid-.5)*.16);if(k>.01){vec3 an=abs(Ng);float x=smoothstep(-.15,.15,an.x-an.z),sz=${S('rock')};vec2 a=vec2(P.y,vW.y),b=vec2(P.x,vW.y),wa=vec2(nz.g,mid)*.5;vec3 r=mix(lay(${L('rock')},b*sz+wa).rgb,lay(${L('rock')},a*sz+wa).rgb,x),r2=mix(lay(${L('rock')},b*sz*.23+.4).rgb,lay(${L('rock')},a*sz*.23+.4).rgb,x);
float h=dot(r,vec3(.33)),h2=dot(r2,vec3(.33)),st=texture2D(tNoi,vec2(vW.y*.061+big*.35,dot(P,vec2(.0031,.0027)))).g;r=mix(vec3(h),r,.8)*(.34+1.35*h2)*mix(vec3(.62,.6,.6),vec3(1.06,.94,.8),st);r=mix(r,r*vec3(.62,.76,.44),smoothstep(.42,.7,big*.6+mid*.4)*smoothstep(.1,.62,Ng.y)*.85);
c=mix(c,r,k);gB=mix(gB,mix(bump(${L('rock')},b*sz+wa),bump(${L('rock')},a*sz+wa),x)*1.1,k);}}
{float d=abs(rd.r),tr=step(2.,rd.g),e=mix(3.1,1.9,tr)+(mid-.5)*mix(1.5,2.2,tr),k=smoothstep(e+mix(.35,.9,tr),e-mix(.25,.7,tr),d);if(k>.01){if(tr>.5){vec3 r=mix(lay(${L('gravel')},P*${S('gravel')}).rgb*vec3(.98,.9,.76),lay(${L('dirt')},P*${S('dirt')}).rgb*1.12,smoothstep(.3,.62,mid*.7+.35*smoothstep(.55,.0,abs(d-.85))));c=mix(c,r,k*.92);gB=mix(gB,bump(${L('gravel')},P*${S('gravel')}),k);gR=mix(gR,.9,k);}
else{vec2 q=P*${S('road')};vec3 r=lay(${L('road')},q).rgb*mix(.92,1.14,big);float crk=smoothstep(.62,.78,nf.r*.6+nf.b*.35+nz.g*.25);r=mix(r,c*.92,crk*.75);
r=mix(r,vec3(.62,.64,.62),smoothstep(.1,.05,abs(d-2.55))*(1.-crk)*smoothstep(.35,.6,mid)*.7);float dot_=smoothstep(.16,.09,abs(d-2.15))*smoothstep(.17,.09,abs(rd.g));r=mix(r,vec3(.08,.1,.12),dot_*.8);c=mix(c,r,k);gE+=vec3(.16,.95,1.25)*smoothstep(.1,.04,abs(d-2.15))*smoothstep(.1,.04,abs(rd.g))*(.25+2.6*uNight)*k;gB=mix(gB,bump(${L('road')},q)*.7,k);gR=mix(gR,.8,k);}}}
diffuseColor.rgb*=c;`).replace('#include <emissivemap_fragment>', `{vec3 l=texture2D(tLit,M).rgb;totalEmissiveRadiance+=gE+diffuseColor.rgb*l*l*4.6*(.08+.92*uNight);}`)
      .replace('#include <aomap_fragment>', `reflectedLight.indirectDiffuse*=gCt.b;reflectedLight.directDiffuse*=mix(.72,1.,gCt.b);\n#ifdef STANDARD\nreflectedLight.indirectSpecular*=gCt.b*.6;\n#endif`);
    if (!low) s.fragmentShader = s.fragmentShader.replace('#include <roughnessmap_fragment>', 'float roughnessFactor=gR;').replace('#include <normal_fragment_maps>', `{float f=smoothstep(60.,10.,length(vViewPosition));vec3 n=normalize(Ng+vec3(gB.x,0.,gB.y)*f);normal=normalize((viewMatrix*vec4(n,0.)).xyz);}`);
    finish(s);
  }; m.customProgramCacheKey = () => 'roam-ground' + low; return m;
}
// 水。浅い所は底が透けて見え、深い所は空を映す。岸に細い泡。川は流れの向きに動く
export function water(low) {
  return new THREE.ShaderMaterial({ uniforms: U, vertexShader: 'varying vec3 w;void main(){vec4 q=modelMatrix*vec4(position,1.);w=q.xyz;gl_Position=projectionMatrix*viewMatrix*q;}',
    fragmentShader: `varying vec3 w;uniform sampler2DArray tLay;uniform sampler2D tNoi,tHgt,tWay,tLit;uniform float uT,uNight;uniform vec3 uSunC;${AIR}${SKY}${HASH}
vec2 wv(vec2 p){return texture2D(tNoi,p).ba*2.-1.;}
void main(){vec3 v=cameraPosition-w;float L=length(v);v/=L;vec2 M=w.xz*${K}+.5,in2=step(abs(M-.5),vec2(.5));float in1=in2.x*in2.y;float bed=mix(-6.,texture2D(tHgt,M).r,in1),dep=max(${WATER.toFixed(2)}-bed,0.);
vec4 way=texture2D(tWay,M);vec2 fl=way.ba*in1;float run=clamp(length(fl)*1.6,0.,1.),far=1./(1.+L*.03);
float a=fract(uT*.34),b=fract(uT*.34+.5);vec2 g=mix(wv(w.xz*.11-fl*a*.42),wv(w.xz*.11+.37-fl*b*.42),abs(a*2.-1.))*.5*run;
g+=(wv(w.xz*.043+vec2(uT*.011,uT*.006))*.5+wv(w.xz*.17-vec2(uT*.021,-uT*.016))*.42)*(1.-run*.45);g*=(.1+.24*far);
vec3 n=normalize(vec3(g.x,1.,g.y));float f=.03+.97*pow(1.-clamp(dot(v,n),0.,1.),5.);vec3 r=reflect(-v,n);r.y=abs(r.y);
vec3 sky=heaven(r);vec2 cu=r.xz/(r.y+.16);float cl=smoothstep(.5-.22*uFog.z,.95-.22*uFog.z,texture2D(tNoi,cu*.062+uT*.0011).r);sky=mix(sky,mix(uHor,uSunC*.3+uHor*.6,.5),cl*.5*smoothstep(.0,.2,r.y));
vec2 rp=w.xz-v.xz/max(v.y,.25)*min(dep,1.4)*.6+g*.8;vec3 deep=mix(vec3(.010,.062,.078),vec3(.022,.118,.118),exp(-dep*.35)),lit=uMid*.55+uSunC*(.10+.30*clamp(uSunD.y,0.,1.));
vec3 bot=texture(tLay,vec3(rp*.4,${LAY.gravel}.)).rgb*vec3(.62,.6,.5);vec3 ab=exp(-dep*vec3(1.5,.62,.55)*(1.+.8/max(v.y,.3)*.5));vec3 c=(bot*ab*.75+deep*1.9*(1.-ab))*lit*1.35;
sky=mix(sky,vec3(dot(sky,vec3(.25,.6,.15))),.22);c=mix(c,sky,f);float s=max(dot(r,uSunD),0.);c+=uSunC*(pow(s,900.)*9.+pow(s,90.)*.22)*smoothstep(-.02,.06,uSunD.y);
vec3 l=texture2D(tLit,M+g*.02).rgb*in1;c+=l*l*uNight*(.25+1.6*f);
float edge=dep-.05-.06*sin(uT*.9+w.x*.35+w.z*.28),fo=texture2D(tNoi,w.xz*.19-fl*uT*.06+g*.3).g;float foam=smoothstep(.26,.02,edge-fo*.16)*smoothstep(.3,.62,fo)+run*smoothstep(.72,.86,fo)*.35;c=mix(c,(uMid*.8+uSunC*.5)*.95,clamp(foam,0.,.8));
gl_FragColor=vec4(airy(c,w),1.);
#include <tonemapping_fragment>
#include <colorspace_fragment>
}` });
}
// 空。雲、太陽、月、星、そして空をまたぐ軌道リング
export function sky(low) {
  return new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, fog: false, uniforms: U, vertexShader: 'varying vec3 d;void main(){d=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);gl_Position.z=gl_Position.w;}',
    fragmentShader: `varying vec3 d;uniform sampler2D tNoi;uniform float uT,uNight;uniform vec3 uSunC,uMoon,uHor,uGlo,uSunD,uFog;${SKY}${HASH}
void main(){vec3 q=normalize(d);vec3 c=heaven(q);float y=max(q.y,0.),s=max(dot(q,uSunD),0.),day=1.-uNight;
c+=uSunC*(pow(s,8.)*.10+pow(s,60.)*.22+pow(s,420.)*.5)*smoothstep(-.12,.05,uSunD.y);
vec2 uv=q.xz/(y+.17);float st=0.;if(uNight>.02&&q.y>.02){vec2 p=q.xz/(y+.35)*96.,i=floor(p);float h=hs(i);vec2 o=fract(p)-.5-(vec2(hs(i+7.),hs(i+19.))-.5)*.6;st=step(.9,h)*smoothstep(.11*(.4+h*.0+hs(i+3.)),.0,length(o))*(.6+.4*sin(uT*2.+h*90.));vec3 mw=vec3(.30,.36,.62)*pow(max(1.-abs(dot(q,vec3(.45,.35,-.82))),0.),9.)*texture2D(tNoi,q.xz*.5).g;c+=(vec3(.86,.93,1.)*st*1.5+mw*.5)*uNight*smoothstep(.02,.3,q.y);}
float md=dot(q,uMoon);if(md>.99){float k=smoothstep(.9978,.99815,md);vec2 mp=(q-uMoon*md).xy*9.;vec3 mn=vec3(.95,.94,.86)*(.62+.55*texture2D(tNoi,mp*.35+.2).r);c=mix(c+mn*k*.13*day,mn*1.25,k*uNight);}c+=vec3(.30,.36,.52)*pow(max(md,0.),90.)*.35*uNight;
{vec3 rn=normalize(vec3(.30,.52,-.80));float e=dot(q,rn)-.0,w=.0052,k=smoothstep(w,w*.45,abs(e));float a=atan(q.x,dot(q,normalize(cross(rn,vec3(1.,0.,0.)))))*60.;float seg=.72+.28*step(.14,fract(a*.5)),lt=step(.86,fract(a*2.))*step(abs(e),.0015);vec3 rc=mix(heaven(q)*1.1+vec3(.16,.2,.22)*day,vec3(.34,.46,.62),.35+.3*uNight)*seg;c=mix(c,rc,k*(.55+.25*uNight)*smoothstep(-.02,.16,q.y));c+=vec3(.5,.95,1.2)*(lt*1.6+smoothstep(.03,.0,abs(e))*.10)*(.12+uNight)*smoothstep(0.,.2,q.y);}
if(q.y>.0){float n=texture2D(tNoi,uv*.058+vec2(uT*.0011,uT*.0004)).r,n2=texture2D(tNoi,uv*.19-vec2(uT*.0016,0.)).g,dn=n*.72+n2*.34,th=.60-.24*uFog.z,k=smoothstep(th,th+.26,dn)*smoothstep(.0,.16,q.y);
vec2 to=normalize(uSunD.xz+vec2(1e-3))*.05;float n3=texture2D(tNoi,uv*.058+vec2(uT*.0011,uT*.0004)+to*.34).r;float lit=clamp(.55+(n-n3)*3.4+(1.-k)*.25,0.,1.);
vec3 dk=mix(uMid*.72+uHor*.22,uHor*.55,.35),li=uSunC*.34*smoothstep(-.1,.1,uSunD.y)+uHor*.62+uGlo*.12+vec3(.02,.03,.05)*uNight;vec3 cc=mix(dk,li,lit)+uSunC*pow(s,14.)*.35*(1.-k*.6);c=mix(c,cc,k*.92);
float ci=texture2D(tNoi,vec2(uv.x*.02+uv.y*.011,uv.y*.11)+uT*.0003).g;c=mix(c,li*1.02,smoothstep(.55,.95,ci)*.3*smoothstep(.06,.4,q.y)*(1.-k));}
c+=uSunC*9.*smoothstep(.99935,.9997,s)*smoothstep(-.03,.02,uSunD.y)*(1.-smoothstep(.3,.9,texture2D(tNoi,uv*.058+vec2(uT*.0011,uT*.0004)).r)*.6);
gl_FragColor=vec4(c,1.);
#include <tonemapping_fragment>
#include <colorspace_fragment>
}` });
}
// 足もとの草。カメラのまわりだけに、同じ株をくり返し並べる。seat=[場所2つ, 乱数]
export function blades(span) {
  const u = { ...U, uSpan: f1(span) }, m = new THREE.MeshLambertMaterial({ side: THREE.DoubleSide }); m.userData.U = u; m.onBeforeCompile = s => {
    Object.assign(s.uniforms, u); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 seat;uniform sampler2D tCtl,tHgt,tNoi,tWay;uniform float uT,uSpan;uniform vec3 uEye;varying vec3 vT,vW;').replace('#include <beginnormal_vertex>', 'vec3 objectNormal=vec3(0.,1.,0.);')
      .replace('#include <begin_vertex>', `vec2 c=seat.xy*uSpan,p=c+floor((uEye.xz-c)/uSpan+.5)*uSpan,M=p*${K}+.5;vec4 ct=texture2D(tCtl,M);vec3 nz=texture2D(tNoi,p*.0137).rgb;float mid=texture2D(tNoi,p*.083+.3).g,rd=abs(texture2D(tWay,M).r),r=fract(seat.z*37.7),d=distance(p,uEye.xz)/(uSpan*.5);
float thick=ct.a*(1.-smoothstep(.3,.6,ct.r)*.85)*(1.-smoothstep(.3,.55,ct.g))*smoothstep(2.9,4.4,rd+mid),k=step(seat.z,thick)*smoothstep(1.,.72,d)*(.45+.75*r)*(.7+.7*mid);
float a=seat.z*811.,cs=cos(a),sn=sin(a),y=position.y;vec2 q=mat2(cs,-sn,sn,cs)*position.xz*(.55+.45*k);float w=sin(uT*1.5+p.x*.32+p.y*.24)*.5+sin(uT*3.3+p.x*.9-p.y*.7)*.2;vec2 push=p-uEye.xz;float near=smoothstep(.9,.2,length(push))*step(abs(uEye.y-1.6-texture2D(tHgt,M).r),1.2);
q+=(vec2(w*.16,w*.09)+normalize(push+1e-3)*near*.5)*y*y;vec3 transformed=vec3(p.x+q.x,texture2D(tHgt,M).r-.04+y*k*.62*(1.-near*.5),p.y+q.y)*step(.01,k);
vT=mix(vec3(.86,.96,.66),vec3(1.34,1.1,.74),smoothstep(.25,.8,nz.r*.7+mid*.45))*mix(.92,1.1,nz.g)*vec3(.150,.198,.072)*(.62+1.25*y*(.7+.6*r));vW=transformed;`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vT,vW;uniform sampler2D tCtl,tLit;uniform float uNight;uniform vec3 uSunC;${AIR}`).replace('#include <map_fragment>', 'diffuseColor.rgb=vT;').replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nnormal=normalize(vNormal);')
      .replace('#include <emissivemap_fragment>', `{float b=max(dot(normalize(vW-cameraPosition),uSunD),0.);vec3 l=texture2D(tLit,vW.xz*${K}+.5).rgb;totalEmissiveRadiance+=vT*(uSunC*b*b*.3+l*l*4.6*uNight);}`).replace('#include <aomap_fragment>', `reflectedLight.indirectDiffuse*=texture2D(tCtl,vW.xz*${K}+.5).b;`); finish(s);
  }; m.customProgramCacheKey = () => 'roam-grass'; return m;
}
// 反射の写しを撮るための空。色だけの簡単なもの
export const SKYBOX = () => new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, uniforms: U, vertexShader: 'varying vec3 d;void main(){d=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: `varying vec3 d;uniform vec3 uSunC,uHor,uGlo,uSunD;${SKY}
void main(){vec3 q=normalize(d);float s=max(dot(q,uSunD),0.);gl_FragColor=vec4(heaven(q)+uSunC*(pow(s,12.)*.5+pow(s,180.)*5.),1.);}` });
