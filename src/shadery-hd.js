/*
Adapted functions from GLSL Studies by Gökay Aydoğan.
https://github.com/gokayfem/glsl-studies/blob/main/credit.md
MIT License

Copyright (c) 2026 Gökay Aydoğan

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.

## David Hoskins — Hash without Sine

Variants of this hash appear in the sculpt and material common layers, the fur, fibre, leaf and terrain studies identified in the per-file credits, and the following study-union shaders. These are mechanical 11, construction 01–09, textiles 05–14, wear 10–16, liquids 01–15, ice 01–11, plants 01–16 and animal 01–02, plus 136 standalone studies across the expansion collections (`deformation` 04–10, `skin`, `ceramics`, `food`, `granular`, `thermal`, `metals`, `foams`, `electronics`, `fungi_marine`, `urban`, `vfx_palette`, `vfx_stylized`, `vfx_realistic`, and `vfx_animated`) and [`volumes/lib/41_sparse_fog_sun_shaft.glsl`](credit.md#shader-volumes-lib-41-sparse-fog-sun-shaft). The [per-file credits](credit.md) identify each use. [Original shader](https://www.shadertoy.com/view/4djSRW) · [Published copy with notice](https://github.com/dartmouth-vcl/sparse-conv-gpis-shadertoy/blob/master/hash.glsl)

```text
Copyright (c)2014 David Hoskins.

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```

## Krzysztof Narkowicz — ACES Filmic Tone Mapping Curve

The eleven fibre studies, eleven leaf studies, fur studies 01–09, mechanical studies 01–10, plant studies 16–17, 143 standalone studies across the expansion collections, and [`volumes/lib/41_sparse_fog_sun_shaft.glsl`](credit.md#shader-volumes-lib-41-sparse-fog-sun-shaft) use Narkowicz’s five-coefficient fit. The author offers the implementation under CC0 or MIT. GLSL Studies uses this curve under the [CC0 dedication](https://creativecommons.org/publicdomain/zero/1.0/). [Author’s publication and terms](https://knarkowicz.wordpress.com/2016/01/06/aces-filmic-tone-mapping-curve/)

## Jorge Jimenez — Interleaved Gradient Noise

The following 11 standalone studies use Jorge Jimenez’s Interleaved Gradient Noise (`fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715))))`) for low-discrepancy raymarching jitter, presented in *"Next Generation Post Processing in Call of Duty: Advanced Warfare"* (SIGGRAPH 2014). [Presentation slides](http://www.iryoku.com/next-generation-post-processing-in-call-of-duty-advanced-warfare)

[`thermal/lib/04_laminar_to_turbulent_candle_flame.glsl`](credit.md#shader-thermal-lib-04-laminar-to-turbulent-candle-flame) · [`vfx_palette/lib/03_arcane_blink_teleport_burst.glsl`](credit.md#shader-vfx_palette-lib-03-arcane-blink-teleport-burst) · [`vfx_realistic/lib/01_fuel_air_fireball_explosion.glsl`](credit.md#shader-vfx_realistic-lib-01-fuel-air-fireball-explosion) · [`vfx_realistic/lib/03_c4_shockwave_condensation_dome.glsl`](credit.md#shader-vfx_realistic-lib-03-c4-shockwave-condensation-dome) · [`vfx_realistic/lib/04_napalm_ground_fire_wall.glsl`](credit.md#shader-vfx_realistic-lib-04-napalm-ground-fire-wall) · [`vfx_realistic/lib/05_smoke_grenade_volumetric_plume.glsl`](credit.md#shader-vfx_realistic-lib-05-smoke-grenade-volumetric-plume) · [`vfx_realistic/lib/07_artillery_dirt_geyser_impact.glsl`](credit.md#shader-vfx_realistic-lib-07-artillery-dirt-geyser-impact) · [`vfx_realistic/lib/10_phosphorus_airburst_tendrils.glsl`](credit.md#shader-vfx_realistic-lib-10-phosphorus-airburst-tendrils) · [`vfx_realistic/lib/11_bent_duct_smoke.glsl`](credit.md#shader-vfx_realistic-lib-11-bent-duct-smoke) · [`vfx_animated/lib/01_charge_and_release_energy_nova.glsl`](credit.md#shader-vfx_animated-lib-01-charge-and-release-energy-nova) · [`vfx_animated/lib/03_propagating_flame_wave_corridor.glsl`](credit.md#shader-vfx_animated-lib-03-propagating-flame-wave-corridor)

*/
/* WebGL 2 programs. Lighting and reflections are computed in linear light. */
(() => {
  "use strict";
  const head = `#version 300 es
precision highp float;
precision highp int;
#define COURSE ${CoastTrack.id}
`;
  const screen =
    head +
    `out vec2 uv;
void main(){
  vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2);
  uv=p; gl_Position=vec4(p*2.-1.,0.,1.);
}`;
  // The footprint stays on the pavement as tread vertices spin through it.
  // Both the depth and colour passes use the same deformation.
  const wheelPatch = `
uniform vec4 tyrePlane;
layout(location=4) in vec4 aBones;
uniform mat4 bones[18];
// Unskinned VAOs have aBones.x == 0. Shared by depth and colour passes.
mat4 objectPose(){
  if(aBones.x<.5)return model;
  mat4 pair=bones[int(aBones.x)]*(1.-aBones.z)+bones[int(aBones.y)]*aBones.z;
  return model*(mat4(1.)*(1.-aBones.w)+pair*aBones.w);
}
vec3 worldVertex(mat4 m){
  vec3 p=(m*vec4(aPos,1.)).xyz;
  if(tyrePlane.w>0.){
    vec3 up=tyrePlane.xyz;
    float height=dot(up,p-model[3].xyz)+tyrePlane.w;
    float load=max(0.,.352-tyrePlane.w);
    float shoulder=smoothstep(.02,.103,abs(aPos.z))*(1.-smoothstep(.049,.137,height));
    p+=model[2].xyz*(sign(aPos.z)*load*.43*shoulder);
    // A soft 2 mm transition into the flat portion of the contact patch.
    float toe=clamp(.5-height*250.,0.,1.);
    p+=up*(max(0.,-height)+.002*min(toe,1.-toe)*min(toe,1.-toe));
  }
  return p;
}`;
  const geometry =
    head +
    `layout(location=0) in vec3 aPos;
layout(location=1) in vec3 aNormal;
layout(location=2) in vec3 aAlbedo;
layout(location=3) in vec2 aUV;
uniform mat4 model, vp;
${wheelPatch}
uniform int mat;
out vec3 wp, wn, local, tint, coatAxis;
out vec2 uv;
void main(){
  mat4 rigidPose=objectPose();
  wp=worldVertex(rigidPose); wn=mat3(rigidPose)*aNormal;
  coatAxis=mat3(rigidPose)[0];
  if(mat==33&&aUV.y>0.)
    coatAxis=mat3(rigidPose)*vec3(-cos(aUV.x),sin(aUV.x),0.);
  if(tyrePlane.w>0.) {
    vec3 up=tyrePlane.xyz;
    float h=dot(up,wp-model[3].xyz)+tyrePlane.w;
    // Coincident points on the embossed sidewall can have a zero tangent.
    // Avoid propagating a NaN into the HDR reflection and its mip levels.
    if(dot(wn,wn)<1e-10) wn=model[2].xyz*(aPos.z<0.?-1.:1.);
    wn=mix(-up,wn,smoothstep(.0001,.005,h));
  }
  local=aPos; tint=aAlbedo/255.; uv=aUV;
  gl_Position=vp*vec4(wp,1.);
}`;
  const depth =
    head +
    `layout(location=0) in vec3 aPos;
uniform mat4 model,vp;
${wheelPatch}
void main(){gl_Position=vp*vec4(worldVertex(objectPose()),1.);}`;
  const noise = `
float hash(vec2 p){
  vec3 q=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973));
  q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);
}
float noise2(vec2 p){
  vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f);
  return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);
}
float fbm(vec2 p){
  const mat2 turn=mat2(1.64,-1.18,1.18,1.64);
  float v=.50*noise2(p);p=turn*p+19.1;v+=.26*noise2(p);p=turn*p+7.3;
  v+=.14*noise2(p);p=turn*p+4.7;v+=.07*noise2(p);return v/.97;
}
`;
  const ray = `in vec2 uv; out vec4 outColor;
uniform vec3 right,up,forward,sun;
uniform vec2 lens;
vec3 rayDir(){vec2 p=(uv*2.-1.)*lens;return normalize(forward+right*p.x+up*p.y);}
`;
  const sky =
    head +
    ray +
    noise +
    `
uniform highp sampler3D volume;
float volumeNoise(vec3 p){return texture(volume,(p+.5)/64.).r;}
float density(vec3 p){
  float h=(p.y-1.25)/1.15;
  if(h<0.||h>1.)return 0.;
  vec3 q=p*vec3(.94,1.65,.94)+vec3(21.5,13.4,34.);
  float f=.54*volumeNoise(q)+.26*volumeNoise(q*2.04+4.3)+.13*volumeNoise(q*4.19+8.)+.07*volumeNoise(q*8.77+2.);
  float shape=smoothstep(0.,.19,h)*(1.-smoothstep(.45,1.,h));
  return max(0.,(f-.46)*4.1+shape*.48-.36)*shape;
}
void main(){
  vec3 d=rayDir();float h=max(d.y,0.), mu=max(dot(d,sun),0.);
  float west=pow(mu,5.), horizon=exp(-h*9.5);
  vec3 zenith=vec3(.015,.052,.095);
  vec3 haze=mix(vec3(.132,.195,.252),vec3(.99,.31,.095),.08+.91*west);
  #if COURSE==1
    zenith=vec3(.028,.131,.247);haze=vec3(.49,.68,.67);
  #elif COURSE==2
    zenith=vec3(.021,.143,.352);haze=mix(vec3(.418,.558,.674),vec3(.95,.653,.39),west);
  #elif COURSE==3
    zenith=vec3(.038,.113,.27);haze=vec3(.465,.627,.79);
  #elif COURSE==4
    zenith=vec3(.037,.148,.33);
    haze=mix(vec3(.48,.68,.84),vec3(1.14,.895,.574),west);
  #endif
  vec3 scatter=COURSE==0?vec3(.70,.205,.048):COURSE==2?vec3(.71,.431,.198):vec3(.44,.38,.31);
  vec3 skyColor=mix(zenith,haze,horizon)+scatter*pow(mu,43.);
  if(d.y>-.015){
    float angle=length(d-sun);
    skyColor+=vec3(3.54,1.39,.31)*exp(-angle*21.);
    skyColor+=vec3(36.,21.,7.8)*(1.-smoothstep(.011,.0135,angle));
    vec2 high=d.xz/(h+.134)*vec2(2.4,8.5)+vec2(8,2);
    float cirrus=fbm(high*.8+vec2(fbm(high*.5),0.));
    skyColor=mix(skyColor,mix(vec3(.13,.15,.205),scatter*1.25,west),
                 smoothstep(.47,.67,cirrus)*.53*smoothstep(.02,.23,h));
    float slant=max(.066,h+.042), stepLength=1.15/(24.*slant);
    vec3 cloudLight=vec3(0.);float trans=1.;
    for(int i=0;i<24;i++){
      float layer=(float(i)+.5)/24.;
      vec3 p=vec3(d.x*(1.25+1.15*layer)/slant,1.25+1.15*layer,d.z*(1.25+1.15*layer)/slant);
      float rho=density(p);
      if(rho>.005){
        float self=density(p+sun*.42)*1.7+density(p+sun*.92)*1.05+density(p+sun*1.92)*.60;
        vec3 lit=mix(vec3(.054,.075,.126),vec3(.117,.127,.165),layer)+vec3(.378,.166,.073)*exp(-self*1.65)*(.13+.87*west);
        #if COURSE!=0
          vec3 diffuseSky=mix(vec3(.104,.154,.217),vec3(.41,.497,.58),layer);
          lit=mix(lit,diffuseSky+vec3(.74,.665,.56)*exp(-self*2.57),.48);
        #endif
        lit+=scatter*1.55*pow(mu,11.)*exp(-self*2.3);
        float a=1.-exp(-rho*stepLength*2.65);
        cloudLight+=trans*a*lit;trans*=1.-a;
        if(trans<.012)break;
      }
    }
    skyColor=mix(skyColor,skyColor*trans+cloudLight,smoothstep(.019,.151,h)*(.67+.31*smoothstep(.085,.29,h)));
  }
  #if COURSE==4
    // Silver lining and cool light in the cloud shadows.
    skyColor=mix(skyColor,skyColor*vec3(.93,1.03,1.16)+vec3(.115,.105,.094),
                 clamp((1.-skyColor.b*1.32)*1.23,0.,1.)*smoothstep(.03,.3,h));
  #endif
  if(d.y<0.) skyColor=mix(haze,vec3(.035,.064,.094),smoothstep(0.,.38,-d.y));
  outColor=vec4(skyColor,1.);
}`;
  const background =
    head +
    ray +
    noise +
    `
uniform samplerCube skyMap;
uniform sampler2D seaMirror;
uniform int haveMirror;
uniform vec3 eye;
uniform float time;
float phase;
// https://github.com/gokayfem/glsl-studies/blob/main/liquids/lib/12_deep_water_swell.glsl
vec4 bayPhase(vec2 p){
    vec4 a=p.x*vec4(-.161,.298,-.433,.12)+p.y*vec4(.417,.334,.112,.431)+phase+vec4(.33,1.4,3.1,2.5);
    return a;
}
uniform int cutaway;
void main(){
  vec3 d=rayDir(), col=textureLod(skyMap,d,0.).rgb;
  if((COURSE==0||COURSE==4) && cutaway==0 && d.y<-.001 && eye.y>0.){
    float t=-eye.y/d.y;
    vec2 p=eye.xz+t*d.xz;
    float footprint=max(length(dFdx(p)),length(dFdy(p)));
    phase=time*1.14;
    vec4 waves=sin(bayPhase(p*1.42));
    vec2 swellGradient=vec2(dot(waves,vec4(.042,-.030,.018,-.009)),
                            dot(waves,vec4(-.067,-.033,-.006,-.025)));
    float drift=time*.24;
    float swell=1./(1.+footprint*.76);
    vec2 q=vec2(dot(p,vec2(.855,.52)),dot(p,vec2(-.52,.855)));
    float tilt=fbm(q*vec2(.27,1.14)+vec2(drift,.78*drift));
    float chop=fbm(q*vec2(.69,1.99)+vec2(12.,drift));
    float wrinkle=fbm(q*vec2(.93,4.41)+vec2(drift,14.+drift));
    vec2 slope=(vec2(tilt,chop)-.49)*.26+(wrinkle-.48)*.147;
    slope=.88*slope+.29*swellGradient*swell;
    #if COURSE==4
      slope*=.51;
      swell=1./(1.+footprint*.26);
    #endif
    vec3 n=normalize(vec3(slope.x*swell,1.,slope.y*swell));
    vec3 refl=reflect(d,n);
    float fres=.075+.87*pow(clamp(1.+dot(d,n),0.,1.),4.);
    vec3 sky=textureLod(skyMap,refl,1.95+1.5*(1.-swell)).rgb;
    if(haveMirror==1){
      vec2 tc=uv+slope*vec2(.125,.74)*swell;
      sky=mix(sky,textureLod(seaMirror,clamp(tc,.001,.999),0.).rgb,.79);
    }
    vec3 sea=mix(vec3(.006,.026,.038),sky*vec3(.62,.67,.73),fres);
    sea+=vec3(3.43,1.02,.246)*pow(max(dot(reflect(-sun,n),-d),0.),475.);
    sea+=vec3(.019,.032,.046)*swell*(.3+1.24*wrinkle);
    #if COURSE==4
      float shoal=fbm(p*.014+tilt*.026);
      vec3 deep=mix(vec3(.008,.068,.081),vec3(.013,.133,.135),shoal);
      sea=mix(deep*.70,sky*vec3(.48,.70,.75),.21+.68*fres);
      sea+=vec3(.026,.046,.041)*swell*(chop+wrinkle-.39);
      sea+=vec3(4.,3.25,1.86)*pow(max(dot(reflect(-sun,n),-d),0.),585.);
    #endif
    col=mix(sea,textureLod(skyMap,normalize(vec3(d.x,.015,d.z)),2.).rgb,.32*(1.-exp(-t*.00165)));
  }
  outColor=vec4(col,0.);
}`;
  const atmosphere = `
#if COURSE==1
const vec3 sunlight=vec3(1.67,1.47,1.075);
#elif COURSE==2
const vec3 sunlight=vec3(1.78,1.39,1.);
#elif COURSE==3
const vec3 sunlight=vec3(1.36,1.29,1.22);
#elif COURSE==4
const vec3 sunlight=vec3(1.77,1.55,1.16);
#else
const vec3 sunlight=vec3(2.34,1.04,.43);
#endif
vec3 ambient(vec3 n){return mix(vec3(.072,.062,.060),vec3(.31,.398,.563),n.y*.5+.5);}
vec3 fog(vec3 col,float dist,vec3 v){
  float mu=max(0.,dot(-v,sun));
  vec3 air=mix(vec3(.074,.131,.17),vec3(.74,.236,.077),pow(mu,7.));
  float atten=.00235+.0013*exp(-max(0.,wp.y)*.055);
  #if COURSE==1
    float mist=1.-smoothstep(10.,49.,wp.y+3.2*sin(wp.x*.047+wp.z*.088));
    air=mix(vec3(.152,.231,.264),vec3(.43,.438,.319),pow(mu,6.));
    atten=.00136+.0037*mist;
  #elif COURSE==2
    float dust=1.-smoothstep(14.,55.,wp.y+4.*cos(wp.z*.051+wp.x*.028));
    air=mix(vec3(.228,.291,.364),vec3(.584,.387,.255),.36*dust+.61*pow(mu,6.));
    atten=.00121+.00112*dust;
  #elif COURSE==3
    float drift=1.-smoothstep(17.,62.,abs(wp.y-76.+11.*sin(wp.x*.023+wp.z*.036)));
    air=mix(vec3(.174,.252,.36),vec3(.533,.622,.71),.58*drift+.4*pow(mu,6.));
    atten=.00118*(1.-.52*smoothstep(44.,185.,wp.y))+.00083*drift*smoothstep(99.,270.,dist);
  #elif COURSE==4
    float valley=1.-smoothstep(12.,125.,wp.y);
    air=mix(vec3(.212,.304,.399),vec3(.442,.429,.36),pow(mu,9.));
    atten=.00067+.00037*valley;
    // A low band of mist just beyond the wooded ridge.
    float eddy=.49*sin(wp.x*.023+wp.z*.017)+.32*sin(wp.z*.081-wp.x*.026)+.15*cos(wp.z*.151+wp.x*.061);
    float coverage=.5+.23*sin(wp.x*.035+wp.z*.008)+.27*sin(wp.z*.052-wp.x*.011);
    float cloud=(1.-smoothstep(.01,1.,abs(wp.y-61.+eddy*12.)/(21.+coverage*36.)))*(.19+.7*coverage);
    air+=vec3(.148,.156,.157)*cloud;
    atten+=cloud*.00093*smoothstep(196.,478.,dist);
  #endif
  float veil=1.-exp(-max(dist-10.,0.)*atten);
  return mix(col,air,veil)+(COURSE==0?vec3(.21,.064,.015):vec3(.152,.122,.082))*pow(mu,48.)*veil;
}
`;
  const common = `in vec3 wp,wn,local,tint; in vec2 uv; out vec4 outColor;
uniform vec3 sun,eye; uniform int mat;
${atmosphere}
float windowHash(vec2 p){vec3 q=fract(p.xyx*vec3(.1031,.1123,.1107));q+=dot(q,q.yzx+17.71);return fract((q.x+q.y)*q.z);}
vec3 cityGlass(vec2 coord){
  vec3 n=normalize(wn),v=normalize(eye-wp);
  vec2 pane=fract(coord),id=floor(coord),edge=min(pane,1.-pane);
  vec2 aa=clamp(.45*fwidth(coord),vec2(.003),vec2(.22));
  float room=windowHash(id),suite=windowHash(floor(coord*vec2(.333,1.)));
  float finish=windowHash(floor(coord*.087)+tint.rg);
  vec2 frame=smoothstep(vec2(.054,.096)-aa,vec2(.054,.096)+aa,edge);
  float opening=frame.x*frame.y;
  vec3 r=reflect(-v,n);
  float rim=1.-clamp(abs(dot(n,v)),0.,1.);
  vec2 offset=vec2(dot(v,cross(n,vec3(0.,1.,0.))),v.y)*.073/max(.42,1.-rim);
  vec2 inner=pane+offset;
  float dusk=pow(max(0.,dot(r,sun)),6.);
  vec3 sky=mix(vec3(.028,.071,.105),vec3(.39,.172,.074),dusk);
  float view=mix(.22,1.,smoothstep(-.25,.25,r.y+.07+.1*room));
  vec3 facade=mix(tint*tint*(.26+.23*finish),sky*view*(.73+.43*rim+.27*room),opening);
  float blind=smoothstep(.15,.193,abs(inner.x-.48+.105*suite));
  float slats=.9+.1*sin(inner.y*66.)*(1.-smoothstep(.007,.03,aa.y));
  float lamp=smoothstep(.677,.929,room*.48+.66*suite);
  vec3 hue=mix(vec3(1.,.51,.19),vec3(.41,.69,1.),smoothstep(.68,.95,finish));
  float openShade=mix(.22,1.,smoothstep(.12,.83,inner.y));
  float column=.46+.54*smoothstep(.004,.023+aa.x,abs(pane.x-.51));
  #if COURSE==0
    float blinds=mix(.14,.91,windowHash(id+13.));
    float curtain=smoothstep(blinds-.057,blinds+.057,inner.y);
    float recess=smoothstep(.07,.31,pane.y)*(1.-.46*smoothstep(.76,1.,pane.y));
    facade*=mix(.78,(.43+.64*recess)*(.61+.53*room+.24*curtain*slats),opening);
    facade+=opening*vec3(.042,.038,.03)*curtain*slats*suite;
    openShade*=1.-.36*curtain;
  #endif
  return facade+lamp*hue*opening*slats*column*(.29+1.63*room)*openShade*(1.-.67*blind);
}
vec3 lampEmission(){
  return tint*tint*(tint.g<.30?5.:9.);
}
`;
  const probe=head+common+`
void main(){
  if(wp.y<0.)discard;
  vec3 n=normalize(wn), base=pow(max(tint,vec3(.001)),vec3(2.2)), v=normalize(eye-wp);
  float lam=max(dot(n,sun),0.);
  vec3 col=base*(ambient(n)+sunlight*lam);
  if(mat==16)col=cityGlass(uv);
  if(mat==18)col=lampEmission();
  outColor=vec4(fog(col,length(wp-eye),v),1.);
}`;
  const raySurface = head + `
in vec3 wp,wn;
uniform vec3 eye;
uniform int mat,moving,cutaway;
out vec4 normalFlags;
void main(){
  if(cutaway==0 && wp.y<-.015)discard;
  vec3 normal=normalize(wn);
  if(dot(normal,eye-wp)<0.)normal=-normal;
  float tag=moving==0?.25:(mat==1 || mat==3 || mat==5 ? 1.:.5);
  normalFlags=vec4(.5+.5*normal,tag);
}`;
  const rayPass = head + `
in vec2 uv; out vec4 light;
uniform highp sampler2D raySurface,rayDepth;
uniform vec3 eye,sun,car,right,up,forward;
uniform vec2 lens;
uniform samplerCube probeA,probeB;
uniform float rayMix;
vec3 wp;
${atmosphere}
vec3 environment(vec3 r,float rough){
  float lod=rough*(5.2+rough);
  return mix(textureLod(probeA,r,lod).rgb,textureLod(probeB,r,lod).rgb,rayMix);
}
${CoastRays.glsl}
void main(){
  vec4 pixel=texelFetch(raySurface,ivec2(gl_FragCoord.xy),0);
  float depth=texelFetch(rayDepth,ivec2(gl_FragCoord.xy),0).r;
  float z=72./(1200.-depth*1199.94);
  if(pixel.a<.1 || z>52.){light=vec4(0.,0.,0.,1.);return;}
  vec2 screen=(uv*2.-1.)*lens;
  vec3 path=forward+right*screen.x+up*screen.y;
  wp=eye+z*path;
  vec3 n=normalize(pixel.rgb*2.-1.);
  float visibility=dot(n,sun)>0.?sunVisibility(wp,n):0.;
  vec3 bounce=vec3(0.);
  if(pixel.a>.75 && z<38.){
    vec3 dir=reflect(normalize(path),n);
    bounce=tracedReflection(wp,n,dir,environment(dir,.105));
  }
  light=vec4(bounce,visibility);
}`;
  const lighting =
    head +
    common +
    noise +
    `
uniform highp sampler2DShadow nearShadow,wideShadow;
uniform samplerCube probeA,probeB,skyMap;
uniform sampler2D grainMap,mirrorMap,wingMap,strata;
#if COURSE==1
uniform sampler2D basins;
#endif
in vec3 coatAxis;
uniform mat4 wingVP;
uniform float wingStrength;
uniform mat4 nearVP,wideVP,mirrorVP;
uniform vec4 clipPlane;
uniform vec3 car;
uniform vec2 carDir;
uniform float probeMix;
uniform vec4 paintOverride;
uniform vec2 weather;
uniform int carCount;
uniform sampler2D skidMarks;
uniform float braking;
uniform vec4 traffic[5];
uniform float groundContact,rivalContact[5];
uniform vec4 hazardShadow;
uniform mat4 model;
uniform float driveTime;
float phase;
float sq(float x){return x*x;}
// https://github.com/gokayfem/glsl-studies/blob/main/metals/lib/03_metallic_flake_clearcoat_car_paint.glsl
vec3 grain(vec3 p){
    vec3 i=floor(p);
    vec2 seed=i.xy+vec2(.31831,1.73205)*i.z;
    return vec3(hash(seed),hash(seed+42.13),hash(seed-83.72));
}
float flakes(vec3 p,vec3 n,vec3 h,float scale,float footprint){
    vec3 q=p*scale;
    vec3 cell=floor(q),f=fract(q);
    float best=4.,second=4.;
    vec3 chosen=vec3(0);
    for(int i=-1;i<=1;i++)
    for(int j=-1;j<=1;j++)
    for(int k=-1;k<=1;k++){
        vec3 offset=vec3(i,j,k);
        vec3 site=cell+offset;
        vec3 d=offset+.11+.78*grain(site)-f;
        float r=dot(d,d);
        if(r<best){second=best;best=r;chosen=site;}
        else second=min(second,r);
    }
    vec3 tilt=grain(chosen+36.)-.5;
    vec3 m=normalize(n+.44*tilt);
    float glint=exp(485.*min(0.,dot(m,h)-1.));
    float fw=scale*footprint;
    float coverage=1.-smoothstep(.48,2.15,fw);
    float platelet=smoothstep(.015,.095+.22*fw,second-best);
    return coverage*(platelet*(.87+tilt.x*.73+glint*9.)-.64);
}
// https://github.com/gokayfem/glsl-studies/blob/main/urban/lib/04_wet_asphalt_puddle_and_oil_slick.glsl
vec2 rain(vec2 p,vec2 origin,float start){
    float t=3.*fract(phase-start/3.);
    vec2 v=p-origin;
    float r=length(v), x=r-.245*t;
    float amp=.087*exp(-1.52*t-sq(x/(.031+.033*t)))*smoothstep(0.,.06,t)*(1.-smoothstep(.94,1.36,t));
    return v/max(.005,r)*amp*sin(238.*x+345.*x*x);
}
uniform int pass,cutaway,moving;
uniform vec3 lamps[5];
float shadowMap(highp sampler2DShadow tex,mat4 matrix,vec3 p,float bias){
  vec3 q=(matrix*vec4(p,1.)).xyz*.5+.5;
  if(any(lessThan(q,vec3(.001)))||any(greaterThan(q,vec3(.999))))return 1.;
  vec2 texel=1./vec2(textureSize(tex,0));
  vec3 uvz=vec3(q.xy,q.z-bias);
  float s=texture(tex,uvz)*2.;
  s+=texture(tex,uvz+vec3(texel*vec2(-.99,-.57),0.));
  s+=texture(tex,uvz+vec3(texel*vec2(.76,-.87),0.));
  s+=texture(tex,uvz+vec3(texel*vec2(.94,.67),0.));
  s+=texture(tex,uvz+vec3(texel*vec2(-.64,.91),0.));
  return s/6.;
}
vec3 environment(vec3 r,float rough){
  float lod=rough*(5.2+rough);
  return mix(textureLod(probeA,r,lod).rgb,textureLod(probeB,r,lod).rgb,probeMix);
}
uniform highp sampler2D rayLight,rayDepth,raySurface;
uniform bool rayMode;
uniform vec2 viewport;
// Four neighbouring ray samples, rejecting the sky, different depth layers
// and normals behind a silhouette. Keep albedo and the BRDF at full resolution.
vec4 rayLighting(vec3 normal,bool reflective,vec3 fallback,float shadow){
  ivec2 size=textureSize(rayDepth,0);
  vec2 p=gl_FragCoord.xy/viewport*vec2(size)-.5;
  ivec2 start=ivec2(floor(p));
  vec2 f=fract(p);
  float z=1./gl_FragCoord.w;
  vec4 result=vec4(0.);
  float total=0.;
  for(int i=0;i<4;i++){
    ivec2 off=ivec2(i&1,i>>1),q=clamp(start+off,ivec2(0),size-1);
    vec4 surface=texelFetch(raySurface,q,0);
    if(surface.a<.1 || (reflective && surface.a<.75))continue;
    float dz=abs(72./(1200.-texelFetch(rayDepth,q,0).r*1199.94)-z);
    float weight=1.-smoothstep(.004,.046,dz/max(1.,z));
    weight*=smoothstep(.46,.95,dot(normal,surface.xyz*2.-1.));
    vec2 k=mix(1.-f,f,vec2(off));
    weight*=k.x*k.y;
    result+=texelFetch(rayLight,q,0)*weight;
    total+=weight;
  }
  return mix(vec4(fallback,shadow),result/max(total,.0001),smoothstep(.015,.32,total));
}
float distribution(float nh,float rough){
  float a2=pow(rough,4.), a=nh*nh*(a2-1.)+1.;
  return a2/max(.00003,3.14159*a*a);
}
vec3 schlick(vec3 f,float cosine){return f+(1.-f)*pow(1.-clamp(cosine,0.,1.),5.);}
// Three projections keep the grain in metre scale on overhangs as well as scree.
vec4 mineral(vec3 p,vec3 n){
  vec3 w=n*n;w*=w;w/=max(.0001,dot(w,vec3(1.)));
  return w.x*texture(strata,p.zy)+w.y*texture(strata,p.xz)+w.z*texture(strata,p.xy);
}
vec3 reliefNormal(vec3 n,vec3 p,float h){
  vec3 x=dFdx(p),y=dFdy(p),a=cross(y,n),b=cross(n,x);
  float det=dot(x,a);
  vec3 g=sign(det)*(dFdx(h)*a+dFdy(h)*b);
  return normalize(max(abs(det),1e-8)*n-g);
}
void stoneSurface(vec3 pos,inout vec3 n,inout vec3 base,inout float ao,inout float rough){
  bool peak=mat==34 || mat==10;
  float scale=peak?3.3:1.;
  vec3 p=pos/scale;
  vec4 bed=mineral(p*.057,n);
  vec4 chips=mineral(p*.212+vec3(21.5,6.2,3.4)+.058*bed.r,n);
  vec4 grit=mineral(p*1.16,n);
  float exposure=smoothstep(.0,.79,n.y);
  float vein=1.-smoothstep(.08,.94,bed.g);
  float crack=(1.-chips.g)*(.33+.67*smoothstep(.21,.74,bed.r));
  float fault=bed.r*.47+chips.r*.35+grit.r*.18-.5;
  float slope=1.-exposure;
  float patina=.67*bed.a+.33*chips.a;
  float occlusion=(1.-.29*vein)*(1.-.42*crack)*(.79+.21*grit.g);
  float height=.74*bed.r+.24*chips.r+.043*grit.r-.045*vein-.012*crack;
  float gully=texture(strata,vec2(p.x+p.z*.51,p.y*.35)*.24+bed.r*.16).r;
  vec2 section=vec2(dot(p.xz,vec2(.79,.63)),p.y+.135*p.x-.096*p.z);
  vec4 joints=texture(strata,section*vec2(.046,.18)+.017*chips.ar);
  float fissure=(1.-smoothstep(.056,.41,joints.g))*smoothstep(.23,.71,bed.a+.23*chips.a);
  float shelf=smoothstep(.43,.74,joints.r+.17*(grit.r-.5));
  height+=slope*(.083*shelf-.055*fissure+.049*chips.g);
  occlusion*=1.-.53*fissure*slope;
  #if COURSE==2
    // Bedding planes continue across adjacent formations. Thin shale beds,
    // sandstone shelves and oxidised fissures erode at different rates.
    float level=pos.y+.066*pos.x-.028*pos.z+1.63*noise2(pos.xz*.033)+.36*bed.r+.15*chips.a;
    float band=noise2(vec2(level*.42,7.))*1.48+.31*noise2(vec2(level*2.21,1.));
    float thin=smoothstep(.30,.76,noise2(vec2(level*3.79,2.)));
    float seam=smoothstep(.73,.85,noise2(vec2(level*1.48,8.))+.14*patina);
    vec3 rusty=mix(vec3(.153,.042,.024),vec3(.375,.164,.069),smoothstep(.23,1.57,band));
    vec3 rock=mix(rusty,vec3(.484,.257,.126),smoothstep(.59,.91,patina)*.57+.29*exposure);
    base=mix(base,rock,.77)*(.58+.68*patina+.18*thin-.235*seam+1.71*fault);
    float runoff=texture(strata,vec2((p.x+.57*p.z)*.12+.039*bed.r,p.y*.014)).r;
    float stain=smoothstep(.39,.74,runoff+.18*(gully-.48))*slope;
    base*=vec3(1.02,.96,.90)*(.98-.32*stain+.37*(chips.a-.5)+.27*(grit.b-.5));
    float lineShade=texture(strata,vec2(section.x*.021,level*.46)+.039*bed.ra).r;
    float oxide=smoothstep(.39,.72,lineShade+.32*(joints.a-.51))*slope;
    base=mix(base,base*vec3(.72,.49,.42),oxide*.61);
    base=mix(base,vec3(.087,.032,.019),.53*vein*slope);
    base*=.87+.34*shelf-.16*fissure;
    height+=.092*lineShade-.037*oxide;
    height+=.083*band+.022*thin-.024*seam+.05*gully+.073*runoff;
  #else
    float dark=smoothstep(.21,.83,patina+fault*.95);
    vec3 mineralColor=mix(vec3(.042,.047,.052),vec3(.247,.218,.192),dark);
    base=mix(base,mineralColor,.79)*(.43+1.24*bed.r+1.44*fault);
    float lichen=smoothstep(.58,.84,bed.r+.21*(chips.g-.5)+.18*(grit.a-.5));
    base=mix(base,vec3(.135,.134,.060),lichen*.5);
    #if COURSE==4
      if(peak){
        float veins=smoothstep(.24,.71,gully*.8+bed.g*.2);
        vec2 ledge=vec2((pos.x-.53*pos.z)*.042,(pos.y+pos.x*.26)*.061);
        float erosion=fbm(ledge+bed.rb*.63)+.37*(chips.a-.5);
        float rim=smoothstep(106.,182.,pos.y+38.*bed.r-19.*chips.a+28.*(erosion-.5));
        float shelf=clamp(n.y*.71+.46*veins+.24*grit.r,0.,1.);
        float snow=smoothstep(1.10,1.32,rim+shelf*.68+.69*(erosion-.36));
        base=mix(base*vec3(.52,.61,.73)*(.39+.60*veins+.39*erosion),
                 vec3(.65,.74,.82)*(.68+.46*grit.b),snow);
        occlusion=mix(occlusion,1.,snow*.85);
        height=(height+.31*gully)*(1.-snow*.68);
      }else{
        float moss=smoothstep(.46,.81,n.y*.49+.44*bed.r+.29*chips.a);
        base=mix(base,vec3(.084,.103,.032)*(.34+1.4*grit.r),moss*.81);
        base*=.69+.46*patina;
      }
    #elif COURSE==3
      float above=peak?smoothstep(57.,141.,pos.y+39.*bed.r):smoothstep(6.,33.,pos.y+8.*patina+weather.x*12.);
      float cut=noise2(pos.xz*.12+pos.y*vec2(.045,-.081));
      float drift=above*.74+.85*max(n.y,0.)+.31*bed.r+.32*chips.r+.16*grit.a+.45*(gully-.5)+.24*(cut-.5);
      base*=max(.32,.24+1.16*gully+.17*cut);
      float snow=smoothstep(1.38,1.59,drift+.13*shelf-.24*fissure)*smoothstep(.04,.44,above);
      vec3 frost=vec3(.53,.61,.724)*(.67+.46*grit.r+.24*chips.a);
      base=mix(base,frost,snow);
      height=(height+.19*gully)*(1.-.78*snow);occlusion=mix(occlusion,1.,snow*.78);
    #elif COURSE==1
      float moss=smoothstep(.42,.674,.32*exposure+.51*bed.a+.26*chips.r+.15*grit.b);
      base=mix(base*vec3(.75,.82,.86),vec3(.061,.079,.019)*(.49+1.25*grit.a),.85*moss);
      height+=moss*.027*grit.g;
    #elif COURSE==0
      base=mix(base*vec3(.32,.43,.58),vec3(.012,.029,.031),smoothstep(.18,.84,n.y+.29*patina));
    #endif
  #endif
  base=max(base,vec3(.009))*mix(.76,1.21,grit.b);
  base*=mix(.32,1.,occlusion)*(1.-.19*weather.x);
  ao*=clamp(.16+.96*occlusion+.25*fault,.16,1.);
  n=reliefNormal(n,p,height*(peak?.67:.78));
  rough=.855-weather.x*.185;
}
#if COURSE==3
// Same edge functions, bounds and longitudinal origin as Rally.iceAt.
float iceMask(vec2 sd){
  float x=mod(sd.x-${Rally.start.toFixed(6)},${Rally.L.toFixed(6)}),d=sd.y;
  float edge=x+1.24*sin(1.57*d)+.71*sin(3.12*d+.14*x);
  float side=d+.29*sin(.36*x)+.11*cos(1.13*x);
  ${Rally.icePatches.map(([a,b,c,w])=>"if(x>"+(a-3).toFixed(3)+"&&x<"+(b+3).toFixed(3)+")return smoothstep("+a.toFixed(3)+","+(a+4).toFixed(3)+",edge)*(1.-smoothstep("+(b-4).toFixed(3)+","+b.toFixed(3)+",edge))*(1.-smoothstep("+(w-.49).toFixed(3)+","+(w+.16).toFixed(3)+",abs(side-("+c.toFixed(3)+"))));").join("\n  ")}
  return 0.;
}
#endif
// Adapted from Gökay Aydoğan, GLSL Studies, fur/lib/04_red_fox_brush.glsl
// https://github.com/gokayfem/glsl-studies/blob/main/credit.md#shader-fur-lib-04-red-fox-brush
// lockSample and furShadeFibre. MIT and Hash without Sine notices above.
// The short coat sits on the rest surface, with separate geometric guard hairs.
vec2 coatLocks(vec3 p,float a,float span){
  float u=dot(p.xy,vec2(-cos(a),sin(a)));
  float v=dot(p.xy,vec2(sin(a),cos(a)))+.31*p.z;
  float pixel=clamp(max(length(dFdx(p)),length(dFdy(p))),.00005,.1);
  float scale=clamp(.083/span,.74,2.8);
  vec2 st=vec2(u,v)*scale;
  float tuft=noise2(st*vec2(9.,32.)+p.z*7.);
  float wisp=noise2(st*vec2(18.,86.)+.52*tuft+p.z*21.);
  float f=(st.y+.011*(tuft-.5)+.004*(wisp-.5)+.0017*sin(37.*st.x+49.*st.y))*327.;
  float cell=floor(f),phase=hash(vec2(cell,34.));
  float age=fract(st.x*9.3+phase);
  float d=fract(f)-.5-.51*(phase-.5);
  float aa=pixel*scale*254.;
  float width=.42-.30*age;
  float hair=exp(-sq(d/(width+.43*aa)))*(1.-smoothstep(.41,1.89,aa));
  float detail=mix(.5,wisp,1.-smoothstep(.28,2.1,aa));
  float coarse=mix(.5,tuft,1.-smoothstep(1.9,6.,aa));
  // At racing distance only broader changes in the lay of the coat survive.
  float locks=noise2(st*vec2(4.2,14.)+p.z*9.+.19*coarse);
  float lay=mix(.5,locks,1.-smoothstep(5.,13.,aa));
  return vec2(.32+.66*coarse+.57*detail+.21*hair+.26*(lay-.5),.34*lay+.38*detail+.28*coarse);
}
vec3 shadeCoat(vec3 diffuse,vec3 normal,vec3 tangent,vec3 lightDir,vec3 viewDir,
               float glossStrength,float shadow,float wetness){
  float broad=clamp(.23+.77*dot(lightDir,normal),0.,1.);
  float glint=exp(-sq((dot(tangent,lightDir+viewDir)+.11)/mix(.55,.284,glossStrength)));
  float rim=pow(1.-max(0.,dot(normal,viewDir)),3.1);
  vec3 scatter=sqrt(diffuse)*(.046+.23*max(0.,-dot(lightDir,viewDir)))*rim;
  vec3 sky=ambient(normal)*1.19+vec3(.114,.1,.084);
  return diffuse*sky+sunlight*broad*shadow*(diffuse+vec3(.029,.023,.017)*glint)+
    (scatter+.053*rim*glossStrength)*(1.-.32*wetness);
}
void groundSurface(inout vec3 n,inout vec3 base,inout float ao){
  vec2 p=wp.xz;
  vec4 m=texture(strata,p*.066),r=texture(strata,p*.348+m.r*.052),f=texture(strata,p*1.61);
  float rock=smoothstep(.50,.65,r.r+.26*(f.r-.38)-.24*(m.g-.55));
  float damp=m.r*.58+r.r*.3+f.b*.12;
  base*=.32+.94*damp+.47*f.b;
  float grit=.003*m.g+.022*r.r+.004*f.b+.009*rock;
  #if COURSE==1 || COURSE==4
    vec3 humus=mix(vec3(.027,.021,.012),vec3(.102,.074,.029),damp);
    float turf=smoothstep(.27,.666,damp-.16*uv.y+.3*(r.a-.4)+.22*(f.b-.48));
    base=mix(humus,base*1.19,turf);
    base+=vec3(.14,.074,.018)*smoothstep(.61,.9,r.b)*smoothstep(.21,.63,f.a);
    base=mix(base,vec3(.152,.098,.058)*(.57+.63*f.r),1.-smoothstep(5.62,7.2,uv.x+.84*m.r));
  #elif COURSE==2
    vec3 sand=vec3(.316,.176,.095)*(.36+.97*damp+.24*f.b);
    float wind=sin(p.y*27.+p.x*8.4+11.*r.r+27.*m.r);
    base=mix(base,sand,.63)*(.72+.33*r.a+.13*f.b+.065*wind);
    float rocky=smoothstep(.055,.35,1.-n.y+.17*(m.r-.5)+.08*(r.a-.5));
    vec4 sediment=mineral(wp*.14,n);
    base=mix(base,vec3(.235,.084,.038)*(.19+1.51*sediment.r)*(.65+.38*sediment.g),rocky);
    grit+=wind*.00074+.185*rocky*sediment.r;
  #else
    float snow=smoothstep(17.,37.,wp.y+6.*m.a+3.*r.r+weather.x*13.);
    snow=max(snow,.82*smoothstep(5.75,7.27,uv.x+.53*m.r));
    base=mix(base,vec3(.61,.701,.78)*(.75+.4*r.r),snow);
    grit*=1.-.72*snow;
  #endif
  base*=mix(.83,1.,r.g)*mix(.86,1.,f.g);
  #if COURSE==3 || COURSE==4
    float incline=smoothstep(.20,.57,1.-n.y+.41*(r.r-.54)+.18*(f.a-.5));
    vec4 scree=mineral(wp*.12,n);
    base=mix(base,vec3(.115,.108,.104)*(.41+1.8*scree.r)*(.56+.45*scree.g),incline);
    grit+=incline*(scree.r*.31+.084*scree.g);
  #endif
  base=mix(base,base*vec3(.50,.46,.43),.65*rock);
  base*=(1.-.66*uv.y)*(1.-.28*weather.x);
  ao*=1.-.53*uv.y;
  n=reliefNormal(n,wp,grit);
}
#if COURSE==4 || COURSE==0
// The same geometry feeds the eye, the lake and the wet-road pass. Filter
// shutters, mullions and pantiles in screen space to keep them stable at speed.
float insideEdge(float d,float px){return 1.-smoothstep(-px,px,d);}
void lakeside(inout vec3 base,inout vec3 n,inout float rough,inout float ao,inout vec3 emission,vec3 v){
  vec2 st=vec2(wp.x*.86+wp.z,wp.y);
  vec4 plaster=texture(strata,st*.27);
  float streak=texture(strata,st*vec2(.19,.026)).a;
  rough=.89;
  base*=.89+.26*plaster.r+.19*(streak-.5);
  if(uv.x>=99.5){
    vec2 p=uv-vec2(100.5,.5);
    float r=length(p),aa=max(.001,length(fwidth(p))*.32);
    float mark=abs(fract(atan(p.x,p.y)*1.90986+.5)-.5);
    float hands=min(length(p-vec2(.82,.57)*clamp(dot(p,vec2(.82,.57)),0.,.345)),
                    length(p-vec2(-.75,.66)*clamp(dot(p,vec2(-.75,.66)),0.,.24)));
    float ink=max(insideEdge(max(mark*.2-.019,abs(r-.354)-.048),aa),insideEdge(hands-.020,aa));
    ink=max(ink,insideEdge(abs(r-.425)-.030,aa));
    vec3 dial=mix(vec3(.98,.819,.501),vec3(.035,.025,.014),ink);
    base=mix(base,dial,insideEdge(r-.455,aa));
  }else if(uv.x>=89.5){
    vec2 p=st*vec2(1.27,2.89)+.095*plaster.ra;
    p.x+=floor(p.y)*.5;
    float wear=windowHash(floor(p));
    vec2 seam=abs(fract(p)-.5);
    base*=.45+.49*wear+.44*(plaster.b-.5);
    base*=1.-.36*insideEdge(.46-max(seam.x,seam.y),.054);
    base*=.53+.47*smoothstep(.11,1.27,wp.y);
  }else if(uv.x>=39.5){
    vec2 p=uv*vec2(5.1,3.28);
    vec2 aa=fwidth(p);
    vec2 resolve=1.-smoothstep(vec2(.1),vec2(.83),aa);
    vec2 k=fract(p);
    float rib=.5+.5*cos(k.x*6.283185);
    float overlap=exp(-k.y*11.);
    base*=.94+(rib-.46)*resolve.x*.49+(.15-overlap)*resolve.y*.71;
    base*=1.+.39*(windowHash(floor(p))-.5)*resolve.x*resolve.y;
    n=reliefNormal(n,wp,(.035*rib*resolve.x-.014*overlap*resolve.y));
    rough=.81-.17*weather.x;
  }else if(uv.x>=9.5){
    vec2 q=fract(uv),p=abs(q-.5);
    float px=clamp(.41*max(fwidth(uv.x),fwidth(uv.y)),.001,.21);
    bool loggia=uv.x>19.5;
    // Pigment darkens towards the foundation. Ratios stay fixed within a bay.
    vec2 seed=floor(tint.rb/max(.01,tint.g)*17.+.34);
    float kind=windowHash(floor(uv)+seed);
    float edge=loggia?max(length(vec2(p.x,max(0.,q.y-.502)))-.349,.012-q.y):
                         max(p.x-.198,p.y-.291);
    float glass=insideEdge(edge,px);
    float reveal=insideEdge(edge-.054,px);
    float lower=loggia?0.:insideEdge(max(p.x-.257,abs(q.y-.176)-.025),px);
    float shadow=insideEdge(max(p.x-.263,abs(q.y-.136)-.045),px);
    base*=1.-.36*shadow;
    base=mix(base,vec3(.915,.817,.653),max(reveal,lower)*.91);
    if(!loggia){
      float wood=insideEdge(max(abs(p.x-.321)-.086,p.y-.289),px);
      float grooves=cos(uv.y*144.)*(1.-smoothstep(.005,.022,px));
      vec3 shutter=mix(vec3(.017,.057,.052),vec3(.093,.031,.014),step(.5,windowHash(seed)));
      base=mix(base,shutter*(.9+.27*grooves+.34*kind),wood);
    }
    float bars=insideEdge(min(p.x-.009,abs(q.y-.607)-.012),px);
    vec3 interior=mix(vec3(.007,.010,.017),vec3(.035,.069,.081),q.y);
    vec3 tangent=cross(n,vec3(0.,1.,0.));
    vec2 room=q+.093*vec2(dot(tangent,v),v.y)/max(.27,dot(n,v));
    float curtain=smoothstep(.067,.162,abs(room.x-.51+.03*sin(room.y*6.)))*step(.48,kind);
    float drape=.86+.14*sin(room.x*142.)*(1.-smoothstep(.006,.021,px));
    interior+=vec3(.176,.143,.111)*curtain*drape;
    interior=mix(interior,vec3(.55,.282,.11),step(.874,kind)*.49);
    if(loggia)interior*=.29+.46*smoothstep(.2,.49,q.y);
    interior*=.29+.71*smoothstep(.0,.105,-edge);
    base=mix(base,mix(interior,vec3(.27,.18,.099),bars*.64),glass);
    ao*=1.-glass*.44;
    rough=mix(rough,.31,glass);
    float sky=clamp(reflect(-v,n).y*.72+.27,.02,.83);
    vec3 reflection=environment(reflect(-v,n),.18);
    emission=glass*(1.-bars)*(sky*vec3(.031,.058,.092)+min(reflection,vec3(.75))*
      (.05+.29*pow(1.-clamp(dot(v,n),0.,1.),3.)));
    emission+=glass*step(.954,kind)*vec3(.183,.071,.014);
    base*=.39+.61*smoothstep(0.,.27,1.-q.y);
    base*=.65+.32*plaster.r+.23*plaster.b;
    base*=1.-.24*insideEdge(max(abs(p.x-.262)-.17,abs(q.y-.091)-.077),px);
    float runoff=texture(strata,st*vec2(.73,.087)).a;
    // Rain follows the sides of each reveal and accumulates below the sill.
    float fall=(1.-smoothstep(.0,.32,q.y))+.27*smoothstep(.73,1.,q.y);
    float drip=exp(-abs(p.x-.241+.026*(plaster.r-.5))*37.)*fall;
    float bare=smoothstep(.49,.72,plaster.a+.21*plaster.r-.24*plaster.g+.19*fall);
    float tide=1.-smoothstep(.04,.31,q.y+runoff*.17-.05);
    float age=(1.-reveal)*(.37*drip+.28*bare+.165*tide);
    base=mix(base,vec3(.155,.105,.071),age);
    base*=mix(.68,1.17,runoff)*(.92+.18*streak);
    ao*=1.-.37*age;
    n=reliefNormal(n,wp,(1.-glass)*(.0016*plaster.b+.0044*plaster.a-.008*bare));
    #if COURSE==0
      emission+=glass*(1.-.83*bars)*vec3(1.,.42,.093)*smoothstep(.5,.71,kind)*(.38+.65*q.y);
    #endif
  }else{
    // Traversing a cypress crown, the light catches the tips of each spray.
    if(tint.g>tint.r*1.07)base*=.48+1.19*plaster.b+.47*streak;
  }
}
#endif
void main(){
  if(pass==1 && dot(clipPlane,vec4(wp,1.))<-.035)discard;
  if(cutaway==0 && wp.y<-.015)discard;
  vec3 n=normalize(wn), v=normalize(eye-wp),l=sun;
  if(dot(n,v)<0.)n=-n;
  float rangeToEye=length(eye-wp);
  if(mat==29){
    // The convex lens turns its own ray into a texture coordinate in a
    // rear-facing view. Small and grazing reflections use the existing probes.
    vec3 ray=reflect(-v,n);
    vec3 reflection=environment(ray,.057);
    if(wingStrength*local.z>0.){
      vec4 clip=wingVP*vec4(ray,0.);
      vec2 tc=.5+.5*clip.xy/max(.001,clip.w);
      vec2 border=min(tc,1.-tc);
      float valid=smoothstep(.0,.06,min(border.x,border.y))*step(.0,clip.w);
      reflection=mix(reflection,textureLod(wingMap,tc,0.).rgb,abs(wingStrength)*valid);
    }
    vec3 silver=reflection*vec3(.77,.862,.94)+vec3(.008,.015,.022);
    silver*=1.-.24*smoothstep(.937,1.,uv.x);
    outColor=vec4(fog(silver,rangeToEye,v),1.);
    return;
  }
  vec3 base=pow(max(tint,vec3(.001)),vec3(2.2));
  float rough=.70,metal=0.,coat=0.,ao=1.,wet=0.,opacity=1.,glossMask=1.;
  vec3 emission=vec3(0.);
  vec2 dropSlope=vec2(0.);
  vec2 rel=wp.xz-car.xz;
  vec2 localRoad=vec2(dot(rel,carDir),dot(rel,vec2(-carDir.y,carDir.x)));
  if(mat==1 || mat==2){
    rough=.274;metal=.26;coat=1.;
    if(mat==1){
      vec4 flakes=texture(grainMap,local.xy*vec2(2.7,2.7)+local.zy*1.8);
      base=mix(base*vec3(1.06,.66,.65),base.r*paintOverride.rgb,paintOverride.a);
      base*=.972+.052*flakes.r;
      vec2 sill=local.xy+local.zy*vec2(.57,.011);
      float grit=smoothstep(.72,.93,texture(grainMap,sill*.38).g);
      float grime=(1.-smoothstep(.156,.52,local.y))*(.036+.22*grit+.036*noise2(sill*vec2(13.,24.)));
      base=mix(base,vec3(.132,.094,.069),grime);
      coat-=grime*.72;rough+=grime*.4;
      n=normalize(n+vec3(flakes.b-.5,.0,flakes.a-.5)*.0026);
    }
    ao=mix(.46,1.,smoothstep(.18,.65,local.y));
  }else if(mat==3||mat==4||mat==23||mat==24){
    metal=mat==3?.975:.76;
    rough=mat==3?.129:mat==23?.218:.34;
    if(mat==23)coat=.46;
    if(mat==24){
      base*=.74+.13*cos(length(local.xy)*1740.);
      opacity=.875;
    }
  }else if(mat==28){
    metal=.32;rough=.31;coat=.56;opacity=.875;
  }else if(mat==5){
    rough=.085;coat=1.;base=vec3(.008,.014,.017);
    // Fine beads along the edge of the wiped area. The pattern stays fixed to the glass.
    vec2 g=vec2(local.x-local.y*.31,local.z+local.y*.76)*64.;
    vec2 id=floor(g);
    vec2 delta=fract(g)-.18-.64*vec2(hash(id),hash(id+11.46));
    float size=.075+.126*hash(id+7.);
    float edge=max(smoothstep(.44,.67,abs(local.z)),1.-smoothstep(.81,.928,local.y));
    float bead=(1.-smoothstep(.0,size,length(delta)))*step(.75,hash(id-31.62))*edge;
    n=normalize(n+vec3(delta.x,delta.y,-delta.x*.46)*bead*3.4);
  }else if(mat==6){
    rough=.126;metal=.57;coat=.78;
    float radius=length(uv), ridges=.5+.5*cos(uv.x*49.), ring=.5+.5*cos(radius*59.);
    float beam=.112+.105*ring+.221*ridges+3.45*exp(-radius*radius*5.5);
    base*=.23+.40*ring;
    emission=tint*tint*beam*mix(.21,2.22,smoothstep(.37,.93,dot(v,n)))*(1.-.52*smoothstep(.76,1.,radius));
  }else if(mat==7){
    // Moulded concentric optics and fluting in lens coordinates (metres).
    // Filter the fine ridges before they start to shimmer in tracking shots.
    rough=.165;coat=.89;
    float radius=length(uv);
    float detail=1.-smoothstep(.0012,.0048,max(length(dFdx(uv)),length(dFdy(uv))));
    float ribs=1.+detail*(.19*cos(uv.x*822.)+.11*cos(radius*1510.)+.055*cos(uv.y*1040.));
    float inner=smoothstep(.038,.044,radius)*(1.-smoothstep(.047,.052,radius));
    float outer=smoothstep(.052,.063,radius)*(1.-smoothstep(.073,.082,radius));
    float beam=(.073+.49*inner+.93*outer)*(1.+1.8*braking);
    base*=.16+.20*beam;
    emission=vec3(3.12,.044,.009)*ribs*beam*(.35+.65*abs(dot(v,n)));
  }else if(mat==19){
    rough=.27;coat=.44;emission=vec3(1.26,.196,.006)*(.72+.21*abs(cos(local.z*472.)));
  }else if(mat==8){
    vec2 sd=uv;
    vec4 grain=texture(grainMap,wp.xz*.58);
    vec4 grit=texture(grainMap,wp.xz*.168+vec2(.56,.17));
    float falloff=smoothstep(13.,130.,rangeToEye);
    float macro=fbm(sd*vec2(.126,.40)+vec2(4.,3.));
    float damp=noise2(sd*vec2(.43,1.09)+vec2(8.,3.));
    float offset=(abs(abs(sd.y)-1.96)-.885)/.37;
    float runs=exp(-offset*offset);
    float grainFleck=.50*grain.r+.32*grit.r+.18*grit.g;
    float joint=abs(fract((sd.x+.018*(noise2(sd*7.)-.5))/${CoastTrack.slab.toFixed(8)})-.5);
    float cracks=abs(fract(.191*sd.x+.063*sd.y+.096*fbm(sd*1.5)+.004*grain.r)-.5);
    float repair=(1.-smoothstep(.0007,.0027+fwidth(cracks),cracks))*smoothstep(.28,.65,damp);
    float edgeCrack=1.-smoothstep(.0003,.0013+fwidth(joint),joint);
    wet=smoothstep(.25,.68,.55*macro+.27*damp+.15*grainFleck-.102*runs+.075)*weather.y;
    float aggregate=.17+grainFleck*1.55+.26*macro-.32*repair-.36*edgeCrack;
    float sideMark=1.-smoothstep(.064,.075+fwidth(sd.y)*.46,abs(abs(sd.y)-${CoastTrack.edge.toFixed(2)}));
    float centerMark=1.-smoothstep(.055,.067+fwidth(sd.y)*.46,abs(abs(sd.y)-.121));
    float rumble=(1.-smoothstep(.030,.064,abs(abs(sd.y)-4.70)))*(1.-smoothstep(.26,.41,abs(fract(sd.x/.48)-.5)));
    float worn=smoothstep(.13,.43,grainFleck+.17*damp-.088*grit.b);
    vec3 mark=mix(vec3(.55,.565,.53),vec3(.74,.424,.076),centerMark);
    float paint=max(sideMark,centerMark)*worn*(1.-.33*edgeCrack);
    base=mix(vec3(.063,.067,.071)*aggregate,mark,paint)*(1.-wet*.44);
    // Checker tape is in track coordinates so it follows the road surface exactly.
    float gate=abs(mod(sd.x-${Rally.start.toFixed(5)}+${(Rally.L/6).toFixed(5)},${(Rally.L/3).toFixed(5)})-${(Rally.L/6).toFixed(5)});
    float pattern=mod(floor((sd.x-${Rally.start.toFixed(5)})*3.)+floor(sd.y*3.),2.);
    if(gate<.67)base=mix(vec3(.014),vec3(.87),pattern);
    #if COURSE==0
      if(abs(sd.y)>4.38&&abs(sd.y)<4.99)base=mix(vec3(.56,.026,.012),vec3(.75),mod(floor(sd.x*.59),2.));
    #elif COURSE==4
      // Worn paint, discontinuous centre stripe and irregular basins after rain.
      float edge=abs(sd.y);
      float jointDash=abs(fract(sd.x/${(Rally.L/Math.round(Rally.L/7.5)).toFixed(6)})-.5);
      float dash=(1.-smoothstep(.17,.185+fwidth(jointDash),jointDash))*
                 (1.-smoothstep(.059,.072+fwidth(sd.y)*.5,edge));
      paint=max(sideMark,dash)*worn*(.83+.16*grain.r);
      float runoff=fbm(wp.xz*.123+vec2(.16*damp,.18*macro));
      float basin=.68*runoff+.24*macro+.08*damp+.05*(grain.g-.5)
                  -.057*runs+.048*smoothstep(3.,4.7,edge);
      basin+=.049*(grit.r-.5)+.14*(texture(strata,wp.xz*.34).r-.49);
      float waterline=.631-.177*weather.y;
      float pool=smoothstep(waterline-.019,waterline+.022,basin)*smoothstep(.12,.31,weather.y);
      wet=mix(.13*weather.y,.943+.055*weather.y,pool);
      float oil=smoothstep(.25,.68,noise2(sd*vec2(.08,1.52)))*runs;
      vec4 gritStone=texture(strata,wp.xz*.96);
      vec3 tar=vec3(.043,.043,.045)*(.14+.49*aggregate+.47*grain.r+.14*damp-.21*oil-.38*repair);
      tar*=.52+.51*gritStone.r+.27*gritStone.b+.27*macro;
      tar*=.65+.41*runoff+.24*gritStone.g;
      base=mix(tar,vec3(.56,.542,.482),paint)*(.99-wet*.49);
      if(gate<.67)base=mix(vec3(.014),vec3(.87),pattern);
    #elif COURSE==1 || COURSE==2
      float groove=exp(-pow(abs(abs(sd.y)-2.08)*1.75,2.));
      float sand=fbm(vec2(sd.x*.17,sd.y*2.3+sin(.28*sd.x)*.23));
      float stones=smoothstep(.57,.87,grain.r*.61+grit.r*.39);
      float dust=.34+.78*macro+.8*grainFleck+.29*stones+.31*sand-.19*groove;
      #if COURSE==2
        base=vec3(.188,.090,.047)*dust;
      #else
        base=mix(vec3(.085,.044,.023),vec3(.176,.096,.047),macro)*dust;
      #endif
      vec4 chips=texture(strata,wp.xz*.516);
      vec4 pebbles=texture(strata,wp.xz*1.63);
      float trackNoise=.22*(noise2(sd*vec2(.31,.84))-.5)+.091*chips.r;
      float rut=1.-smoothstep(.09,.41,abs(abs(abs(sd.y)-2.14)-.83+trackNoise));
      float rubble=smoothstep(.53,.79,chips.r+.33*(pebbles.b-.32));
      float shoulder=smoothstep(3.53,5.38,abs(sd.y)+.31*sand);
      base*=.44+.56*chips.r+.59*pebbles.b+.26*pebbles.a-.29*rut;
      base*=.82+.28*fbm(vec2(sd.x*.28,2.56*sd.y+chips.r))+.073*grit.g;
      float wash=smoothstep(.45,.72,macro*.49+chips.r*.23+sand*.42+.13*groove);
      // Saturated soil darkens diffusely. Only a filled depression has a mirror surface.
      float moisture=smoothstep(.22,.91,weather.y+.21*(macro-.5)+.095*rut);
      base*=1.-.41*moisture+.33*shoulder+.24*rubble-.141*(1.-chips.g)-.11*wash;
      wet=0.;
      glossMask=0.;
      #if COURSE==1
        float depth=texture(basins,vec2(sd.x/${Rally.L.toFixed(5)},.5+sd.y/16.)).r;
        float level=depth+.076*(chips.b-.50)+.048*(grit.g-.5)-(${Mud.level(0)}-${Mud.level(0)-Mud.level(1)}*weather.y);
        float fill=smoothstep(.38,.56,weather.y)*(1.-smoothstep(3.92,4.75,abs(sd.y)));
        float edge=max(.014,min(.068,.47*fwidth(level)));
        wet=smoothstep(-edge,edge,level)*fill;
        glossMask=wet;
        float rim=smoothstep(-.072,0.,level)*fill;
        base*=1.-.31*rim-.11*moisture*rut;
        base=mix(base,vec3(.040,.024,.013)*(.7+.47*macro),wet*.96);
      #endif
      vec3 grainNormal=reliefNormal(n,wp,rubble*.004+chips.r*.007+pebbles.b*.0022-.005* rut);
      n=normalize(mix(grainNormal,n,wet));
      base*=1.-smoothstep(3.93,5.22,abs(sd.y))*.32;
      paint=0.;
      if(gate<.67)base=mix(vec3(.014),vec3(.87),pattern);
    #endif
    base*=.99+.12*rumble-.23*smoothstep(4.36,5.32,abs(sd.y));
    wet*=1.-paint*.55;
    #if COURSE==3
      float frozen=iceMask(sd);
      vec4 frost=texture(strata,wp.xz*.104);
      vec4 frostFine=texture(strata,wp.xz*.62);
      float border=abs(sd.y)+1.62*(frost.a-.46)+.81*(frostFine.r-.45)+.29*weather.x;
      float rim=smoothstep(3.66,5.39,border);
      float vein=(1.-frost.g)*.54+.27*(1.-frostFine.g);
      float polish=1.-smoothstep(.055,.31,abs(abs(abs(sd.y)-2.2)-.854+.12*(frost.r-.5)));
      vec3 crust=vec3(.571,.71,.848)*(.64+.41*frost.r+.25*frostFine.r);
      float packed=mix(.54,.91,weather.x)*rim+.21*weather.x*smoothstep(.57,.74,frost.r+.21*frostFine.a)*(1.-polish);
      base=mix(base,crust,clamp(packed*(1.-paint*.6),0.,1.));
      wet*=1.-packed*.75;
      vec3 ice=vec3(.164,.348,.492)*(.53+.57*frost.r+.19*frostFine.a-.205*polish)+vec3(.38,.52,.61)*vein;
      base=mix(base,ice,frozen*(.91-.53*paint));
      wet=mix(wet,.965,frozen);
    #endif
    // Outside the racing line the bridge has a coarse paved shoulder,
    // the loose courses have broken edges and the pass has deeper snow.
    float verge=smoothstep(4.87,5.24,abs(sd.y)+.19*(grain.r-.5));
    #if COURSE==0
      vec3 margin=vec3(.067,.078,.093)*(.41+.57*grainFleck+.55*macro);
    #elif COURSE==1
      vec3 margin=mix(vec3(.107,.058,.027),vec3(.053,.065,.016),smoothstep(.27,.71,chips.a+.22*(pebbles.g-.5)));
      margin*=.19+.57*macro+.39*pebbles.g+grainFleck+.22*rubble;
      verge=smoothstep(4.53,6.01,abs(sd.y)+1.17*(chips.r-.5)+.64*(pebbles.b-.51)+.38*sand);
    #elif COURSE==2
      vec3 margin=vec3(.202,.106,.056)*(.23+grainFleck+.39*damp+.42*chips.g-.19*rubble);
      verge=smoothstep(4.26,6.12,abs(sd.y)+1.06*(chips.r-.5)+.77*(pebbles.b-.5));
    #elif COURSE==4
      vec4 gravel=texture(strata,wp.xz*.584);
      vec3 margin=mix(vec3(.038,.036,.031),vec3(.087,.076,.062),gravel.r)*
                    (.031+grainFleck+.43*damp+.52*gravel.g+.42*gravel.b);
      verge=smoothstep(4.41,5.34,abs(sd.y)+.55*(gravel.r-.5));
    #else
      vec3 margin=crust*(.62+.54*grainFleck+.24*macro);
      verge=smoothstep(4.24,5.67,border);
    #endif
    base=mix(base,margin,verge*.89);
    wet*=1.-.57*verge;
    vec2 run=vec2(sd.x/${CoastTrack.length.toFixed(6)},.25);
    vec3 tracks=texture(skidMarks,run).rgb;
    vec3 cuts=texture(skidMarks,run+vec2(0.,.5)).rgb;
    vec4 grooves=abs(sd.y-(vec4(tracks.rg,cuts.rg)*(255./15.)-8.5));
    vec2 marks=vec2(tracks.b,cuts.b)*(1.-smoothstep(.085,.132+fwidth(sd.y),min(grooves.xz,grooves.yw)));
    float rubber=max(marks.x,marks.y);
    rubber*=1.-smoothstep(28.,42.,rangeToEye);
    base*=1.-rubber*.71;
    wet*=1.-rubber*.84;
    rough=mix(.71,.133,wet);
    vec2 bump=(grain.ba-.5)*.124+(grit.ba-.5)*.051;
    #if COURSE==3
      rough=mix(rough,.091,frozen);
      bump=mix(bump,(frost.ra-.5)*.035,frozen);
    #endif
    // At most one wave front per cell. Wetness excludes the comparatively dry wheel tracks.
    float pixel=min(length(dFdx(wp.xz)),length(dFdy(wp.xz)));
    if(COURSE!=3 && pass==0 && rangeToEye<24. && pixel<.023){
      vec2 cell=floor(wp.xz);
      vec2 centre=cell+.41+.18*vec2(hash(cell+17.),hash(cell-9.));
      float seed=hash(cell+33.4);
      phase=driveTime*(.31+.075*seed);
      float depth=smoothstep(.57,.91,wet)*(1.-smoothstep(.007,.023,pixel));
      dropSlope=weather.x*rain(wp.xz,centre,3.*hash(cell+.791))*depth*(1.-smoothstep(14.,24.,rangeToEye));
      bump-=dropSlope*2.7;
    }
    n=normalize(n+vec3(bump.x,0.,bump.y)*(1.-wet*.72)*(1.-falloff));
    float chassis=exp(-pow(abs(localRoad.x)/2.07,4.)-pow(abs(localRoad.y)/.83,4.));
    vec2 wheel=vec2(abs(localRoad.x+.025)-1.33,abs(localRoad.y)-.854);
    float contact=exp(-dot(wheel*vec2(4.45,6.1),wheel*vec2(4.45,6.1)));
    ao*=1.-.80*chassis*groundContact;ao*=1.-.967*contact*groundContact;
    for(int i=0;i<5;i++){
      if(i>=carCount)break;
      vec4 c=traffic[i];
      vec2 q=wp.xz-c.xy;
      if(dot(q,q)>14.)continue;
      vec2 r=vec2(dot(q,c.zw),dot(q,vec2(-c.w,c.z)));
      vec2 z=(abs(r)-vec2(1.33,.86))*vec2(3.7,5.3);
      ao*=1.-.82*exp(-pow(abs(r.x)/2.06,4.)-pow(abs(r.y)/.84,4.))*rivalContact[i];
      ao*=1.-.97*exp(-dot(z,z))*rivalContact[i];
    }
  }else if(mat==12||mat==17){
    rough=mat==12?.39:.51;metal=.65;
    vec4 grain=texture(grainMap,wp.xy*.51+wp.zy*.17);
    base*=.82+.31*grain.r;
  }else if(mat==13){
    rough=.39;metal=.51;emission=base*.96;
  }else if(mat==16){
    vec3 pane=cityGlass(uv);
    #if COURSE==0
      vec2 cell=fract(uv),edge=min(cell,1.-cell);
      float paneSeed=windowHash(floor(uv)+31.);
      vec2 aa=clamp(.42*fwidth(uv),vec2(.002),vec2(.24));
      vec2 frame=smoothstep(vec2(.056,.097)-aa,vec2(.056,.097)+aa,edge);
      vec3 tilt=vec3(.013*(cell.x-.5),.016*(cell.y-.5)+.011*(paneSeed-.5),.005*(paneSeed-.4));
      vec3 rx=reflect(-v,normalize(n+tilt));
      float rim=1.-clamp(abs(dot(n,v)),0.,1.);
      float shine=(.21+.53*rim*rim)*(.53+.81*paneSeed)*frame.x*frame.y;
      vec3 reflected=environment(rx,.086+.082*paneSeed);
      pane=pane*(1.-.57*shine)+min(reflected,vec3(3.))*shine*vec3(.86,.95,1.);
    #endif
    outColor=vec4(fog(pane,rangeToEye,v),0.);return;
  }else if(mat==18){
    outColor=vec4(fog(lampEmission(),rangeToEye,v),0.);return;
  }else if(mat==36){
    #if COURSE==4 || COURSE==0
      lakeside(base,n,rough,ao,emission,v);
    #else
      vec2 timber=vec2(dot(wp.xz,vec2(.73,.81)),wp.y);
      vec4 grain=texture(strata,timber*vec2(.22,3.8));
      float course=fract(wp.y*5.15);
      float bevel=(1.-smoothstep(.021,.069+fwidth(wp.y)*3.,min(course,1.-course)))*(1.-abs(n.y));
      float wood=1.-smoothstep(.32,.59,min(base.g,base.b));
      base*=mix(1.,.62+.65*grain.r+.18*grain.b-.37*bevel,wood);
      n=reliefNormal(n,wp,wood*(grain.a*.0019-.0043*bevel));
      if(uv.x>49.){
        vec2 bond=uv*vec2(1.71,3.8)+grain.ra*.08;
        bond.x+=.51*floor(bond.y);
        float shade=windowHash(floor(bond));
        float joint=max(abs(fract(bond.x)-.5),abs(fract(bond.y)-.5));
        float mortar=smoothstep(.422,.481,joint);
        base=mix(vec3(.103,.091,.077),vec3(.226,.194,.151),shade)*(.61+.65*grain.r-.34*mortar);
        n=reliefNormal(n,wp,.008*grain.r-.017*mortar);
      }
      ao*=1.-wood*.34*bevel;
      rough=.72-weather.x*.19;
    #endif
  }else if(mat==30||mat==34||mat==32||mat==10){
    stoneSurface(mat==32?local:wp,n,base,ao,rough);
  }else if(mat==33){
    if(uv.y>0.){
      vec2 coat=coatLocks(local,uv.x,uv.y);
      base*=coat.x;rough=.86;
      n=normalize(n+.53*(coat.y-.5)*cross(n,coatAxis));
    }else if(uv.y< -3.5){
      float ridge=noise2(local.xy*vec2(38.,16.)+local.z*79.);
      base*=.68+.62*ridge;rough=.67;
    }else if(uv.y< -2.5){
      rough=.149;
      emission=environment(reflect(-v,n),.081)*.065+base*.42;
    }else{
      rough=uv.y< -1.5?.296:.55;
      base*=.66+.67*noise2(local.xy*149.+local.z*53.);
    }
  }else if(mat==31){
    groundSurface(n,base,ao);rough=.89;
  }else if(mat==9||mat==14||mat==15){
    vec2 coord=abs(n.y)>.58?wp.xz:vec2(wp.x+wp.z,wp.y);
    float stain=fbm(coord*vec2(.61,.147)+vec2(1.4,.4));
    base*=.46+.76*stain+.27*texture(grainMap,coord*.27).r;
    #if COURSE!=0
      float bands=.62+.34*noise2(vec2(coord.x*.135,wp.y*2.16))+.29*noise2(coord*2.1);
      base*=bands;
      if(length(wp.xz)>406.){
        vec2 ridge=vec2(wp.x+wp.z*.9,wp.y*.32);
        float crag=noise2(ridge*.115)+.51*noise2(ridge*.36)+.23*noise2(ridge*.85);
        base*=.2+.63*crag;
      }
    #endif
  }else if(mat==20){
    float r=length(local.xy),a=atan(local.y,local.x);
    float pattern=smoothstep(.63,.98,abs(sin(a*49.+local.z*35.)))*smoothstep(.322,.343,r);
    float dent=abs(fract((a+3.142)*12.412)-.5);
    float groove=(1.-smoothstep(.02,.15,dent))*smoothstep(.32,.346,r);
    float stripes=.5+.5*cos(r*1371.);
    base*=1.33+.36*stripes-.30*pattern-.64*groove;
    rough=.69-.13*stripes;
  }else if(mat==21||mat==22){
    rough=mat==22?.56:.78;ao=.38;base*=.71+.28*smoothstep(.85,1.26,local.y);
  }else if(mat==25){emission=base*.19;rough=.37;}
  float nl=max(dot(n,l),0.),nv=clamp(dot(n,v),.001,1.);
  vec3 h=normalize(l+v), r=reflect(-v,n);
  float nh=max(dot(n,h),0.),vh=max(dot(v,h),0.);
  vec3 q=(nearVP*vec4(wp,1.)).xyz;
  float border=smoothstep(.81,.985,max(abs(q.x),abs(q.y)));
  float slopeBias=mat>=30?.00038:0.;
  float sh=shadowMap(wideShadow,wideVP,wp,max(.000071,.00035*(1.-nl))+slopeBias);
  if(border<1.)sh=mix(shadowMap(nearShadow,nearVP,wp,max(.000016,.000132*(1.-nl))+slopeBias*.21),sh,border);
  bool reflective=mat==1 || mat==3 || mat==5;
  vec3 gloss=reflective?environment(r,.105):vec3(0.);
  if(rayMode && rangeToEye<52. && (nl>0. || reflective)){
    vec4 hit=rayLighting(n,reflective,gloss,sh);
    sh=mix((carCount>0||COURSE==1||COURSE==3||COURSE==4)?min(hit.a,sh):hit.a,sh,smoothstep(40.,52.,rangeToEye));
    if(reflective)gloss=mix(hit.rgb,gloss,smoothstep(26.,38.,rangeToEye));
  }
  sh*=1.-.91*weather.x;
  if(mat==21||mat==22)sh*=.16;
  vec3 f0=mix(vec3(.042),base,metal), f=schlick(f0,vh);
  float k=pow(rough+1.,2.)*.125;
  float vis=.25/max(.009,(nv*(1.-k)+k)*(nl*(1.-k)+k));
  vec3 lit=base*(1.-metal)*(ambient(n)*ao+sunlight*nl*sh);
  #if COURSE==4 || COURSE==0
    if(mat==36)lit+=base*vec3(.156,.112,.061)*ao*(1.-.76*weather.x);
  #endif
  lit+=sunlight*nl*sh*min(vec3(12.),distribution(nh,rough)*vis*f)*glossMask;
  if(mat==33&&uv.y>0.){
    vec3 fibre=normalize(coatAxis-n*dot(coatAxis,n)+n*.208);
    lit=shadeCoat(base,n,fibre,l,v,clamp(uv.y*8.,.15,1.),sh,weather.x);
  }
  if(mat==30||mat==34){
    // Muted sky bounce on cliff faces. The sediment bands stay readable in shade.
    lit+=base*vec3(.078,.081,.09)*(1.-sh);
  }
  if(mat==20)lit+=environment(r,.61)*(.032+.14*pow(1.-nv,2.7));
  if(mat==1){
    float pixel=max(length(dFdx(local)),length(dFdy(local)));
    // Fine metallic pigment. Fade it before its footprint drops below a pixel.
    const float density=1720.;
    if(pass==0 && pixel*density<2.15) {
      mat3 toBody=transpose(mat3(model));
      vec3 localN=toBody*n,localH=toBody*h;
      float dust=flakes(local,localN,localH,density,pixel);
      float coverage=1.-smoothstep(.48,2.15,pixel*density);
      float resolved=clamp(dust+.127*coverage,-.5,1.9);
      lit*=1.+.116*resolved;
      vec3 fleck=mix(vec3(.036,.012,.007),vec3(.008)+base*.065,paintOverride.a);
      lit+=fleck*min(2.,max(dust,0.))*(.19+nl*sh)*ao;
    }
    float rim=exp(-abs(r.y-.052)*11.5);
    lit+=base*vec3(.42,.30,.23)*rim*ao;
  }
  if((mat<=8 && glossMask>0.) || mat==12 || mat==23 || mat==24 || mat==28){
    vec3 env=environment(r,rough);
    if(!reflective && coat>0.)gloss=environment(r,.105);
    if(reflective && rayMode)env=mix(env,gloss,mat==1?.51:.86);
    vec3 spec=schlick(f0,nv)*mix(1.,.51,rough);
    lit+=env*spec*ao*(mat==8?wet*.18:1.);
    if(coat>.0){
      float coatF=.068+.67*pow(1.-nv,4.2);
      lit=lit*(1.-coatF*.72)+gloss*coatF*coat;
      lit+=sunlight*nl*sh*min(11.,distribution(nh,.112)*vis*.04)*coat;
    }
    if(mat==5){
      float grazing=pow(1.-nv,3.);
      opacity=.48+.45*grazing;
      lit=mix(vec3(.002,.006,.010),gloss,.280+.69*grazing);
    }
    if(mat==8 && pass==0){
      vec4 proj=mirrorVP*vec4(wp,1.);
      vec2 tex=proj.xy/max(.01,proj.w)*.5+.5;
      vec2 edge=min(tex,1.-tex);
      float valid=smoothstep(.0,.030,min(edge.x,edge.y))*step(.01,proj.w);
      vec2 ripple=(texture(grainMap,wp.xz*.38).ba-.5)*vec2(.00295,.0127);
      ripple+=dropSlope*vec2(.115,.23);
      vec2 tc=clamp(tex+ripple*(2.7-2.2*wet),0.,1.);
      // Each tap covers its neighbours even on coarse, damp asphalt. A
      // binomial kernel keeps one highlight instead of separate lamp images.
      float stride=mix(.0118,.00135,wet);
      float lod=max(0.,log2(1.46*stride*float(textureSize(mirrorMap,0).y)));
      vec2 dy=vec2(0.,stride);
      vec3 reflected=textureLod(mirrorMap,tc,lod).rgb*20.;
      const float weight[3]=float[3](15.,6.,1.);
      for(int j=1;j<=3;j++){
        vec2 offset=float(j)*dy;
        reflected+=weight[j-1]*(textureLod(mirrorMap,tc+offset,lod).rgb+
                               textureLod(mirrorMap,tc-offset,lod).rgb);
      }
      reflected*=1./64.;
      float fres=.031+.67*pow(1.-nv,4.1);
      #if COURSE==4
        fres=.126+.76*pow(1.-nv,3.47);
        reflected*=vec3(.91,.97,1.);
      #endif
      lit=mix(lit,reflected,glossMask*(.10+.90*wet)*(.12+.88*fres)*valid*ao);
    }
  }
  // Strongest five street lamps. Anti-glare cutoff and inverse square falloff.
  if(rangeToEye<99. && (moving==1 || mat==8 || mat==12 || mat==9)){
    for(int i=0;i<5;i++){
      vec3 delta=lamps[i]-wp;
      float d2=dot(delta,delta);
      vec3 L=delta*inversesqrt(max(.002,d2));
      float att=smoothstep(.12,.75,L.y)*min(3.,56./(d2+1.));
      float rim=pow(max(0.,dot(reflect(-L,n),v)),mix(35.,290.,1.-rough));
      vec3 glow=vec3(1.,.49,.198);
      lit+=glow*(base*max(0.,dot(n,L))*(1.-metal*.4)+rim*(mat==8?(.12+.47*wet)*glossMask:.81+.6*coat))*att*ao;
    }
  }
  if(mat==8 && pass==0){
    if(hazardShadow.z>0.){
      vec2 q=(wp.xz-hazardShadow.xy)/hazardShadow.z;
      lit*=1.-hazardShadow.w*exp(-1.5*dot(q,q));
    }
    float ahead=localRoad.x-2.20;
    float dist=abs(localRoad.y);
    float cone=1.-smoothstep(.28+max(ahead,0.)*.095,.61+max(ahead,0.)*.24,abs(dist-.668));
    float fall=smoothstep(.08,1.4,ahead)*(1.-smoothstep(3.,18.,ahead));
    lit+=vec3(.52,.312,.128)*cone*fall*(base+.055)*(COURSE==4?.57:1.);
    lit+=vec3(.084,.0012,.0006)*exp(-abs(localRoad.x+2.56)*1.8-abs(dist-.66)*4.7)*glossMask;
    lit*=.18+.82*sqrt(ao);
  }
  outColor=vec4(fog(lit+emission,rangeToEye,v),moving==1?opacity:0.);
}`;
  const post =
    head +
    `in vec2 uv;out vec4 outColor;uniform sampler2D source;
uniform sampler2D brakeLayer;
uniform highp sampler2D sceneDepth;uniform vec2 lens;uniform float focus;
uniform highp sampler2DShadow canopy;
uniform mat4 canopyVP;
// Integrate only the visible air column. Foliage, viaduct and cliff shadows
// come from the same sun map as the objects below them.
float shafts(vec3 eyePos,vec3 pathRay,float depth){
  float end=min(depth,72.);
  vec3 origin=(canopyVP*vec4(eyePos,1.)).xyz*.5+.5;
  vec3 delta=(canopyVP*vec4(pathRay*end,0.)).xyz*.5;
  float jitter=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
  float light=0.;
  for(int j=0;j<12;j++){
    vec3 c=origin+delta*((float(j)+jitter)/12.);
    light+=texture(canopy,c);
  }
  return light*(end/864.);
}
uniform vec3 eye,forward,right,up;uniform mat4 previousVP,previousCar;uniform float shutter,clock,aperture;uniform vec3 sun;
uniform highp sampler3D droplets;
uniform mat4 toVehicle;
uniform float travel,velocity,wheelShutter,bend;
uniform int detailFX;
uniform vec4 hubY;
uniform bool inspectView;
uniform float sliding;
uniform float tyreLoad;
uniform mat4 toRival;
uniform vec3 rivalSlide;
uniform vec2 weather;
float rainSeed(vec2 x){return fract(52.9829189*fract(dot(x,vec2(.06711056,.00583715))));}
#if COURSE==3
// Wind, altitude and depth separate near flakes from the finer distant snow.
float snowLayer(vec2 c,float scale,float z,float depth){
  float t=clock, seed=scale*3.19;
  vec2 drift=vec2(-.168,.39)*(6.8/scale);
  vec2 p=(c+drift*t)*scale;
  p.x+=.54*sin(p.y*.23+seed+t*.78);
  vec2 cell=floor(p);
  float a=rainSeed(cell+seed),b=rainSeed(cell.yx*.619-seed);
  vec2 d=fract(p)-.5-vec2(.54*(a-.5)+.072*sin(t*1.78+31.*b),.58*(b-.5));
  vec2 axis=normalize(vec2(.28,-.87)+c*velocity*.028);
  d-=axis*clamp(dot(axis,d),-.021,.021)*smoothstep(0.,41.,velocity);
  float r=mix(.012,.063,a*a),blur=.009+scale*.00092;
  float flake=1.-smoothstep(max(.0,r-blur),r+blur,length(d));
  return flake*smoothstep(.16,.74,b)*smoothstep(depth*.54,depth*1.4,z);
}
#endif
float showers(vec2 coord, float layer, float z) {
  // Falling streaks have different apparent speeds and lengths in each depth layer.
  vec2 p=coord;
  p.x+=.12*p.y;
  float col=floor(p.x*layer);
  p.y+=clock*(.82+rainSeed(vec2(col,layer))*.66);
  p*=vec2(layer,layer*.067);
  vec2 cell=floor(p);
  float r=rainSeed(cell+layer);
  vec2 a=fract(p)-vec2(.13+r*.74,.5);
  a.x-=(coord.x*.046-.007)*a.y*min(velocity,49.)*.38;
  float fade=1.-smoothstep(.055,.37,abs(a.y));
  float visible=smoothstep(.6,3.4,z+2.*r);
  return (1.-smoothstep(.015,.16,abs(a.x)))*fade*visible*smoothstep(.47,.98,r);
}
// Average the spinning spokes separately from the fixed casting. Alpha in the
// opaque wheel layer tags the disc and caliper, even on an RGBA8 framebuffer.
vec3 spinningRim(vec3 col,vec3 worldPos,float depth,float tag,out float coverage) {
  coverage=0.;
  vec3 p=(toVehicle*vec4(worldPos,1.)).xyz;
  int wheel=(p.x>0.?2:0)+(p.z>0.?1:0);
  vec2 arc=vec2(1.-sign(p.z)*.859*bend,p.x>0.?2.66*bend:0.);
  float scale=length(arc);
  vec3 tangent=vec3(arc.x,0.,arc.y)/scale;
  vec3 center=vec3(p.x>0.?1.305:-1.355,hubY[wheel],sign(p.z)*.859);
  vec2 rel=vec2(dot(p-center,tangent),p.y-center.y);
  float r=length(rel);
  if(abs(p.z)<.882 || r<.021 || r>.35 || depth<.34)return col;
  float angle=velocity*scale*wheelShutter/.352;
  vec3 sum=vec3(0.);
  float total=0.;
  vec4 behind=textureLod(brakeLayer,uv,0.);
  mat3 basis=transpose(mat3(toVehicle));
  for(int j=-9;j<=9;j++){
    float a=angle*float(j)/19.;
    vec2 shift=mat2(cos(a),sin(a),-sin(a),cos(a))*rel-rel;
    vec3 dp=basis*(tangent*shift.x+vec3(0.,shift.y,0.));
    vec3 delta=vec3(dot(dp,right),dot(dp,up),dot(dp,forward));
    vec2 tc=.5+.5*((uv*2.-1.)*lens*depth+delta.xy)/(lens*max(.1,depth+delta.z));
    if(min(min(tc.x,1.-tc.x),min(tc.y,1.-tc.y))<0.)continue;
    vec4 hit=j==0?vec4(col,tag):textureLod(source,tc,0.);
    if(hit.a<.43)continue;
    total+=1.;
    float stationary=(1.-smoothstep(.875,.996,hit.a))*smoothstep(.59,.87,behind.a);
    sum+=mix(hit.rgb,behind.rgb,stationary);
  }
  coverage=1.-smoothstep(.268,.35,r);
  return mix(col,sum/max(1.,total),coverage);
}
// Integrate only the part of the wake between the camera and the nearest solid.
vec3 spray(vec3 color,vec3 worldRay,float farZ,mat4 basis,vec3 motion){
  float spin=motion.x,speed=motion.y;
  vec3 o=(basis*vec4(eye,1.)).xyz;
  vec3 d=mat3(basis)*worldRay;
  vec3 inv=sign(d)/max(vec3(.00001),abs(d));
  vec3 a=(vec3(-7.2,.001,-1.92)-o)*inv;
  vec3 b=(vec3(-1.39,.76,1.92)-o)*inv;
  vec3 lo=min(a,b),hi=max(a,b);
  float nearT=max(0.,max(lo.x,max(lo.y,lo.z)));
  float farT=min(farZ,min(hi.x,min(hi.y,hi.z)));
  if(farT<=nearT || nearT>82.)return color;
  float stepT=(farT-nearT)/11.;
  float density=0., red=0.;
  for(int j=0;j<11;j++){
    vec3 p=o+d*(nearT+(float(j)+.5)*stepT);
    float x=-p.x-1.39;
    float spread=.111+x*(.088+.091*spin);
    vec2 offset=vec2(abs(p.z)-.857-.059*x,p.y-.047-.040*x);
    vec2 q=offset/vec2(spread,.047+(.078+spin*.099)*x);
    float g=exp(-dot(q,q)-x*.65)*smoothstep(0.,.26,x)*(1.-smoothstep(4.2,5.75,x));
    vec3 at=(p+vec3(motion.z*.78,-clock*.34,0.))*.077;
    float turbulence=texture(droplets,at).r*.84+texture(droplets,at*3.13).r*.48+.34;
    density+=g*turbulence*1.35;
    red+=g*turbulence*smoothstep(.35,1.12,x)*exp(-abs(x-1.14)*1.23);
  }
  #if COURSE==1 || COURSE==2
    float moisture=smoothstep(.21,.85,weather.y);
    float trail=stepT*min(1.55,speed*.042)*(.66+spin*1.24)*tyreLoad;
    vec3 dust=COURSE==2?vec3(.82,.38,.132):mix(vec3(.39,.25,.134),vec3(.103,.051,.021),moisture);
    return mix(color,dust,min(.67,density*trail*.54*(1.-moisture*(COURSE==2?1.:.32))));
  #else
  float k=stepT*min(1.65,speed*.048)*(weather.y+spin*1.67);
  return mix(color,vec3(.205,.199,.204),min(.32,density*k*.287))+vec3(.074,.006,.003)*red*k;
  #endif
}
float zAt(vec2 t){
  float d=texture(sceneDepth,clamp(t,0.,1.)).r;
  return 72./(1200.-d*1199.94);
}
vec3 position(vec2 t,float z){return vec3((t*2.-1.)*lens*z,z);}
vec3 tone(vec3 x){return clamp((x*(2.51*x+.030))/(x*(2.43*x+.59)+.14),0.,1.);}
// Smooth high-contrast contours after the hardware resolve. Estimate edge
// direction in compressed luminance so a headlamp cannot wash out its bezel.
float edgeLuma(vec3 c){
  float y=max(0.,dot(c,vec3(.2126,.7152,.0722)));
  return sqrt(y/(.24+y));
}
vec3 antialias(vec3 centre,vec2 px){
  float nw=edgeLuma(textureLod(source,uv+vec2(-px.x,px.y),0.).rgb);
  float ne=edgeLuma(textureLod(source,uv+px,0.).rgb);
  float sw=edgeLuma(textureLod(source,uv-px,0.).rgb);
  float se=edgeLuma(textureLod(source,uv+vec2(px.x,-px.y),0.).rgb);
  float mid=edgeLuma(centre);
  float lo=min(mid,min(min(nw,ne),min(sw,se)));
  float hi=max(mid,max(max(nw,ne),max(sw,se)));
  float contrast=hi-lo;
  float threshold=max(.038,hi*.105);
  if(contrast<=threshold)return centre;
  vec2 tangent=vec2(nw+ne-sw-se,nw+sw-ne-se);
  float strength=length(tangent);
  if(strength<.045)return centre;
  vec2 d=px*tangent/strength;
  vec3 close=.5*(textureLod(source,uv-.47*d,0.).rgb+textureLod(source,uv+.47*d,0.).rgb);
  vec3 wide=.5*close+.25*(textureLod(source,uv-1.42*d,0.).rgb+textureLod(source,uv+1.42*d,0.).rgb);
  float w=edgeLuma(wide);
  if(w<lo || w>hi || abs(w-mid)>.30*contrast)wide=close;
  float amount=.79*smoothstep(threshold,2.4*threshold,contrast);
  return mix(centre,wide,amount);
}
void main(){
  vec4 pixel=textureLod(source,uv,0.);
  vec2 px=1./vec2(textureSize(source,0));
  vec3 col=antialias(pixel.rgb,px);
  float z=zAt(uv);
  vec3 p0=position(uv,z);
  if(detailFX>0 && z<65.){
    vec3 dx=dFdx(p0),dy=dFdy(p0);
    vec3 n=normalize(cross(dx,dy));if(dot(n,-p0)<0.)n=-n;
    const vec2 dirs[8]=vec2[8](vec2(.93,.35),vec2(-.34,.93),vec2(-.94,-.32),vec2(.30,-.95),
      vec2(.46,.89),vec2(-.90,.45),vec2(-.44,-.90),vec2(.90,-.43));
    float occ=0.;
    for(int i=0;i<8;i++){
      float radius=i<4?.24:.87;
      vec2 sampleUV=clamp(uv+dirs[i]*radius/(max(z,.40)*2.*lens),0.,1.);
      vec3 delta=position(sampleUV,zAt(sampleUV))-p0;float dist=length(delta);
      occ+=max(0.,dot(n,delta)/max(dist,.001)-.09)*(1.-smoothstep(radius*.34,radius*2.75,dist));
    }
    col*=1.-min(.49,occ*.195)*(1.-smoothstep(31.,65.,z));
  }
  float coc=clamp(abs(1./max(.4,z)-1./focus)*aperture*float(textureSize(source,0).y)/1080.,0.,7.6);
  // Keep the body at the front of a manual close-up in focus; retain the
  // director's focal plane in film mode and depth of field outside the car.
  if(inspectView)coc*=mix(1.,smoothstep(1.3,4.7,z),smoothstep(.15,.55,pixel.a));
  if(detailFX>1 && coc>.45){
    vec3 sum=col;float weight=1.;
    for(int j=0;j<12;j++){
      float a=float(j)*2.39996,r=sqrt((float(j)+.5)/12.);
      vec2 tc=uv+vec2(cos(a),sin(a))*r*coc*px;
      float nz=zAt(tc), w=smoothstep(z*.89,z*.997,nz);
      sum+=textureLod(source,tc,max(0.,log2(coc*.46))).rgb*w;weight+=w;
    }
    col=mix(col,sum/weight,smoothstep(.35,1.4,coc)*.83);
  }
  if(shutter>.0 && z<850.){
    vec3 world=eye+right*p0.x+up*p0.y+forward*z;
    float tag=pixel.a;
    float vehicle=tag>.87?1.:tag;
    float rimCoverage=0.;
    if(vehicle>.86 && wheelShutter>0.)col=spinningRim(col,world,z,tag,rimCoverage);
    vec3 prior=mix(world,(previousCar*vec4(world,1.)).xyz,vehicle);
    vec4 clip=previousVP*vec4(prior,1.);
    vec2 motion=(uv-(clip.xy/max(.01,clip.w)*.5+.5))*shutter;
    float extent=length(motion/px);motion*=min(1.,31./max(1.,extent));
    // Chassis reprojection samples the unfiltered colour buffer. On a
    // suspension stroke those taps would put sharp spokes back on the rim.
    if(extent>.8 && rimCoverage<1.){
      vec3 blur=col;float weights=1.;
      for(int k=1;k<=6;k++){
        vec2 tc=clamp(uv-motion*(float(k)/7.),0.,1.);
        vec4 tap=textureLod(source,tc,0.);
        float w=(1.-smoothstep(.09,.60,abs((tap.a>.87?1.:tap.a)-vehicle)))*(1.-smoothstep(.06,.33,abs(zAt(tc)-z)/max(z,.25)));
        blur+=tap.rgb*w;weights+=w;
      }
      col=mix(col,blur/weights,.71*(1.-rimCoverage));
    }
  }
  float bias=log2(float(textureSize(source,0).y)/900.);
  vec3 core=textureLod(source,uv,3.3+bias).rgb;
  vec3 haze=textureLod(source,uv,5.2+bias).rgb;
  vec3 veil=textureLod(source,uv,6.8+bias).rgb;
  vec3 bloom=max(core-.67,0.)*.19+max(haze-.175,0.)*.24+max(veil-.13,0.)*.09;
  vec3 streak=vec3(0.);
  if(detailFX>1)for(int j=1;j<=18;j++){
    float q=float(j)/18.;
    vec2 d=vec2(.116*q*q,0.);
    streak+=max(textureLod(source,uv+d,2.3+bias+q).rgb-.96,0.)*(1.-q);
    streak+=max(textureLod(source,uv-d,2.3+bias+q).rgb-.96,0.)*(1.-q);
  }
  vec2 nd=uv*2.-1.;
  vec3 viewDir=normalize(forward+right*nd.x*lens.x+up*nd.y*lens.y);
  vec3 wakeRay=forward+right*nd.x*lens.x+up*nd.y*lens.y;
  if(rivalSlide.x>.01)col=spray(col,wakeRay,z,toRival,rivalSlide);
  col=spray(col,wakeRay,z,toVehicle,vec3(sliding,velocity,travel));
  float flare=pow(max(0.,dot(sun,viewDir)),64.);
  col+=bloom+streak*vec3(.004,.005,.006)+vec3(.037,.013,.003)*flare;
  float forwardScatter=pow(max(0.,dot(viewDir,sun)),COURSE==1?4.7:8.5);
  if(detailFX>0&&forwardScatter>.022&&z>3.&&weather.x<.97){
    float beam=shafts(eye,wakeRay,z);
    vec3 shaftTint=COURSE==0?vec3(.121,.049,.015):COURSE==1?vec3(.164,.151,.093):
      COURSE==3?vec3(.078,.098,.123):vec3(.126,.096,.065);
    col+=shaftTint*beam*forwardScatter*(1.-weather.x)*smoothstep(3.,9.,z);
  }
  col*=(COURSE==4?1.036:1.26)*(1.-.113*dot(nd,nd));
  vec3 film=pow(tone(col),vec3(.464));
  float y=dot(film,vec3(.2126,.7152,.0722));
  film=mix(vec3(y),film,COURSE==2?.87:COURSE==1?.91:COURSE==4?.93:1.04);
  film=film*vec3(1.013,.998,.955)+vec3(.004,.012,.022)*(1.-y);
  float seed=floor(clock*24.+.5);
  float dither=fract(52.9829189*fract(dot(gl_FragCoord.xy+seed*vec2(7.21,4.81),vec2(.06711056,.00583715))))-.5;
  if(weather.x>.001){
    float mist=weather.x*(1.-exp(-.007*z));
    vec3 cold=mix(film,vec3(y),.26)*vec3(.74,.851,.976);
    film=mix(film,cold,weather.x);
    film=mix(film,vec3(.295,.371,.464),mist*.67);
    vec2 c=nd*vec2(lens.x/lens.y,1.);
    #if COURSE==3
      float flakes=.77*snowLayer(c,8.2,z,.91)+.87*snowLayer(c,15.7,z,2.6)
          +.71*snowLayer(c,28.1,z,5.3)+.52*snowLayer(c,46.9,z,11.2);
      film=mix(film,vec3(.675,.771,.842),mist*.49);
      film=mix(film,vec3(.98,.994,1.),clamp(flakes*weather.x,0.,.94));
    #else
      float drops=showers(c,69.,z)*.32+showers(c+1.31,131.,z)*.23+showers(c-.354,211.,z)*.14;
      film=mix(film,vec3(.82,.91,1.),drops*weather.x);
    #endif
  }
  outColor=vec4(film+dither*(.005+.007*y),1.);
}`;
  globalThis.CoastShadersHD = {
    head,atmosphere,
    screen,
    geometry,
    depth,
    depthFragment: head + "void main(){}",
    sky,
    background,
    probe,
    raySurface, rayPass,
    lighting,
    post,
  };
})();
