/* Road obstacles use the shared track frame, road camber and shoulders. */
(() => {
  "use strict";
  const {Builder,pose,compose,oval,mix,smooth,TAU,noise,color:C}=Geo;
  function part(build,mat="fur"){
    const b=new Builder(mat);build(b);return b.build();
  }
  function boulder(){
    const stone=part(b=>{
      b.surface(22,30,(v,u)=>{
        const a=TAU*u,lat=(v-.5)*Math.PI;
        const x=Math.cos(a)*Math.cos(lat),z=Math.sin(a)*Math.cos(lat),y=Math.sin(lat);
        const r=.846+.17*noise(x*3+y,z*3-y)+.049*Math.sin(6*y+x*4)*Math.cos(4*z);
        const shape=q=>Math.sign(q)*Math.abs(q)**.78;
        return {p:[shape(x)*r,shape(y)*r*.93,shape(z)*r*.857],c:C("9f583a")};
      },{wrapV:true});
    },"looseRock");
    const chip=part(b=>oval(b,[0,0,0],[.102,.076,.116],C("8a4328"),6,7));
    return function roll(e,world,put){
      // A block falls from the bank, loses energy at each impact and rolls out.
      const arc=(start,end)=>4.905*Math.max(0,(e.t-start)*(end-e.t));
      const bounce=4.905*Math.max(0,-1.79-e.t)**2+arc(-1.79,-.96)+arc(-.96,-.39)+arc(-.39,-.04)+arc(-.04,.16);
      const tumble=pose([0,.893+bounce,0],.17*Math.cos(e.t*6),-e.t*5.07,.21*Math.sin(e.t*5));
      put(stone,compose(world,tumble));
      for(let i=0;i<9;i++){
        const t=(e.t*1.93+i*.371+10)%1,s=.34+.49*noise(4,i);
        const p=[-.48-i*.226,.059+2.36*t*(1-t)*s,Math.sin(i*83)*(.56+t*1.25)];
        put(chip,compose(world,pose(p,0,i+t*6,1.9*t,[s,s,s])));
      }
    };
  }
  function create(){
    const draw=CoastTrack.id===2?boulder():CoastTrack.id===1||CoastTrack.id===3?Wildlife.create(CoastTrack.id===3):null;
    return (e,put)=>{
      if(!e||!draw||Math.abs(e.d)>16.9)return null;
      const at=d=>{
        const p=Rally.road(e.s,d);
        if(CoastTrack.landFloor&&Math.abs(d)>5.35)
          p[1]=mix(p[1],CoastTrack.landFloor(p[0],p[2]),smooth(5.35,7.1,Math.abs(d)));
        return p;
      };
      const p=at(e.d);
      const lane=Rally.tangent(e.s);
      const slope=(at(e.d+1)[1]-at(e.d-1)[1])*.5;
      const frame=pose(p,lane+e.dir*Math.PI*.5,Math.atan(slope)*e.dir);
      draw(e,frame,put);
      return [p[0],p[2],e.kind==="bear"?1.3:e.kind==="deer"?1.09:.95,e.kind==="deer"?.48:.85];
    };
  }
  globalThis.RoadEvents={create};
})();
