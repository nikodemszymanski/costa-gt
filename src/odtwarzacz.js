/* Costa GT Rally • local WebGL 2 arcade runner */
(() => {
  'use strict';
  const $=id=>document.getElementById(id), all=s=>[...document.querySelectorAll(s)];
  const set=(id,text)=>{if($(id).textContent!==String(text))$(id).textContent=text;};
  const get=(key,def)=>{try{return localStorage.getItem("cgr1."+key)??def;}catch{return def;}};
  const save=(key,v)=>{try{localStorage.setItem("cgr1."+key,String(v));}catch{}};
  const {finishes,weatherLabels}=Rally;
  let cup=false,standings=null,stage=0;
  const courses=CoastTrack.courses;
  const stages=courses.filter(c=>!c.trial).length;
  const routeName=()=>CoastTrack.course.name;
  const eventTitle=()=>cup?"Puchar "+(stage+1)+"/"+stages+"  /  "+routeName():routeName();
  const clock=t=>{
    const text=(n,width)=>String(Math.floor(n)).padStart(width,"0"), ms=Math.floor(t*1000);
    return text(ms/60000,2)+":"+text(ms/1000%60,2)+"."+text(ms%1000,3);
  };
  let color=finishes[+get("color",0)]?+get("color",0):0;
  let mode=weatherLabels[+get("weather",0)]?+get("weather",0):0;
  let camera=+get("camera",0)||0, sound=get("sound","1")==="1", mixer;
  if(!Cameras.labels[camera])camera=0;
  const canvas=$("track"), rig=new Cameras.Rig(), keys=new Set(), pointers=new Map();
  let gpu,phase="loading",previous="garage",race,count=3,accumulator=0;
  let last=0,frameCount=0,fpsTime=0,pixelBudget=0,sceneTime=0,menuTime=0,notice=0;
  let cut=true,firstFrame=true,frameId=0,lastHit=0;
  const showcase=Rally.vehicle(0,color);
  showcase.d=-1.2;
  const bestKey=()=>"best."+(CoastTrack.id?CoastTrack.id+".":"")+mode;
  function paint(id) {
    color=id;showcase.color=id;save("color",id);
    set("finish",finishes[id].name);
    all("#paints button").forEach((b,i)=>b.setAttribute("aria-pressed",String(i===id)));
    if(gpu)gpu.setPaint(finishes[id].paint);
  }
  function climate(id) {
    mode=id;save("weather",id);
    all("[data-weather]").forEach((b,i)=>b.setAttribute("aria-pressed",String(i===id)));
    const record=+get(bestKey(),0);
    set("best",record>0?clock(record):"--:--.---");
  }
  finishes.forEach((c,i)=>{
    const b=document.createElement("button");
    b.title=c.name;b.setAttribute("aria-label",c.name);b.style.setProperty("--c",c.color);
    b.onclick=()=>paint(i);
    $("paints").appendChild(b);
  });
  all("[data-weather]").forEach(b=>b.onclick=()=>climate(+b.dataset.weather));
  // A pointer selection should leave Enter available for starting the race.
  // Keep focus and native activation for Tab + Enter and assistive clicks.
  $("garage").addEventListener("click",e=>{
    const button=e.target.closest("button");
    if(e.detail>0&&button===document.activeElement)button.blur();
  });
  const mobile=matchMedia("(any-pointer:coarse)").matches;
  const tiers=["low","medium","high","ultra"], defaults=mobile?1:2;
  const graphics=$("graphics"), choices=all("[data-quality]");
  const saved=get("quality","auto");
  let selectedQuality=tiers.includes(saved)?saved:"auto", tier=defaults;
  let preferRT=get("rt",mobile?"0":"1")==="1";
  let slow=0,fast=0,hold=0,recovery=0,autoScale=1;
  const profile=()=>CoastGPU.profiles?.[tiers[tier]];
  const label=id=>choices.find(b=>b.dataset.quality===id).querySelector("b").textContent;
  function qualityReadout(){
    set("qualityStats",label(tiers[tier])+" · "+canvas.width+" × "+canvas.height+(gpu.rays.enabled?" · RT":""));
    set("qualityFPS",phase==="pause"?"Pauza":$("fps").textContent);
  }
  function applyQuality(index){
    tier=index;autoScale=1;slow=fast=0;
    pixelBudget=frameCount=fpsTime=0;cut=true;
    set("fps","");
    // Keep the user's RT preference across temporary downgrades.
    const allowed=!!profile().rt;
    gpu.setRayTracing(allowed&&preferRT);
    gpu.setPaint(finishes[color].paint);
    $("rt").disabled=!allowed||!!gpu.rays.failed;
    $("rt").title=!allowed?"RT dostępne w High i Ultra":gpu.rays.failed?"Śledzenie promieni niedostępne":"Śledzenie promieni";
    $("rt").setAttribute("aria-pressed",String(gpu.rays.enabled));
    choices.forEach(b=>b.setAttribute("aria-pressed",String(b.dataset.quality===selectedQuality)));
    for(const b of all(".graphicsButton")){
      b.querySelector("strong").textContent=label(selectedQuality);
      b.setAttribute("aria-label","Jakość grafiki, "+label(selectedQuality));
    }
  }
  $("rt").onclick=()=>{
    preferRT=!gpu.rays.enabled;save("rt",+preferRT);applyQuality(tier);
  };
  function openGraphics(){
    if(!CoastGPU.profiles||!["garage","pause","drive","count"].includes(phase))return;
    if(phase==="drive"||phase==="count")togglePause();
    qualityReadout();
    graphics.showModal();
    choices.find(b=>b.dataset.quality===selectedQuality).focus({preventScroll:true});
  }
  $("quality").onclick=$("pauseQuality").onclick=openGraphics;
  $("graphicsClose").onclick=()=>graphics.close();
  graphics.onclick=e=>{
    if(e.target!==graphics)return;
    const r=graphics.getBoundingClientRect();
    if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)graphics.close();
  };
  choices.forEach(b=>b.onclick=()=>{
    selectedQuality=b.dataset.quality;
    save("quality",selectedQuality);
    graphics.close();
    hold=1;recovery=0;
    applyQuality(selectedQuality==="auto"?defaults:tiers.indexOf(selectedQuality));
  });
  function adapt(fps){
    // Preserve the comparison renderer's original resolution-only scaling.
    if(!CoastGPU.profiles){
      if(fps<37&&pixelBudget>(mobile?285000:490000)&&autoScale>.28)autoScale*=.78;
      else if(fps>56&&autoScale<.98)autoScale=Math.min(1,autoScale+.04);
      return;
    }
    if(selectedQuality!=="auto")return;
    if(hold>0){hold--;return;}
    // React to sustained pressure, recover more slowly and avoid bouncing
    // when enabling the ray pass changes the frame rate substantially.
    slow=fps<38?slow+1:0;
    fast=fps>(tier===2?58:56)?fast+1:0;
    if(recovery>0)recovery--;
    if(slow>=2){
      if(tier>0){applyQuality(tier-1);hold=1;recovery=20;}
      else autoScale=Math.max(.56,autoScale*.8);
      slow=0;
    }else if(fast>=6&&!recovery){
      if(autoScale<1)autoScale=Math.min(1,autoScale+.22);
      else if(tier<(mobile?2:3)){applyQuality(tier+1);hold=1;}
      fast=0;
    }
  }
  const unlock=()=>{
    if(!sound)return;
    try{
      if(!mixer){
        mixer=new DriveAudio.Mixer();
      }
      if(mixer.ctx.state==="suspended")mixer.ctx.resume().catch(()=>{});
      mixer.mute(false);
    }catch(e){sound=false;audioIcons();}
  };
  function audioIcons(){
    all(".audio").forEach(b=>{b.setAttribute("aria-pressed",String(sound));b.querySelector("use").setAttribute("href",sound?"#speaker":"#muted")});
  }
  function toggleSound(){
    sound=!sound;save("sound",+sound);audioIcons();
    if(sound){unlock();mixer?.tone(612);}else mixer?.mute(true);
  }
  all(".audio").forEach(b=>b.onclick=toggleSound);
  const toggleFull=async()=>{
    try{if(document.fullscreenElement)await document.exitFullscreen();else await document.documentElement.requestFullscreen();}
    catch{$("full").hidden=true;}
  };
  $("full").onclick=toggleFull;$("full").hidden=!document.fullscreenEnabled;
  function clearButtons(){
    keys.clear();pointers.clear();
    all("[data-down]").forEach(b=>b.removeAttribute("data-down"));
  }
  function show(next) {
    phase=next;
    $("garage").hidden=phase!=="garage";
    $("play").hidden=!["count","drive"].includes(phase);
    $("panel").hidden=!["pause","result"].includes(phase);
    $("pauseQuality").hidden=phase!=="pause"||!CoastGPU.profiles;
    $("fps").hidden=!$("panel").hidden;
    if(phase!=="drive")clearButtons();
    last=0;cut=true;
    if(document.activeElement instanceof HTMLElement)document.activeElement.blur();
  }
  function updateSelection(){
    const t=CoastTrack;
    set("location",routeName());
    set("precipLabel",Rally.weatherLabels[2]);
    $("precipIcon").setAttribute("href",t.id===3?"#snow":"#rain");
    set("detail",t.course.surface+"  ·  2 × "+(t.length/1000).toFixed(2).replace(".",",")+" km");
    set("go",cup?"Start pucharu":"Start");
    $("solo").setAttribute("aria-pressed",String(!cup));
    $("cup").setAttribute("aria-pressed",String(cup));
  }
  function garage(){
    mixer?.mute(true);
    menuTime=0;race=null;stage=0;standings=null;gpu.clearMarks();updateSelection();
    show("garage");paint(color);climate(mode);
  }
  // Build only one venue at a time. Drop the old GPU allocations before
  // compiling the new course, including the ray data, probes and tree atlas.
  async function switchRoute(id,continueCup=false){
    const count=cup?stages:courses.length;
    const next=(id+count)%count;
    show("loading");mixer?.mute(true);$("boot").hidden=false;
    set("info",CoastTrack.courses[next].name+"  ·  Przygotowuję trasę…");
    await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
    try{
      if(courses[next].forest)await RallyForest.prepare();
      gpu?.dispose();gpu=null;
      loadRoute(next);
      showcase.s=CoastTrack.course.showcase??-43;
      gpu=CoastGPU.create(canvas,{deferRT:true});
      pixelBudget=0;autoScale=1;firstFrame=true;hold=1;recovery=0;
      fpsTime=frameCount=0;
      $("quality").hidden=!CoastGPU.profiles;
      if(CoastGPU.profiles)applyQuality(selectedQuality==="auto"?tier:tiers.indexOf(selectedQuality));
      makeMap();
      if(continueCup){paint(color);begin();}else garage();
      audioIcons();
    }catch(e){fail(e);}
  }
  $("prevRoute").onclick=()=>switchRoute(CoastTrack.id-1);
  $("nextRoute").onclick=()=>switchRoute(CoastTrack.id+1);
  $("solo").onclick=()=>{cup=false;updateSelection();};
  $("cup").onclick=()=>{
    cup=true;
    if(CoastTrack.course.trial)return switchRoute(0);
    updateSelection();
  };
  function begin(){
    unlock();
    if(cup && !standings)standings=Array.from({length:6},()=>({points:0,wins:0,last:0}));
    set("tracklabel",eventTitle());
    $("ranking").hidden=true;$("home").hidden=false;
    gpu.clearMarks();race=new Rally.Race(color,mode);rig.reset(race.player);
    count=3;lastHit=0;accumulator=0;sceneTime=0;notice=0;
    show("count");mixer?.tone(412,0,.36,.18);
    // Warm the engine sound while shaders for the full starting grid are compiled.
    if(sound)mixer?.sync(race.player,race.condition,0,race,false,.55);
  }
  function togglePause(){
    if(phase==="pause"){
      if(sound)unlock();
      show(previous);return;
    }
    if(phase!=="drive"&&phase!=="count")return;
    previous=phase;show("pause");mixer?.mute(true);
    set("kicker",eventTitle()+"  /  "+Rally.weatherLabels[mode]);
    set("title","Pauza");
    set("description","Steruj strzałkami lub WASD. Spacja uruchamia ręczny. Puść go po poślizgu, żeby przyspieszyć. Powyżej 50 km/h skręć w bok rywala i odbij. Wypchnięcie daje 500 pkt. Bramka daje "+CoastTrack.course.bonus+" s. C zmienia kamerę, R przywraca auto za 2 s.");
    set("primary","Wznów");$("again").hidden=false;
  }
  function scoreRound(){
    const points=[10,7,5,3,2,1];
    race.order.forEach((q,i)=>{
      const entry=standings[q.id];
      entry.points+=points[i];entry.last=i;entry.wins+=+(i===0);
    });
    const order=race.cars.map(q=>({...standings[q.id],name:q.name,id:q.id}))
      .sort((a,b)=>b.points-a.points||b.wins-a.wins||a.last-b.last);
    const table=$("ranking");
    table.hidden=false;table.replaceChildren();
    const label=document.createElement("h3");
    label.textContent=stage===stages-1?"Puchar  ·  "+(order.findIndex(q=>q.id===0)+1)+". miejsce":"Klasyfikacja pucharu";
    table.append(label);
    order.forEach((q,i)=>{
      const row=document.createElement("div");
      if(!q.id)row.className="player";
      for(const text of [(i+1)+".  "+q.name,"+"+points[q.last],q.points+" pkt"]){
        const value=document.createElement("span");value.textContent=text;row.append(value);
      }
      table.append(row);
    });
  }
  function results(){
    const won=race.status==="finished", best=+get(bestKey(),0);
    const record=won&&(!best||race.time<best);
    if(record)save(bestKey(),race.time);
    show("result");
    set("kicker",eventTitle()+"  /  "+(record?"Nowy rekord":Rally.weatherLabels[mode]));
    set("title",won?(race.rank===1?"Wygrana!":race.rank+". miejsce"):"Koniec czasu");
    set("description",won?"Czas "+clock(race.time)+"  ·  Okrążenie "+clock(Math.min(...race.times))+"  ·  "+race.score+" pkt"+(race.outs?"  ·  Wypchnięcia "+race.outs:"") :
      "Przejechano "+Math.max(0,Math.floor(race.player.s))+" m. Każda bramka dodaje "+CoastTrack.course.bonus+" s.");
    if(cup&&won)scoreRound();
    const lastStage=stage===stages-1;
    $("home").hidden=!!(cup&&won&&lastStage);
    set("primary",cup&&won?(lastStage?"Do garażu":"Dalej  /  "+CoastTrack.courses[(CoastTrack.id+1)%stages].name):"Jeszcze raz");
    $("again").hidden=true;
    if(sound) (won?[493,622,740,986]:[373,311,247]).forEach((f,i)=>mixer?.tone(f,.137*i,.49,.19));
  }
  function proceed(){
    if(phase==="pause")return togglePause();
    if(cup&&race?.status==="finished"){
      if(stage===stages-1)return garage();
      stage++;return switchRoute(CoastTrack.id+1,true);
    }
    begin();
  }
  function switchCamera() {
    if(!race||!["drive","count"].includes(phase))return;
    camera=(camera+1)%3;save("camera",camera);
    rig.reset(race.player);cut=true;notice=1.48;
  }
  $("start").onclick=begin;$("pauseGame").onclick=togglePause;$("camera").onclick=switchCamera;
  $("home").onclick=garage;$("again").onclick=begin;
  $("primary").onclick=proceed;
  function key(code) {
    if(phase==="loading")return;
    if(code==="KeyM")return toggleSound();
    if(code==="KeyF")return toggleFull();
    if(code==="KeyP" || code==="Escape")return togglePause();
    if(phase==="garage"){
      if(code==="KeyQ"||code==="KeyE")return switchRoute(CoastTrack.id+(code==="KeyE"?1:-1));
      if(code==="ArrowLeft"||code==="ArrowRight")paint((color+(code==="ArrowRight"?1:7))%8);
      if(code==="Enter"||code==="Space")begin();
      return;
    }
    if(code==="Enter") {
      if(phase==="pause")togglePause();else if(phase==="result")proceed();
    }
    if(code==="KeyC")switchCamera();
    if(code==="KeyR"&&phase==="drive"){race.recover();rig.reset(race.player);cut=true;}
  }
  const bindings=["KeyW","KeyA","KeyS","KeyD","ArrowUp","ArrowLeft","ArrowDown","ArrowRight","Space","KeyC","KeyP","KeyR","KeyM","KeyN","KeyF","KeyQ","KeyE","Enter","Escape"];
  addEventListener("keydown",e=>{
    if(graphics.open){
      if(e.code==="KeyG"&&!e.repeat)graphics.close();
      if(["ArrowDown","ArrowUp"].includes(e.code)){
        e.preventDefault();
        const pos=choices.indexOf(document.activeElement);
        choices[(pos+(e.code==="ArrowDown"?1:-1)+choices.length)%choices.length].focus();
      }
      return;
    }
    if(e.code==="KeyG"&&!e.repeat&&!e.altKey&&!e.ctrlKey&&!e.metaKey)return openGraphics();
    if(!bindings.includes(e.code)||e.altKey||e.ctrlKey||e.metaKey)return;
    if(["Space","Enter"].includes(e.code)&&e.target instanceof HTMLButtonElement && e.target.matches(":focus-visible")&&!["drive","count"].includes(phase))return;
    e.preventDefault();
    if(!e.repeat)key(e.code);
    if(phase==="drive"||phase==="count")keys.add(e.code);
  });
  addEventListener("keyup",e=>keys.delete(e.code));
  function inactive(){
    clearButtons();if(phase==="drive"||phase==="count")togglePause();
    last=0;
  }
  addEventListener("blur",inactive);
  document.addEventListener("visibilitychange",()=>{if(document.hidden)inactive();last=0;});
  // Keep the game surface under pointer control, including long presses on
  // nested SVG icons. Preserve single taps on the garage and pause menus.
  const prevent=e=>{if(e.cancelable)e.preventDefault();};
  const capture={capture:true,passive:false};
  for(const name of ["contextmenu","selectstart","dragstart","dblclick","gesturestart","gesturechange","gestureend"])
    document.addEventListener(name,prevent,capture);
  document.addEventListener("touchstart",e=>{
    if(e.touches.length>1||e.target.closest?.("[data-key]"))prevent(e);
  },capture);
  document.addEventListener("touchmove",e=>{if(e.touches.length>1)prevent(e);},capture);
  document.addEventListener("wheel",e=>{if(e.ctrlKey&&navigator.maxTouchPoints)prevent(e);},capture);
  for(const b of all("[data-key]")) {
    b.onpointerdown=e=>{
      if(e.button!==0)return;
      e.preventDefault();b.setPointerCapture(e.pointerId);pointers.set(e.pointerId,b.dataset.key);
      b.setAttribute("data-down","");
    };
    b.onlostpointercapture=b.onpointerup=b.onpointercancel=e=>{
      pointers.delete(e.pointerId);
      if(![...pointers.values()].includes(b.dataset.key))b.removeAttribute("data-down");
    };
  }
  function controls(){
    const held=new Set([...keys,...pointers.values()]);
    const down=(a,b)=>+(held.has(a)||held.has(b));
    return {gas:down("KeyW","ArrowUp"),brake:down("KeyS","ArrowDown"),
      steer:down("KeyD","ArrowRight")-down("KeyA","ArrowLeft"),hand:held.has("Space")};
  }
  // The minimap samples the very same road that the cars follow.
  const ctx=$("map").getContext("2d");
  let project,route;
  function makeMap(){
    const a=[];
    for (let s=0;s<Rally.L;s+=3)a.push(Rally.road(s));
    const xs=a.map(q=>q[0]),zs=a.map(q=>q[2]);
    const x0=Math.min(...xs),x1=Math.max(...xs),z0=Math.min(...zs),z1=Math.max(...zs);
    const scale=Math.min(532/(x1-x0),190/(z1-z0));
    project=s=>{
      const [x,,z]=Rally.road(s);
      return [292+(x-(x0+x1)/2)*scale,117+(z-(z0+z1)/2)*scale];
    };
    const path="M"+a.map((_,i)=>project(i*3).map(x=>x.toFixed(1)).join(",")).join("L")+"Z";
    route=new Path2D(path);$("shape").setAttribute("d",path);
  }
  function map(){
    ctx.clearRect(0,0,584,234);
    ctx.lineJoin="round";ctx.strokeStyle="#050a19cf";ctx.lineWidth=19;ctx.stroke(route);
    ctx.strokeStyle="#f9fcffe8";ctx.lineWidth=8;ctx.stroke(route);
    for(let i=0;i<3;i++){
      const [x,y]=project(i*Rally.L/3);
      ctx.fillStyle="#caff32";ctx.fillRect(x-3,y-10,6,20);
    }
    for(const q of [...race.cars].reverse()){
      const [x,y]=project(q.s);
      ctx.beginPath();ctx.arc(x,y,q.id?9:13,0,Math.PI*2);
      ctx.fillStyle=q.id?finishes[q.color].color:"#d3ff39";ctx.fill();
      ctx.strokeStyle=q.id?"#070d15":"#fff";ctx.lineWidth=q.id?3:4;ctx.stroke();
    }
  }
  const timers=Rally.bonuses.map(b=>{
    const tag=document.createElement("b");
    tag.style.setProperty("--tint",b.color);
    $("buffs").appendChild(tag);
    return tag;
  });
  function hud(){
    const p=race.player;
    set("score",String(race.score).padStart(6,"0"));
    set("mult",race.combo>1?"×"+race.combo:"");
    const knocked=race.time<race.outUntil;
    set("outNotice",knocked?race.outNotice:"");
    $("outNotice").hidden=!knocked;
    set("reward",race.popTime>0?race.pop:"");
    Rally.bonuses.forEach(({label,timer,duration},i)=>{
      const tag=timers[i],age=race.pickup?.id===i?race.time-race.pickup.time:Infinity;
      const remaining=timer?p[timer]:1.45-age;
      tag.hidden=!(remaining>0 && (timer!=="boost" || age<duration));
      if(tag.hidden)return;
      const text=timer?label+" · "+(Math.ceil(remaining*10)/10).toFixed(1).replace(".",",")+" s":label;
      if(tag.textContent!==text)tag.textContent=text;
      tag.style.setProperty("--remaining",(remaining/(timer?duration:1.45)*100).toFixed(1)+"%");
    });
    $("play").classList.toggle("boost",p.boost>0);
    set("rank",race.rank);set("lap",Math.min(2,1+Math.floor(Math.max(0,p.s)/Rally.L)));
    set("clock",Math.ceil(race.limit));$("clock").style.color=race.limit<=8?"#ff6845":"";
    set("timer",clock(race.time));
    set("velocity",Math.round(p.speed*3.6));set("gear",p.gear);
    $("rpm").style.setProperty("--cut",((1-p.rpm)*100).toFixed(1)+"%");
    set("slide",p.air>.05?"SKOK":p.boost>0?"TURBO":p.drift>.36?"PUŚĆ RĘCZNY":p.slip>.17?"DRIFT":p.draft?"TUNEL AERO":"");
    const cue=Rally.advice(p), start=phase==="count"||race.time<.74;
    const danger=race.event, icy=danger?.warn?null:Rally.iceAhead(p.s);
    const visible=!!(danger?.warn||icy)&&!start;
    $("warning").hidden=!visible;
    if(visible){
      $("warning").classList.toggle("cold",!!icy);
      const dir=icy?-icy.side:danger.safe;
      const name=icy?"Lód":danger.kind==="bear"?"Niedźwiedź":danger.kind==="deer"?"Jeleń":"Głaz";
      set("dangerType",name);
      set("dodge",!dir?(icy.distance>0?"Zwolnij":"Łagodnie"):dir<0?"W lewo":"W prawo");
      $("escape").style.display=dir?"":"none";
      $("escape").style.transform="scaleX("+dir+")";
      set("range",icy&&!icy.distance?"":Math.max(1,Math.ceil(icy?icy.distance:danger.s-p.s))+" m");
    }
    $("navigator").hidden=visible||!cue||start;
    if(cue&&!start){
      const icon=$("turn");
      icon.style.transform="scaleX("+cue.dir+")";icon.style.color=cue.sharp?"#ff7a47":"";
      set("distance",cue.distance<8?(cue.sharp?"Ostry":"Zakręt"):Math.ceil(cue.distance/10)*10+" m");
    }
    $("msg").hidden=race.msgTime<=0;
    if(race.msgTime>0)set("msg",race.message);
    $("count").hidden=$("lamps").hidden=$("intro").hidden=!start;
    if(start){
      $("lamps").classList.toggle("go",phase==="drive");
      for(let i=0;i<3;i++)$("lamps").children[i].classList.toggle("lit",i<4-Math.ceil(count));
      set("count",phase==="count"?Math.ceil(count):"START!");
      $("count").style.color=phase==="count"?"white":"var(--lime)";
    }
    set("viewnote",notice>0?Cameras.labels[camera]+" · "+(camera+1)+"/3":"");
    map();
  }
  function tick(dt) {
    const ctrl=controls();
    notice-=dt;
    if(phase==="count"){
      const prev=Math.ceil(count);
      count-=dt;
      if (count<=0) {
        phase="drive";count=0;mixer?.tone(887,0,.55,.24);
      } else if(Math.ceil(count)!==prev)mixer?.tone(412,0,.36,.18);
    } else if(phase==="drive"){
      accumulator+=dt;
      const gate=race.gate,previousEvent=race.nextEvent,outs=race.outs;
      const pickup=race.pickup,landings=race.player.landings;
      while(accumulator>=Rally.step && race.status==="running"){
        race.tick(ctrl);accumulator-=Rally.step;
      }
      if(race.status!=="running"){results();return;}
      if(sound && race.pickup!==pickup){
        const note=[659,493,587,784,880][race.pickup.id];
        mixer?.tone(note,0,.136,.14);mixer?.tone(note*1.5,.075,.164,.15);mixer?.tone(note*2,.15,.23,.11);
      }
      if(sound && landings!==race.player.landings){
        mixer?.tone(78,0,.125,.23*race.player.impact);
        mixer?.tone(43,.042,.18,.27*race.player.impact);
      }
      if(previousEvent!==race.nextEvent && sound){
        const tone=race.event?.kind==="deer"?846:race.event?.kind==="bear"?668:534;
        mixer?.tone(tone,0,.195,.29);mixer?.tone(tone*1.33,.133,.24,.23);
      }
      if(race.gate!==gate){mixer?.tone(692);mixer?.tone(1038,.091,.25);}
      if(sound && race.outs!==outs){
        mixer?.tone(392,0,.17,.16);mixer?.tone(587,.065,.19,.16);mixer?.tone(784,.13,.24,.14);
      }
      if(race.player.crash>lastHit+.35){
        mixer?.tone(67,0,.21,.21);
        if(race.event?.hit&1)mixer?.tone(race.event.kind!=="rock"?384:121,.045,.33,.18);
      }
      lastHit=race.player.crash;
    }
    if(sound)mixer?.sync(race.player,race.condition,ctrl.gas,race,phase==="drive");
    hud();
  }
  function resize(){
    const w=canvas.clientWidth || innerWidth,h=canvas.clientHeight || innerHeight;
    const q=profile(), dpr=Math.min(devicePixelRatio,2);
    const budget=mobile?(q?.touch??840000):(q?.pixels??2304000);
    const scale=q
      ?Math.min(dpr*q.scale,Math.sqrt(budget/(w*h)),gpu.maxSize/Math.max(w,h))*Math.sqrt(autoScale)
      :Math.min(dpr,Math.sqrt(budget*autoScale/(w*h)));
    const width=Math.max(2,Math.round(w*scale)),height=Math.max(2,Math.round(h*scale));
    if(canvas.width!==width || canvas.height!==height || !pixelBudget) {
      gpu.resize(width,height,q);pixelBudget=width*height;cut=true;
      if(graphics.open)qualityReadout();
    }
    return w/h;
  }
  function draw(now) {
    if(phase==="loading")return;
    const elapsed=last?Math.max(0,(now-last)/1000):0,dt=Math.min(.1,elapsed);
    last=now;
    const aspect=resize();
    const menu=phase==="garage";
    if(menu)menuTime+=dt;
    if(phase==="count"||phase==="drive")tick(dt);
    if(phase==="garage" || phase==="drive" || phase==="count" || cut){
      const live=phase!=="result"&&phase!=="pause";
      if(live)sceneTime+=dt;
      const car=menu?showcase:race.player, st=Rally.pose(car);
      const push=menu?null:race.cars.find(q=>q.shove&&q.shove.age<1.46)?.shove;
      const view=menu?Cameras.showroom(st,menuTime,aspect):rig.get(car,st,camera,dt,aspect,sceneTime,push);
      const others=menu?[]:race.cars.slice(1).filter(q=>q.finish==null).map(Rally.pose);
      const weather=menu?Rally.weather(0,mode):race.condition;
      gpu.render(st,view,sceneTime,cut?null:undefined,others,weather,menu?null:race.event,menu?null:race);
      cut=false;
      if(firstFrame){
        const error=gpu.gl.getError();if (error)throw Error("WebGL "+error);
        firstFrame=false;$("boot").hidden=true;last=0;
      }
      if(live && dt>0) {
        frameCount++;fpsTime+=elapsed;
        if(fpsTime>.72) {
          const fps=frameCount/fpsTime;
          set("fps",Math.round(fps)+" FPS");
          if(graphics.open)qualityReadout();
          adapt(fps);
          fpsTime=frameCount=0;
        }
      }
    }
  }
  function fail(error){
    if(graphics.open)graphics.close();
    console.error(error);phase="loading";mixer?.mute(true);
    $("boot").hidden=false;$("reload").hidden=false;
    $("safeMode").hidden=!CoastGPU.profiles||selectedQuality==="low";
    set("info","Włącz WebGL 2 i przyspieszenie sprzętowe w przeglądarce. Spróbuj ponownie w Chrome lub Edge.");
  }
  function loop(now) {
    try{ draw(now);frameId=requestAnimationFrame(loop); }catch(e){fail(e);}
  }
  $("reload").onclick=()=>location.reload();
  $("safeMode").onclick=()=>{save("quality","low");location.reload();};
  canvas.addEventListener("webglcontextlost",e=>{e.preventDefault();cancelAnimationFrame(frameId);inactive();fail(Error("Utracono WebGL 2"));});
  const params=new URLSearchParams(location.search);
  if(params.has("test"))window.checkRace=()=>({phase,race,camera,mode,color,keys:[...keys],cup,standings,stage,
    quality:{selected:selectedQuality,active:tiers[tier],...gpu?.renderSettings?.()},
    touch:pointers.size,dt:accumulator,rt:gpu?.rays,forest:gpu?.forest,meadow:gpu?.meadow,error:gpu?.gl.getError(),audio:mixer?.ctx.state,mixer});
  const selected=Number(params.get("tor")??document.body.dataset.start??0);
  switchRoute(Number.isInteger(selected)&&selected>=0&&selected<courses.length?selected:0);
  frameId=requestAnimationFrame(loop);
})();
