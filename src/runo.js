/* Nikodem 3D · roadside vegetation. Build one mesh per species, then
   place entire clumps with instanced draws. No vegetation textures or sprites. */
(() => {
  "use strict";
  const {TAU,random,mix,mul,add,sub,unit,cross,blend,color:C,noise}=Geo;
  const dir=(a,r,h)=>[Math.cos(a)*r,h,Math.sin(a)*r];
  const up=[0,1,0];
  function species(kind){
    const b=new Geo.Builder("debris"),rng=random(492+kind.charCodeAt(1)),range=(a,z)=>mix(a,z,rng());
    function leaf(a,q,w,tint,bend=.015,angle=0){
      const side=unit(cross(sub(q,a),up)),crossbar=mul(add(side,[0,angle,0]),w);
      const mid=add(blend(a,q,.45),[0,bend,0]),n=unit(add(sub(q,a),[0,w*2+.065,0]));
      const k=b.vertex(a,n,mul(tint,.53),[.5,0]);
      b.vertex(add(mid,crossbar),n,tint,[0,.45]);
      b.vertex(sub(mid,crossbar),n,mul(tint,.83),[1,.45]);
      b.vertex(q,n,mul(tint,1.12),[.5,1]);
      b.triangle(k,k+1,k+2);b.triangle(k+2,k+1,k+3);
    }
    function stalk(a,z,w,tint) {
      const side=mul(unit(cross(sub(z,a),[1,0,1])),w);
      CoachMesh.face(b,[sub(a,side),add(a,side),add(z,mul(side,.45)),sub(z,mul(side,.45))],tint,up);
    }
    function petal(p,r,color,angle,count=5) {
      for(let i=0;i<count;i++){
        const a=angle+TAU*i/count;
        const edge=add(p,dir(a,r*.81,r*.44));
        const v=dir(a+TAU*.25,r*.47,0);
        CoachMesh.face(b,[p,sub(edge,v),add(p,dir(a,r*1.21,r*.69)),add(edge,v)],color,unit(dir(a,.64,1)));
      }
      CoachMesh.face(b,[-1,0,1].map(i=>add(p,dir(angle+i*TAU/3,r*.43,r*.39))),C("ffa934"),up);
    }
    if(kind==="grass"){
      for(let i=0;i<38;i++){
        const a=rng()*TAU,p=dir(a,range(.03,.46),-.15);
        const q=add(p,dir(a,range(.16,.77),range(.62,1.28)));
        leaf(p,q,range(.011,.029),blend(C("374e26"),C("8e8846"),rng()**2),.26,range(-.64,.64));
        if(i%8===5)leaf(add(q,[0,-.13,0]),add(q,dir(a,.075,.29)),.017,C("e4c36b"));
      }
    }else if(kind==="yucca"){
      for(let i=0;i<42;i++){
        const a=i*2.39996+rng()*.16,t=i/42,r=.82-.69*t;
        const base=dir(a,r*.1,-.078);
        const tip=dir(a,r*range(.75,1.3),.15+.88*t+range(-.16,.19));
        const tint=blend(C("827442"),C("729077"),Math.min(1,t*3));
        leaf(base,tip,range(.049,.086),mul(tint,range(.65,1.34)),.164-.128*t,range(-.42,.42));
      }
    }else if(kind==="frost"||kind==="straw"){
      const white=kind==="frost";
      for(let i=0;i<14;i++){
        const a=i*2.39996,r=range(.19,.62),t=dir(a,r,range(.59,1.16)-r*.46);
        const foot=dir(a,r*.23,-.16),bark=white?C("745341"):C("967044");
        stalk(foot,t,.014,bark);
        for(let j=0;j<5;j++){
          const p=blend(foot,t,.31+j*.14),ang=a+2.56*j;
          const q=add(p,dir(ang,range(.093,.24),range(.06,.17)));
          leaf(p,q,white?.061:.037,blend(white?C("394c42"):C("87763e"),white?C("ecf5f8"):C("e6bd77"),j*.16+rng()*.26),.03);
        }
      }
    }else if(kind==="fern"){
      for(let i=0;i<8;i++){
        const a=TAU*(i+rng()*.65)/8,r=range(.49,.82),h=range(.38,1.27),tip=range(.21,.51);
        const p=t=>dir(a,r*t,h*t+Math.sin(t*3.8)*tip-.056);
        const leafColor=blend(C("224625"),C("628136"),rng());
        for(let j=0;j<8;j++){
          const t=j/8;
          stalk(p(t),p(t+.128),.016,leafColor);
          if(j<1)continue;
          for(const sign of [-1,1]){
            const end=add(p(t+.163),dir(a+sign*1.43,.197*Math.sin(t*3),.02));
            leaf(p(t),end,.042,mul(leafColor,.54+t*.64),.061,.45*sign);
          }
        }
      }
    }else if(kind==="lupin" || kind==="daisy"){
      const spike=kind==="lupin";
      for(let j=0;j<9;j++){
        const a=TAU*rng(),p=dir(a,rng()*.58,-.036),rise=range(.57,.97);
        const top=add(p,dir(a,range(.02,.16),rise));
        stalk(p,top,.01,C("65762b"));
        for(let i=0;i<3;i++){
          const root=blend(p,top,.12+i*.143);
          leaf(root,add(root,dir(a+i*2.31,.157,.094)),.042,C("6c952b"));
        }
        if(spike){
          const tint=blend(C("75319a"),C("b368c7"),rng());
          for(let i=0;i<11;i++){
            const t=i/10,base=blend(p,top,.62+.35*t);
            leaf(base,add(base,dir(a+2.395*i,.061-.038*t,.048)),.032-.014*t,
                  blend(tint,C("ffe7fc"),t**2*.69),.021,.54);
          }
        }else petal(top,.046,rng()<.7?C("ffefd4"):C("ffba1a"),a,6);
      }
    }else{
      const rose=kind==="roses",fir=kind==="spray";
      const low=rose?C("18422b"):fir?C("142a19"):C("294321");
      const high=rose?C("648335"):fir?C("657d30"):C("607d3c");
      for(let i=0;i<(fir?6:11);i++){
        const a=i*2.39996+.13*rng(),r=range(.17,rose?.52:.67);
        const end=dir(a,r,range(.84,1.28)-r*.79);
        const start=dir(a,r*.39,-.11),green=blend(low,high,rng());
        stalk(start,end,.019,C("655636"));
        for(let j=0;j<10;j++){
          const p=blend(start,end,.18+.081*j),theta=a+j*2.826;
          const tip=add(p,dir(theta,range(.09,.201),range(fir?.19:-.066,.19)));
          const tone=mul(green,.56+.069*j);
          if(!rose&&!fir){
            // Feather each twig. Small leaves interrupt the silhouette even in side light.
            stalk(p,tip,.006,tone);
            for(let k=-1;k<=1;k++){
              const root=blend(p,tip,k===0?.9:range(.41,.76));
              leaf(root,add(root,dir(theta+k*1.08,range(.069,.127),range(-.046,.103))),
                range(.022,.042),mul(tone,range(.87,1.24)),.027,range(-.94,.98));
            }
          }else leaf(p,tip,fir?.057:.071,tone,.051,range(-.78,.64));
        }
        if(rose||kind==="bloom"){
          const hue=rose?C("fa2445"):C("d6a4db");
          for(let i=0;i<3;i++)petal(add(end,dir(a+i*2.09,.058,.04*rng())),rose?.077:.038,
            blend(hue,rose?C("ff7284"):C("c9559e"),rng()),a+i,4);
        }
      }
    }
    return b.build();
  }
  function scatter(T,floor,bridge,overlook){
    const rng=random(12563),range=(a,b)=>mix(a,b,rng());
    for(let s=0;s<T.length;s+=range(.47,.81))for(const side of [-1,1]){
      if(side<0&&Riviera.onStreet(s))continue;
      const wet=noise(.041*s,side*29),cover=noise(.171*s+26,side*89);
      const low=side<0&&overlook(s);
      const plot=(kind,d,h)=>{
        const [x,,z]=Rally.road(s+range(-.36,.36),side*d);
        if(bridge(x,z))return;
        const y=floor(x,z);
        if(y>.05)T.plants.push({kind,p:[x,y-.025,z],h});
      };
      if(cover>.11)plot("grass",range(8.29,9.01),range(.46,.83)+wet*.45);
      if(wet>.38)plot("grass",range(9.11,10.5),range(.81,1.31));
      if(cover<.38)continue;
      if(wet>.51 && rng()<.54)plot(wet>.713?"lupin":"daisy",range(8.72,9.78),range(1.12,low?1.44:1.67));
      if(wet<.53 && rng()<.54)plot("fern",range(9.03,10.9),range(.92,1.73));
      if(!low && rng()<.57)plot(wet>.67?"bloom":"bush",range(9.91,11.78),range(1.24,2.21));
    }
  }

  function roadside(T,floor,blocked){
    const pine=T.id===1,dry=T.id===2,rand=random(6234+T.id);
    T.plants=[];
    for(let s=0;s<T.length;s+=(pine?.44:1.04)+rand()*.63)for(const side of [-1,1]){
      const dense=noise(.082*s,side*33),damp=noise(.019*s+132,side*44);
      function put(kind,min,max,h){
        const [x,,z]=Rally.road(s+rand()-.5,side*mix(min,max,rand()));
        if(!blocked(x,z,h*.78))T.plants.push({kind,p:[x,floor(x,z)-.028,z],h});
      }
      if(pine){
        put("grass",8.44,9.58,.42+.67*rand());
        if(dense>.24)put(damp>.43?"fern":"spray",8.89,11.3,.73+rand()*.96);
        if(dense>.44)put("bush",10.35,15.46,1.34+1.16*rand());
        if(damp<.36&&dense>.51)put(damp<.23?"lupin":"daisy",8.83,10.4,.78+.42*rand());
      }else if(dry){
        if(dense>.31)put("straw",8.48,12.5,.43+rand()*.62);
        if(damp>.44&&dense>.43)put("yucca",9.56,14.4,.76+rand()*1.04);
      }else if(dense>.53&&damp>.31)put("frost",8.94,13.2,.69+rand()*.93);
    }
  }

  // Keep live clumps in small cells. A species needs at most one instanced
  // draw per pass, even on a bend with thousands of individual leaves.
  function create(gl,make,program,upload,visible,sun,plants){
    if(!plants?.length)return null;
    const {head,atmosphere}=CoastShadersHD;
    const vs=head+`
      layout(location=0) in vec3 pos;
      layout(location=1) in vec3 normal;
      layout(location=2) in vec3 pigment;
      layout(location=3) in vec2 uv;
      layout(location=4) in vec4 clump;
      layout(location=5) in vec4 variant;
      uniform float time;
      uniform mat4 vp;
      out vec3 wp,wn,albedo;
      out vec2 blade;
      void main(){
        mat2 yaw=mat2(variant.x,variant.y,-variant.y,variant.x);
        vec3 p=pos;
        p.xz=yaw*p.xz;
        float breeze=sin(time*1.23+clump.x*.57+clump.z*.29)+.4*sin(time*2.93+clump.z*1.33);
        p.xz+=vec2(.028,.013)*breeze*pow(max(.0,pos.y),2.)*variant.w;
        wp=clump.xyz+clump.w*p;
        wn=normal;
        wn.xz=yaw*normal.xz;
        vec3 tint=pigment*(1./255.);
        albedo=pow(abs(tint),vec3(2.16))*mix(vec3(.68,.79,.97),vec3(1.13,1.1,.79),variant.z);
        albedo*=.27+.74*smoothstep(.0,.86,pos.y);
        blade=uv;
        gl_Position=vp*vec4(wp,1.);
      }`;
    const depth=program(vs,CoastShadersHD.depthFragment);
    const lit=program(vs,head+`
      in vec3 wp,wn,albedo;
      in vec2 blade;
      uniform vec3 eye,sun;
      uniform vec4 plane;
      uniform float rain;
      uniform highp sampler2DShadow nearShadow,wideShadow;
      uniform mat4 nearVP,wideVP;
      out vec4 color;
    `+atmosphere+`
      void main(){
        if(dot(plane,vec4(wp,1.))<-.036)discard;
        vec3 n=normalize(wn),v=normalize(eye-wp);
        vec3 w=(wideVP*vec4(wp,1.)).xyz*.5+.5;
        vec3 q=(nearVP*vec4(wp,1.)).xyz*.5+.5;
        float sunlit=texture(wideShadow,w-vec3(0.,0.,.00031));
        float edge=max(abs(q.x-.5),abs(q.y-.5));
        if(edge<.5) sunlit=mix(texture(nearShadow,q-vec3(0.,0.,.000082)),sunlit,smoothstep(.39,.495,edge));
        float forward=pow(max(dot(-v,sun),.0),4.);
        float thin=.23+.59*abs(dot(n,sun))+forward*.45;
        float midrib=1.-smoothstep(.0,.105,abs(blade.x-.5));
        vec3 c=albedo*(vec3(.28,.324,.39)+sunlight*(.73*thin+.095)*sunlit*(1.-.93*rain));
        c*=.94+.16*midrib;
        c+=vec3(.061,.067,.035)*pow(max(0.,dot(n,normalize(v+sun))),21.)*sunlit;
        color=vec4(fog(c,length(eye-wp),v),0.);
      }`);
    const rng=random(204),cells=new Map(),batches=new Map();
    for(const {kind,p,h} of plants){
      if(!batches.has(kind))batches.set(kind,{kind,count:0});
      const batch=batches.get(kind),x=Math.floor(p[0]/24),z=Math.floor(p[2]/24),key=x*128+z;
      if(!cells.has(key))cells.set(key,{bounds:[x*24+12,p[1],z*24+12,0],items:[]});
      const cell=cells.get(key).bounds;
      cell[3]=Math.max(cell[3],Math.hypot(17,p[1]-cell[1])+h*2.2);
      const a=rng()*TAU,stiff=kind==="spray"||kind==="roses"||kind==="yucca";
      const bounds=[p[0],p[1]+h*.52,p[2],h*1.52];
      cells.get(key).items.push({batch,p,h,bounds,params:[Math.cos(a),Math.sin(a),rng(),stiff ? .23 : 1]});
      batch.count++;
    }
    for(const b of batches.values()){
      b.mesh=upload(species(b.kind));
      b.data=new Float32Array(b.count*8);
      b.buffer=make("Buffer");b.n=0;
      gl.bindVertexArray(b.mesh.vao);
      gl.bindBuffer(gl.ARRAY_BUFFER,b.buffer);
      gl.bufferData(gl.ARRAY_BUFFER,b.data.byteLength,gl.DYNAMIC_DRAW);
      for(let j=4;j<=5;j++){
        gl.enableVertexAttribArray(j);gl.vertexAttribPointer(j,4,gl.FLOAT,false,32,16*(j-4));
        gl.vertexAttribDivisor(j,1);
      }
    }
    gl.bindVertexArray(null);
    const stats={total:plants.length,visible:0,triangles:0},none=[0,0,0,0];
    function draw(vp,fr,eye,time,pass,nearVP,wideVP,rain,clip=none){
      const shadow=pass<0;
      const end=shadow?38:pass===0?114:76;
      const shader=shadow?depth:lit,u=shader.u;
      gl.useProgram(shader.p);
      gl.uniformMatrix4fv(u.vp,false,vp);
      gl.uniform1f(u.time,time);
      if(!shadow){
        gl.uniform3fv(u.eye,eye);gl.uniform3fv(u.sun,sun);gl.uniform1f(u.rain,rain);
        gl.uniform1i(u.nearShadow,0);gl.uniform1i(u.wideShadow,1);
        gl.uniformMatrix4fv(u.nearVP,false,nearVP);gl.uniformMatrix4fv(u.wideVP,false,wideVP);
        gl.uniform4fv(u.plane,clip);
      }
      for(const {bounds,items} of cells.values()){
        if((bounds[0]-eye[0])**2+(bounds[2]-eye[2])**2>(end+18)**2||!visible(bounds,fr))continue;
        for(const {p,h,batch,params,bounds} of items){
          const d2=(p[0]-eye[0])**2+(p[2]-eye[2])**2;
          // Short twigs fall below one pixel sooner than an entire shrub.
          // Stagger their fade, and reject individual bounds at cell edges.
          const limit=shadow?end:end*Math.min(1,.57+.29*h+.145*params[2]);
          if(d2>=limit*limit||!visible(bounds,fr))continue;
          const a=batch.n++*8;
          batch.data.set(p,a);
          batch.data[a+3]=h*Geo.smooth(limit*limit,.43*limit*limit,d2);
          batch.data.set(params,a+4);
        }
      }
      let count=0,triangles=0;
      for(const b of batches.values())if(b.n){
        gl.bindVertexArray(b.mesh.vao);
        gl.bindBuffer(gl.ARRAY_BUFFER,b.buffer);
        gl.bufferSubData(gl.ARRAY_BUFFER,0,b.data,0,b.n*8);
        gl.drawElementsInstanced(gl.TRIANGLES,b.mesh.count,b.mesh.type,0,b.n);
        count+=b.n;triangles+=b.mesh.count*b.n/3;b.n=0;
      }
      if(pass===0){stats.visible=count;stats.triangles=triangles;}
      gl.bindVertexArray(null);
    }
    return {draw,stats};
  }
  globalThis.RallyMeadow={create,scatter,roadside};
})();
