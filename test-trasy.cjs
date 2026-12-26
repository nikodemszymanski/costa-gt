"use strict";
const assert=require("node:assert/strict");
require("./src/geometria.js");
require("./src/trasa.js");
const routeCount=CoastTrack.courses.length;
for(let id=0;id<routeCount;id++){
  globalThis.routeId=id;
  for(const file of ["trasa","rajd"]){
    const src=require.resolve("./src/"+file+".js");
    delete require.cache[src];require(src);
  }
  assert.equal(CoastTrack.id,id);
  for(let mode=0;mode<3;mode++){
    const r=new Rally.Race(0,mode), p=r.player;
    let min=30,discrete=0;
    while(r.status==="running"&&r.time<210){
      if(++discrete%18===1){
        const control=(Rally.bend(p.s+4)*p.speed**2*.265-p.d*1.53-p.side*.48)/8.6;
        p.testSteer=control>.24?1:control<-.24?-1:0;
      }
      r.tick({gas:1,steer:p.testSteer,hand:false,brake:0});
      min=Math.min(min,r.limit);
    }
    console.log(id,CoastTrack.course.name,Rally.weatherLabels[mode],r.status,r.time.toFixed(2),r.rank,min.toFixed(1),r.score);
    assert.equal(r.status,"finished");
    assert.equal(r.times.length,2);assert.equal(r.gate,6);assert.ok(r.score>0);
    assert.ok(r.cars.every(c=>Number.isFinite(c.s)&&Number.isFinite(c.speed)));
  }
  const r=new Rally.Race();r.reward("A",120);r.reward("B",200);assert.equal(r.score,520);
  for(let i=0;i<600;i++)r.tick();
  assert.equal(r.combo,0);
}
