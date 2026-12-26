/* Hand-built roadside landmarks in world metres. Keep the exclusion disks
   separate from collision physics and preserve the original race spline. */
(() => {
  "use strict";
  const {color:C,point,pose,compose,random,noise,blend,TAU}=Geo;
  const {box,face,pipe}=CoachMesh;
  function landmarks(T,bucket,floor,clearance,crossing){
    const winter=T.id===3,sites=T.sites=[];
    const occupied=(x,z,r)=>sites.some(p=>(x-p.x)**2+(z-p.z)**2<(r+p.r)**2);
    if(T.id===2){
      // A remnant sandstone fin. The outer wall is eroded independently
      // from the oval in the centre to avoid a constant tube section.
      const [x,,z]=Rally.road(228,-37),y=floor(x,z),angle=1.36;
      const frame=pose([x,y-6,z],angle),b=bucket("crag",[x,y,z]);
      const ochre=C("bc7651"),clay=C("834032");
      b.surface(72,28,(u,v)=>{
        const a=(u-.5)*Math.PI,rx=Math.sin(a),ry=Math.cos(a);
        const dx=Math.cos(v*TAU),dz=Math.sin(v*TAU);
        const flank=noise(6.6*rx+8,5.53*ry+dx*.53);
        const joint=noise(13.71*u+dz*1.52,4.76*dx+21);
        const side=1-ry,erode=1.75*(flank-.5)+1.62*(joint-.43);
        const r=4.26+side*2.83+erode+.85*rx+.9*dx;
        const h=ry*(22.7+dx*r)+1.92*rx+.89*joint;
        const xx=rx*(13.31+dx*r)+.49*Math.sin(h*.86)+1.05*flank;
        const zz=dz*(5.6+side*2.9+erode)+1.27*rx-.93*flank;
        return {p:point(frame,[xx,h,zz]),c:blend(clay,ochre,.54*joint+.21*flank+.19*ry)};
      },{wrapV:true});
      for(const [i,dx] of [-18.2,17.7].entries()){
        const [u,,v]=point(frame,[dx,0,-1.7]),h=i?16:21;
        Stoneworks.block(b,u,floor(u,v),v,6.1,h,84+i,ochre,24);
      }
      sites.push({x,z,r:25,kind:"arch"});
    }else{
      const positions=winter?[[124,19],[293,-19],[706,19],[1021,18],[1196,-19],[1512,19],[1859,19],[2114,-19]]:
        [[107,18],[263,-18],[582,-18],[908,-18],[1136,19],[1521,18]];
      for(const [s,d] of positions){
        const [x,,z]=Rally.road(s,d);
        if(!clearance(x,z,8.35)||crossing(x,z,8.6)||occupied(x,z,12))continue;
        const yaw=Rally.tangent(s)+(d>0?Math.PI:0)+(noise(x,z)-.5)*.49;
        const m=pose([x,floor(x,z),z],yaw);
        const land=[[-4,3],[4,3],[0,0],[0,4]].map(([u,v])=>{
          const p=point(m,[u,0,v]);return floor(p[0],p[2]);
        });
        const y=Math.max(land[2]-.46,(land[0]+land[1]+land[3])/3);
        sites.push({x,z,r:8.7,kind:"lodge"});
        lodge(bucket,[x,y,z],yaw,winter,s,floor);
      }
    }
    return occupied;
  }
  function lodge(bucket,p,yaw,snow,seed,floor){
    const m=pose(p,yaw),at=(...v)=>point(m,v);
    const outer=bucket("village",p),glass=bucket("litWindows",p);
    const rng=random(seed),wood=C(snow?"704533":"805037"),trim=C("483128"),honey=C("b4784c");
    const white=C("efdfc3"),shutter=C(snow?"8b3825":"335548"),stone=C("746961");
    const ridge=C(snow?"523f33":"434f4d"),frost=C("dfebf7");
    const put=(a,size,c,frame=m)=>box(outer,a,size,c,frame);
    const w=4.96+rng()*.52,d=3.54,levels=(snow||rng()>.63)?2:1,top=levels*2.91,rise=snow?3.29:2.33;
    function terrain(x,z){
      const a=at(x,0,z);return floor(a[0],a[2])-p[1];
    }
    // Follow steep hillside foundations down into the actual terrain.
    for(let i=0;i<4;i++){
      const corner=j=>[(j===0||j===3?-1:1)*(w+.09),j<2?d+.09:-d-.09];
      const a=corner(i),b=corner((i+1)%4),length=Math.hypot(a[0]-b[0],a[1]-b[1]);
      outer.surface(6,1,(u,v)=>{
        const [x,z]=blend(a,b,u),y=v?.23:Math.min(-.46,terrain(x,z)-1.44);
        return {p:at(x,y,z),c:stone,uv:[60+length*u,y]};
      });
    }
    for(const x of [-w,-1.65,1.65,w]){
      const low=Math.min(-.31,terrain(x,d+1.21)-.71);
      put([x,low*.5,d+1.21],[.28,.39-low,.28],wood);
    }
    put([0,1.52,0],[2*w,2.77,d*2],levels===1?wood:white);
    if(levels===2)put([0,4.33,0],[2*w+.17,3.04,d*2+.17],wood);
    function pane(frame,x,y,z,id){
      const offset=compose(m,frame),wall=z+.11;
      put([x,y,z+.035],[1.68,1.62,.13],trim,offset);
      const n=Geo.unit(Geo.sub(point(offset,[0,0,1]),point(offset,[0,0,0])));
      const k=glass.vertex(point(offset,[x-.75,y-.71,wall]),n,trim,[id,0]);
      glass.vertex(point(offset,[x+.75,y-.71,wall]),n,trim,[id+1,0]);
      glass.vertex(point(offset,[x+.75,y+.71,wall]),n,trim,[id+1,1]);
      glass.vertex(point(offset,[x-.75,y+.71,wall]),n,trim,[id,1]);
      glass.triangle(k,k+1,k+2);glass.triangle(k,k+2,k+3);
      put([x,y,wall+.017],[.053,1.41,.054],honey,offset);
      put([x,y+.26,wall+.017],[1.54,.069,.061],honey,offset);
      put([x,y-.85,wall],[1.95,.087,.33],snow?frost:trim,offset);
      for(const side of [-1,1]){
        put([x+side*1.1,y,wall-.056],[.47,1.53,.1],shutter,offset);
        for(const h of [-.47,.47])put([x+side*1.1,y+h,wall],[.43,.094,.035],trim,offset);
      }
    }
    for(let i=0;i<levels;i++){
      const y=i*2.91,wall=d+i*.085;
      for(const dx of [-3.23,0,3.23]){
        if(!i&&!dx){
          put([0,1.32,wall+.11],[1.54,2.38,.22],trim);
          put([0,1.32,wall+.23],[1.28,2.26,.061],shutter);
          put([-.44,1.23,wall+.32],[.17,.064,.148],honey);
        }else pane(pose(),dx,y+1.67,wall,seed+Math.round(dx)+i*53);
      }
      for(const side of [-1,1])for(const u of [-1.52,1.52])
        pane(pose([0,0,0],side*Math.PI/2),u,y+1.67,w+i*.085,seed+Math.round(9*u)+side*21);
      put([0,y+.183,d+.72],[2*w+.63,.21,1.7],trim);
      for(const x of [-w,-1.65,1.65,w])put([x,y+1.51,d+1.21],[.18,2.92,.17],wood);
      for(const sign of [-1,1]){
        const mid=sign*(w+.91)/2;
        put([mid,y+1.23,d+1.51],[w-.73,.094,.14],snow?frost:honey);
        for(let x=1;x<w;x+=.194)put([sign*x,y+.71,d+1.48],[.123,.98,.066],wood);
      }
      if(i)put([0,y+.68,d+1.48],[1.97,1.06,.1],wood);
    }
    for(const sign of [-1,1]){
      face(outer,[at(-w,top-.06,d*sign),at(w,top-.06,d*sign),at(0,top+rise,d*sign)],wood);
      const over=w+1.09,slope=Math.atan2(rise,w);
      const roofPose=compose(m,pose([0,top+rise,0],0,-sign*slope));
      const len=over/Math.cos(slope),u=sign*len*.5;
      put([u,0,.42],[len+.16,.26,d*2+2.86],ridge,roofPose);
      if(snow)put([u,.23,.42],[len+.174,.294,d*2+2.94],frost,roofPose);
      put([u,-.102,d+1.87],[len+.16,.28,.144],honey,roofPose);
      for(let j=0;j<7;j++){
        const along=sign*(.34+j*.9);
        put([along,-.22,d+1.68],[.14,.33,.23],trim,roofPose);
        if(snow&&rng()>.3){
          const q=point(roofPose,[along,.26,d+1.91]);
          pipe(outer,[q,Geo.add(q,[0,-.17-rng()*.43,0])],[.04,.002],frost,5,1);
        }
      }
      for(let j=0;j<6;j++)put([sign*(j+.45)*.7,top+rise*(.5-j*.07),d+.086],[.116,rise*(.97-j*.14),.182],trim);
    }
    put([0,top+.18,d+.128],[2*w,.39,.2],trim);
    put([2.62,top+1.44,-1.35],[.87,4.37,.91],stone);
    put([2.62,top+3.68,-1.35],[1.06,.145,1.11],snow?frost:trim);
    for(let i=0;i<9;i++){
      const z=5.16+.28*i,low=terrain(0,z)-.39,high=.21-i*.184;
      if(high<low)break;
      put([0,(high+low)*.5,z],[2.12,high-low+.03,.33],stone);
      if(snow)put([0,high+.022,z],[2.13,.061,.32],frost);
    }
  }
  globalThis.RallySites={landmarks};
})();
