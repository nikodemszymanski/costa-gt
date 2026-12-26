/* Costa GT Rally. Distances in metres, time in seconds, +Z to the driver's right. */
(() => {
  "use strict";
  const T = CoastTrack;
  const { sub, unit, mix, smooth, clamp } = Geo;
  const L = T.length, start = T.course.start, laps = 2, sectors = 3, step = 1 / 120;
  const finishes = [
    ["Rosso", "e92832"], ["Złoto", "ffb51a"], ["Kobalt", "2066e3"], ["Szmaragd", "008864"],
    ["Perła", "f0ebe0"], ["Ametyst", "8939d2"], ["Miedź", "ef661b"], ["Onyks", "222631"]
  ].map(([name, hex], id) => ({ name, color: "#" + hex, paint:
    id ? [...Geo.color(hex).map(c => (c / 163) ** 2.2), 1] : [0, 0, 0, 0] }));
  const wrap = s => s - Math.floor(s / L) * L;
  const delta = (a, b) => wrap(a - b + L / 2) - L / 2;
  // Fade out the player's low-speed steering lock before drifting speeds.
  const lowSpeed = p => p.id===0 ? 1-smooth(3,12,p.speed) : 0;
  const road = (s, d=0) => T.atMeter(s + start, d);
  const count = Math.ceil(L);
  function tangent(s) {
    const q = sub(road(s+1), road(s-1));
    return Math.atan2(q[2], q[0]);
  }
  const curve = Array.from({length:count}, (_,i) => {
    const s = i * L / count;
    const angle = tangent(s+5) - tangent(s-5);
    return Math.atan2(Math.sin(angle), Math.cos(angle)) / 10;
  });
  function bend(s) {
    const u = wrap(s) * count / L, i = Math.floor(u);
    return mix(curve[i % count], curve[(i+1) % count], u-i);
  }
  // The navigator groups consecutive turns so that the warning is stable at the apex.
  const turns = [];
  for (let i=0; i<count; i++) {
    const s=i*L/count, k=bend(s);
    if (Math.abs(k)<.0066) continue;
    let last=turns.at(-1);
    if (!last || last.end<s-33 || k*last.peak<0) {
      last={s,end:s,peak:k};
      turns.push(last);
    }
    last.end=s;
    if (Math.abs(k)>Math.abs(last.peak)) last.peak=k;
  }
  function advice(p) {
    const s=wrap(p.s);
    const turn=turns.find(t=>t.end>s+6);
    if (!turn) return null;
    const distance=Math.max(0,turn.s-s);
    if (distance > Math.max(58,p.speed*3.05)) return null;
    return {distance, dir:Math.sign(turn.peak), sharp:Math.abs(turn.peak)>.014};
  }
  const grid = [-22,-21,-13.5,-12.5,-5,-4];
  const names=["Ty","Luna","Rico","Alba","Otto","Vega"];
  const top=[49.5,39,40.5,42,43.2,44.7];
  const angles=[-1,1,-1,1,-1,1];
  function vehicle(id,color) {
    return {id,color,name:names[id],s:grid[id],d:angles[id]*1.92,speed:0,side:0,
      heave:0,pitch:0,lean:0,steer:0,heading:0,brake:0,slip:0,drift:0,boost:0,
      air:0,rise:0,flightPitch:0,landing:0,impact:0,landings:0,
      shield:0,gripTime:0,double:0,absorbed:0,
      cooldown:0,spin:0,gear:1,rpm:.16,ice:0,finish:null,crash:0,travel:0,draft:0,shove:null};
  }
  function pose(p) {
    const s=p.s, d=p.d, k=bend(s), pt=road(s,d);
    const forward=unit(sub(road(s+1,d),road(s-1,d)));
    const yaw=Math.atan2(forward[2],forward[0]) + p.heading;
    const cross=(road(s,d+.7)[1]-road(s,d-.7)[1])/1.4;
    const bank=-Math.atan(cross*Math.cos(p.heading)-forward[1]*Math.sin(p.heading));
    const slope=(T.hump(s+1,d)-T.hump(s-1,d))*.5;
    const airborne=smooth(0,.06,p.air);
    const tilt=(p.flightPitch-slope)*airborne;
    const pitch=Math.atan(forward[1]*Math.cos(p.heading)+cross*Math.sin(p.heading))+tilt;
    pt[1]+=p.air;
    const yawArc=p.steer*(.3+.16*lowSpeed(p));
    const wheels=[];
    const dist=s+start;
    for (const axle of T.AXLES) for (const z of [-T.TRACK,T.TRACK]) {
      const dx = axle*Math.cos(p.heading)-z*Math.sin(p.heading);
      const dz = z*Math.cos(p.heading)+axle*Math.sin(p.heading);
      const gap=T.hump(s+dx,d+dz)-T.hump(s,d)-slope*dx-tilt*axle-p.air;
      const h = Math.max(-.057,gap)+T.relief(wrap(dist+dx/(1-k*dz)),d+dz)*(1-airborne)-.028*(dz/5.3)**2;
      const radius=T.RADIUS-.017*(1-airborne) + p.lean*z*.076 - p.pitch * axle*.076;
      wheels.push({height:radius+h,contact:h,loadedRadius:radius,
        extra:p.travel-dist-p.spin*z,steer:axle>0?Math.atan2(Math.tan(yawArc),1-z*Math.tan(yawArc)/2.66):0});
    }
    const vibration = Math.sin(dist*1.29)*p.speed*.000045;
    const ride={heave:p.heave,pitch:p.pitch,roll:p.lean,camera:0,
      mirrors:[vibration,-vibration],wheels};
    return {p:pt,yaw,bank,pitch,groundPitch:pitch-tilt,ride,dist,speed:p.speed,air:p.air,
      lane:d,heading:p.heading,slip:p.slip,skidId:p.shove?p.id:0,
      bend:Math.tan(yawArc)/2.66,steer:yawArc,paint:finishes[p.color].paint,brake:p.brake};
  }
  const weatherLabels=["Zmienna","Słońce",T.id===3?"Śnieg":"Deszcz"];
  function weather(t, mode) {
    if (mode===1) return {rain:0, wet:.14};
    if (mode===2) return {rain:1, wet:1};
    const u=t%52;
    const rain=smooth(9,17,u)*(1-smooth(29,37,u));
    return {rain,wet:.32+.68*smooth(10,19,u)*(1-smooth(34,51,u))};
  }
  const approach=(a,b,k,dt)=>mix(a,b,1-Math.exp(-k*dt));
  // Metres from the start, signed lane centre, half width. These bounds also
  // generate the shader constants, so the polished areas are the slippery ones.
  const icePatches=T.id===3?[
    [384,457,0,6.1],[609,679,-2.15,3.16],[1098,1167,0,6.1],
    [1623,1686,2.16,3.27],[2122,2184,0,6.1]
  ]:[];
  function iceAt(s,d){
    if(!icePatches.length)return 0;
    const x=wrap(s);
    for(const [a,b,c,w] of icePatches){
      if(x<a-3||x>b+3)continue;
      const edge=x+1.24*Math.sin(1.57*d)+.71*Math.sin(3.12*d+.14*x);
      const side=Math.abs(d-c+.29*Math.sin(.36*x)+.11*Math.cos(1.13*x));
      return smooth(a,a+4,edge)*(1-smooth(b-4,b,edge))*(1-smooth(w-.49,w+.16,side));
    }
    return 0;
  }
  function icyWheels(p) {
    const a=p.s+1.33,b=p.s-1.33,l=p.d-.86,r=p.d+.86;
    return .25*(iceAt(a,l)+iceAt(a,r)+iceAt(b,l)+iceAt(b,r));
  }
  function iceAhead(s){
    const x=wrap(s);
    for(const [a,b,c] of icePatches)if(x>=a-76&&x<=b+1)return {distance:Math.max(0,a-x),side:Math.sign(c)};
    return null;
  }
  // A yawed body needs more clearance than a straight one, including
  // while sliding back towards the road. Keep the mirrors off the rail.
  function wallLimit(p){
    return T.wall-1.105-1.76*Math.abs(Math.sin(p.heading));
  }
  function absorb(p){
    if(!p.shield)return false;
    p.shield=0;p.absorbed++;
    return true;
  }
  // Integrate height relative to the slow terrain grade. A tyre can push the
  // car up the crest, but cannot pull it down faster than free fall.
  function suspension(p,previous,dt){
    const ground=T.hump(p.s,p.d),gravity=9.81;
    p.landing=Math.max(0,p.landing-dt);
    const supported=(ground-previous)/dt;
    const launch=p.speed>19 && p.rise>.62 && p.rise-supported>gravity*dt;
    if(p.air>0 || launch){
      if(!p.air)p.flightPitch=p.rise/p.speed;
      p.air+=previous-ground+(p.rise-.5*gravity*dt)*dt;
      p.rise-=gravity*dt;
      p.flightPitch=clamp(p.flightPitch-.21*dt,-.056,.08);
      if(p.air>0)return;
      p.air=0;
      if(supported-p.rise>1.15){
        p.impact=clamp((supported-p.rise)/3.3);
        p.landing=.39;
        p.landings++;
      }
    }
    p.rise=supported;
  }
  function drive(p,control,dt,wet) {
    const gas=control.gas, brake=control.brake, steer=control.steer, hand=control.hand;
    const speed=p.speed, k=bend(p.s);
    const previous=T.hump(p.s,p.d);
    const contact=+(!p.air), assisted=p.gripTime>0;
    const ice=p.ice=icePatches.length?icyWheels(p):0;
    const off=smooth(T.edge-.15,T.edge+1.05,Math.abs(p.d));
    const slow=lowSpeed(p);
    // Help a deliberate turn away from the rail. Never auto-centre the car.
    const inward=steer*p.d<0 ? smooth(T.edge-1,T.edge+.45,Math.abs(p.d)) : 0;
    const agility=slow*(.4+.6*inward);
    const grip=T.course.grip*(1-.24*wet)*(1-.29*off)*(assisted?1.32:1);
    const push=p.shove;
    if(push){
      push.age+=dt;
      if(push.age>2.25)p.shove=null;
    }
    const skid=push?1-smooth(.46,.99,push.age):0;
    // Retain lateral momentum as the tyre force falls. Grip comes back
    // progressively over the four independent contact points on the way out.
    const traction=(1-(assisted?.64:.84)*ice)*contact;
    p.shield=Math.max(0,p.shield-dt);
    p.gripTime=Math.max(0,p.gripTime-dt);
    p.double=Math.max(0,p.double-dt);
    p.cooldown=Math.max(0,p.cooldown-dt);
    p.crash=Math.max(0,p.crash-dt*2.65);
    p.boost=Math.max(0,p.boost-dt);
    p.steer=approach(p.steer,steer,(steer?8.6:13)+9*agility,dt);
    const sliding=contact && hand && speed>13 && Math.abs(p.steer)>.14;
    p.slip=approach(p.slip,sliding?1:skid,skid?12:sliding?6:3.35,dt);
    if (sliding && Math.abs(p.d)<3.87) p.drift=Math.min(1.8,p.drift+dt);
    if (!hand && p.drift>0) {
      if (p.drift>.36 && !p.crash) p.boost=Math.max(p.boost,.43+p.drift*.65);
      p.drift=0;
    }
    // Road-frame velocity. A small line assist leaves the lateral load of fast corners to the driver.
    const wheel=p.steer*(1+p.slip*.48)*(1-.37*ice)*(assisted?1.15:1);
    const grade=(road(p.s+2,p.d)[1]-road(p.s-2,p.d)[1])*.25;
    const vx=speed/(1+Math.min(1,Math.abs(p.side)/Math.max(1,speed))**2*.5);
    const lateral=wheel*Math.min(speed*(.6+.38*agility),8.6) - k*speed*speed*(.225+.082*wet+.055*(1-T.course.grip));
    const prev=p.side;
    const response=(6.4+5*agility-3.75*p.slip)*grip*(1-(assisted?.72:.90)*ice*smooth(0,4,speed));
    p.side=approach(p.side,lateral*(1-skid),contact*mix(response,1.56-.41*ice,skid),dt);
    const driftAngle=p.steer*(p.slip*.34+ice*.072);
    const yaw=Math.atan2(p.side,Math.max(11,speed)) + driftAngle + p.steer*.038*smooth(0,5,speed);
    // The struck end swings out first. Steering returns progressively.
    const counter=skid?1-.84*smooth(T.edge-.76,T.edge+1.26,Math.abs(p.d)):1;
    const turn=skid?mix(yaw,push.yaw*counter,skid):yaw;
    p.heading=approach(p.heading,clamp(turn,-.85,.85),contact*(skid?6.3:9-5.6*ice),dt);
    // Full shoulder drag could exceed the available traction on icy uphill starts.
    const shoulderDrag=((Math.abs(p.d)>3.74 ? 4.7 : 0)+off*Math.min(13,speed*.45))*(1-.88*slow);
    const accel=contact*gas*(10.7-5.9*(speed/top[p.id])**2)*(1-.09*wet)*(1-.56*ice)
      -8.2*grade-3.7*(1-T.course.grip)*smooth(9,38,speed) - (1-gas)*1.82*(1-.91*ice)*contact - .00183*speed*speed - brake*19.5*grip*traction
      - (hand? (speed>12?8:26)*traction:0) - Math.abs(p.steer)*speed*.056*traction
      - shoulderDrag - 6*skid + (p.boost>0 ? 12.3*traction : 0) + 2.9*p.draft + (control.catchup||0)*1.85;
    p.brake=brake || hand ? 1:0;
    p.speed=clamp(speed+accel*dt,0,top[p.id]+(p.boost>0?5:0)+(control.catchup||0)*5.5);
    p.s+=vx*dt/Math.max(.8,1-k*p.d);
    p.d+=p.side*dt;
    if(T.crests.length)suspension(p,previous,dt);
    p.travel+=p.speed*dt;
    p.spin+=p.speed*k*dt;
    const limit=wallLimit(p);
    if (Math.abs(p.d)>limit) {
      const dir=Math.sign(p.d);
      p.d=dir*limit;
      if(p.side*dir>0){
        if (!p.cooldown && (Math.abs(p.side)>.73 || p.speed>17)) {
          if(!absorb(p)){
            p.speed*=Math.abs(p.side)>3?.70:.82;
            if(skid)push.yaw=-push.dir*.32;
            p.crash=1; p.drift=0; p.boost=0;
          }
          p.cooldown=.47;
        }
        p.side=-dir*Math.min(3.2,Math.abs(p.side)*.41);
      }
      p.heading*=.84;
    }
    const load=clamp((p.side-prev)/dt*.41+speed*speed*k,-17,17);
    p.lean=approach(p.lean,-load*.0032,8,dt);
    p.pitch=approach(p.pitch,clamp(accel,-17,12)*.00165*smooth(0,3,speed),8,dt);
    const chatter=off*.016*Math.sin(p.s*1.47)*smooth(2,18,speed);
    const age=.39-p.landing;
    const compress=p.landing?-.107*p.impact*Math.sin(age*23)*Math.exp(-age*8):0;
    p.heave=approach(p.heave,contact*(T.relief(wrap(p.s+start),p.d)+chatter)+p.crash*.011+compress,p.landing?30:contact?20:14,dt);
    const bands=[0,12,21,30,39,48,56];
    if (p.gear<6 && p.speed>bands[p.gear]) p.gear++;
    if (p.gear>1 && p.speed<bands[p.gear-1]-1.35) p.gear--;
    p.rpm=clamp((p.gear===1?.15+.8*p.speed/12:.54+.41*(p.speed-bands[p.gear-1])/9)+gas*.045,.15,1);
  }
  const idle={gas:0,brake:0,steer:0,hand:false};
  function ai(p,cars,wet,elapsed) {
    if(p.shove && p.shove.age<.78)
      return {gas:0,brake:0,steer:-.72*p.shove.dir,hand:false};
    const k=bend(p.s+10);
    let line=angles[p.id]*(1.35+.67*Math.cos(.023*p.s+p.id)) + Math.sin(p.s*.013+p.id)*.72;
    line+=clamp(k*113,-1.4,1.4);
    const sharp=Math.max(...[6,21,36,51].map(x=>Math.abs(bend(p.s+x))));
    // A trailing car takes a little more risk; all movement remains subject to the same grip and collisions.
    const catchup=smooth(10,72,cars[0].s-p.s);
    let target=(top[p.id]+5.5*catchup)*(1-.063*wet)-Math.min(16,Math.max(0,sharp-.004)*(640-125*catchup));
    const slick=iceAhead(p.s);
    if(slick){
      const prepare=1-smooth(14,76,slick.distance);
      if(slick.side)line=mix(line,-2.47*slick.side,prepare*.89);
      target*=1-(slick.side?.135:.239)*prepare;
    }
    if(p.shove){
      // Recover on the same side first. Traffic in that lane has priority.
      const dir=p.shove.dir;
      line=mix(dir*2.6,line,smooth(1.32,2.25,p.shove.age));
      if(cars.some(q=>q!==p && q.finish==null && Math.abs(delta(q.s,p.s))<6 && q.d*dir>1.47)){
        line=dir*4.98;
        target=Math.min(target,Math.max(8,p.speed-1.2));
      }
    }
    let gap=40;
    for(const other of cars) {
      if (p===other || other.finish!=null) continue;
      const diff=delta(other.s,p.s);
      if(diff>0 && diff<gap && Math.abs(other.d-p.d)<2.43) {
        gap=diff;
        if (diff<23) {
          const lane=other.d>0?-2.43:2.43;
          line=mix(line,lane,smooth(23,7,diff));
          if(diff<8 && Math.abs(other.d-p.d)<2.08) target=Math.min(target,Math.max(5,other.speed-2));
        }
      } else if(Math.abs(diff)<5 && Math.abs(other.d-p.d)<2.65) {
        line=p.d+(other.d>p.d?-1.15:1.15);
      }
    }
    const desired=clamp((clamp(line,-3,3)-p.d)*2.3,-5.8,5.8);
    const input=(desired + bend(p.s+3)*p.speed**2*(.225+.082*wet+.055*(1-T.course.grip)))/Math.min(8.6,Math.max(4,p.speed*.6));
    return {catchup,gas:elapsed<.056*p.id ? 0 : clamp((target-p.speed)*.56+.74),
      brake:clamp((p.speed-target-1.4)*.25),steer:clamp(input,-1,1),hand:false};
  }
  // A side swipe requires lateral momentum supplied by the player.
  // A rear bump, a slow rub or an AI car veering into us is ordinary contact.
  function sideSwipe(player,q,ds,closing){
    const dir=Math.sign(q.d-player.d);
    const into=player.side*dir;
    if(q.shove || Math.abs(ds)>3.6 || player.speed<14 || player.steer*dir<.28 ||
        into<2.2 || closing<2.55 || Math.abs(q.d)>=T.edge)return false;
    const impulse=clamp(3.9+.77*closing+.069*player.speed+1.4*player.slip+(player.boost?1.6:0),7,14.8);
    q.shove={dir,age:0,yaw:dir*(ds<-.52?-.81:.69),out:false};
    q.side=dir*impulse;
    q.speed*=.94;
    q.boost=q.drift=0;
    q.crash=.81;
    player.side-=dir*(.67*into+.45);
    player.speed*=.976;
    player.crash=Math.max(player.crash,.54);
    return true;
  }
  function collisions(cars) {
    for(let i=0;i<cars.length;i++) for(let j=i+1;j<cars.length;j++) {
      const a=cars[i],b=cars[j];
      if (a.finish!=null || b.finish!=null) continue;
      const ds=delta(a.s,b.s),dd=a.d-b.d;
      const overlap=4.62-Math.abs(ds);
      if(overlap<=0 || Math.abs(dd)>4.9)continue;
      // Project the two door panels onto each car's lateral axis. The
      // narrower separating interval prevents nose overlap as the rear
      // breaks loose. Taper to bumper contact beyond the wheelbase.
      const angle=a.heading-b.heading,relative=ds*Math.sign(dd);
      const extent=1.01*(1+Math.abs(Math.cos(angle)))+1.62*Math.abs(Math.sin(angle));
      const clearance=Math.min(
        (extent+relative*Math.sin(a.heading))/Math.cos(a.heading),
        (extent+relative*Math.sin(b.heading))/Math.cos(b.heading));
      const gap=mix(clamp(clearance,1.78,4.9),2.02,smooth(2.2,3.7,Math.abs(ds)));
      const side=gap-Math.abs(dd);
      if(side<=0)continue;
      if (overlap < side && Math.abs(ds)>3.25) {
        const leader=ds>0?a:b, back=ds>0?b:a;
        const shock=Math.max(0,back.speed-leader.speed);
        leader.s+=overlap*.5; back.s-=overlap*.5;
        const protectedBack=shock>2.1 && absorb(back);
        const protectedFront=shock>2.1 && absorb(leader);
        if(!protectedBack)back.speed=Math.max(0,back.speed-.68*shock);
        leader.speed+=.46*shock;
        if(shock>2.1){
          if(!protectedBack)back.crash=.67;
          if(!protectedFront)leader.crash=.67;
        }
      } else {
        const right=dd>0?a:b,left=dd>0?b:a;
        const half=gap*.5+.002;
        const center=clamp((right.d+left.d)*.5,half-wallLimit(left),wallLimit(right)-half);
        right.d=center+half; left.d=center-half;
        const speed=Math.max(0,left.side-right.side);
        if(a.id===0 && sideSwipe(a,b,ds,speed))continue;
        const protectedLeft=speed>2.6 && absorb(left),protectedRight=speed>2.6 && absorb(right);
        left.side-=speed*(protectedLeft?.12:protectedRight?1.14:.63);
        right.side+=speed*(protectedRight?.12:protectedLeft?1.14:.63);
        if(speed>2.6){
          if(!protectedLeft)left.crash=.58;
          if(!protectedRight)right.crash=.58;
        }
      }
    }
  }
  // Each lap has different crossings on the approaches with the best sight lines.
  // Distance arms an event. Its subsequent motion follows the fixed simulation
  // clock, so braking early really lets it pass and pausing freezes it.
  const sites=T.id===1 ? [[212,735,1292],[363,960,1420]] :
    T.id===2 ? [[188,862,1470],[439,1059,1710]] :
    T.id===3 ? [[202,940,1550],[331,1329,1912]] : [];
  const crossings=sites.flatMap((list,lap)=>list.map((s,i)=>({
    s:s+lap*L,dir:(i+lap)%2?1:-1,kind:T.id===1?"deer":T.id===3?"bear":"rock"
  })));
  const crossingSpeed=kind=>kind==="deer"?5.95:kind==="bear"?5.1:4.66;
  // Test the animal's shoulders, haunches and head against the rotated car.
  // Each disc is [offset along the animal, radius]. At 120 Hz no car can
  // jump the narrowest body part in one step, even under boost.
  const footprints={
    deer:[[-.56,.27],[0,.30],[.45,.27],[.93,.185]],
    bear:[[-.63,.435],[-.17,.47],[.38,.455],[.91,.346],[1.31,.206]],
    rock:[[0,.90]]
  };
  function intersects(c,e) {
    const ds=e.s-c.s;
    if(Math.abs(ds)>4)return false;
    const x=Math.cos(c.heading),y=Math.sin(c.heading);
    for(const [offset,r] of footprints[e.kind]){
      const dd=e.d+e.dir*offset-c.d;
      const a=Math.max(0,Math.abs(x*ds+y*dd)-2.31);
      const b=Math.max(0,Math.abs(x*dd-y*ds)-.952);
      if(a*a+b*b<r*r)return true;
    }
    return false;
  }
  function routeHazard(r){
    const p=r.player, next=crossings[r.nextEvent];
    if(!r.event && next && next.s-p.s<=Math.max(50,2.66*p.speed)){
      const eta=clamp((next.s-p.s)/Math.max(22,p.speed+(p.speed<37?3.4:.14)),1.85,2.75);
      r.event={...next,t:-eta,v:crossingSpeed(next.kind),hit:0,passed:false,deflect:0,
        warn:true,safe:-next.dir,side:0,escape:0};
      r.nextEvent++;
    }
    const e=r.event;
    if(!e)return;
    e.t+=step;
    const deer=e.kind==="deer",bear=e.kind==="bear",wild=deer||bear,gap=e.s-p.s;
    if(e.hit&1)e.escape+=step;
    e.d=e.dir*(.85+e.v*e.t)+e.deflect*e.escape;
    e.warn=!e.passed && gap>1.8 && Math.abs(e.d)<17 && e.t<.83 && !(e.hit&1);
    if(e.warn && gap>17){
      const predicted=e.d+e.dir*e.v*gap/Math.max(11,p.speed);
      if(Math.abs(predicted)>.40)e.safe=-Math.sign(predicted);
    }
    for(const c of r.cars){
      if(c.finish!=null || (e.hit&(1<<c.id)) || !intersects(c,e))continue;
      e.hit|=1<<c.id;
      if(absorb(c)){e.warn=false;continue;}
      c.boost=0;c.drift=0;c.speed*=deer?.64:bear?.46:.52;c.crash=deer?.74:1;
      const away=c.d>e.d?1:-1;
      c.side=clamp(c.side+away*(deer?1.8:bear?3.15:3.7),-7,7);
      if(c===p){
        r.combo=0;r.chain=0;r.popTime=0;
        e.warn=false;e.deflect=wild?e.dir*(bear?4.3:3.4):-away*13.5;
        r.notify(bear?"Kontakt z niedźwiedziem":deer?"Kontakt z jeleniem":"Uderzenie w głaz");
      }
    }
    if(!e.passed && gap< -3.85){
      e.passed=true;
      if(!(e.hit&1))r.reward("Unik",Math.abs(p.d-e.d)<3.4?500:300);
    }
    if(e.t>3.0 || Math.abs(e.d)>21 || gap< -42)r.event=null;
  }
  function avoidance(e,c,ctrl){
    if(!e)return;
    const dist=e.s-c.s;
    if(dist<1||dist>75||e.t>.9)return;
    const future=e.d+e.dir*e.v*dist/Math.max(c.speed,14);
    if(Math.abs(future)>5.3)return;
    const target=future>=0?-2.69:2.69;
    const steer=clamp((target-c.d)*.41-c.side*.097,-1,1);
    ctrl.steer=mix(ctrl.steer,steer,.87*smooth(75,44,dist));
    if(dist<18 && Math.abs(future-c.d)<2.4){ctrl.gas=0;ctrl.brake=.9;}
  }
  // Two lanes, one choice per gate. Keep the decision clear of crossings,
  // landings and checkpoints, with different pairings on the return lap.
  const bonuses=[
    {label:"Nitro",color:"#ff9551",timer:"boost",duration:2.4},
    {label:"Tarcza",color:"#45deff",timer:"shield",duration:9},
    {label:"Przyczepność",color:"#a7fc4b",timer:"gripTime",duration:6},
    {label:"Czas +4 s",color:"#ffe354",duration:4},
    {label:"Punkty ×2",color:"#f092ff",timer:"double",duration:9}
  ];
  const pickupLane=1.98;
  const pickups=[];
  for(let lap=0;lap<laps;lap++)for(let i=0;i<5;i++){
    const target=i===0?54:(i+.26)*L/5;
    let best=-Infinity,s=target;
    for(let delta=-95;delta<=95;delta+=5){
      const x=target+delta;
      if(x<48 || x>L-72)continue;
      const clearance=Math.min(1,Math.abs(x-Math.round(x*sectors/L)*L/sectors)/45,
        ...T.crests.map(([m])=>Math.abs(x-m)/42),
        ...(sites[lap]||[]).map(m=>Math.abs(x-m)/110));
      const score=clearance-Math.abs(delta)*.002;
      if(score>best){best=score;s=x;}
    }
    const left=(i+2*lap)%5,right=(left+1+lap)%5;
    pickups.push({s:s+lap*L,left,right});
  }
  function collect(r){
    const p=r.player;
    while(r.nextPickup<pickups.length && pickups[r.nextPickup].s<p.s-2.6)r.nextPickup++;
    const gate=pickups[r.nextPickup];
    if(!gate || Math.abs(gate.s-p.s)>2.6 || Math.abs(Math.abs(p.d)-pickupLane)>1.65)return;
    const id=p.d<0?gate.left:gate.right,b=bonuses[id];
    r.nextPickup++;
    if(b.timer)p[b.timer]=b.duration;
    else r.limit+=b.duration;
    r.pickup={id,time:r.time,s:gate.s,d:Math.sign(p.d)*pickupLane};
    r.reward(b.label,150);
  }
  class Race {
    constructor(color=0, mode=0) {
      this.mode=mode;
      const gridPaint=[color,...[2,1,3,5,4,6,0,7].filter(n=>n!==color).slice(0,5)];
      this.cars=gridPaint.map((n,i)=>vehicle(i,n)); this.player=this.cars[0];
      this.nextEvent=0;this.event=null;
      this.nextPickup=0;this.pickup=null;
      this.outs=0;this.outNotice="";this.outUntil=0;
      this.time=0;this.limit=30;this.condition=weather(0,mode);
      this.gate=1;this.split=0;this.message="";this.msgTime=0;this.status="running";
      this.score=0;this.combo=0;this.chain=0;this.pop="";this.popTime=0;this.passed=new Set();
      this.rank=6; this.order=[...this.cars].reverse(); this.times=[];
    }
    reward(label,amount,show=true) {
      this.combo=Math.min(5,this.combo+1);
      this.chain=4.2;
      if(this.player.double>0)amount*=2;
      this.score+=amount*this.combo;
      if(show){this.pop=label+"  +"+amount*this.combo;this.popTime=1.2;}
      return amount*this.combo;
    }
    recover() {
      if (this.status!=="running")return;
      const p=this.player;
      p.d=0; p.heading=p.steer=p.side=p.slip=p.boost=p.drift=0;
      p.air=p.rise=p.flightPitch=p.landing=p.heave=0;
      p.speed=Math.min(10,p.speed);this.limit-=2;
      this.notify("Powrót na tor  −2 s");
    }
    notify(message){ this.message=message; this.msgTime=1.24; }
    tick(input=idle) {
      if(this.status!=="running")return;
      this.time+=step;this.limit-=step;this.msgTime-=step;
      this.condition=weather(this.time,this.mode);
      const p=this.player, wet=this.condition.wet;
      const was=p.s, wasBoost=p.boost, oldDrift=p.drift,saved=p.absorbed;
      this.popTime-=step;this.chain-=step;
      if(this.chain<=0 || p.crash>.8)this.combo=0;
      p.draft=this.cars.some(q=>q!==p && q.finish==null && delta(q.s,p.s)>4 &&
          delta(q.s,p.s)<17 && Math.abs(q.d-p.d)<1.36) ? 1:0;
      for(const car of this.cars) {
        if(car.finish!=null)continue;
        const ctrl=car===p?input:ai(car,this.cars,wet,this.time);
        if(car!==p)avoidance(this.event,car,ctrl);
        drive(car,ctrl,step,wet);
      }
      collisions(this.cars);
      if(crossings.length)routeHazard(this);
      if(saved!==p.absorbed)this.notify("Tarcza przejęła uderzenie");
      if(!wasBoost && p.boost>0)this.reward("Drift",Math.round(20*oldDrift)*10);
      collect(this);
      for(const rival of this.cars.slice(1)) {
        const shove=rival.shove;
        // Award only on an actual exit, once per impulse. The car can
        // be stopped short of the verge by traffic or by a weak hit.
        if(shove && !shove.out && shove.age<.92 && rival.finish==null &&
            rival.d*shove.dir>T.edge+.78){
          shove.out=true;
          this.outs++;
          const points=this.reward("Wypchnięcie",500,false);
          this.outNotice=rival.name+" poza trasą  +"+points;
          this.outUntil=this.time+1.63;
        }
        if(!this.passed.has(rival.id)&&p.s-rival.s>2.4){
          this.passed.add(rival.id);this.reward("Wyprzedzenie",200);
        }
      }
      for(const q of this.cars) if(q.s>=L*laps && q.finish==null) q.finish=this.time;
      this.order.sort((a,b)=> (a.finish??Infinity)-(b.finish??Infinity) || b.s-a.s);
      this.rank=this.order.indexOf(p)+1;
      if(was<0 && p.s>=0) this.split=this.time;
      if (p.s>=L*this.gate/sectors) {
        if(this.gate%sectors===0) {
          this.times.push(this.time-this.split); this.split=this.time;
        }
        if (this.gate===laps*sectors){
          this.score+=Math.floor(this.limit)*10+(7-this.rank)*400;
          this.status="finished";return;
        }
        this.limit+=T.course.bonus;
        this.notify((this.gate%sectors===0?"Ostatnie okrążenie":"Punkt kontrolny")+"   +"+T.course.bonus+" s");
        this.gate++;
      }
      if(this.limit<=0){this.status="timeout";this.limit=0;}
    }
  }
  globalThis.Rally={L,start,laps,sectors,step,wrap,delta,road,tangent,bend,turns,advice,
    bonuses,pickups,pickupLane,
    finishes,pose,weatherLabels,weather,grid,Race,vehicle,ai,idle,crossings,crossingSpeed,intersects,iceAt,iceAhead,icePatches};
})();
