/* Vector artwork baked once. The floating tokens and their light on the
   ground are depth-tested against cars, trees and terrain in the game pass. */
(() => {
  "use strict";
  const {bonuses,pickups,pickupLane,road}=Rally;
  function atlas(){
    const canvas=document.createElement("canvas");
    canvas.width=256*bonuses.length;canvas.height=256;
    const c=canvas.getContext("2d");
    const path=(points,close=false)=>{
      c.beginPath();c.moveTo(...points[0]);
      for(const pt of points.slice(1))c.lineTo(...pt);
      if(close)c.closePath();
    };
    const stroke=(points,w)=>{path(points);c.lineWidth=w;c.stroke();};
    const icons=[
      ()=>{path([[-5,-55],[37,-55],[9,-11],[40,-11],[-25,60],[-9,12],[-40,12]],true);c.fill();},
      ()=>{
        c.beginPath();c.moveTo(0,-52);c.lineTo(45,-36);c.quadraticCurveTo(45,34,0,55);
        c.quadraticCurveTo(-45,34,-45,-36);c.closePath();c.lineWidth=11;c.stroke();
        stroke([[-20,-1],[-5,15],[23,-16]],11);
      },
      ()=>{
        for(const sign of [-1,1]){
          stroke([[sign*39,-42],[sign*39,42]],9);
          for(const y of [-35,-5,25])stroke([[sign*23,y],[sign*4,y+12]],12);
        }
      },
      ()=>{
        c.beginPath();c.arc(0,4,43,0,Math.PI*2);c.lineWidth=10;c.stroke();
        stroke([[-10,-52],[10,-52]],10);stroke([[0,-16],[0,4],[17,14]],9);
        stroke([[34,-28],[42,-36]],10);
      },
      ()=>{
        stroke([[-46,-16],[-16,16]],11);stroke([[-46,16],[-16,-16]],11);
        c.beginPath();c.moveTo(1,-19);c.bezierCurveTo(7,-49,55,-42,42,-12);
        c.quadraticCurveTo(37,-2,3,33);c.lineTo(45,33);c.lineWidth=13;c.stroke();
      }
    ];
    bonuses.forEach(({color},i)=>{
      c.save();c.translate(i*256+128,128);
      c.lineJoin="round";c.lineCap="round";
      const hex=[[-82,-46],[0,-94],[82,-46],[82,46],[0,94],[-82,46]];
      const fill=c.createLinearGradient(-24,-85,24,80);
      fill.addColorStop(0,"#293758");fill.addColorStop(.52,"#101932");fill.addColorStop(.53,"#0a1021");fill.addColorStop(1,"#172039");
      c.shadowColor=color;c.shadowBlur=18;
      path(hex,true);c.fillStyle=fill;c.fill();
      c.strokeStyle=color;c.lineWidth=10;c.stroke();
      c.shadowBlur=0;c.lineWidth=2.5;c.strokeStyle="#ffffffeb";c.stroke();
      c.scale(.874,.874);path(hex,true);c.strokeStyle=color+"a4";c.lineWidth=3;c.stroke();
      c.strokeStyle=color;c.fillStyle=color;c.shadowBlur=9;
      icons[i]();c.restore();
    });
    return canvas;
  }
  function create(gl,program,make,bind,vao){
    const tex=make("Texture");
    bind(10,gl.TEXTURE_2D,tex);
    gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,atlas());
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
    gl.generateMipmap(gl.TEXTURE_2D);
    const {p,u}=program(CoastShadersHD.head+`
uniform mat4 vp;
uniform vec3 anchor,right,forward;
uniform float angle,radius,lift;
out vec2 uv;
flat out int ground;
void main(){
  const vec2 quad[6]=vec2[](vec2(-1,-1),vec2(1,-1),vec2(-1,1),vec2(-1,1),vec2(1,-1),vec2(1,1));
  uv=quad[gl_VertexID%6];ground=gl_VertexID<6?1:0;
  vec3 pos=anchor;
  if(ground==1){
    pos+=.93*(uv.x*right+uv.y*forward)+vec3(0.,.051,0.);
  }else{
    pos+=uv.x*(right*cos(angle)+forward*sin(angle))*radius;
    pos.y+=lift+uv.y*radius;
  }
  gl_Position=vp*vec4(pos,1.);
}`,CoastShadersHD.head+`
uniform sampler2D icons;
uniform float icon,fade,flash;
uniform vec3 tint;
in vec2 uv;
flat in int ground;
out vec4 outColor;
void main(){
  if(ground==1){
    float r=length(uv);
    float ring=1.-smoothstep(.012,.065+fwidth(r),abs(r-.73));
    outColor=vec4(tint*1.35,fade*(.81*ring+.37*max(0.,1.-r)));
  }else{
    vec2 st=uv*vec2(.5,-.5)+.5;
    vec4 ink=texture(icons,vec2((icon+st.x)/${bonuses.length}.0,st.y));
    float spec=1.-smoothstep(0.,.17,abs(uv.y-.44*uv.x-flash));
    vec3 rgb=pow(ink.rgb,vec3(2.2))*2.35+spec*vec3(.23,.25,.27);
    outColor=vec4(rgb,ink.a*fade);
  }
}`);
    const colors=bonuses.map(b=>Geo.color(b.color).map(x=>(x/255)**2.2));
    const gates=pickups.map(({s,left,right:second})=>[-1,1].map((sign,index)=>{
      const d=sign*pickupLane,anchor=road(s,d);
      const forward=Geo.unit(Geo.sub(road(s+.5,d),road(s-.5,d)));
      const right=Geo.unit(Geo.sub(road(s,d+.5),road(s,d-.5)));
      return {id:index?second:left,anchor,forward,right};
    }));
    return function draw(vp,race){
      const index=race.nextPickup,gate=pickups[index];
      if(!gate)return;
      const gap=gate.s-race.player.s;
      if(gap>115||gap<0)return;
      const far=Geo.smooth(7,70,gap);
      const fade=Geo.smooth(0,5,gap)*(1-Geo.smooth(76,115,gap));
      gl.useProgram(p);
      gl.enable(gl.BLEND);
      gl.blendFuncSeparate(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA,gl.ZERO,gl.ONE);
      gl.depthMask(false);
      gl.bindVertexArray(vao);
      bind(10,gl.TEXTURE_2D,tex);gl.uniform1i(u.icons,10);
      gl.uniformMatrix4fv(u.vp,false,vp);
      gl.uniform1f(u.fade,fade);
      gl.uniform1f(u.radius,.94+.69*far);
      for(const {id,anchor,right,forward} of gates[index]){
        const phase=race.time*3.4+id;
        gl.uniform3fv(u.tint,colors[id]);
        gl.uniform3fv(u.anchor,anchor);gl.uniform3fv(u.right,right);gl.uniform3fv(u.forward,forward);
        gl.uniform1f(u.icon,id);
        gl.uniform1f(u.angle,Math.sin(phase*.74)*.31);
        gl.uniform1f(u.flash,Math.sin(phase*.62)*2.65);
        gl.uniform1f(u.lift,1.28+far*.98+Math.sin(phase)*.084);
        gl.drawArrays(gl.TRIANGLES,0,12);
      }
      gl.depthMask(true);gl.disable(gl.BLEND);
      gl.bindVertexArray(null);
    };
  }
  globalThis.BonusArt={create};
})();
