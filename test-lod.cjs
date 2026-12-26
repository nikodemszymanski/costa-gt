"use strict";
const assert=require("node:assert/strict"),path=require("node:path"),fs=require("node:fs");
const {pathToFileURL}=require("node:url");
globalThis.routeId=3;
for(const moduleName of ["geometria","trasa","rajd"])require("./src/"+moduleName+".js");
const {iceAt,icePatches,L}=Rally;
assert.equal(icePatches.length,5);
for(const [a,b,d] of icePatches){
  for(const lap of [0,L]){
    const x=lap+(a+b)*.5;
    assert.equal(iceAt(x,d),1);
    assert.equal(iceAt(a+lap-6,d),0);
    assert.equal(iceAt(b+lap+6,d),0);
    if(d)assert.equal(iceAt(x,-d),0);
    assert.equal(Rally.iceAhead(a+lap-40).side,Math.sign(d));
  }
}
function trial(icy,brake,steer,side=0){
  const r=new Rally.Race(0,1),p=r.player;
  r.nextEvent=Rally.crossings.length;
  const start=392;
  p.s=start;p.speed=60/3.6;p.d=0;p.side=side;
  // Identical road slope, speed, weather and car. Vary only the coefficient field.
  const saved=icy?[]:icePatches.splice(0);
  try {
    for(let i=0;i<(brake?800:48);i++){
      r.tick({gas:0,brake,steer,hand:false});
      if(p.speed<.01)break;
    }
    if(brake)assert.ok(p.speed<.01&&p.s<455,"Stop within measured area");
    assert.equal(p.crash,0);
    return {m:p.s-start,t:r.time,d:p.d,v:p.side,speed:p.speed};
  } finally {icePatches.push(...saved);}
}
const dry=trial(false,1,0),frozen=trial(true,1,0);
const dryTurn=trial(false,0,1),iceTurn=trial(true,0,1);
const drySlide=trial(false,0,0,4),iceSlide=trial(true,0,0,4);
const dryCoast=trial(false,0,0),iceCoast=trial(true,0,0);
console.log("Coast for 0.4 s, forward speed in km/h",(dryCoast.speed*3.6).toFixed(2),(iceCoast.speed*3.6).toFixed(2));
assert.ok(frozen.m>26 && frozen.m<34 && dry.m<7);
assert.ok(iceTurn.d>0 && iceTurn.d<dryTurn.d*.17);
assert.ok(iceSlide.v>3 && iceSlide.v<4);
assert.ok(iceCoast.speed>dryCoast.speed+.56);
console.log("60 km/h, brake distance in m",dry.m.toFixed(2),frozen.m.toFixed(2));
console.log("Steer for 0.4 s, lateral displacement in m",dryTurn.d.toFixed(2),iceTurn.d.toFixed(2));
console.log("Coast for 0.4 s, lateral velocity in m/s",drySlide.v.toFixed(2),iceSlide.v.toFixed(2));
async function screenshots(){
  const {chromium}=require("playwright-core");
  const b=await chromium.launch({channel:process.env.COSTA_BROWSER||"chrome",headless:true});
  try{
    fs.mkdirSync("test",{recursive:true});
    const pg=await b.newPage({offline:true,viewport:{width:1440,height:810}});
    const errors=[];pg.on("pageerror",e=>errors.push(e.message));
    await pg.goto(pathToFileURL(path.join(__dirname,"index.html")).href+"?test&tor=3");
    await pg.waitForFunction(()=>document.getElementById("boot").hidden);
    assert.equal(await pg.locator("#precipLabel").textContent(),"Śnieg");
    await pg.click('[data-weather="1"]');await pg.click("#start");
    await pg.waitForFunction(()=>checkRace().phase==="drive");
    await pg.evaluate(()=>{
      const {race:r}=checkRace();r.nextEvent=1;
      for(const c of r.cars.slice(1))c.s=40-11*c.id;
      const frame=requestAnimationFrame.bind(window),t=performance.now();
      window.requestAnimationFrame=cb=>frame(()=>cb(t));
    });
    await pg.waitForTimeout(100);
    for(const [n,s,d] of [["ahead",352,0],["full",400,0],["side",597,2.07],["exit",465,0]]){
      const data=await pg.evaluate(([s,d])=>{
        const {race:r}=checkRace();
        Object.assign(r.player,{s,d,speed:30,heading:0,side:0});
        r.time=12;r.tick(Rally.idle);
        return [r.player.ice,checkRace().error];
      },[s,d]);
      assert.equal(data[1],0);assert.equal(data[0],+(n==="full"));
      await pg.waitForTimeout(145);
      const warning=pg.locator("#warning");
      assert.equal(await warning.isVisible(),n!=="exit");
      if(n!=="exit")assert.equal(await pg.locator("#dangerType").textContent(),"Lód");
      await pg.screenshot({path:"test/lod-"+n+".jpg",quality:95});
    }
    assert.deepEqual(errors,[]);
  }finally{await b.close();}
}
if(process.argv.includes("--browser"))screenshots().catch(e=>{console.error(e);process.exitCode=1});

