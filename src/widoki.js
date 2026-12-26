/* Three live driving cameras. Road-frame follow keeps the horizon stable over the joints. */
(() => {
  "use strict";
  const {add,sub,unit,mul,cross,clamp,mix,point,pose}=Geo;
  const labels=["Pościg","Maska","Z góry"];
  function look(eye,target,lens,shot,roll=0,shift=0) {
    const aim=unit(sub(target,eye));
    const forward=unit(add(aim,mul(unit(cross(aim,[0,1,0])),shift*lens)));
    const side=unit(cross(forward,[0,1,0]));
    const right=add(mul(side,Math.cos(roll)),mul(unit(cross(side,forward)),Math.sin(roll)));
    return {eye,forward,right,up:unit(cross(right,forward)),lens,shot,focus:12,aperture:1.5};
  }
  function showroom(st,t,aspect) {
    const M=pose(st.p,st.yaw,st.pitch,st.bank);
    const mobile=aspect<1.06;
    const a=.734+.093*Math.sin(t*.245), r=(mobile?7.72:7.68)+.19*Math.cos(t*.305);
    const eye=point(M,[r*Math.cos(a),1.02+.21*Math.cos(.188*t),r*Math.sin(a)]);
    const v=look(eye,point(M,[.36,mobile?.62:.617,0]),mobile?.395:.553,9,-.012,mobile?0:-.333);
    v.focus=r-1.24;v.aperture=10;
    return v;
  }
  class Rig {
    reset(p){this.d=p.d;this.pan=0;this.zoom=0;this.lean=0;}
    get(p,st,mode,dt,aspect,t,push){
      if (this.d==null) this.reset(p);
      const smooth=(a,b,k)=>mix(a,b,1-Math.exp(-dt*k));
      this.d=smooth(this.d,p.d,9.7);
      this.pan=smooth(this.pan,p.side*.082,6);
      this.zoom=smooth(this.zoom,p.speed/52+(p.boost>0?.48:0),4);
      this.lean=smooth(this.lean,p.lean*.45,5);
      const s=p.s, bump=p.crash**2, shake=bump*Math.sin(t*87)*.071;
      const wide=clamp(aspect/1.45,.63,1);
      if(mode===1) {
        const M=pose(st.p,st.yaw,st.pitch,st.bank);
        // The windscreen crown at x=.49 is above the lens. Keep the near plane
        // forward of the glass through suspension compression and braking.
        const eye=point(M,[.70,1.032+p.heave*.58+shake*.4,0]);
        const target=point(M,[22,.62+p.pitch*5,-p.heading*8]);
        return look(eye,target,(.748+.12*this.zoom)*wide,mode,p.lean*.69);
      }
      // Ease the two external cameras out for the slide. The hood camera
      // stays locked to the car, and simulation time freezes the move on pause.
      const reveal=push?Geo.smooth(0,.38,push.age)*(1-Geo.smooth(.69,1.46,push.age)):0;
      const across=reveal?push.dir*reveal:0;
      const high=mode===2, lakeside=CoastTrack.id===4&&!high;
      const follow=high?10.9+3.08*reveal:lakeside?6.62+.32*this.zoom+3.88*reveal:7.52+3.82*reveal;
      const turn=Rally.bend(s+9);
      // Duck under the overhead structures without ever crossing their geometry.
      const interval=Rally.L/Rally.sectors;
      const gap=Math.abs((s-follow)-Math.round((s-follow)/interval)*interval);
      const height=high ? mix(4.41,7.3,Geo.smooth(12,79,gap)) : (lakeside?1.99:2.45)+1.31*reveal;
      const eye=add(Rally.road(s-follow,clamp(this.d-this.pan*.27+2.39*across,-5.88,5.88)),
        [0,height+shake+.24*this.zoom,0]);
      const target=add(Rally.road(s+(high?4.7:lakeside?7.7:9),p.d*(high?.58:.81)+this.pan-turn*7+3.01*across),
        [0,(high?.41:lakeside?.22:.53)+shake*.23,0]);
      const lens=((high?.721:lakeside?.674:.706)+this.zoom*.116+.081*reveal)*wide;
      // Keep the rear wheels in frame on ultrawide displays and landscape phones.
      return look(eye,target,lakeside?lens*Math.max(1,Math.min(aspect,2.39)/1.83):lens,mode,high?0:this.lean);
    }
  }
  globalThis.Cameras={Rig,showroom,labels};
})();
