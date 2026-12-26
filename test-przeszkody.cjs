"use strict";
const path=require("node:path"),fs=require("node:fs"),assert=require("node:assert/strict");
const {pathToFileURL}=require("node:url");
function load(id){
  globalThis.routeId=id;
  for(const file of ["geometria","bryly","trasa","rajd","fauna","przeszkody"]){
    const src=require.resolve("./src/"+file+".js");
    delete require.cache[src];require(src);
  }
}
// Measure ankle height in the plane of the road. The bear must always
// load at least one paw, and each foot also needs its own swing phase.
function checkBearStride(animate){
  const e={...Rally.crossings[0],d:0,escape:0};
  const at=d=>Rally.road(e.s,d),origin=at(0);
  const grade=Math.atan((at(1)[1]-at(-1)[1])*.5)*e.dir;
  const frame=Geo.pose(origin,Rally.tangent(e.s)+e.dir*Math.PI*.5,grade);
  const up=[frame[1],frame[5],frame[9]];
  const raised=new Set(),grounded=new Set();
  for(let j=0;j<120;j++){
    let min=Infinity;
    animate({...e,t:j/120-.97},(m,model)=>{
      if(!m.bones)return;
      for(const id of [4,8,12,16]){
        const x=id>8?.55:-.62,y=id>8?.139:.14,z=id%8?-.263:.263;
        const b=m.bones.subarray(16*id,16*id+16);
        const ankle=[0,1,2].map(i=>b[i]*x+b[i+4]*y+b[i+8]*z+b[i+12]);
        const height=Geo.dot(Geo.sub(Geo.point(model,ankle),origin),up)-.139;
        if(height<.008)grounded.add(id);
        if(height>.11)raised.add(id);
        min=Math.min(min,height);
      }
    });
    assert(Math.abs(min)<.008,"Bear should keep a paw on the road at tick "+j);
  }
  assert.equal(grounded.size,4);assert.equal(raised.size,4);
}
function verify(){
  for(const id of [0,1,2,3]){
    load(id);
    if(id===0){assert.equal(Rally.crossings.length,0);continue;}
    assert.equal(Rally.crossings.length,6);
    // A centred body overlaps the car. A full lane change must clear it
    // on either side, including when countersteering on a slippery surface.
    for(const c of Rally.crossings)for(const heading of [-.195,0,.195]){
      const obstacle={...c,d:0};
      const car={s:c.s,d:0,heading};
      assert.equal(Rally.intersects(car,obstacle),true);
      for(const d of [-3.18,3.18])assert.equal(Rally.intersects({...car,d},obstacle),false);
      assert.equal(Rally.intersects({...car,s:c.s-5},obstacle),false);
    }
    const animate=RoadEvents.create();
    if(id===3)checkBearStride(animate);
    const meshes=new Set();
    for(let tick=-280;tick<=180;tick+=4)animate({...Rally.crossings[0],t:tick/120,d:tick/23,escape:0},(m,transform)=>{
      assert(transform.every(Number.isFinite));
      if(m.bones){
        assert.equal(m.bones.length,18*16);
        assert(m.bones.every(Number.isFinite),"Invalid skin transform");
      }
      if(!meshes.has(m)){
        if(m.skin){
          assert.equal(m.skin.length,4*m.v.length/Geo.STRIDE);
          const count=m.bones.length/16;
          for(let i=0;i<m.skin.length;i+=4){
            for(const index of [m.skin[i],m.skin[i+1]])
              assert(Number.isInteger(index)&&index>=0&&index<count,"Invalid joint");
            for(const w of [m.skin[i+2],m.skin[i+3]])assert(w>=0&&w<=1,"Invalid weight");
          }
        }
        assert(m.v.every(Number.isFinite),"Invalid event vertex");
        assert(m.i.every(i=>i*Geo.STRIDE<m.v.length));
        meshes.add(m);
      }
    });
    assert(meshes.size>=2);
    if(id===1||id===3)assert([...meshes].some(m=>m.skin),"Missing animated animal");
    for(const [i,c] of Rally.crossings.entries())for(const path of ["hit","pass","brake"]){
      const r=new Rally.Race(),p=r.player;
      r.nextEvent=i;r.gate=Math.floor(c.s/(Rally.L/3))+1;
      p.s=c.s-93;p.speed=36;p.d=0;
      for(let k=1;k<6;k++)r.cars[k].s=p.s-32-k*9;
      let time,warning=0,impact=0,first,success=0;
      for(let j=0;j<1200&&p.s<c.s+7;j++){
        const e=r.event,brake=path==="brake"&&e&&e.t<.55;
        // Aim at the predicted crossing lane for the collision case. On
        // a bend the unguided centre line can miss the animal naturally.
        const target=e?(path==="pass"?-2.97*c.dir:path==="hit"?.96*c.dir:0):0;
        const input=(Rally.bend(p.s+4)*p.speed**2*.265+(target-p.d)*2.2-p.side*.43)/8.6;
        const before=p.speed;
        r.tick({gas:+!brake,brake:+!!brake,steer:Math.max(-1,Math.min(1,input)),hand:false});
        if(r.event){
          if(!first)first=r.time;
          if(r.event.warn)warning+=Rally.step;
          if(r.event.hit&1){
            if(!impact){
              time=r.time-first;
              assert.ok(p.speed<before*.71&&p.crash>.6,"Physical contact must reduce speed");
              assert.equal(r.combo,0);
              assert.equal(p.boost,0);
            }else assert.ok(p.speed>before*.92,"Repeated contact penalty");
            impact++;
          }
          if(r.pop.startsWith("Unik"))success++;
          assert.ok(Number.isFinite(r.event.d));
        }
      }
      assert.ok(warning>1.35,[id,i,path,"warning",warning].join(" "));
      if(path==="hit")assert.ok(impact&&time>1.3,[id,i,path,"missed",p.d].join(" "));
      else assert.equal(impact,0,[id,i,path,"hit"].join(" "));
      if(path==="pass")assert.ok(success,[id,i,path,"no reward"].join(" "));
      assert.equal(r.nextEvent,i+1);
    }
  }
  console.log("18 crossings verified for braking, lane change and contact");
}
async function drive(){
  const {chromium}=require("playwright-core");
  const b=await chromium.launch({channel:process.env.COSTA_BROWSER||"chrome",headless:true});
  try{
    fs.mkdirSync("test",{recursive:true});
    for(const id of [1,2,3]){
      const page=await b.newPage({offline:true,viewport:{width:1440,height:810}});
      const errors=[];page.on("pageerror",e=>errors.push(e.message));page.on("console",m=>{if(m.type()==="error")console.log(m.text().slice(0,350));});
      await page.goto(pathToFileURL(path.join(__dirname,"index.html")).href+"?test&tor="+id);
      await page.waitForFunction(()=>document.getElementById("boot").hidden,null,{timeout:21000});
      await page.click(id===3?'[data-weather="2"]':'[data-weather="1"]');await page.click("#start");
      await page.keyboard.down("ArrowUp");
      await page.waitForFunction(()=>checkRace().race?.event?.warn,null,{timeout:22000});
      await page.keyboard.up("ArrowUp");
      // Step the ordinary race logic from the warning through the jump,
      // taking one immutable screenshot per chosen distance to the hazard.
      await page.evaluate(()=>{
        window.advance=gap=>{
          const {race:r}=checkRace(),p=r.player;
          while(r.event&&r.event.s-p.s>gap&&r.status==="running"){
            const target=-2.95*r.event.dir;
            const input=(Rally.bend(p.s+4)*p.speed**2*.265+(target-p.d)*2.5-p.side*.4)/8.6;
            r.tick({gas:1,brake:0,steer:Math.max(-1,Math.min(1,input)),hand:false});
          }
          return [p.s,p.d,r.event?.t,r.event?.d,r.event?.hit,r.pop,checkRace().error];
        };
      });
      await page.click("#pauseGame");
      // For the remaining frames, freeze only the inter-frame clock. Each
      // rendered view is the game's normal follow camera, HUD and physics.
      const held=await page.evaluate(()=>checkRace().race.event.t);
      await page.waitForTimeout(145);
      assert.equal(await page.evaluate(()=>checkRace().race.event.t),held);
      await page.evaluate(()=>{
        const frame=window.requestAnimationFrame.bind(window);
        const t=performance.now();
        window.requestAnimationFrame=cb=>frame(()=>cb(t));
      });
      await page.click("#primary");
      await page.waitForTimeout(120);
      if(id===2||id===3)await page.keyboard.press("c");
      for(const [i,gap] of [68,43,29,20,15,11,7,4,-4].entries()){
        const info=await page.evaluate(g=>advance(g),gap);
        await page.waitForTimeout(70);
        if(i===0||i===4||i===8)console.log(id,i,info);
        assert.equal(info[6],0);
        if(i===8)assert.equal(info[4]&1,0,"Driver should be able to dodge");
        await page.screenshot({path:"test/event"+id+"-"+i+".jpg",quality:95});
      }
      assert.deepEqual(errors,[]);
      await page.close();
    }
  }finally{await b.close();}
}
if(process.argv.includes("--browser"))drive().catch(e=>{console.error(e);process.exitCode=1});
else verify();
