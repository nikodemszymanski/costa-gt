/* One periodic height field feeds both the rain shader and tyre emitters. */
(() => {
  "use strict";
  const {smooth,mix,noise,random}=Geo;
  const width=4096, height=96, level=wet=>1.055-.368*wet;
  function basins(){
    const pixels=new Uint8Array(width*height);
    for(let i=0;i<width;i++){
      const s=(i+.5)*Rally.L/width;
      const seam=smooth(Rally.L-6,Rally.L,s);
      const wander=.28*noise(.165*s,11)-.14;
      for(let j=0;j<height;j++){
        const d=16*((j+.5)/height-.5);
        const rut=1-smooth(.09,.52,Math.abs(Math.abs(Math.abs(d)-2.01)-.86+wander));
        const bowl=x=>.68*noise(x*.33,17+d*.74)+.235*noise(x*.93,d*1.73)+.085*noise(x*1.82,d*4.4);
        const depth=mix(bowl(s),seam?bowl(s-Rally.L):0,seam)+.119*rut;
        pixels[j*width+i]=Math.min(255,Math.round(255*depth));
      }
    }
    function sample(s,d){
      const x=Rally.wrap(s)*width/Rally.L-.5,y=(.5+d/16)*height-.5;
      const a=Math.floor(x),b=Math.floor(y),u=x-a,v=y-b;
      const row=j=>mix(pixels[j*width+((a+width)%width)],pixels[j*width+((a+1)%width)],u);
      return mix(row(b),row(b+1),v)/255;
    }
    return {pixels,sample};
  }
  // Depth-tested ellipsoids. Align their long axis with projected velocity
  // relative to the chase camera. Old droplets stay in world space in a turn.
  function create(gl,program,make,bind){
    const map=basins(),tex=make("Texture");
    bind(9,gl.TEXTURE_2D,tex);
    gl.texImage2D(gl.TEXTURE_2D,0,gl.R8,width,height,0,gl.RED,gl.UNSIGNED_BYTE,map.pixels);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
    const bindSoil=u=>{
      bind(9,gl.TEXTURE_2D,tex);
      gl.uniform1i(u.basins,9);
    };
    const {p,u}=program(CoastShadersHD.head+`
layout(location=0) in vec4 origin;
layout(location=1) in vec4 velocity;
layout(location=2) in vec2 shade;
uniform mat4 vp;
uniform float time;
uniform vec3 eye,cameraSpeed;
out vec2 uv;
flat out vec2 wetShade;
flat out vec3 light;
void main(){
  float t=time-origin.w;
  vec3 center=origin.xyz+velocity.xyz*t-vec3(0.,4.905*t*t,0.);
  vec3 sight=normalize(eye-center);
  vec3 motion=velocity.xyz-vec3(0.,9.81*t,0.)-cameraSpeed;
  vec3 tangent=cross(motion,sight);
  float stretch=length(tangent);
  vec3 side=tangent/max(.001,stretch),along=cross(sight,side);
  const vec2 quad[6]=vec2[](vec2(-1,-1),vec2(1,-1),vec2(-1,1),vec2(-1,1),vec2(1,-1),vec2(1,1));
  uv=quad[gl_VertexID];
  float scale=velocity.w*(1.-smoothstep(.41,.70,t));
  vec3 offset=side*uv.x+along*uv.y*(1.12+min(2.1,stretch*.115));
  gl_Position=vp*vec4(center+offset*scale,1.);
  light=vec3(-.50,.79,-.35)*mat3(side,along,sight);
  wetShade=shade;
}`,CoastShadersHD.head+`
in vec2 uv;
flat in vec2 wetShade;
flat in vec3 light;
out vec4 outColor;
void main(){
  vec2 q=vec2(uv.x*(1.-uv.y*.24),uv.y);
  float r=dot(q,q);
  if(r>1.)discard;
  vec3 n=vec3(q,sqrt(1.-r));
  float diffuse=.52+.62*max(0.,dot(n,light));
  float glint=pow(max(0.,dot(n,normalize(light+vec3(0.,0.,1.)))),16.);
  vec3 clay=mix(vec3(.092,.042,.016),vec3(.178,.115,.068),wetShade.y);
  outColor=vec4(clay*(.24+wetShade.x*1.35)*diffuse+glint*vec3(.24,.205,.168)*(.34+wetShade.y),0.);
}`);
    const limit=4608,stride=10,data=new Float32Array(limit*stride);
    const vao=make("VertexArray"),buffer=make("Buffer");
    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER,buffer);
    gl.bufferData(gl.ARRAY_BUFFER,data.byteLength,gl.DYNAMIC_DRAW);
    for(let i=0;i<3;i++){
      gl.enableVertexAttribArray(i);
      gl.vertexAttribPointer(i,i===2?2:4,gl.FLOAT,false,stride*4,i*16);
      gl.vertexAttribDivisor(i,1);
    }
    gl.bindVertexArray(null);
    const wheels=CoastTrack.AXLES.flatMap(x=>[-1,1].map(side=>({x,side,z:side*CoastTrack.TRACK})));
    let cursor=0,count=0,written=0,rand=random(74621);
    function emit(st,now,dt,wet,amount){
      const motion=smooth(2,26,st.speed),mud=smooth(.33,.83,wet);
      if(st.air>.012||!motion||!mud)return;
      const frame=Geo.pose(st.p,st.yaw,st.pitch,st.bank);
      const slip=st.slip||0;
      for(const {x,z,side} of wheels){
        const dist=st.dist+x*Math.cos(st.heading)-z*Math.sin(st.heading);
        const d=st.lane+z*Math.cos(st.heading)+x*Math.sin(st.heading);
        const pool=smooth(-.046,.043,map.sample(dist,d)-level(wet))*smooth(.38,.56,wet);
        const rate=(x<0?556:185)*motion*Math.sqrt(mud)*(1+1.07*pool+.63*slip)*amount;
        const n=Math.floor(rate*dt+rand());
        written+=n;
        const pos=Geo.point(frame,[x-.16,.045,z]);
        for(let i=0;i<n;i++){
          const lag=(i+rand())/n*dt;
          const index=cursor*stride;
          const spray=rand(),out=side*((x<0?.39:1.04)+rand()*(2.28+pool*2.35+slip));
          const up=(.73+spray*(2.66+pool*1.38))*Math.sqrt(motion);
          const forward=st.speed*(.47+.36*rand());
          const spread=(rand()-.5)*.242;
          for(let j=0;j<3;j++){
            const along=frame[j*4],across=frame[j*4+2];
            data[index+j]=pos[j]-along*st.speed*lag+across*spread;
            data[index+j+4]=along*forward+across*out+frame[j*4+1]*up;
          }
          data[index+3]=now-lag;
          data[index+7]=(.006+.025*rand()**3)*(.47+.53*mud)*(1.-.16*pool)*(.75+.25*motion);
          data[index+8]=rand();data[index+9]=pool;
          cursor=(cursor+1)%limit;count=Math.min(limit,count+1);
        }
      }
    }
    function draw(vp,eye,st,others,now,wet,history){
      const dt=history?now-history.time:0;
      if(!history||dt<0||dt>.22){
        cursor=count=0;
        rand=random(74621);
      }
      if(wet<=.33){count=cursor=0;return;}
      const start=cursor;
      written=0;
      const elapsed=history?Math.max(0,Math.min(dt,.1)):.39;
      emit(st,now,elapsed,wet,1);
      for(const {state,distance} of others)if(distance<57)emit(state,now,elapsed,wet,1-smooth(17,57,distance)*.85);
      if(!count)return;
      // Retire old entries at a stop and skip the upload entirely at rest.
      if(now-data[((cursor+limit-1)%limit)*stride+3]>.72){count=cursor=0;return;}
      gl.useProgram(p);
      gl.uniform1f(u.time,now);
      gl.uniform3fv(u.eye,eye);
      gl.uniform3f(u.cameraSpeed,st.speed*Math.cos(st.yaw),st.speed*Math.sin(st.pitch),st.speed*Math.sin(st.yaw));
      gl.uniformMatrix4fv(u.vp,false,vp);
      gl.bindVertexArray(vao);
      gl.bindBuffer(gl.ARRAY_BUFFER,buffer);
      if(written>=limit)gl.bufferSubData(gl.ARRAY_BUFFER,0,data);
      else if(written){
        if(cursor<start)gl.bufferSubData(gl.ARRAY_BUFFER,start*stride*4,data,start*stride,(limit-start)*stride);
        const from=cursor<start?0:start;
        if(cursor>from)gl.bufferSubData(gl.ARRAY_BUFFER,from*stride*4,data,from*stride,(cursor-from)*stride);
      }
      gl.drawArraysInstanced(gl.TRIANGLES,0,6,count);
      gl.bindVertexArray(null);
    }
    return {draw,bindSoil};
  }
  globalThis.Mud={create,basins,level};
})();
