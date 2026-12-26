// Offline adapter for the glTF 2.0 Poly Haven fir sets. No engine or glTF dependency.
// Keep the woody mesh. Fit two needle sprays per original connected twig instead
// of instancing hundreds of thousands of leaf triangles on every roadside tree.
"use strict";
const fs=require("node:fs"),path=require("node:path"),crypto=require("node:crypto");
const read=f=>fs.readFileSync(path.join(__dirname,f));
const sub=(a,b)=>a.map((v,i)=>v-b[i]), add=(a,b)=>a.map((v,i)=>v+b[i]);
const mul=(a,b)=>a.map(v=>v*b), unit=a=>mul(a,1/(Math.hypot(...a)||1));
const cross=([x,y,z],[a,b,c])=>[y*c-z*b,z*a-x*c,x*b-y*a];
const pt=(v,i)=>[v[i*3],v[i*3+1],v[i*3+2]];
const data=[];
function load(id,base,filename) {
  const g=JSON.parse(read(id+".gltf")),b=read(filename);
  if (b.length+base!==g.buffers[0].byteLength)throw Error("Incorrect glTF buffer length");
  function attrib(i) {
    const a=g.accessors[i],v=g.bufferViews[a.bufferView],n={VEC3:3,VEC2:2,SCALAR:1}[a.type];
    const t={5123:Uint16Array,5125:Uint32Array,5126:Float32Array}[a.componentType];
    if (v.byteStride||!n||!t||v.byteOffset<base)throw Error("Unsupported accessor");
    return new t(b.buffer,b.byteOffset+v.byteOffset+(a.byteOffset||0)-base,n*a.count);
  }
  return function(meshId){
    const parts=g.meshes[meshId].primitives;
    const height=Math.max(...parts.map(p=>g.accessors[p.attributes.POSITION].max[1]));
    const verts=[],indices=[];
    const vertex=(p,n,uv,green)=>{
      const idx=verts.length;
      verts.push([mul(p,1/height),n,uv,green]);return idx;
    };
    let stems=0;
    for(const m of parts){
      const v=attrib(m.attributes.POSITION),N=attrib(m.attributes.NORMAL),I=attrib(m.indices);
      const uv=m.attributes.TEXCOORD_0!==undefined?attrib(m.attributes.TEXCOORD_0):null;
      const mat=g.materials[m.material].name;
      if(!mat.includes("twig")){
        const remap=[],grid=new Map(),trunk=mat.includes("trunk");
        for(let i=0;i<v.length/3;i++){
          const p=pt(v,i),n=pt(N,i);
          // The large tree has a scanned buttress with a very dense trunk.
          const key=trunk?p.map((x,k)=>Math.round(x*(k===1?10:27))).join():i;
          if(!grid.has(key))grid.set(key,vertex(p,n,[Math.atan2(p[0],p[2])/Math.PI,p[1]*.73+p[2]*.29],0));
          remap.push(grid.get(key));
        }
        for(let i=0;i<I.length;i+=3) {
          const a=remap[I[i]],b=remap[I[i+1]],c=remap[I[i+2]];
          if(a!==b&&b!==c&&a!==c)indices.push(a,b,c);
        }
        continue;
      }
      // Connected components separate twig stems (UVs on the bark strip)
      // from individual sprays of needles. V runs from the tip to the base.
      const parent=Int32Array.from({length:v.length/3},(_,i)=>i);
      function root(i){while(i!==parent[i]){parent[i]=parent[parent[i]];i=parent[i];}return i;}
      for(let i=0;i<I.length;i+=3)parent[root(I[i+1])]=parent[root(I[i+2])]=root(I[i]);
      const groups=new Map();
      for(let i=0;i<parent.length;i++){
        const k=root(i);if(!groups.has(k))groups.set(k,[]);groups.get(k).push(i);
      }
      for(const group of groups.values()){
        if(group.length<=10)continue;
        const points=group.filter(i=>uv[2*i]<.17).sort((a,b)=>uv[b*2+1]-uv[a*2+1]);
        if(points.length<3)continue;
        const start=pt(v,points[0]),tip=pt(v,points.at(-1));
        const delta=sub(tip,start),length=Math.hypot(...delta);
        if(length<.03)continue;
        const axis=unit(delta),side=unit(cross(axis,Math.abs(axis[1])>.94?[1,0,0]:[0,1,0]));
        const normal=unit(cross(side,axis));
        const theta=Math.sin(++stems*32.135)*.51;
        for(let k=0;k<2;k++){
          const a=theta+k*1.5708;
          const wing=add(mul(side,Math.cos(a)),mul(normal,Math.sin(a)));
          const n=unit(add(mul(cross(wing,axis),.53),[axis[0],.58,axis[2]]));
          const width=length*(k?.358:.477);
          // Two independent regions of the supplied twig texture.
          const [l,t,r,b]=k?[.63,.037,.974,.374]:[.30,.417,.654,.782];
          const rootPos=add(start,mul(delta,-.047)),end=add(tip,mul(delta,.10));
          const v0=vertex(add(rootPos,mul(wing,-width)),n,[l,b],1);
          vertex(add(rootPos,mul(wing,width)),n,[r,b],1);
          vertex(add(end,mul(wing,-width)),n,[l,t],1);
          vertex(add(end,mul(wing,width)),n,[r,t],1);
          indices.push(v0,v0+1,v0+2, v0+1,v0+3,v0+2);
        }
      }
    }
    if(!stems||verts.length>=65536)throw Error("Invalid fir geometry");
    const packed=Buffer.alloc(verts.length*16);
    const sn=x=>Math.round(Math.max(-1,Math.min(x,1))*32767);
    verts.forEach(([p,n,uv,kind],i)=>{
      const b=i*16;
      for(let j=0;j<3;j++){
        packed.writeInt16LE(sn(p[j]/1.08),b+2*j);
        packed.writeInt8(Math.round(127*n[j]),b+8+j);
      }
      packed.writeInt8(kind*127,b+11);
      uv.forEach((x,j)=>packed.writeInt16LE(sn(x/16),b+12+2*j));
    });
    console.log(g.nodes[meshId].name,stems,"twigs,",verts.length,"vertices,",indices.length/3,"triangles");
    data.push({v:packed.toString("base64"),i:Buffer.from(Uint16Array.from(indices).buffer).toString("base64")});
  };
}
const sapling=load("fir_sapling_medium",0,"fir_sapling_medium.bin");
for (let i=0;i<3;i++)sapling(i);
load("fir_tree_01",445212268,"fir_c.bin")(2);
const textures=["twigs_diff","twigs_alpha","branches_diff"].map(name=>read("fir_sapling_medium_"+name+"_1k.jpg").toString("base64"));
const output=JSON.stringify({models:data,textures});
fs.writeFileSync(path.join(__dirname,"jodly.json"),output);
console.log(output.length,crypto.createHash("sha256").update(output).digest("hex"));
