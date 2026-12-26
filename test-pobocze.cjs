"use strict";
// Start at the guardrail, wheels turned out. Time the return without
// obstacles, rivals, bonus grip or the manual reset.
const assert=require("node:assert/strict");
require("./src/geometria");
let count=0,maxTime=0;
for(let id=0;id<5;id++){
  globalThis.routeId=id;
  for(const name of ["trasa","rajd"]){
    const src=require.resolve("./src/"+name);
    delete require.cache[src];require(src);
  }
  const {edge,wall,course}=CoastTrack;
  for(const dir of [-1,1]) for(let s=0;s<Rally.L;s+=10){
    const race=new Rally.Race(0,2),p=race.player;
    race.cars=race.order=[p];
    race.nextEvent=Rally.crossings.length;
    race.nextPickup=Rally.pickups.length;
    Object.assign(p,{s,d:dir*(wall-1.11),steer:dir});
    const control={...Rally.idle,gas:1,steer:-dir};
    while(Math.abs(p.d)>edge-.85&&race.time<2.5)race.tick(control);
    assert.ok(Math.abs(p.d)<=edge-.85,course.name+" at "+s+" m, side "+dir);
    assert.equal(p.crash,0);
    maxTime=Math.max(maxTime,race.time);count++;
  }
  // With the brake held, steering cannot move a stationary car sideways.
  const stopped=new Rally.Race(0,2),p=stopped.player;
  stopped.cars=stopped.order=[p];
  p.s=10;p.d=5.5;
  for(let i=0;i<60;i++)stopped.tick({...Rally.idle,brake:1,steer:-1});
  assert.equal(p.speed,0);assert.equal(p.d,5.5);
}
console.log(count,"wet shoulder starts across 5 routes. Slowest return",maxTime.toFixed(3),"s");
