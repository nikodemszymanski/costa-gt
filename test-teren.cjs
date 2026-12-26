"use strict";
const assert=require("node:assert/strict");
require("./src/geometria");
function load(id){
  global.routeId=id;
  for(const name of ["trasa","rajd","bloto"]){
    const path=require.resolve("./src/"+name);
    delete require.cache[path];require(path);
  }
}
function solo(s,d=0,speed=0){
  const r=new Rally.Race(0,2);
  r.cars=r.order=[r.player];
  Object.assign(r.player,{s,d,speed});
  r.gate=1+Math.floor(s*Rally.sectors/Rally.L);
  r.nextEvent=Rally.crossings.length;
  return r;
}
for(let route=0;route<5;route++){
  load(route);
  const {pickups,bonuses,pickupLane,step}=Rally;
  assert.equal(pickups.length,10);
  assert.equal(bonuses.length,5);
  for(let lap=0;lap<2;lap++){
    const choices=pickups.slice(lap*5,lap*5+5);
    for(const lane of ["left","right"])assert.equal(new Set(choices.map(q=>q[lane])).size,5);
  }
  for(const [index,{s,left,right}] of pickups.entries()){
    if(index)assert.ok(s-pickups[index-1].s>100);
    assert.notEqual(left,right);
    assert.ok(Rally.crossings.every(e=>Math.abs(s-e.s)>80));
    assert.ok(CoastTrack.crests.every(([m])=>Math.abs(Rally.wrap(s)-m)>35));
    for(const sign of [-1,1]){
      const r=solo(s-2.7,sign*pickupLane,49),p=r.player;
      const id=sign<0?left:right,{timer,duration}=bonuses[id];
      r.tick();
      assert.equal(r.pickup.id,id);
      assert.equal(r.nextPickup,index+1);
      assert.equal(r.score,id===4?300:150);
      if(timer)assert.equal(p[timer],duration);
      else assert.ok(Math.abs(r.limit-(30+duration-step))<1e-6);
      p.d=-p.d;r.tick();assert.equal(r.pickup.id,id);
      assert.equal(r.combo,1);
      if(timer)assert.ok(p[timer]<duration);
    }
    const miss=solo(s,0,45);
    for(let i=0;i<11;i++)miss.tick();
    assert.equal(miss.pickup,null);
    assert.equal(miss.nextPickup,index+1);
  }
  assert.equal(new Rally.Race().nextPickup,0);
  assert.equal(CoastTrack.crests.length,route===1?5:0);
}
console.log("100 lane choices, 50 misses, unique pickups on both laps OK");
load(1);
function gate(i){
  const r=solo(Rally.pickups[i].s,-Rally.pickupLane,0);
  r.tick();return r;
}
const shield=gate(1);
for(const attempt of [1,2]){
  Object.assign(shield.player,{d:CoastTrack.wall-1.10,side:5,speed:30,cooldown:0});
  shield.tick();
  assert.equal(shield.player.shield,0);
  assert.equal(shield.player.absorbed,1);
  assert.equal(shield.player.crash,attempt===1?0:1);
}
const double=gate(4);
assert.equal(double.reward("test",100),400);
for(let i=0;i<1100;i++)double.tick();
assert.equal(double.player.double,0);
assert.equal(double.reward("test",100),100);
for(const id of [0,2]){
  const r=gate(id),plain=solo(r.player.s,r.player.d);
  plain.nextPickup=r.nextPickup;
  for(const q of [r,plain]){
    q.player.speed=20;
    for(let i=0;i<46;i++)q.tick({gas:1,brake:0,steer:.6,hand:false});
  }
  if(id===0)assert.ok(r.player.speed>plain.player.speed+4);
  else assert.ok(r.player.side>plain.player.side+.5);
}
const puddles=Mud.basins();
for(const wet of [.14,.62,1]){
  let count=0,total=0;
  for(let s=0;s<Rally.L;s+=.53)for(let d=-4;d<4;d+=.22){
    if(puddles.sample(s,d)>Mud.level(wet))count++;
    total++;
  }
  const ratio=count/total;
  assert.ok(wet===.14?!ratio:wet===1?ratio>.1&&ratio<.25:ratio>.01&&ratio<.1);
  console.log("Basin coverage",wet,(ratio*100).toFixed(1)+"%");
}
for(const [center,half] of CoastTrack.crests){
  for(const speed of [15,35,48]){
    const r=solo(center-half-1,0,speed),p=r.player;
    let peak=0,flight=0,dip=0;
    for(let i=0;i<500&&p.s<center+50;i++){
      r.tick({gas:.46,brake:0,steer:0,hand:false});
      peak=Math.max(peak,p.air);
      if(p.air>0)flight+=Rally.step;
      if(p.landing)dip=Math.min(dip,p.heave);
      assert.ok(Rally.pose(p).ride.wheels.every(w=>Number.isFinite(w.height)));
    }
    assert.equal(p.air,0);
    if(speed===15)assert.equal(peak,0);
    else{
      assert.ok(peak>.1 && peak<.65 && flight<.72 && dip<-.014);
      assert.equal(p.landings,1);
    }
  }
}
console.log("5 effects, shield consumption, 5 crests at three speeds OK");
