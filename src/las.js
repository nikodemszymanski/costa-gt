/* Nikodem 3D. Packed glTF geometry close to the road, directional views of
   that same geometry further away. The distant planes stay in world space. All textures live in the offline build. */
(() => {
  "use strict";
  let decoded;
  function prepare(){
    return decoded ||= Promise.all(FirData.textures.map(async b64=>{
      const img=new Image();img.src="data:image/jpeg;base64,"+b64;await img.decode();return img;
    })).then(images=>FirData.images=images);
  }
  const bytes=s=>Uint8Array.from(atob(s),ch=>ch.charCodeAt(0));
  function create(gl,make,drop,program,bind,visible,sun,trees){
    if(!trees?.length)return null;
    const {head,atmosphere}=CoastShadersHD;
    const inputs=`
      layout(location=3) in vec4 instance;
      layout(location=4) in vec4 look;
      uniform mat4 vp;
      uniform vec3 eye,sun;
      uniform int shadow;
      out vec2 tex;
      out vec3 wp;
      flat out vec3 grade;
      void finish(vec3 p){
        wp=p;
        gl_Position=vp*vec4(wp,1.);
        grade=vec3(look.z,look.w,instance.y);
      }
    `;
    const finish=`
      in vec2 tex;
      in vec3 wp;
      flat in vec3 grade;
      uniform vec3 eye,sun;
      uniform int shadow;
      uniform vec4 plane;
      uniform bool msaa;
      uniform float rain;
      out vec4 color;
    `+atmosphere+`
      void shade(vec3 c,bool mesh,float cover){
        if(dot(plane,vec4(wp,1.))<-.04) discard;
        if(shadow==1){color=vec4(0.);return;}
        if(grade.y>0. && grade.y<1.){
          // Consistent complementary coverage across a wide transition band.
          float d=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.005837))));
          if((d<grade.y)!=mesh)discard;
        }
        float canopy=smoothstep(.18,6.2,wp.y-grade.z);
        c*=mix(vec3(.54,.72,.87),vec3(1.31,1.13,.74),grade.x);
        float shaft=max(0.,dot(normalize(wp-eye),sun));
        float tips=smoothstep(.037,.24,c.g)*canopy;
        c*=mix(.51,.996,canopy)*mix(vec3(1.),vec3(.64,.73,.85),rain);
        c+=sunlight*pow(shaft,5.)*tips*vec3(.046,.064,.012)*(1.-rain);
        c+=vec3(.005,.009,.013)*(1.-canopy);
        #if COURSE==3
          float drift=sin(.61*wp.x+.39*wp.z+2.7*wp.y)*.035;
          float frost=smoothstep(11.,36.,wp.y+grade.x*6.+rain*16.)*smoothstep(.045,.191,c.g+drift);
          c=mix(c,vec3(.57,.69,.84)*(.65+.28*canopy+.47*c.g),frost*.81);
        #endif
        color=vec4(fog(c,length(wp-eye),normalize(eye-wp)),msaa?cover:0.);
      }
    `;
    const full=program(head+inputs+`
      layout(location=0) in vec3 pos;
      layout(location=1) in vec4 dir;
      layout(location=2) in vec2 uv;
      uniform bool bake;
      uniform float angle;
      out vec3 lighting;
      flat out float green;
      void main(){
        vec3 a=pos*1.08;
        float r=bake?angle:look.x;
        mat2 rot=mat2(cos(r),sin(r),-sin(r),cos(r));
        vec3 n=dir.xyz;n.xz=rot*n.xz;
        a.xz=rot*a.xz;
        vec2 outwards=normalize(a.xz+vec2(.0001));
        float side=dot(outwards,sun.xz);
        float sky=clamp(.24+.67*a.y+length(a.xz)*1.8,.22,1.);
        float light=max(dot(n,sun),0.);
        green=dir.w;
        lighting=green>.5? vec3(.19,.31,.39)*sky+vec3(1.6,1.44,.98)*
          (.22+.25*light+.51*max(0.,side))*sky*sky :
          vec3(.27,.27,.32)+vec3(1.26,1.15,.84)*light;
        tex=uv*16.;
        if(bake){
          gl_Position=vec4(a.x/.47,(a.y-.5)/.54,-a.z,1.);
          wp=a;grade=vec3(0.);
        }else finish(instance.xyz+instance.w*a);
      }
    `,head+finish+`
      in vec3 lighting;
      flat in float green;
      uniform bool bake;
      uniform sampler2D needles,mask,bark;
      void main(){
        vec3 c;float cover=1.;
        if(green>.5){
          float alpha=texture(mask,tex,-.25).r;
          cover=smoothstep(.075,.357,alpha);
          if(alpha<(msaa?.075:.176))discard;
          c=texture(needles,tex,-.25).rgb/max(.33,alpha);
          c=pow(clamp(c,.0,.72),vec3(1.83))*vec3(.665,.794,.682);
        }else c=pow(texture(bark,tex).rgb,vec3(2.05));
        c*=lighting;
        if(bake)color=vec4(sqrt(c),1.);
        else shade(c,true,cover);
      }
    `);
    const far=program(head+inputs+`
      void main(){
        // Two orthogonal projections fixed to the tree. No 45-degree angle
        // switch and no billboards following the player's camera.
        int i=gl_VertexID%6;
        vec2 a=vec2(float(i==1||i==4||i==5),float(i==2||i==3||i==5));
        float k=step(.5,look.z)+float(gl_VertexID/6)*2.;
        float yaw=look.x-k*.785398163;
        vec2 right=vec2(cos(yaw),sin(yaw));
        tex=(vec2(look.y,k)+clamp(a,.004,.996))*.25;
        vec2 p=(a-.5)*vec2(.94,1.08);
        finish(instance.xyz+vec3(p.x*right.x,p.y+.5,p.x*right.y)*instance.w);
      }
    `,head+finish+`
      uniform sampler2D atlas;
      void main(){
        vec4 s=texture(atlas,tex,-.32);
        if(s.a<(shadow==1?.40:msaa?.17:.335))discard;
        vec3 c=s.rgb/max(s.a,.49);
        shade(c*c,false,smoothstep(.17,.57,s.a));
      }
    `);
    const images=FirData.images.map((img,i)=>{
      const t=make("Texture");bind(8+i,gl.TEXTURE_2D,t);
      gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,img);
      gl.generateMipmap(gl.TEXTURE_2D);
      return t;
    });
    function batch(model){
      const vao=make("VertexArray");gl.bindVertexArray(vao);
      function attr(idx,n,type,stride,offset,inst=false){
        gl.enableVertexAttribArray(idx);
        gl.vertexAttribPointer(idx,n,type,!inst,stride,offset);
        if(inst)gl.vertexAttribDivisor(idx,1);
      }
      let count=0;
      if(model){
        gl.bindBuffer(gl.ARRAY_BUFFER,make("Buffer"));
        gl.bufferData(gl.ARRAY_BUFFER,bytes(model.v),gl.STATIC_DRAW);
        attr(0,3,gl.SHORT,16,0);attr(1,4,gl.BYTE,16,8);attr(2,2,gl.SHORT,16,12);
        gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,make("Buffer"));
        const ib=bytes(model.i);count=ib.byteLength/2;
        gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,ib,gl.STATIC_DRAW);
      }
      const buf=make("Buffer"),data=new Float32Array((model?Math.min(512,trees.length):trees.length)*8);
      gl.bindBuffer(gl.ARRAY_BUFFER,buf);
      gl.bufferData(gl.ARRAY_BUFFER,data.byteLength,gl.DYNAMIC_DRAW);
      attr(3,4,gl.FLOAT,32,0,true);attr(4,4,gl.FLOAT,32,16,true);
      gl.bindVertexArray(null);
      return {vao,buf,data,count,n:0};
    }
    const meshes=FirData.models.map(batch),cards=batch(null);
    const atlas=make("Texture"),fb=make("Framebuffer"),depth=make("Renderbuffer");
    const size=matchMedia("(any-pointer:coarse)").matches?256:512;
    bind(7,gl.TEXTURE_2D,atlas);
    gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA8,4*size,4*size,0,gl.RGBA,gl.UNSIGNED_BYTE,null);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAX_LEVEL,5);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
    gl.bindFramebuffer(gl.FRAMEBUFFER,fb);
    gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,atlas,0);
    gl.bindRenderbuffer(gl.RENDERBUFFER,depth);
    gl.renderbufferStorage(gl.RENDERBUFFER,gl.DEPTH_COMPONENT24,4*size,4*size);
    gl.framebufferRenderbuffer(gl.FRAMEBUFFER,gl.DEPTH_ATTACHMENT,gl.RENDERBUFFER,depth);
    if(gl.checkFramebufferStatus(gl.FRAMEBUFFER)!==gl.FRAMEBUFFER_COMPLETE)throw Error("Brak bufora drzew");
    gl.enable(gl.DEPTH_TEST);gl.disable(gl.BLEND);gl.depthMask(true);
    gl.clearColor(0,0,0,0);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
    function useMesh(bake){
      gl.useProgram(full.p);
      gl.uniform1i(full.u.bake,+bake);
      gl.uniform3fv(full.u.sun,sun);
      ["needles","mask","bark"].forEach((name,i)=>{
        bind(8+i,gl.TEXTURE_2D,images[i]);gl.uniform1i(full.u[name],8+i);
      });
    }
    useMesh(true);
    meshes.forEach((b,i)=>{
      gl.bindVertexArray(b.vao);
      for(let j=0;j<4;j++){
        gl.viewport(i*size,j*size,size,size);
        gl.uniform1f(full.u.angle,j*Math.PI/4);
        gl.drawElements(gl.TRIANGLES,b.count,gl.UNSIGNED_SHORT,0);
      }
    });
    gl.bindVertexArray(null);gl.bindFramebuffer(gl.FRAMEBUFFER,null);
    drop("Framebuffer",fb);drop("Renderbuffer",depth);
    bind(7,gl.TEXTURE_2D,atlas);gl.generateMipmap(gl.TEXTURE_2D);
    const none=[0,0,0,0],origin=[0,0,0];
    const stats={total:trees.length,near:0,far:0};
    function draw(vp,fr,eye,pass,plane=none,samples=0,rain=0){
      const shadow=!eye,detail=pass===0,aa=detail&&samples>1;
      const range=size===256?.63:1;
      function append(b,t,a){
        const j=b.n++*8;b.data.set(t.info,j);b.data[j+7]=a;
      }
      for(const t of trees){
        if(!visible(t.bounds,fr))continue;
        const p=t.info;
        let blend=0;
        if(!shadow){
          const d2=(p[0]-eye[0])**2+(p[2]-eye[2])**2;
          // No hard range cutoff in the live scene, cast shadows or reflections.
          // Only the low-resolution cubemap probes cull distant fine detail.
          if(pass===4&&d2>325*325)continue;
          const end=range*(44+Math.min(p[3],17)*2.46);
          if(detail&&d2<end*end){
            const b=meshes[p[5]];
            if(b.n*8<b.data.length){
              blend=Geo.smooth(end,end*.54,Math.sqrt(d2));
              append(b,t,blend);
            }
          }
        }
        if(blend<1)append(cards,t,blend);
      }
      function uniforms(u){
        gl.uniform3fv(u.eye,eye||origin);gl.uniform3fv(u.sun,sun);
        gl.uniformMatrix4fv(u.vp,false,vp);gl.uniform4fv(u.plane,plane);
        gl.uniform1i(u.shadow,+shadow);
        gl.uniform1i(u.msaa,+aa);
        gl.uniform1f(u.rain,rain);
      }
      function render(b){
        if(!b.n)return;
        gl.bindVertexArray(b.vao);gl.bindBuffer(gl.ARRAY_BUFFER,b.buf);
        gl.bufferSubData(gl.ARRAY_BUFFER,0,b.data,0,b.n*8);
        if(b.count)gl.drawElementsInstanced(gl.TRIANGLES,b.count,gl.UNSIGNED_SHORT,0,b.n);
        else gl.drawArraysInstanced(gl.TRIANGLES,0,12,b.n);
        b.n=0;
      }
      if(aa){
        gl.enable(gl.SAMPLE_ALPHA_TO_COVERAGE);
        gl.colorMask(true,true,true,false);
      }
      if(detail){
        stats.near=meshes.reduce((sum,b)=>sum+b.n,0);stats.far=cards.n;
        useMesh(false);uniforms(full.u);meshes.forEach(render);
      }
      if(cards.n){
        gl.useProgram(far.p);uniforms(far.u);
        bind(7,gl.TEXTURE_2D,atlas);gl.uniform1i(far.u.atlas,7);render(cards);
      }
      if(aa){
        gl.disable(gl.SAMPLE_ALPHA_TO_COVERAGE);
        gl.colorMask(true,true,true,true);
      }
      gl.bindVertexArray(null);
    }
    return {draw,stats};
  }
  globalThis.RallyForest={create,prepare};
})();
