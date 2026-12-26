/* Wildlife for Nikodem 3D, metres, +X along the muzzle. The coat is built
   in the rest pose once. Skinning uses the same palette in every GPU pass. */
(() => {
  "use strict";
  const {Builder,pose,compose,point,oval,tube,clamp,mix,blend,smooth,TAU,noise,color:C,
    unit,add,sub,dot,cross,mul,random,spline}=Geo;
  const {pipe}=CoachMesh;
  const {cos,sin,abs,hypot,min,max,PI}=Math;
  const tone=(c,k)=>[c[0]*k,c[1]*k,c[2]*k];
  const angle=(a,b)=>Math.atan2(b[1]-a[1],b[0]-a[0]);
  const distance=(a,b)=>hypot(a[0]-b[0],a[1]-b[1]);
  const power=(x,p)=>Math.sign(x)*Math.pow(abs(x),p);
  const band=(x,a,b,r)=>smooth(a-r,a+r,x)*(1-smooth(b-r,b+r,x));
  const around=(a,b,rotation,yaw=0)=>compose(pose(b,yaw,rotation),pose(mul(a,-1)));
  const NONE=[0,0,0,0];
  function writePalette(matrices,i,m){
    const b=i*16;
    for(let j=0;j<4;j++)for(let k=0;k<3;k++)matrices[b+4*j+k]=m[k*4+j];
    matrices[b+15]=1;
  }

  // Smooth unions of oriented muscle volumes. Compact support keeps the
  // construction cost proportional to each muscle instead of the whole model.
  function sculpt(isBear,limbs){
    const step=isBear?.021:.016, ox=-1.31, oy=-.22, oz=-.66;
    const nx=Math.ceil(2.95/step),ny=Math.ceil(2.45/step),nz=Math.ceil(1.32/step);
    const pitch=nx*ny,N=pitch*nz,field=new Float32Array(N).fill(1);
    const weight=new Float32Array(N),joint=new Uint8Array(N);
    function muscle(x,y,z,a,b,c,tilt=0,k=.07,leg=0){
      const co=cos(tilt),sn=sin(tilt),r=min(a,b,c);
      const ex=abs(a*co)+abs(b*sn)+k+.065,ey=abs(a*sn)+abs(b*co)+k+.065,ez=c+k+.065;
      const xa=max(0,Math.floor((x-ox-ex)/step)),xb=min(nx-1,Math.ceil((x-ox+ex)/step));
      const ya=max(0,Math.floor((y-oy-ey)/step)),yb=min(ny-1,Math.ceil((y-oy+ey)/step));
      const za=max(0,Math.floor((z-oz-ez)/step)),zb=min(nz-1,Math.ceil((z-oz+ez)/step));
      for(let l=za;l<=zb;l++){
        const w=(oz+l*step-z)/c;
        for(let j=ya;j<=yb;j++){
          const v=oy+j*step-y;
          for(let i=xa,s=xa+j*nx+l*pitch;i<=xb;i++,s++){
            const u=ox+i*step-x,f=(co*u+sn*v)/a,g=(co*v-sn*u)/b;
            // Distance along the gradient avoids swelling the ends of long limbs.
            const norm=Math.sqrt(f*f+g*g+w*w);
            const d=(norm-1)*(norm<1?r:norm/Math.sqrt(f*f/(a*a)+g*g/(b*b)+w*w/(c*c)));
            if(d>field[s]+k)continue;
            const t=clamp(.5+.5*(field[s]-d)/k);
            field[s]=mix(field[s],d,t)-k*t*(1-t);
            if(leg){
              if(joint[s]!==leg){if(t<weight[s]*(1-t))continue;joint[s]=leg;weight[s]=0;}
              weight[s]+=t*(1-weight[s]);
            }else weight[s]*=1-t;
          }
        }
      }
    }
    function link(a,b,width,depth,k,id,extra=.63){
      muscle((a[0]+b[0])*.5,(a[1]+b[1])*.5,a[2],distance(a,b)*.5+width*extra,
        width,depth,angle(a,b),k,id);
    }
    // Rib cage, tucked abdomen, haunch, withers, brisket and neck.
    if(isBear){
      muscle(-.255,.957,0,.821,.425,.389,-.085);
      muscle(-.641,.978,0,.455,.424,.367,.068,.105);
      muscle(.196,.954,0,.559,.459,.386,.045,.117);
      muscle(.463,1.031,0,.388,.425,.341,.087,.111);
      muscle(.294,1.328,0,.352,.19,.252,-.14,.11);
      muscle(.652,1.164,0,.344,.27,.273,-.22,.109);
      muscle(.807,1.101,0,.258,.222,.221,.08,.08,17);
      muscle(-1.077,.977,0,.124,.084,.103,.46,.039);
    }else{
      muscle(-.081,1.075,0,.588,.314,.262,-.079);
      muscle(-.402,1.147,0,.442,.237,.207,.043,.099);
      muscle(-.559,1.099,0,.326,.303,.238,.068,.121);
      muscle(.169,1.058,0,.372,.353,.286,.119,.113);
      muscle(.379,1.088,0,.254,.319,.218,.158,.111);
      muscle(.201,1.312,0,.37,.116,.171,.158,.062);
      muscle(.584,1.382,0,.486,.207,.192,.971,.077,17);
      muscle(.657,1.494,0,.375,.177,.155,.973,.063,17);
      muscle(.514,1.176,0,.304,.168,.154,.932,.084,17);
      muscle(-.84,1.119,0,.081,.135,.096,-.211,.084);
    }
    for(const limb of limbs){
      const {a,b,c,d,front,id}=limb;
      const z=a[2];
      if(isBear){
        muscle(a[0]-.032,.926,z*.91,front?.235:.293,.404,.181,front?-.27:.22,.109,id);
        link(a,b,front?.184:.229,.161,.086,id);
        link(b,c,front?.136:.149,.115,.075,id);
        link(c,d,.117,.102,.055,id);
        muscle(d[0],d[1]+.044,z,.128,.12,.113,0,.034,id);
      }else{
        muscle(a[0]-.04,1.055,z*.96,front?.157:.197,front?.306:.322,front?.123:.127,
          front?.218:.21,.079,id);
        link(a,b,front?.106:.146,front?.082:.106,.072,id);
        link(b,c,front?.057:.079,front?.049:.061,.035,id);
        link(c,d,front?.032:.035,front?.031:.034,.027,id);
        const m=blend(b,c,.276);
        muscle(m[0],m[1],z,front?.155:.203,front?.071:.095,front?.053:.064,
          angle(b,c),.031,id);
        muscle(c[0],c[1],z,.054,.067,.047,.13,.022,id);
        muscle(d[0],d[1]+.009,z,.044,.047,.041,.12,.021,id);
      }
    }
    // Surface nets. Each crossing cell gets one shared vertex interpolated
    // from the signed edge intersections. Face neighbours share smooth normals.
    const verts=[],faces=[],ids=new Int32Array(N).fill(-1),stride=[1,nx,pitch];
    const off=[0,1,nx,nx+1,pitch,pitch+1,pitch+nx,pitch+nx+1];
    const corners=off.map((v,k)=>[k&1,(k>>1)&1,k>>2]);
    const edges=[];
    for(let t=0;t<8;t++)for(const u of [1,2,4])if(!(t&u))edges.push([t,t|u]);
    for(let l=1;l<nz-2;l++)for(let j=1;j<ny-2;j++){
      for(let i=1,s=1+j*nx+l*pitch;i<nx-2;i++,s++){
        if(abs(field[s])>step*2.2)continue;
        const sign=field[s]<0;
        let t=1;while(t<8&&(field[s+off[t]]<0)===sign)t++;
        if(t===8)continue;
        let x=0,y=0,z=0,count=0;
        for(const [a,b] of edges){
          const fa=field[s+off[a]],fb=field[s+off[b]];
          if((fa<0)===(fb<0))continue;
          const g=fa/(fa-fb);
          x+=mix(corners[a][0],corners[b][0],g);
          y+=mix(corners[a][1],corners[b][1],g);
          z+=mix(corners[a][2],corners[b][2],g);count++;
        }
        x/=count;y/=count;z/=count;
        let nx0=0,ny0=0,nz0=0,influence=0,leg=0,dominant=0;
        for(let u=0;u<8;u++){
          const q=s+off[u],k=(u&1?x:1-x)*(u&2?y:1-y)*(u&4?z:1-z);
          nx0+=k*(field[q+1]-field[q-1]);
          ny0+=k*(field[q+nx]-field[q-nx]);
          nz0+=k*(field[q+pitch]-field[q-pitch]);
          if(k*weight[q]>dominant){dominant=k*weight[q];leg=joint[q];}
          influence+=k*weight[q];
        }
        const p=[ox+(i+x)*step,oy+(j+y)*step,oz+(l+z)*step];
        ids[s]=verts.length;
        verts.push({p,n:unit([nx0,ny0,nz0]),leg,influence});
        for(let u=0;u<3;u++){
          if((field[s+stride[u]]<0)===sign)continue;
          const e=stride[(u+1)%3],f=stride[(u+2)%3];
          const a=ids[s],b=ids[s-e],c=ids[s-e-f],d=ids[s-f];
          if(b<0||c<0||d<0)throw Error("Open skin surface");
          if(sign)faces.push(a,b,c,a,c,d);else faces.push(a,d,c,a,c,b);
        }
      }
    }
    return {verts,faces};
  }


  function anatomy(bear){
    const limbs=[];
    for(const front of [false,true])for(const sign of [-1,1]){
      const z=sign*(bear?.263:.152);
      const keys=bear?(front?[[.492,.991],[.407,.644],[.572,.31],[.55,.139]]:
        [[-.664,.996],[-.436,.643],[-.714,.33],[-.62,.14]]):
        (front?[[.389,1.068],[.281,.732],[.449,.436],[.399,.109]]:
          [[-.574,1.116],[-.345,.737],[-.683,.421],[-.612,.11]]);
      const [a,b,c,d]=keys.map(([x,y])=>[x,y,z]);
      limbs.push({a,b,c,d,front,sign,id:1+4*limbs.length});
    }
    return limbs;
  }
  // Clamp the end of each weight ramp to its underlying joint. Only the
  // roots of the upper legs are blended with the torso.
  function binding(leg,weight,p,limbs,bear){
    const [x,y,z]=p;
    if(leg===17)return [17,17,0,weight*smooth(bear?.735:.64,bear?1.024:1.067,x*.65+y*.35)];
    const front=x>-.055;
    const {id,a,b,c}=limbs[(front?2:0)+(z>0?1:0)];
    const low=smooth(bear?.515:.734,bear?.364:.588,y);
    const outside=smooth(bear?.045:.024,bear?.26:.15,abs(z));
    const root=front?smooth(.025,bear?.35:.245,x):smooth(-.129,bear?-.45:-.33,x);
    // Keep the rump with the spine. The thigh slides under it during extension.
    const rear=!front&&!bear;
    const anchor=rear?1-.89*smooth(-.471,-.825,x)*smooth(.514,.86,y):1;
    const strength=rear?smooth(a[1]+.172,b[1]-.09,y):smooth(a[1]+.055,b[1]-.019,y);
    const w=Math.max(low,root*outside*strength*anchor);
    if(!w)return NONE;
    const h=bear?.174:.114;
    if(y<(b[1]+c[1])*.5)return [id+1,id+2,smooth(c[1]+h*.68,c[1]-h*.68,y),w];
    return [id,id+1,smooth(b[1]+h,b[1]-h,y),w];
  }
  const brown=C("69432c"),walnut=C("35251f"),straw=C("aa8255"),ebony=C("221917");
  const russet=C("976039"),buff=C("cab083"),moss=C("775237"),cream=C("f0dfbc");
  function coat(p,n,bear,leg){
    const [x,y,z]=p;
    const q=noise(2.87*x+z*2,4.1*y+12),m=noise(27*x+z*19,32*y-x*6);
    const w=.048*(q-.5)+.016*(m-.5), under=smooth(-.15,-.82,n[1]);
    const elbow=leg>0&&leg<17,neck=leg===17;
    let c,a,l;
    if(bear){
      const mane=smooth(-.19,.59,x)*smooth(.42,1.29,y);
      const guard=smooth(.65,1.52,y+.22*q-.113*x);
      c=blend(walnut,brown,clamp(.18+.56*q+.39*guard));
      c=blend(c,straw,clamp(.024+.125*mane+.21*guard+.11*m-.19*under));
      c=blend(c,ebony,.71*smooth(.78,.15,y+w));
      const flank=.5+.5*noise(5*x,8*y);
      a=-.65-.78*flank+.4*guard+.29*sin(4*x+2*y)+.33*mane;
      l=(.055+.044*flank+.025*mane)*mix(.24,1,smooth(.12,.73,y));
    }else{
      const throat=smooth(.28,.64,x)*smooth(.98,1.38,y);
      const brisket=smooth(.02,.55,x)*smooth(.71,1.0,y);
      c=blend(russet,moss,clamp(.17+.4*q+.26*n[1]));
      c=blend(c,buff,.28*smooth(1.32,.83,y+w));
      c=blend(c,walnut,.47*brisket+.31*throat);
      const stripe=smooth(1.32,1.4,y+w)*smooth(.14,.018,abs(z))*smooth(.44,.22,x);
      c=blend(c,walnut,.65*stripe);
      c=blend(c,cream,.65*under*smooth(.83,.97,y)*band(x,-.34,.18,.13));
      const rump=smooth(.597,.846,-x+(.158-abs(z))*.57+w)*smooth(.768,1.034,y+w);
      c=blend(c,walnut,band(rump,.1,.55,.21)*.76);
      c=blend(c,cream,smooth(.24,.91,rump)*.74);
      c=blend(c,walnut,smooth(.968,.53,y+w)*.53);
      c=blend(c,buff,.41*band(y,.135,.376,.076));
      a=-.28-.93*brisket-.24*throat+.24*q;
      l=.029+.046*brisket+.026*throat;
      if(y<.68)l=.013;
    }
    if(elbow)a=mix(a,-1.52+.18*(q-.5),smooth(1.23,.586,y));
    a+=.39*(m-.5);
    const tint=(.875+.15*q+.118*m)*(1-.23*under)*(1-.35*smooth(.27,.04,y));
    return [tone(c,tint),a,l];
  }

  // Ground the fibres in barycentric coordinates on the actual skin. Coarser
  // guard hairs protrude at the outline. The shader fills the short undercoat.
  function groom(builder,skin,rng,bear,density){
    const v=builder.vertices,ix=builder.indices,n=ix.length,S=Geo.STRIDE;
    const read=i=>v.slice(i*S,i*S+3);
    for(let k=0;k<n;k+=3){
      const a=ix[k],b=ix[k+1],c=ix[k+2];
      if(v[a*S+10]<=0)continue;
      const pa=read(a),pb=read(b),pc=read(c);
      const area=cross(sub(pb,pa),sub(pc,pa));
      const num=Math.floor(.5*hypot(...area)*density+rng());
      for(let j=0;j<num;j++){
        const u=Math.sqrt(rng()),h=rng()*u;
        const attr=i=>v[a*S+i]*(1-u)+v[b*S+i]*(u-h)+v[c*S+i]*h;
        const p=[attr(0),attr(1),attr(2)],normal=unit([attr(3),attr(4),attr(5)]);
        const angle=attr(9)+.49*(rng()-.5),span=attr(10);
        if(span<=0)continue;
        const direction=[-cos(angle),sin(angle),.28*(rng()-.5)];
        const tangent=unit(sub(direction,mul(normal,dot(direction,normal))));
        const side=unit(cross(tangent,normal));
        const len=span*(.38+.86*rng()**1.7);
        const spread=min(bear?.0068:.0039,.09*len)*(.4+.8*rng());
        const start=add(p,mul(normal,-.0017));
        const tip=add(start,add(mul(tangent,len),mul(normal,len*(.17+.32*rng()))));
        const n=unit(add(normal,mul(side,.42*(rng()-.5))));
        const tint=tone([attr(6),attr(7),attr(8)],.73+.51*rng());
        const uv=[angle,span];
        const i=builder.vertex(add(start,mul(side,spread)),n,tone(tint,.83),uv);
        builder.vertex(add(start,mul(side,-spread)),n,tone(tint,.79),uv);
        builder.vertex(tip,n,tone(tint,1.05+(.41*rng())),uv);
        builder.triangle(i,i+1,i+2);
        if(skin){
          const root=4*(1-u>max(u-h,h)?a:u-h>h?b:c);
          for(let m=0;m<3;m++)skin.push(skin[root],skin[root+1],skin[root+2],skin[root+3]);
        }
      }
    }
  }
  // Group submeshes by finish without splitting the skin. Positive lengths
  // are fur, negative tags distinguish keratin, wet leather, eyes and antlers.
  function finish(b,kind,build,comb=0){
    const start=b.vertices.length;
    build();
    for(let i=start;i<b.vertices.length;i+=Geo.STRIDE){
      b.vertices[i+9]=comb;b.vertices[i+10]=kind;
    }
  }
  function foot(bear){
    const b=new Builder("fur");
    if(bear){
      finish(b,.022,()=>{
        oval(b,[.073,-.037,0],[.173,.099,.119],tone(walnut,.8),13,20);
        for(let i=-2;i<=2;i++)
          oval(b,[.191-.014*abs(i),-.069,.044*i],[.096,.065,.036],ebony,10,13);
      },-1.89);
      finish(b,-1,()=>{
        for(let i=-2;i<=2;i++){
          const x=.224-.016*abs(i),z=i*.046;
          tube(b,[[x,-.073,z,.015],[x+.052,-.071,z,.013],[x+.082,-.092,z,.009],
            [x+.098,-.113,z,.001]],{tint:C("897565"),sides:7,steps:7});
        }
      });
    }else{
      finish(b,.012,()=>tube(b,[[0,.06,0,.029],[0,.012,0,.039],[.034,-.054,0,.035]],
        {tint:moss,sides:14,steps:8}),-1.71);
      finish(b,-1,()=>{
        for(const side of [-1,1]){
          const z=side*.021;
          tube(b,[[.009,-.043,z,.019,.014],[.038,-.056,z,.045,.018],
            [.061,-.09,z,.062,.019],[.067,-.106,z,.053,.019],[.065,-.109,z,.001,.001]],
            {tint:C("352823"),reference:[1,0,0],steps:10,sides:12});
          oval(b,[-.023,-.007,z],[.008,.023,.012],walnut,6,9);
        }
      });
    }
    return b.build();
  }


  // Side profiles are [X, crown, jaw, half breadth]. Broad cheeks taper
  // into a distinct nasal bridge. Pigment is anchored to the rest pose.
  function face(bear){
    const b=new Builder("fur");
    const skull=bear?[
      [-.28,.089,-.117,.106],[-.158,.212,-.191,.202],[-.032,.254,-.236,.231],
      [.079,.236,-.241,.235],[.174,.186,-.195,.197],[.231,.124,-.181,.158],
      [.264,.075,-.168,.142],[.328,.055,-.154,.124],[.43,.033,-.128,.106],
      [.502,-.002,-.096,.048],[.514,-.033,-.047,.004]
    ]:[
      [-.148,.072,-.134,.028],[-.07,.15,-.159,.107],[.031,.161,-.167,.133],
      [.103,.139,-.146,.126],[.161,.096,-.126,.11],[.221,.052,-.118,.085],
      [.298,.018,-.107,.062],[.364,.012,-.109,.07],[.409,-.006,-.101,.058],
      [.432,-.036,-.085,.023],[.438,-.05,-.061,.004]
    ];
    const eye=bear?[.202,.074,.148]:[.133,.039,.101];
    const muzzle=bear?.465:.401;
    const warm=bear?brown:moss, jaw=bear?C("967651"):C("c5a474");
    b.surface(76,68,(u,v)=>{
      const [x,roof,jawY,w]=spline(skull,u),a=v*TAU,r=power(cos(a),.865);
      const y=mix(jawY,roof,.5+.5*r),R=hypot((x-eye[0])*1.07,y-eye[1]);
      const brow=band(x,eye[0]-.075,eye[0]+.039,.034)*band(y,eye[1]+.025,eye[1]+.057,.018);
      const lipY=bear?-.111+.036*smooth(.23,.47,x):-.088+.014*smooth(.24,.425,x);
      const lip=band(x,bear?.269:.237,muzzle+.02,.019)*smooth(.013,.002,abs(y-lipY));
      const z=power(sin(a),.89)*(w-.012*Math.exp(-380*R*R)+.009*brow-.006*lip);
      const blaze=smooth(.139,muzzle-.08,x+.2*y);
      let tint=blend(warm,jaw,clamp(blaze*(bear?.9:.52)+.51*smooth(-.035,-.148,y)));
      tint=blend(tint,walnut,.53*smooth(.12,.21,y)+.18*smooth(.07,0,abs(z)));
      tint=blend(tint,bear?walnut:cream,smooth(.079,.029,R)*.71);
      tint=blend(tint,ebony,smooth(.045,.017,R)*.98);
      if(!bear)tint=blend(tint,cream,.62*band(x,.345,.395,.024)*smooth(-.006,-.066,y));
      tint=blend(tint,walnut,.34*brow);
      tint=blend(tint,ebony,.88*lip);
      tint=blend(tint,walnut,.52*smooth(muzzle-.12,muzzle,x)*smooth(.002,.058,y+.094));
      const len=mix(bear?.053:.026,.007,smooth(-.04,.189,x));
      return {p:[x,y,z],c:tone(tint,.91+.18*noise(x*51,z*53+y*14)),uv:[-.28-.24*blaze,len]};
    },{wrapV:true});
    const black=C("1d1713"),pad=C("403b38");
    const tip=bear?.081:.055;
    finish(b,-2,()=>{
      // Rounded nose pad with a central groove and low, outward nostrils.
      const level=bear?.009:-.023;
      b.surface(28,44,(u,v)=>{
        const a=(u-.5)*PI*.999,t=v*TAU;
        const z=1.24*tip*power(cos(a)*sin(t),.87);
        const y=level+.67*tip*power(cos(a)*cos(t),.87)-.071*abs(z);
        const x=muzzle+.826*tip*power(sin(a),.84)-.011*Math.exp(-abs(z)*168);
        const nostril=hypot((abs(z)/tip-.719)*.83,(y-level)/tip-.055);
        const inset=smooth(.306,.175,nostril)*smooth(.08,.43,sin(a));
        const c=blend(pad,C("070608"),inset);
        return {p:[x-.017*inset,y,z],c:tone(c,.77+.37*noise(z*340,y*297))};
      },{wrapV:true});
    });
    // Lower jaw, orbital socket, dark tear duct, eyelid and a wet cornea.
    finish(b,.009,()=>{
      const x=bear?.309:.301,y=bear?-.126:-.098;
      oval(b,[x,y,0],[bear?.151:.118,bear?.036:.025,bear?.093:.051],tone(jaw,.8),15,25);
    },-.74);
    for(const j of [-1,1]){
      const [x,y,z]=eye;
      // oval() rotates its centre too, so define the whole eye in a local frame.
      const orbit=pose([x,y,z*j],-(bear?.536:.409)*j,0,-.348*j);
      const orbitPoint=([u,v,w])=>point(orbit,[u,v,w*j]);
      finish(b,-3,()=>{
        oval(b,[0,0,0],[.037,.022,.016],black,16,21,orbit);
        oval(b,[.003,.001,.006*j],[.022,.018,.0135],C("411f0e"),13,19,orbit);
        oval(b,[.005,.002,.012*j],[bear?.012:.017,bear?.012:.008,.009],C("100d09"),12,14,orbit);
        oval(b,[.01,.01,.02*j],[.0038,.0034,.0027],C("edf2ef"),7,9,orbit);
      });
      finish(b,.007,()=>{
        pipe(b,[[-.048,.003,-.011],[-.018,.021,.002],[.012,.02,.005],[.047,-.002,-.009]]
          .map(orbitPoint),[.008,.008,.006,.002],warm,8,11);
        pipe(b,[[-.04,.001,-.009],[-.014,-.019,.001],[.014,-.018,.003],[.041,-.008,-.009]]
          .map(orbitPoint),[.004,.005,.004,.001],walnut,7,10);
        if(!bear)pipe(b,[[.016,-.013,0],[.033,-.024,-.004],[.077,-.041,-.017]]
          .map(orbitPoint),[.008,.007,.001],walnut,8,9);
      });
      // Cupped pinnae. The outer edge curls forward around a shaded inner bowl.
      const earBase=bear?[-.022,.185,.139*j]:[-.025,.084,.086*j];
      const axis=unit(bear?[-.14,1,.37*j]:[-.48,.59,.91*j]);
      const faceAxis=unit(bear?[.755,0,.655*j]:[.657,0,.754*j]);
      const radial=unit(cross(axis,faceAxis));
      const side=mul(radial,j);
      for(const inner of [false,true]){
        b.surface(21,18,(u,v)=>{
          const f=v*2-1,m=sin(PI*u);
          const width=bear?.087*m**.45:.079*m**.83;
          const curl=width*(.71*f*f-(inner?.37:.73));
          const p=add(earBase,add(mul(axis,(bear?.163:.343)*u),mul(side,width*f)));
          p[0]+=curl*faceAxis[0];p[2]+=curl*faceAxis[2];
          const inset=band(u,.23,.83,.17)*(1-smooth(.45,.85,abs(f)));
          let tint=inner?blend(bear?brown:buff,bear?ebony:walnut,inset):warm;
          tint=blend(tint,walnut,smooth(.76,1,u)*.91);
          return {p,c:tint,uv:[-.3,inner?.013:.021]};
        },{reverse:inner!==(j===1)});
      }
    }
    if(!bear)antlers(b);
    groom(b,null,random(193),bear,bear?17300:10900);
    return b.build();
  }

  function antlers(b){
    for(const j of [-1,1]){
      const vertex=([x,y,z])=>[x+(j===1?.047:0)*y*y,y*(j===1?1:.964),j*z];
      function tine(points,radii){
        finish(b,-4,()=>{
          const curve=points.map(vertex);
          pipe(b,curve,radii,(u,a,p)=>{
            const weathered=.33*smooth(.116,.78,p[1])+.19*noise(5*u,j+sin(a)*4);
            const buff=blend(C("694832"),C("c5aa82"),weathered);
            return tone(blend(buff,C("f3ddb0"),smooth(.012,.001,spline(radii.map(r=>[r]),u)[0])),
              .91+.042*sin(11*a+u*4)+.09*noise(u*19,cos(a)*8));
          },14,points.length*5);
        });
      }
      tine([[.035,.068,.064],[.033,.151,.098],[.014,.251,.137],[-.078,.371,.208],
        [-.218,.503,.281],[-.291,.654,.327],[-.301,.794,.301],[-.26,.917,.248]],
        [.046,.039,.032,.029,.026,.022,.014,.001]);
      tine([[.015,.189,.114],[.119,.213,.137],[.202,.27,.146],[.254,.352,.146]],[.024,.019,.012,.001]);
      tine([[-.029,.31,.169],[.018,.338,.181],[.105,.402,.203],[.144,.479,.215]],[.019,.016,.009,.001]);
      tine([[-.178,.464,.266],[-.082,.506,.303],[-.014,.589,.306],[.019,.69,.275]],[.023,.018,.011,.001]);
      tine([[-.262,.59,.316],[-.375,.661,.352],[-.446,.759,.332],[-.447,.84,.291]],[.024,.016,.009,.001]);
      tine([[-.296,.719,.318],[-.221,.764,.337],[-.159,.871,.306]],[.017,.011,.001]);
      if(j===1)tine([[-.377,.676,.347],[-.474,.702,.392],[-.557,.779,.381]],[.015,.011,.001]);
      finish(b,-4,()=>{
        for(let i=0;i<19;i++){
          const a=TAU*i/19;
          oval(b,add(vertex([.033,.155,.1]),[.039*cos(a),.011*sin(3*a),.038*sin(a)]),
            [.011,.014,.01],C("836849"),6,6);
        }
      });
    }
  }


  // Hooves gather under the chest, then reach out for the landing.
  function deerLeg(limb,time,air,leap,body,bones){
    const {d,front,sign,id}=limb;
    const stride=.439,contact=.239;
    const phase=time/stride+(front?.13:.605)+sign*.091;
    const u=phase-Math.floor(phase);
    const reach=stride*contact*Rally.crossingSpeed("deer")*.5;
    const free=clamp((u-contact)/(1-contact));
    const raise=sin(PI*free);
    const offset=u<contact?reach*(1-2*u/contact):-reach*cos(PI*free);
    const speedAngle=(front?-.92:-.67)*raise+.19*offset;
    const lead=leap+.057*sign;
    let pawX,tip,h=d[1]+raise*.302;
    if(front){
      pawX=mix(offset,-.207+.81*smooth(.348,.884,lead)+.087*sign,air);
      h=mix(h,.237+.103*sin(PI*lead)+.061*sign,air);
      tip=mix(speedAngle,-1.39+2.12*smooth(.345,.901,lead),air);
    }else{
      pawX=mix(offset,-.628+.69*smooth(.421,1,lead)+.162*sign,air);
      h=mix(h,.466-.236*lead+.116*sign,air);
      tip=mix(speedAngle,-1.035+.65*lead+.19*sign,air);
    }
    const x=d[0]+pawX;
    const base=point(body,[x,0,d[2]])[1];
    const pitch=Math.atan2(body[4],body[0]);
    const sole=(h-base)/body[5];
    const footY=mix(sole,h,air);
    const paw=solveLeg(limb,x,footY,tip,bones);
    const curl=tip*(air*.33+.12*raise)-(front?.42:.925)*air;
    writePalette(bones,id+3,around(d,paw,-pitch+curl));
  }

  // A grounded, four-beat lope. Stance lasts until the next paw has taken
  // the load. Each planted paw travels backwards at the road crossing speed.
  const bearPeriod=.452;
  function bearLeg(limb,phase,body,bones){
    const {a,d,front,sign,id}=limb;
    const cycle=phase+(front?0:.32)+(sign>0?.5:0);
    const u=cycle-Math.floor(cycle),contact=.344;
    const swing=clamp((u-contact)/(1-contact));
    const raise=sin(PI*swing)**2;
    const span=bearPeriod*Rally.crossingSpeed("bear");
    const px=a[0]+span*(.5*contact-u+smooth(0,1,swing));
    const py=.139+(front?.184:.148)*raise;
    // Invert the pitched, rolling shoulder transform at the leg's lateral
    // plane, so a loaded paw stays on the road while the spine moves.
    const dx=px-body[3]-body[2]*d[2],dy=py-body[7]-body[6]*d[2];
    const det=body[0]*body[5]-body[1]*body[4];
    const x=(dx*body[5]-dy*body[1])/det,y=(dy*body[0]-dx*body[4])/det;
    const tip=Math.atan2(x-a[0],a[1]-y)-(front?.61:.4)*raise;
    const paw=solveLeg(limb,x,y,tip,bones);
    const pitch=Math.atan2(body[4],body[0]);
    const curl=raise*(-.29-.39*cos(PI*swing));
    writePalette(bones,id+3,around(d,paw,-pitch+curl));
  }

  // Solve the knee on the appropriate side of the hip-to-hock line.
  function solveLeg(limb,x,footY,tip,bones){
    const {a,b,c,d,front,id}=limb;
    const l1=distance(a,b),l2=distance(b,c),l3=distance(c,d);
    const lower=[l3*sin(tip),-l3*cos(tip),0];
    const ankle=[x-lower[0],footY-lower[1],d[2]];
    const line=unit(sub(ankle,a));
    const span=clamp(distance(ankle,a),abs(l1-l2)+.005,l1+l2-.001);
    const hinge=add(a,mul(line,span));
    const projection=(l1*l1-l2*l2+span*span)/(2*span);
    const spreadY=Math.sqrt(max(0,l1*l1-projection*projection))*(front?-1:1);
    const knee=add(a,add(mul(line,projection),mul([-line[1],line[0],0],spreadY)));
    const paw=add(hinge,lower);
    const joint=(i,x,y,f,t)=>writePalette(bones,i,around(x,f,angle(f,t)-angle(x,y)));
    joint(id,a,b,a,knee);joint(id+1,b,c,knee,hinge);joint(id+2,c,d,hinge,paw);
    return paw;
  }
  function create(bear){
    const limbs=anatomy(bear);
    const {verts,faces}=sculpt(bear,limbs);
    const b=new Builder("fur"),skin=[];
    for(const {p,n,leg,influence} of verts){
      const [tint,a,len]=coat(p,n,bear,leg);
      b.vertex(p,n,tint,[a,len]);
      skin.push(...binding(leg,influence,p,limbs,bear));
    }
    b.indices=faces;
    groom(b,skin,random(bear?811:587),bear,bear?11700:7930);
    const paw=foot(bear);
    for(const {id,d} of limbs){
      const base=b.vertices.length/Geo.STRIDE;
      for(let k=0;k<paw.v.length;k+=Geo.STRIDE){
        b.vertices.push(paw.v[k]+d[0],paw.v[k+1]+d[1],paw.v[k+2]+d[2],...paw.v.subarray(k+3,k+Geo.STRIDE));
        skin.push(id+3,id+3,0,1);
      }
      for(const i of paw.i)b.indices.push(base+i);
    }
    const mesh=b.build(),head=face(bear);
    mesh.skin=new Float32Array(skin);
    mesh.bones=new Float32Array(18*16);
    writePalette(mesh.bones,0,Geo.identity);
    const neckBase=bear?[.46,1.14,0]:[.397,1.165,0],poll=bear?[1.035,1.174,0]:[.766,1.669,0];
    if(bear)return function run(e,world,put){
      const time=e.t+(e.escape||0)*Math.abs(e.deflect||0)/Rally.crossingSpeed("bear");
      const phase=time/bearPeriod+.19,beat=TAU*(phase-.165);
      // Front and rear loads crest at different instants. The head lags
      // the shoulders, and the trunk rolls over the supporting leg.
      const fore=cos(2*beat),rear=cos(2*beat+1.28*PI);
      const pitch=.034*(rear-fore),roll=-.057*cos(beat);
      const dip=-.089-.021*(fore+rear);
      const body=compose(pose([0,1+dip,-.82*roll],0,pitch,roll),pose([0,-1,0]));
      const neck=around(neckBase,neckBase,-.058-.58*pitch-.045*cos(2*beat-.92));
      writePalette(mesh.bones,17,neck);
      for(const limb of limbs)bearLeg(limb,phase,body,mesh.bones);
      const root=compose(world,body);
      put(mesh,root);
      const look=e.dir*(.258+.187*smooth(-1,-.13,e.t)+.052*sin(beat-.44));
      put(head,compose(root,pose(point(neck,poll),look,-.228-pitch*.71-.026*cos(2*beat-1.2),-.5*roll)));
    };
    return function leapDeer(e,world,put){
      const t=e.t,leap=clamp((t+.855)/1.002);
      const arc=4*leap*(1-leap),air=smooth(.02,.901,arc);
      const stride=TAU*t/.439;
      const lift=arc*.693+(1-air)*(.014+.041*cos(stride-.45))+
        .405*sin(PI*clamp((e.escape||0)/.467));
      const pitch=.201*sin(TAU*leap)+.043*sin(stride)*(1-air);
      const body=compose(pose([0,lift,0]),around([0,1,0],[0,1,0],pitch));
      const neck=around(neckBase,neckBase,-.241*air-.38*pitch+.048*cos(stride+.7));
      const pollWorld=point(neck,poll);
      writePalette(mesh.bones,17,neck);
      for(const limb of limbs)deerLeg(limb,t,air,leap,body,mesh.bones);
      const root=compose(world,body);
      put(mesh,root);
      const turn=e.dir*(.363+.134*cos(t*4.53));
      put(head,compose(root,pose(pollWorld,turn,-.209-pitch*.66+.045*cos(stride+.5))));
    };
  }
  globalThis.Wildlife={create};
})();
