/* Costa GT · software ray traversal in WebGL 2.
   Threaded BVHs share one RGBA32F atlas. Meshes are in their native frames.
   The acceleration structure is immutable. Only rigid transforms change. */
(() => {
  "use strict";
  const WIDTH = 2048, GROUPS = 16, LEAF = 6;
  const count = meshes => meshes.reduce((n, m) => n + m.i.length / 3, 0);

  // Depth first. A node stores its escape address, so a ray that misses can
  // skip the whole subtree without a per-fragment stack. A triangle occupies
  // three texels (origin, edge 1, edge 2), with material and albedo in W.
  function pack(scene, car, material) {
    const sets = [scene], batches = new Map(), anchors = new Map();
    car.instances(CoastTrack.state(0), (mesh, matrix) => {
      if (mesh.mat === "glass") return;
      if (!batches.has(matrix)) {
        anchors.set(mesh, sets.length);
        batches.set(matrix, []);
        sets.push(batches.get(matrix));
      }
      batches.get(matrix).push(mesh);
    });
    if (sets.length > GROUPS) throw Error("Too many ray instances");
    const triangles = sets.reduce((n, meshes) => n + count(meshes), 0);
    // At least two triangles per leaf, at most two nodes per leaf.
    const buffer = new Float32Array(Math.ceil((5 * triangles + 4 * GROUPS) / WIDTH) * WIDTH * 4);
    const roots = new Int32Array(GROUPS * 2);
    let offset = 0;
    for (const [slot, meshes] of sets.entries()) {
      const n = count(meshes);
      const order = new Uint32Array(n), owner = new Uint32Array(n), first = new Uint32Array(n);
      const bounds = new Float32Array(n * 6), centres = new Float32Array(n * 3);
      let k = 0;
      for (let m = 0; m < meshes.length; m++) {
        const { v, i } = meshes[m];
        for (let j = 0; j < i.length; j += 3, k++) {
          order[k] = k;
          owner[k] = m;
          first[k] = j;
          const a = i[j] * Geo.STRIDE, b = i[j + 1] * Geo.STRIDE, c = i[j + 2] * Geo.STRIDE;
          for (let d = 0; d < 3; d++) {
            const x = v[a + d], y = v[b + d], z = v[c + d];
            bounds[k * 6 + d] = Math.min(x, y, z);
            bounds[k * 6 + 3 + d] = Math.max(x, y, z);
            centres[k * 3 + d] = (x + y + z) / 3;
          }
        }
      }
      function emit(id) {
        const mesh = meshes[owner[id]], { v, i } = mesh, j = first[id];
        const a = i[j] * Geo.STRIDE, b = i[j + 1] * Geo.STRIDE, c = i[j + 2] * Geo.STRIDE;
        const start = offset * 4;
        for (let d = 0; d < 3; d++) {
          buffer[start + d] = v[a + d];
          buffer[start + 4 + d] = v[b + d] - v[a + d];
          buffer[start + 8 + d] = v[c + d] - v[a + d];
        }
        const mat = material(mesh);
        buffer[start + 3] = mat;
        if (mat === 8) {
          // Lateral road coordinates in mm. Two 12-bit signed differences
          // fit losslessly in one float for this 0.9 m-wide strip mesh.
          buffer[start + 7] = v[a + 10];
          buffer[start + 11] = (2048 + Math.round((v[b + 10] - v[a + 10]) * 1000)) * 4096 +
            2048 + Math.round((v[c + 10] - v[a + 10]) * 1000);
        } else {
          let rgb = 0;
          for (let d = 6; d < 9; d++)
            rgb = 256 * rgb + Math.round(Geo.clamp((v[a + d] + v[b + d] + v[c + d]) / 3, 0, 255));
          buffer[start + 7] = rgb;
        }
        offset += 3;
      }
      function node(start, end) {
        const address = offset * 4;
        offset += 2;
        let x0 = Infinity, y0 = Infinity, z0 = Infinity;
        let x1 = -Infinity, y1 = -Infinity, z1 = -Infinity;
        for (let q = start; q < end; q++) {
          const i = order[q] * 6;
          x0 = Math.min(x0, bounds[i]); y0 = Math.min(y0, bounds[i+1]); z0 = Math.min(z0, bounds[i+2]);
          x1 = Math.max(x1, bounds[i+3]); y1 = Math.max(y1, bounds[i+4]); z1 = Math.max(z1, bounds[i+5]);
        }
        buffer[address] = x0; buffer[address+1] = y0; buffer[address+2] = z0;
        buffer[address+4] = x1; buffer[address+5] = y1; buffer[address+6] = z1;
        if (end - start <= LEAF) {
          buffer[address + 7] = end - start;
          for (let q = start; q < end; q++) emit(order[q]);
        } else {
          const dx = x1 - x0, dy = y1 - y0, dz = z1 - z0;
          const axis = dy > dx && dy > dz ? 1 : dz > dx ? 2 : 0;
          const split = (buffer[address + axis] + buffer[address + axis + 4]) * 0.5;
          let mid = start;
          for (let q = start; q < end; q++) {
            const id = order[q];
            if (centres[id * 3 + axis] < split) {
              order[q] = order[mid];
              order[mid++] = id;
            }
          }
          if (Math.min(mid - start, end - mid) < Math.max(2, (end - start) / 16))
            mid = (start + end) >>> 1;
          node(start, mid);
          node(mid, end);
        }
        buffer[address + 3] = offset;
      }
      roots[slot * 2] = offset;
      if (n) node(0, n);
      roots[slot * 2 + 1] = offset;
    }
    const height = Math.ceil(offset / WIDTH);
    if (height * WIDTH * 4 > buffer.length) throw Error("Ray atlas overflow");
    return { width: WIDTH, height, pixels: buffer.subarray(0, height * WIDTH * 4),
      roots, anchors, triangles, groups: sets.length };
  }


  const glsl = `
uniform highp sampler2D rayAtlas;
uniform highp ivec2 rayRoot[${GROUPS}];
uniform mat4 rayInverse[${GROUPS}];
uniform int rayInstances;
uniform vec3 rayPaint;
uniform vec3 probeEyeA,probeEyeB;
vec4 rayData(int index){
  return texelFetch(rayAtlas,ivec2(index & 2047,index >> 11),0);
}
vec3 safeReciprocal(vec3 d){
  return mix(vec3(-1.),vec3(1.),greaterThanEqual(d,vec3(0.)))/max(abs(d),vec3(1e-9));
}
bool rayBounds(vec3 o,vec3 inv,vec3 lo,vec3 hi,float limit){
  vec3 p=(lo-o)*inv, q=(hi-o)*inv;
  vec3 nearT=min(p,q),farT=max(p,q);
  return max(max(nearT.x,nearT.y),max(0.,nearT.z))<=min(min(farT.x,farT.y),min(limit,farT.z));
}
struct RayHit {float t; int index; int instance; vec2 bary;};
// A sun ray finishes at its first blocker. A specular ray keeps the closest
// triangle across the landscape and every independently moving assembly.
bool traceScene(vec3 origin,vec3 dir,bool anyHit,inout RayHit hit){
  vec3 toCar=car-origin;
  float along=clamp(dot(toCar,dir),0.,hit.t);
  vec3 closest=toCar-dir*along;
  int groups=dot(closest,closest)<9. ? rayInstances : 1;
  for(int g=0;g<groups;g++){
    vec3 o=(rayInverse[g]*vec4(origin,1.)).xyz;
    vec3 d=mat3(rayInverse[g])*dir;
    vec3 inv=safeReciprocal(d);
    ivec2 root=rayRoot[g];
    int cursor=root.x;
    for(int stepIndex=0;stepIndex<768 && cursor<root.y;stepIndex++){
      vec4 lo=rayData(cursor),hi=rayData(cursor+1);
      if(!rayBounds(o,inv,lo.xyz,hi.xyz,hit.t)){cursor=int(lo.w);continue;}
      cursor+=2;
      int count=int(hi.w);
      for(int j=0;j<count;j++,cursor+=3){
        vec4 a=rayData(cursor);
        vec3 e=rayData(cursor+1).xyz,f=rayData(cursor+2).xyz;
        // Double sided Moller-Trumbore. Reject degenerate triangles before division.
        vec3 p=cross(d,f);
        float det=dot(e,p);
        if(abs(det)<1.e-11)continue;
        vec3 r=o-a.xyz;
        float u=dot(r,p)/det;
        if(u<0. || u>1.)continue;
        vec3 q=cross(r,e);
        float v=dot(d,q)/det;
        if(v<0. || v+u>1.)continue;
        float t=dot(f,q)/det;
        if(t<.00045 || t>=hit.t)continue;
        if(anyHit)return true;
        hit=RayHit(t,cursor,g,vec2(u,v));
      }
    }
  }
  return hit.index>=0;
}
float sunVisibility(vec3 pos,vec3 normal){
  RayHit blocker=RayHit(1100.,-1,0,vec2(0.));
  return traceScene(pos+normal*(.0007+.0000022*dot(pos-eye,pos-eye))+sun*.0005,sun,true,blocker)?0.:1.;
}
vec3 tracedReflection(vec3 pos,vec3 surfaceNormal,vec3 dir,vec3 fallback){
  RayHit hit=RayHit(420.,-1,0,vec2(0.));
  vec3 origin=pos+surfaceNormal*.0014;
  if(!traceScene(origin,dir,false,hit))return fallback;
  vec3 hitPoint=origin+dir*hit.t;
  vec4 a=rayData(hit.index),b=rayData(hit.index+1),c=rayData(hit.index+2);
  int id=int(a.w);
  vec3 n=normalize(transpose(mat3(rayInverse[hit.instance]))*cross(b.xyz,c.xyz));
  if(dot(n,dir)>0.)n=-n;
  vec3 tintHit=vec3(floor(b.w/65536.),mod(floor(b.w/256.),256.),mod(b.w,256.))/255.;
  vec3 albedo=pow(max(tintHit,vec3(0.)),vec3(2.2));
  if(id==1 && dot(rayPaint,rayPaint)>0.)albedo=albedo.r*rayPaint;
  if(id==8){
    vec2 slope=(vec2(floor(c.w/4096.),mod(c.w,4096.))-2048.)*.001;
    float side=abs(b.w+dot(hit.bary,slope));
    float stripe=1.-smoothstep(.048,.082,abs(side-.121));
    float edge=1.-smoothstep(.052,.088,abs(side-4.32));
    albedo=mix(mix(vec3(.048,.052,.060),vec3(.70,.405,.075),stripe),vec3(.56),edge);
  }
  vec3 bounced=albedo*(ambient(n)+sunlight*max(dot(n,sun),0.));
  if(id==18)bounced=tintHit*tintHit*(tintHit.g<.30?5.:9.);
  if(id==6)bounced+=vec3(1.65,1.12,.59);
  if(id==7)bounced+=vec3(.76,.01,.002);
  if(id==3 || id==4 || id==12 || id==17)
    bounced+=environment(reflect(dir,n),id==3?.12:.31)*.40;
  if(id==16){
    // Fetch the procedural windows in the direction of the actual hit.
    bounced=mix(textureLod(probeA,hitPoint-probeEyeA,.65).rgb,
      textureLod(probeB,hitPoint-probeEyeB,.65).rgb,rayMix);
  }else bounced=fog(bounced,hit.t,-dir);
  float weight=hit.instance==0 ? mix(.86,.35,smoothstep(32.,300.,hit.t)) : .87;
  return mix(fallback,bounced,weight);
}
`;
  globalThis.CoastRays = { pack, glsl, GROUPS };
})();

