// キャラクター用の材質。aMat=[粗さ, 金属らしさ, 発光, チーム色] を頂点から受け取り、1回の描画で全部の質感を出す。
// 輪郭のチーム色、被弾、無敵、透明化、撃破の演出もここで付ける。
import * as THREE from 'three';
import { withAO } from './ao.js';

// 敵だけに足す縁の光。背景に紛れやすいステージ（神社）で、main.js が色を入れる
export const EDGE = { uEdge: { value: new THREE.Vector3() } };
export const suitUniforms = (color, rim) => ({ uTeam: { value: new THREE.Color(color) }, uHit: { value: 0 }, uGone: { value: 0 }, uBase: { value: 0 }, uRim: { value: rim }, uGuard: { value: 0 }, uVis: { value: 1 } });
export function suitMaterial(U) {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 1, envMapIntensity: 1.15 });
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, U, EDGE);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aMat;varying vec3 vWp,vBp;varying vec4 vMt;').replace('#include <fog_vertex>', '#include <fog_vertex>\nvWp=(modelMatrix*vec4(transformed,1.)).xyz;vBp=position;vMt=aMat;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
varying vec3 vWp,vBp;varying vec4 vMt;uniform vec3 uTeam;uniform float uHit,uGone,uBase,uRim,uGuard,uVis;uniform vec3 uEdge;
float hh(vec3 p){return fract(sin(dot(floor(p*26.),vec3(12.9,78.2,37.7)))*43758.5);}
float h3(vec3 p){p=fract(p*.3183+.1);p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
float vn(vec3 x){vec3 i=floor(x),f=fract(x);f=f*f*(3.-2.*f);return mix(mix(mix(h3(i),h3(i+vec3(1,0,0)),f.x),mix(h3(i+vec3(0,1,0)),h3(i+vec3(1,1,0)),f.x),f.y),mix(mix(h3(i+vec3(0,0,1)),h3(i+vec3(1,0,1)),f.x),mix(h3(i+vec3(0,1,1)),h3(i+vec3(1,1,1)),f.x),f.y),f.z);}`)
      .replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\nfloat dq=hh(vWp)*.6+(vWp.y-uBase)*.35-uGone*1.5+.02;if(uGone>0.&&dq<0.)discard;if(uVis<1.&&fract(52.98*fract(dot(floor(gl_FragCoord.xy),vec2(.06711,.00584))))>uVis)discard;')
      // 塗装のむら、足元の汚れ、布の織り目
      .replace('#include <color_fragment>', `#include <color_fragment>
float near=smoothstep(14.,5.,length(vViewPosition)),n1=vn(vBp*19.+3.),n2=near>0.?vn(vBp*95.):.5;
float fab=smoothstep(.85,.9,vMt.x),pnt=1.-fab;
diffuseColor.rgb*=mix(vec3(1.),uTeam*1.05,vMt.w*(1.-vMt.z*.8));
diffuseColor.rgb*=.86+.22*n1+.1*(n2-.5)*near;
diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*.5+vec3(.03,.026,.022),pnt*smoothstep(.42,.0,vBp.y)*smoothstep(.35,.75,n1)*.6);
if(fab>0.)diffuseColor.rgb*=1.-fab*near*.3*(.5+.5*sin((vBp.y+vBp.x*.6)*720.))*(.5+.5*sin((vBp.y-vBp.x*.6+vBp.z*.5)*720.));`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=clamp(vMt.x+(n1-.5)*.26*pnt+(n2-.5)*.14*near*pnt,.06,1.);')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor=vMt.y;')
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance+=uTeam*(vMt.z>.5?2.4:vMt.z);')
      .replace('#include <opaque_fragment>', `float fr=1.-clamp(dot(normal,normalize(vViewPosition)),0.,1.),rm=fr*fr*fr;outgoingLight+=diffuseColor.rgb*fab*fr*fr*.35;outgoingLight+=uTeam*rm*uRim;if(uRim>1.2)outgoingLight+=uEdge*(fr*fr+.06);outgoingLight+=vec3(1.3,1.,.9)*uHit*(.25+rm);outgoingLight+=vec3(.5,.9,1.6)*uGuard*(rm*1.6+.12);
if(uGone>0.)outgoingLight+=uTeam*4.*smoothstep(.14,0.,dq);\n#include <opaque_fragment>`);
  };
  return withAO(m, false);
}
