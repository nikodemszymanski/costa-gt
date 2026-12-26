"use strict";
// Exercise the actual generated lots against the whole lap, including return
// lanes. No screenshot tolerance or browser dependency for this test.
const assert=require("node:assert/strict");
for(const name of ["geometria","bryly","skaly","runo","okolica","krajobraz","riviera","miasto"])
  require("./src/"+name+".js");
function check(id){
  globalThis.routeId=id;
  for(const name of ["trasa","rajd"]){
    const src=require.resolve("./src/"+name+".js");
    delete require.cache[src];require(src);
  }
  const T=CoastTrack,parts=new Map();
  function bucket(material,p,step=54){
    const key=[material,Math.floor(p[0]/step),Math.floor(p[2]/step),step].join("|");
    if(!parts.has(key))parts.set(key,new Geo.Builder(material));
    return parts.get(key);
  }
  if(id===0)BayCity.create(T,bucket);
  else RaceLandscape.create(T,bucket);
  const road=[];
  for(let s=0;s<T.length;s+=.9)road.push(T.atMeter(s));
  const exits=Rally.crossings.flatMap(e=>[-10,10].map(d=>Rally.road(e.s,d)));
  const distance=(x,z,path)=>{
    let min=Infinity;
    for(const a of path)min=Math.min(min,(a[0]-x)**2+(a[2]-z)**2);
    return Math.sqrt(min);
  };
  if(id){
    assert.equal(T.sites.length,[0,6,1,8][id]);
    for(const site of T.sites){
      assert(distance(site.x,site.z,road)>T.wall+site.r);
      assert(distance(site.x,site.z,exits)>4.35+site.r);
    }
  }
  const plants=T.plants;
  assert(plants.length>0);
  for(const {p,h} of plants){
    assert(p.every(Number.isFinite)&&Number.isFinite(h)&&h>0);
    assert(distance(p[0],p[2],road)>T.wall);
    assert(distance(p[0],p[2],exits)>4.35+.78*h);
  }
  const seen=new Set();
  let nearest=Infinity;
  for(const {material,vertices:a} of parts.values()){
    if(id===2?material!=="crag":!["village","litWindows"].includes(material))continue;
    assert(a.every(Number.isFinite));
    for(let i=0;i<a.length;i+=Geo.STRIDE){
      const x=a[i],z=a[i+2],key=Math.round(x*100)*1000000+Math.round(z*100);
      if(seen.has(key))continue;
      seen.add(key);
      nearest=Math.min(nearest,distance(x,z,road));
    }
  }
  assert(seen.size>0);
  assert(nearest>T.wall,T.course.name+" distance "+nearest);
  console.log(T.course.name,plants.length,"clumps, nearest vertex beyond guardrail by",(nearest-T.wall).toFixed(2),"m");
}
for(let id=0;id<4;id++)check(id);
