/* Deterministic geometry in metres. The road exclusion test also covers the return lanes of the switchbacks. */
(() => {
  "use strict";
  const {TAU,noise,hash,random,mix,clamp,smooth,color:C,blend,sub,cross,unit,add}=Geo;
  const {face,pipe,box}=CoachMesh;
  function create(T,bucket){
    const pine=T.id===1, desert=T.id===2, alpine=T.id===3;
    const rng=random(671731+T.id), rand=(a,b)=>mix(a,b,rng());
    const line=[];
    for(let s=0;s<T.length;s+=2)line.push(T.atMeter(s));
    const land=Stoneworks.terrain(T,line,bucket),ground=land.floor;
    // Keep both approach verges clear at each wildlife and rock crossing.
    const exits=Rally.crossings.flatMap(e=>[-10,10].map(d=>Rally.road(e.s,d)));
    const crossing=(x,z,r)=>exits.some(q=>(q[0]-x)**2+(q[2]-z)**2<(4.35+r)**2);
    function clearance(x,z,margin) {
      const r2=(5.98+T.runoff+margin)**2;
      for(const p of line)if((x-p[0])**2+(z-p[2])**2<r2)return false;
      return true;
    }
    Stoneworks.ranges(T,bucket);
    const occupied=RallySites.landmarks(T,bucket,ground,clearance,crossing);
    T.trees=[];
    function fir(x,z,h,near) {
      const type=h>12.5&&rng()<.78?3:Math.floor(rng()*3);
      const y=ground(x,z)-.19;
      const width=type===2?.39:type===3?.24:.32;
      // Keep the crowns away from the road on the inside of hairpins.
      if(near&&!clearance(x,z,width*h-.42))return;
      const info=[x,y,z,h,rand(0,TAU),type,rng()];
      T.trees.push({info,bounds:[x,y+h*.5,z,h*.78]});
    }
    const boulders=[];
    function stone(x,z,w,h){
      const tintSeed=rng(),formSeed=rand(0,295);
      if(crossing(x,z,w*1.15)||occupied(x,z,w*1.17))return;
      boulders.push({x,z,r:1.25*w});
      const y=ground(x,z)-.12,b=bucket("crag",[x,y,z]);
      const tint=blend(C(desert?"7e4632":"43464b"),C(desert?"bb7c54":"8c8881"),tintSeed);
      Stoneworks.block(b,x,y,z,w,h*.79,formSeed,tint,w>3?22:10);
    }
    // Sedimentary escarpments. Each butte has a different terrace spacing,
    // fracture pattern and eroded, sloping foot. Adjacent fins share the strata.
    function mesa(x,z,w,h) {
      // A narrow outcrop breaks off below the level of the main escarpment.
      h=Math.min(h,w*1.55+10);
      const y=ground(x,z)-Math.max(4,h*.24),b=bucket("crag",[x,y,z],75);
      const seed=rand(1,100),aspect=rand(.43,.82),phi=rand(0,TAU);
      const cs=Math.cos(phi),sn=Math.sin(phi),flat=rand(.46,.86);
      const rim=rand(.49,.78),shoulder=rand(.24,.53),cap=rand(.68,.89);
      const base=blend(C("814937"),C("aa6a4b"),rng()),upper=blend(C("9d573d"),C("c2835b"),rng());
      if(occupied(x,z,w*.88))return;
      b.surface(29,52,(v,u)=>{
        const a=TAU*u,dx=Math.cos(a),dz=Math.sin(a);
        const round=t=>Math.sign(t)*Math.abs(t)**flat;
        const flutes=noise(seed+dx*6,dz*6), ledge=noise(seed+dx*2.6,dz*2.6);
        const g=noise(14*dx+seed,14*dz+.96*v);
        const cut=smooth(.05,shoulder,v+.065*ledge);
        const column=1.-.22*smooth(cap-.025,cap+.023,v)*noise(dx*3,seed+dz*3);
        const ravine=smooth(.30,.07,g)*smooth(.11,.55,v);
        const bed=v*h+2.9*ledge;
        const rock=.963+.136*ledge+.21*flutes-.27*ravine+.046*noise(seed,bed*.43);
        const roof=smooth(.912,.9999,v), radius=w*mix(.99-.25*v,rim-.045*v,cut)*column*rock;
        const r=radius*(1-roof);
        const a0=round(dx)*r,b0=round(dz)*r*aspect;
        // Converge height as well as position where the summit closes.
        const folds=.104*(ledge-.5)+.088*(flutes-.5)+.087*(g-.5);
        const height=h*(Math.min(v,.90)*1.21+.024*roof+folds*v*(1-roof));
        const tint=blend(base,upper,.53*v+.44*ledge);
        return {p:[x+a0*cs-b0*sn,y+height,z+a0*sn+b0*cs],c:tint.map(k=>k*(.71+.19*g+.27*flutes))};
      },{wrapV:true});
    }
    function cactus(x,z,h) {
      const y=ground(x,z)-.12,p=[x,y,z],b=bucket("plain",p);
      const c=blend(C("3b452c"),C("748054"),rng());
      const ends=[rand(.33,.54),rand(.40,.64)],angle=rand(0,TAU);
      if(crossing(x,z,.8)||occupied(x,z,.8))return;
      function arm(path,w){
        Geo.tube(b,path.map(([l,f,r])=>[x+h*l*Math.cos(angle),y+f*h,z+h*l*Math.sin(angle),w*h*r]),
          {steps:path.length*2,sides:16,reference:[-Math.sin(angle),0,Math.cos(angle)],
           tint:(t,a)=>c.map(k=>k*(.52+.38*t+.135*Math.cos(8*a)))});
      }
      arm([[0,0,1],[.012,.45,.89],[.021,.89,.96],[.022,.975,.78],[.022,1,.025]],.041);
      ends.forEach((f,i)=>{
        const dx=(i?1:-1)*(.133+.069*noise(x,z+f));
        arm([[0,f,1],[.63*dx,f+.01,.92],[dx,f+.10,.96],[dx,f+.26,.90],[dx,f+.295,.68],[dx,f+.315,.025]],.031);
      });
    }
    if(desert)for(let i=0;i<103;i++){
      const x=rand(-440,440),z=rand(-269,269),w=rand(21,72);
      if(!clearance(x,z,w*1.27))continue;
      const h=rand(23,89);
      mesa(x,z,w,h);
      for(let j=0;j<3;j++){
        const a=rand(0,TAU),ox=x+Math.cos(a)*w*.62,oz=z+Math.sin(a)*w*.62;
        const width=w*rand(.29,.66);
        if(clearance(ox,oz,width*1.3))mesa(ox,oz,width,h*rand(.32,.95));
      }
    }
    // Place dense stands behind the verge, then individual roadside trees.
    const total=pine?4160:alpine?1930:175;
    for(let i=0;i<total;i++){
      const x=rand(-376,376),z=rand(-226,226);
      if(!clearance(x,z,3.3))continue;
      if(desert)cactus(x,z,rand(1.45,4.4));
      else if(!alpine||noise(x*.033,z*.032)>.32)fir(x,z,rand(5,18),false);
    }
    for(let s=0;s<T.length;s+=2.9) for(const sign of [-1,1]) {
      const offset=rand(8.9,25), [x,,z]=T.atMeter(s,sign*offset);
      if(clearance(x,z,2.8)){
        if(desert){if(rng()<.056)cactus(x,z,rand(1.52,3.95));}
        else if(rng()<(pine?.76:.29))fir(x,z,rand(6,15.7),true);
        if(rng()<(alpine?.49:.155))stone(x,z,rand(.61,2.4),rand(1.02,alpine?5.7:2.9));
      }
      if(alpine&&sign===-1&&rng()<.43) {
        const [xx,,zz]=T.atMeter(s,sign*17);
        if(clearance(xx,zz,8))stone(xx,zz,rand(4,8),rand(3,10));
      }
      if(desert&&rng()<.34) {
        const [px,,pz]=T.atMeter(s,sign*rand(18,31));
        const w=rand(5,13);
        if(clearance(px,pz,w*1.37)){
          const height=rand(2.4,11);
          stone(px,pz,w,height);
          for(let j=0;j<3;j++){
            const a=rand(0,TAU),m=rand(.72,2.3);
            stone(px+Math.cos(a)*w*.78,pz+Math.sin(a)*w*.78,m,rand(.55,1.87)*m);
          }
        }
      }
      // Small clumps of grass break the outline of the shoulders.
      for(let i=0;i<3;i++){
        const [a,,b]=T.atMeter(s+i*.79,sign*(rand(5.94,8.7)+T.runoff));
        // Winter uses a wind-packed bank. Advance the original seeded stream
        // so removing the grass leaves the tree and boulder positions intact.
        if(alpine){for(let j=0;j<21;j++)rng();continue;}
        const y=ground(a,b), dest=bucket("plain",[a,y,b]);
        if(desert && rng()<.68)continue;
        for(let j=0;j<7;j++){
          const t=rng()*TAU,l=rand(.10,.44);
          const dx=Math.sin(t),dz=Math.cos(t),w=.012+.026*l;
          const x=a+.146*dx,z=b+.146*dz;
          const tint=blend(C(desert?"91712c":"505b2e"),C("c9b066"),rng());
          const left=[x+.047*dx-w*dz,y+l*.62,z+.047*dz+w*dx];
          const right=[x+.047*dx+w*dz,y+l*.62,z+.047*dz-w*dx];
          face(dest,[[x-w*dz,y-.09,z+w*dx],[x+w*dz,y-.09,z-w*dx],right,left],tint.map(c=>c*.56));
          face(dest,[left,right,[x+.18*dx,y+l,z+.18*dz]],tint);
        }
      }
    }
    if(!desert) {
      // Clusters of shorter saplings outside the clear shoulder.
      for(let i=0;i<(pine?485:141);i++) {
        const s=rng()*T.length,off=(rng()<.5?-1:1)*rand(7.85,18);
        for(let j=0;j<3;j++){
          const [x,,z]=T.atMeter(s+rand(-2.5,2.5),off+rand(-1.46,1.46));
          if(clearance(x,z,1.13))fir(x,z,rand(1.14,4.2),true);
        }
      }
    }
    // Both stands and roadside clumps are seeded before the rocks are complete.
    // Reserve room for the trunk and root flare under every canopy.
    T.trees=T.trees.filter(({info:[x,,z,h]})=>{
      if(crossing(x,z,h*.16)||occupied(x,z,h*.14))return false;
      for(const rock of boulders){
        const r=rock.r+.046*h;
        if((rock.x-x)**2+(rock.z-z)**2<r*r)return false;
      }
      return true;
    });
    // Small debris at the foot of cliffs, with patches of forest undergrowth.
    // Its own seed keeps these cosmetic details independent of race placement.
    const detail=random(83128+T.id);
    function scatter(x,z,size){
      const y=ground(x,z),dest=bucket("debris",[x,y,z]);
      const color=blend(C(desert?"69402d":"373633"),C(desert?"ce9873":"9b9783"),detail());
      const seed=detail()*7,h=size*(.33+.53*detail());
      dest.surface(3,7,(u,v)=>{
        const a=TAU*v+seed, r=size*Math.pow(Math.max(.00001,1-u*u),.39)*(.73+.31*noise(5*Math.cos(a),seed+3*Math.sin(a)));
        return {p:[x+r*Math.cos(a),y+h*(u*1.19-.34+.236*Math.sin(3*a)*(1-u)),z+.79*r*Math.sin(a)],c:color.map(t=>t*(.53+.54*u))};
      },{wrapV:true});
    }
    for(const rock of boulders){
      if(rock.r<1.45)continue;
      for(let i=0;i<(rock.r>4?10:3);i++){
        const a=detail()*TAU,d=rock.r*(.7+.54*detail());
        const x=rock.x+Math.cos(a)*d,z=rock.z+Math.sin(a)*d;
        const size=.092+detail()**2*Math.min(1.65,rock.r*.22);
        if(clearance(x,z,size))scatter(x,z,size);
      }
    }
    for(let i=0;i<T.length;i+=1.37){
      const side=detail()<.5?1:-1;
      const [x,,z]=T.atMeter(i,side*(6.38+T.runoff+detail()**2*6.3));
      if(detail()<.76)scatter(x,z,.03+detail()**3*(desert?.39:.21));
      if(!pine||noise(x*.14,z*.134)<.35)continue;
      const tint=blend(C("455824"),C("99a148"),detail());
      const dest=bucket("debris",[x,0,z]);
      for(let j=0;j<6;j++){
        const a=x+detail()*1.8-.9,b=z+detail()*1.8-.9,base=ground(a,b),h=.1+detail()**1.7*.55;
        for(let k=0;k<11;k++){
          const angle=2.4*k+detail(),dx=Math.cos(angle)*h,dz=Math.sin(angle)*h,f=.6+.7*detail();
          const mid=[a+dx*.39,base+.72*h*f,b+dz*.39];
          const p=[mid[0]+.052*dz,mid[1],mid[2]-.052*dx],q=[mid[0]-.052*dz,mid[1],mid[2]+.052*dx];
          face(dest,[[a,base-.061,b],p,q],tint.map(v=>v*.52));
          face(dest,[q,p,[a+dx*f,base+h*.65*f,b+dz*f]],tint);
        }
      }
    }
    RallyMeadow.roadside(T,ground,(x,z,r)=>crossing(x,z,r)||occupied(x,z,r)||!clearance(x,z,Math.max(0,r-.56)));
    land.finish(T.trees,boulders.concat(T.sites));
    if(exits.length)T.landFloor=ground;
  }
  globalThis.RaceLandscape={create};
})();
