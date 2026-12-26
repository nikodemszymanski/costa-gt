/* Terrain and rock formation tools. Metres, Y up. All noise is seeded and
   evaluated in world space, including shared boundaries of adjacent patches. */
(() => {
  "use strict";
  const {TAU,noise,random,hash,smooth,mix,clamp,color:C,blend}=Geo;
  const ridge=(x,y)=>1-Math.abs(2*noise(x,y)-1);

  // A seamless, mipmapped mineral map shared by the rock, dirt and snow shaders.
  // R: broken relief. G: warped fracture edges. B: grain. A: sediment.
  let pixels;
  function mineral(){
    if(pixels)return pixels;
    const size=512, data=new Uint8Array(size*size*4);
    function n(x,y,m,mx=m){
      const a=Math.floor(x),b=Math.floor(y),i=a&mx,j=b&m,k=(a+1)&mx,l=(b+1)&m;
      const u=smooth(0,1,x-a),v=smooth(0,1,y-b);
      return mix(mix(hash(i,j),hash(k,j),u),mix(hash(i,l),hash(k,l),u),v);
    }
    for(let j=0;j<size;j++)for(let i=0;i<size;i++){
      const u=i/size,v=j/size;
      const x=u+.065*n(4*u,4*v,3)+.011*n(32*u,32*v,31);
      const y=v+.056*n(4*v+1,4*u,3)+.009*n(32*v+7,32*u,31);
      let grain=0,crag=0;
      for(let f=8,a=.45;f<=256;f*=2,a*=.57){
        const e=n(x*f,y*f,f-1);
        grain+=a*e;crag+=a*Math.abs(2*e-1);
      }
      const ox=Math.floor(8*x),oy=Math.floor(8*y);
      let d0=4,d1=4;
      for(let k=ox-1;k<=ox+1;k++)for(let l=oy-1;l<=oy+1;l++){
        const dx=k+.13+.74*hash(k&7,l&7)-8*x,dy=l+.13+.74*hash((k&7)+8,l&7)-8*y;
        const d=dx*dx+dy*dy;
        if(d<d0){d1=d0;d0=d;}else if(d<d1)d1=d;
      }
      const width=Math.sqrt(d1)-Math.sqrt(d0);
      const p=(j*size+i)*4,fine=hash(i,j);
      data[p]=255*clamp(.08+grain*.58+crag*.41-.04*Math.exp(-27*width));
      data[p+1]=255*(1-(1-smooth(0,.081,width))*smooth(.32,.74,grain+.11*(fine-.5)));
      data[p+2]=255*(.55*fine+.45*n(u*128,v*128,127));
      data[p+3]=255*(.48*n(x*8,y*64,63,7)+.31*n(x*32,y*256,255,31)+.21*fine);
    }
    pixels={data,size};return pixels;
  }
  // Build an exact road clearance field on a two-metre grid. Terrain remains
  // below both shoulders, including the other leg of every hairpin.
  function terrain(T,line,bucket){
    const w=480,h=300,stride=w+1,len=stride*(h+1),step=2;
    const dist=new Float32Array(len).fill(80**2),height=new Float32Array(len);
    const index=(i,j)=>j*stride+i;
    for(let k=0;k<line.length;k+=2){
      const [x,,z]=line[k],a=x/step+w/2,b=z/step+h/2;
      for(let j=Math.max(0,Math.ceil(b-40));j<=Math.min(h,b+40);j++){
        const dz=(j-b)**2;
        for(let i=Math.max(0,Math.ceil(a-40));i<=Math.min(w,a+40);i++){
          const p=index(i,j);dist[p]=Math.min(dist[p],4*(dz+(i-a)**2));
        }
      }
    }
    const desert=T.id===2,alpine=T.id===3;
    // On Lume, a scanline through the closed centreline separates the lake
    // from the upland even when two hairpins compete for the nearest sample.
    const inside=T.id===4?new Uint8Array(len):null;
    if(inside)for(let j=0;j<=h;j++){
      const z=(j-h/2)*step,hits=[];
      for(let k=0;k<line.length;k++){
        const a=line[k],b=line[(k+1)%line.length];
        if((a[2]>z)!==(b[2]>z))hits.push(mix(a[0],b[0],(z-a[2])/(b[2]-a[2])));
      }
      hits.sort((a,b)=>a-b);
      for(let k=1;k<hits.length;k+=2)
        inside.fill(1,index(Math.ceil(hits[k-1]/step+w/2),j),index(Math.ceil(hits[k]/step+w/2),j));
    }
    const lo=C(desert?"82533a":alpine?"42463b":"23281b"),hi=C(desert?"d4a374":alpine?"a19b76":"72723b");
    for(let j=0;j<=h;j++)for(let i=0;i<=w;i++){
      const x=(i-w/2)*step,z=(j-h/2)*step,p=index(i,j);
      const d=dist[p]=Math.sqrt(dist[p]);
      if(inside){
        height[p]=Lume.elevation(x,z,d,inside[p],T.terrain(x,z));
        continue;
      }
      const swell=noise(x*.012+9,z*.014), folds=ridge(x*.048,z*.051);
      const broken=.67*folds+.33*ridge(x*.136,z*.121);
      const hill=(desert?18:alpine?31:8)*smooth(.28,.87,swell)*smooth(9,desert?54:45,d)*(.41+broken);
      const shoulder=smooth(8,22,d)*(desert?2.6:alpine?5.2:1.35)*broken;
      height[p]=T.terrain(x,z)-.195-noise(x*.157,z*.151)*.079+hill+shoulder;
    }
    const at=(i,j)=>height[index(clamp(i,0,w),clamp(j,0,h))];
    const rootShade=new Float32Array(len);
    // Barycentric placement follows the two triangles of each tile.
    function floor(x,z){
      const a=clamp(x/step+w/2,0,w-.0001),b=clamp(z/step+h/2,0,h-.0001);
      const i=a|0,j=b|0,u=a-i,v=b-j;
      return u+v<=1?at(i,j)*(1-u-v)+u*at(i+1,j)+v*at(i,j+1):
        at(i+1,j+1)*(u+v-1)+(1-u)*at(i,j+1)+(1-v)*at(i+1,j);
    }
    function contact(x,z,r){
      const a=x/step+w/2,b=z/step+h/2,reach=Math.ceil(r/step);
      for(let i=Math.max(0,Math.floor(a)-reach);i<=Math.min(w,a+reach);i++)
        for(let j=Math.max(0,Math.floor(b)-reach);j<=Math.min(h,b+reach);j++){
          const p=index(i,j);
          rootShade[p]=Math.max(rootShade[p],Math.max(0,1-4*((i-a)**2+(j-b)**2)/(r*r)));
        }
    }
    function finish(trees,rocks){
      for(const {info:[x,,z,h]} of trees)contact(x,z,1.7+h*.23);
      for(const {x,z,r} of rocks)contact(x,z,1+r*1.35);
      for(let i=0;i<w;i+=30)for(let j=0;j<h;j+=30){
        if(inside){
          let above=false;
          for(let a=j;a<=j+30&&!above;a++)for(let b=i;b<=i+30;b++)
            if(at(b,a)>-.015){above=true;break;}
          if(!above)continue;
        }
        const b=bucket("soil",[(i+15-w/2)*step,0,(j+15-h/2)*step],60);
        b.surface(30,30,(u,v)=>{
          const a=i+Math.round(u*30),c=j+Math.round(v*30),x=(a-w/2)*step,z=(c-h/2)*step,p=index(a,c);
          const f=noise(x*.042,z*.052)*.68+noise(x*.273,z*.245)*.32;
          const n=Geo.unit([at(a-1,c)-at(a+1,c),2*step,at(a,c-1)-at(a,c+1)]);
          return {p:[x,height[p],z],n,c:blend(lo,hi,f),uv:[dist[p],rootShade[p]]};
        });
      }
    }
    return {floor,finish};
  }
  function ranges(T,bucket){
    const alpine=T.id===3,desert=T.id===2;
    for(let layer=0;layer<2;layer++){
      const radius=layer?644:415,steps=alpine?96:80;
      const peak=alpine?(layer?286:154):desert?(layer?137:66):(layer?69:35);
      const lo=C(alpine?"3a4654":desert?"6e3930":"293f42");
      const hi=C(alpine?"88877f":desert?"be7651":"4c6061");
      // Interlocking ridges, cirques and scree aprons, with no vertical end wall.
      for(let k=0;k<24;k++){
        const a0=(k+.5)*TAU/24;
        const b=bucket("summit",[radius*Math.cos(a0),50,radius*Math.sin(a0)],116);
        b.surface(steps,alpine?40:28,(u,v)=>{
          const a=TAU*(k+u)/24,x=Math.cos(a),z=Math.sin(a);
          const warp=noise(7*x+layer*27,7*z), crev=noise(26*x+layer*6,z*26);
          const r=radius+v*226+30*warp+13*crev;
          const scale=alpine?10.3:15;
          const e=x*scale+layer*21+v*1.64+warp*.94,f=z*scale+v*1.25;
          const macro=ridge(e*.32,f*.32);
          let g=0,amp=.49;
          for(let j=1;j<=32;j*=2,amp*=alpine?.486:.555){
            const f1=ridge(e*j+5.33,f*j-3.97);
            g+=amp*f1*(alpine?.39+.61*f1:f1);
          }
          const lift=smooth(0,.79,v)*(1-smooth(.76,1.18,v));
          const ridgeHeight=desert?.26+.51*macro+.34*smooth(.095,.72,g):
            alpine?.21+.39*macro+.59*g+.138*warp:.295+.55*macro+.55*g;
          const y=(alpine?19:-3)-35*(1-v)+peak*lift*ridgeHeight;
          const r1=r+v*15*(g-.3);
          return {p:[r1*x,y,r1*z],c:blend(lo,hi,clamp(g*1.28))};
        });
      }
    }
  }
  // Fractured bedding. The perimeter follows intersecting planes, with two
  // eroded ledges per outcrop. Collapse both height and radius at the cap.
  function block(b,x,y,z,w,h,seed,color,segments=14){
    const phi=seed*2.171,cs=Math.cos(phi),sn=Math.sin(phi);
    const tilt=.42*noise(seed,2.4)-.21,step=.28+.38*noise(seed,12);
    const cap=.78+.125*noise(seed,22),aspect=.59+.32*noise(seed,7);
    b.surface(segments>15?14:7,segments,(v,u)=>{
      const a=u*TAU,dx=Math.cos(a),dz=Math.sin(a);
      const slab=1/Math.max(Math.abs(dx),Math.abs(dz),.78*Math.abs(dx+dz),.88*Math.abs(dx-dz));
      const crack=noise(seed+dx*3.23,dz*3.21+v*.45),rough=noise(seed+dx*5.7,v*4.6+dz*5.2);
      const top=smooth(cap,1,v),flank=v+.079*(crack-.5);
      const step1=smooth(step-.027,step+.029,flank),step2=smooth(cap-.081,cap-.033,flank);
      const r=(1-top)*slab*(.822+.167*crack+.113*(rough-.54)-.081*v-.135*step1-.084*step2);
      const px=(dx*r+tilt*v)*w,pz=dz*r*w*aspect;
      const edge=tilt*dx*.67+.23*(crack-.5)+.086*(rough-.5);
      const dy=Math.min(1,v/cap)*1.21-.25+.04*top+edge*(1-top);
      const ledge=step1*(1-smooth(step+.021,step+.14,flank));
      return {p:[x+px*cs-pz*sn,y+h*dy-w*1.46*(1-smooth(0,.29,v)),z+px*sn+pz*cs],
        c:color.map(c=>c*(.63+.29*rough+.20*v+.11*crack-.24*ledge))};
    },{wrapV:true});
  }
  globalThis.Stoneworks={mineral,terrain,ranges,block};
})();
