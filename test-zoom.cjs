/* Camera clearance and controls at the wheel. */
"use strict";
const assert=require("node:assert/strict");
for(const n of ["geometria","trasa","rajd","widoki"])require("./src/"+n+".js");
const rig=new Cameras.Rig();
for(let camera=0;camera<3;camera++)for(const aspect of [390/844,16/9,844/390]){
  const p=Rally.vehicle(0,2);
  for(let s=0;s<Rally.L;s+=1.75){
    p.s=s;p.d=3.4*Math.sin(.04*s);p.speed=44;p.side=4;p.steer=.71;p.heading=.12;
    const st=Rally.pose(p),v=rig.get(p,st,camera,.033,aspect,s/42);
    assert(Math.abs(Geo.dot(v.forward,v.up))<1e-6);
    assert(Math.abs(Geo.dot(v.right,v.up))<1e-6);
    assert(Math.hypot(...v.forward)>.99);
    const [x,y,z]=v.eye;
    const h=y-CoastTrack.terrain(x,z);
    assert(h>.86);
    if(camera===2 && Math.abs(s-10.9-Math.round((s-10.9)*3/Rally.L)*Rally.L/3)<8)assert(h<4.96);
  }
}
for(const d of [-1,1]){
  const r=new Rally.Race(),p=r.player;
  p.s=200;p.speed=29;
  const start=p.d;
  for(let i=0;i<40;i++)r.tick({...Rally.idle,gas:1,steer:d});
  assert((p.d-start)*d>0);
  const prev=p.speed;
  for(let i=0;i<60;i++)r.tick({...Rally.idle,brake:1});
  assert(p.speed<prev-5);
}
assert(Rally.weather(19,0).rain===1&&Rally.weather(39,0).rain===0&&Rally.weather(39,0).wet>.4);
const r=new Rally.Race();for(let i=0;i<3602;i++)r.tick();
assert.equal(r.status,"timeout");
console.log("OK: 3 cameras / lap, gantries, steering, braking, wet road and timeout");
