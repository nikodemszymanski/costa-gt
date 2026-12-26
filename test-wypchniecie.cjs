"use strict";
const assert=require("node:assert/strict");
const path=require("node:path"),fs=require("node:fs"),{pathToFileURL}=require("node:url");
require("./src/geometria.js");
function load(id){
  globalThis.routeId=id;
  for(const f of ["trasa","rajd"]){
    const src=require.resolve("./src/"+f+".js");
    delete require.cache[src];require(src);
  }
}
function grid(mode,dir){
  const r=new Rally.Race(0,mode);
  r.time=7;r.nextEvent=Rally.crossings.length;
  for(const c of r.cars)Object.assign(c,{s:-60-c.id*10,speed:26});
  Object.assign(r.player,{s:15,d:-.82*dir,steer:.83*dir,side:6.1*dir,speed:33});
  Object.assign(r.cars[1],{s:16.14,d:1.38*dir,speed:32});
  return r;
}
function verify(){
  for(let id=0;id<5;id++){
    load(id);
    for(const mode of [0,1,2])for(const dir of [-1,1]){
      const r=grid(mode,dir),[p,q]=r.cars;
      let reached=0,next=0;
      for(let n=0;n<460;n++){
        const keep=(Rally.bend(p.s+4)*p.speed**2*.27-1.68*p.d-p.side*.46)/8.6;
        r.tick({...Rally.idle,gas:1,steer:n<6?dir:Geo.clamp(keep,-1,1)});
        const offset=q.d*dir;
        reached=Math.max(reached,offset);
        assert(Math.abs(q.d)+Math.abs(Math.sin(q.heading))*2.31+.95*Math.cos(q.heading)<CoastTrack.wall+.02);
        if(!next&&r.outs){
          assert(offset>CoastTrack.edge+.77,"Reward requires leaving the course");
          assert(q.speed<30&&q.slip>.25&&r.outNotice.includes(q.name));
          next=n;
        }
      }
      assert(reached>5.36&&next>12&&next<120,[id,mode,dir,reached,next].join(" "));
      assert.equal(r.outs,1,"No repeated rewards on one push");
      assert(q.shove===null&&Math.abs(q.d)<3.85&&q.speed>13,"Rival must rejoin");
      assert(r.outUntil<r.time);
    }
    // No bonus for a light rub, a low-speed hit, an AI-initiated
    // collision, a rear bump, or a car which already finished.
    for(const mode of ["rub","slow","ai","rear","finish"]){
      const r=grid(1,1),[p,q]=r.cars;
      p.d=-.5;
      if(mode==="rub")p.side=.3;
      if(mode==="slow")p.speed=9;
      if(mode==="ai"){p.steer=p.side=0;q.side=-6;}
      if(mode==="rear"){q.d=p.d;q.s=p.s+4.59;q.speed=24;}
      if(mode==="finish")q.finish=7;
      r.tick({...Rally.idle,steer:mode==="ai"?0:1});
      assert.equal(q.shove,null,mode);
      assert.equal(r.outs,0);
    }
    // Wrapping across the start line must still register physical contact.
    const seam=grid(1,-1);
    seam.player.s=Rally.L-.61;seam.cars[1].s=.42;
    seam.player.d=.54;
    seam.tick({...Rally.idle,steer:-1});
    assert(seam.cars[1].shove);
    console.log(CoastTrack.course.name,"both sides / 3 weathers / recovery / contact exceptions / lap seam OK");
  }
}

async function browserTest(){
  const {chromium}=require("playwright-core");
  const b=await chromium.launch({channel:process.env.COSTA_BROWSER||"chrome",headless:true});
  try{
    const page=await b.newPage({offline:true,viewport:{width:1440,height:810}});
    const errors=[];
    page.on("pageerror",e=>errors.push(e.message));
    const folder=path.join(__dirname,"test","wypchniecie");
    fs.mkdirSync(folder,{recursive:true});
    await page.goto(pathToFileURL(path.join(__dirname,"index.html")).href+"?test&tor=2");
    await page.waitForFunction(()=>window.checkRace&&checkRace().phase==="garage"&&document.querySelector("#boot").hidden);
    await page.click('[data-weather="1"]');
    await page.click("#start");
    await page.waitForFunction(()=>checkRace().phase==="drive");
    // Freeze only the frame clock. The same input handlers, accumulator,
    // AI, collision response and cameras as in a live race run on each frame.
    await page.evaluate(()=>{
      const raf=requestAnimationFrame.bind(window);
      let time=performance.now();
      window.requestAnimationFrame=cb=>raf(()=>cb(time));
      window.frameStep=ms=>new Promise(resolve=>{time+=ms;raf(()=>raf(()=>resolve()));});
    });
    await page.evaluate(()=>frameStep(0));
    await page.evaluate(()=>{
      const r=checkRace().race;
      r.time=7;
      for(const c of r.cars)Object.assign(c,{s:70+c.id*11,speed:33});
      Object.assign(r.player,{s:16,d:-1.29,speed:34,travel:16});
      Object.assign(r.cars[1],{s:17.4,d:1.5,speed:32,travel:17.4,color:1});
    });
    const step=ms=>page.evaluate(n=>frameStep(n),ms);
    const snap=label=>page.screenshot({path:path.join(folder,label+".jpg"),quality:95});
    await page.keyboard.down("ArrowUp");await page.keyboard.down("ArrowRight");
    for(let i=0;i<5;i++)await step(84);
    await page.keyboard.up("ArrowRight");await snap("kontakt");
    assert(await page.evaluate(()=>!!checkRace().race.cars[1].shove),"Side swipe with keyboard");
    await page.keyboard.down("ArrowLeft");
    for(let i=0;i<3;i++)await step(65);
    await page.keyboard.up("ArrowLeft");await snap("poslizg");
    for(let i=0;i<4;i++)await step(80);
    await snap("pobocze");
    const exit=await page.evaluate(()=>{
      const {race:r,error}=checkRace(),q=r.cars[1];
      return [r.outs,q.d,q.speed,document.querySelector("#outNotice").innerText,error];
    });
    console.log(exit);
    assert(exit[0]===1&&exit[1]>5.1&&exit[2]<30&&exit[3].includes("+")&&!exit[4]);
    await page.keyboard.press("c");await page.keyboard.press("c");await step(40);await snap("gora");
    await page.keyboard.press("Escape");
    const paused=await page.evaluate(()=>checkRace().race.cars[1].shove.age);
    await step(90);
    assert.equal(await page.evaluate(()=>checkRace().race.cars[1].shove.age),paused);
    await page.keyboard.press("Escape");await page.keyboard.up("ArrowUp");
    for(let i=0;i<34;i++)await step(80);
    const recovered=await page.evaluate(()=>{
      const {race:r,error}=checkRace(),q=r.cars[1];
      return r.outs===1&&Math.abs(q.d)<3.8&&!q.shove&&document.querySelector("#outNotice").hidden&&!error;
    });
    assert(recovered,"Rival must rejoin and score banner must clear");
    assert.deepEqual(errors,[]);
    console.log("Keyboard, HUD, WebGL, pause and re-entry OK");
  }finally{await b.close();}
}
if(process.argv.includes("--browser"))browserTest().catch(e=>{console.error(e);process.exitCode=1;});
else verify();
