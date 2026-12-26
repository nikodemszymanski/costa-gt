/* Lago Lume. A mountain peninsula cut by a glacial inlet. All dimensions in metres. */
(() => {
  "use strict";
  const {TAU,clamp,mix,color:C,random,noise,blend,smooth,add}=Geo;
  const {box,face,pipe}=CoachMesh;
  // The side of the road is measured locally to keep the height field continuous
  // through hairpins. The bridge has no terrain under it.
  function elevation(x,z,d,side,grade) {
    const folds=noise(x*.034+8,z*.035),grit=noise(x*.166,z*.15);
    const texture=.77*folds+.23*grit;
    const bank=smooth(9,32,d);
    const cliff=smooth(9,19,d)*(.25+.75*noise(x*.018,z*.02));
    const mountain=cliff*13+bank*(4+28*texture)+smooth(24,77,d)*36*noise(x*.011,z*.015);
    const coast=grade+.72+smooth(9,31+texture*23,d)*(3-3*grit);
    const woods=smooth(-144,-67,z)*smooth(144,85,z)*smooth(-263,-164,x);
    const inner=grade-.23+mountain*(.29+.71*texture);
    const outer=grade-.23-coast*smooth(8.8,29+texture*21,d);
    const land=mix(outer,inner,side>0?1:clamp(woods));
    const inlet=smooth(78+17*folds,151,z)*smooth(-135,-74,x)*smooth(176,117,x);
    return mix(land,-4,inlet)-.086*grit;
  }

  function verge({a,b,mid,p,sign,span,axes,rail,cement,deck,bucket}){
    // Rolled steel rail, concrete footing and an inset reflector every other post.
    span(rail,[[5.41,.32],[5.25,.40],[5.33,.52],[5.23,.62],[5.31,.69],[5.42,.69]],C("919991"));
    span(cement,[[5.19,-.034],[5.23,.108],[5.59,.102],[5.82,-.19]],C("999489"));
    span(deck,[[5.78,-.12],[5.71,-.68],[4.12,-1.06],[0,-1.06]],C("676963"));
    const n=4;
    for(let j=0;j<n;j++){
      const t=axes(mix(a,b,(j+.37)/n),sign*7.78);
      box(rail,[0,.334,0],[.116,.72,.14],C("565b5b"),t);
      if(j%2===1){
        box(rail,[0,.72,0],[.10,.24,.135],C("252726"),t);
        box(bucket("reflector",p),[-.054,.755,0],[.016,.112,.098],sign>0?C("f33a16"):C("e0c499"),t);
      }
    }
    if(p[2]>140&&p[0]>-150&&p[0]<174 && sign===1){
      const t=axes(mid,0);
      box(cement,[0,-18,0],[1.88,33.9,4.4],C("737a79"),t);
      box(cement,[0,-1.43,0],[2.56,1.32,13.8],C("868886"),t);
    }
  }

  function viaduct(bucket){
    // Twin fans on an S-shaped deck. Each stay ends at the actual road height.
    for(const s of [1138,1283]){
      const p=Rally.road(s),b=bucket("plain",p,102), cables=bucket("rail",p,102);
      for(const side of [-1,1]){
        const base=Rally.road(s,side*9.74),top=add(Rally.road(s,side*1.37),[0,40,0]);
        pipe(b,[add(base,[0,-2,0]),top],[1.01,.67],C("d4cfc2"),10,2);
        pipe(b,[add(base,[0,-34,0]),base],1.1,C("797973"),10,2);
        box(b,add(base,[0,-1.17,0]),[2.86,1.96,5.7],C("9c9b90"));
        for(let j=0;j<9;j++)for(const sign of [-1,1]){
          const start=blend(base,top,.53+.056*j);
          const end=add(Rally.road(s+sign*(15+6.4*j),side*8.53),[0,.12,0]);
          box(b,add(end,[0,-.52,0]),[.93,1.06,1.9],C("939488"));
          pipe(cables,[start,end],.078,C("dbd4bf"),6,2);
        }
        box(bucket("reflector",p),add(top,[0,.25,0]),[.45,.46,.45],C("ed4126"));
      }
      for(const f of [.37,.96])pipe(b,[-1,1].map(side=>add(Rally.road(s,side*mix(9.74,1.37,f)),[0,40*f,0])),.67,C("babbb4"),8,2);
    }
  }

  // Angular ridges and eroded side valleys meet along a continuous crest.
  function ranges(bucket,tree){
    const ridge=(a,b)=>1-Math.abs(noise(a,b)*2-1);
    for(let layer=0;layer<2;layer++){
      const far=layer===1,base=far?523:358,span=far?268:157;
      const sample=(a,t)=>{
        const x=Math.cos(a),z=Math.sin(a),u=x+layer*6;
        const sway=noise(5*u,5*z),kink=noise(19*u,19*z);
        const r=base+t*span+85*(sway-.46)+31*(kink-.5);
        const px=r*x,pz=r*z;
        // Erosion is world-space, so the gullies diverge as the wall recedes.
        const u1=px*.014+.49*noise(px*.021,pz*.021),v1=pz*.014+.51*noise(pz*.023,px*.014);
        const crags=noise(u1*2.2,v1*2.2)-.5;
        let ribs=0;
        for(let i=1,amp=.52;i<=16;i*=2,amp*=.54)
          ribs+=amp*ridge(u1*i+1.4,v1*i-2.6)**2;
        const valley=noise(x*4.78+layer*17,z*4.78+.46);
        const peak=far?104+135*valley+66*ridge(u1*.39,v1*.39):18+72*valley;
        const y=-6+peak*(.64+.39*ribs+.13*crags+.11*kink)*t**1.07*smooth(1.19,.85,t);
        return [r*x,y,r*z];
      };
      for(let i=0;i<28;i++){
        const a=TAU*(i+.5)/28;
        const b=bucket(far?"summit":"foothill",sample(a,.67),128);
        b.surface(far?94:48,far?48:28,(u,v)=>{
          const p=sample(TAU*(i+u)/28,v*1.15);
          const c=far?C("9a9d9a"):blend(C("17261e"),C("4a592d"),noise(p[0]*.025,p[2]*.032));
          return {p,c,uv:[48,.08]};
        },{reverse:true});
      }
      if(!far){
        const rng=random(471);
        for(let i=0;i<5970;i++){
          const [x,y,z]=sample(TAU*rng(),.08+.85*rng());
          if(y>1)tree(x,y-1.56,z,4+rng()*9);
        }
      }
    }
  }


  function create(T,bucket){
    const rng=random(43289),rand=(a,b)=>mix(a,b,rng());
    const line=[];
    for(let s=0;s<T.length;s+=2)line.push(T.atMeter(s));
    const land=Stoneworks.terrain(T,line,bucket),floor=land.floor;
    const trees=T.trees=[],rocks=[];
    // Leave the downhill sightline open across the two panoramic bends.
    const overlook=(s)=>s<158||(s>318&&s<546)||s>1912;
    function tree(x,y,z,h,kind){
      if(y<.08)return;
      const type=kind??(h>11&&rng()<.61?3:Math.floor(rng()*3));
      trees.push({info:[x,y,z,h,rng()*TAU,type,rng()],bounds:[x,y+h*.5,z,h*.78]});
    }
    function clear(x,z,d){
      for(const p of line)if((p[0]-x)**2+(p[2]-z)**2<d*d)return false;
      return true;
    }
    const bridge=(x,z)=>z>117&&x>-125&&x<174;
    function stone(x,z,r,h){
      if(bridge(x,z)||!clear(x,z,7.99+r*1.31))return;
      const y=floor(x,z);
      if(y<.24)return;
      rocks.push({x,z,r});
      Stoneworks.block(bucket(r<1?"debris":"crag",[x,y,z]),x,y-.08,z,r,h,rand(0,318),blend(C("464743"),C("a69c88"),rng()),r>3?16:9);
    }
    // Rock walls are interleaved with open overlooks. The downhill side stays clear.
    for(let s=0;s<T.length;s+=3.8){
      const f=noise(.013*s,123);
      if(f<.25)continue;
      const w=rand(2.9,6.35),h=rand(3.3,9.1)*(.41+.84*f);
      const [x,,z]=Rally.road(s,9.1+w*1.37+rand(0,2.6));
      stone(x,z,w,h);
      // Broken fragments fan out in front of the larger fracture planes.
      for(let j=0;j<3;j++){
        const r=rand(.91,w*.77);
        const [a,,b]=Rally.road(s+rand(-3.65,3.65),8.33+r*1.44);
        stone(a,b,r,Math.min(h*.82,r*rand(.51,1.51)));
      }
      for(let j=0;j<4;j++){
        const [a,,b]=Rally.road(s+rand(-2.3,2.3),rand(9.1,13.77)),r=rand(.37,2.15);
        stone(a,b,r,r*rand(.46,1.56));
      }
    }
    for(let j=0;j<4050;j++){
      const x=rand(-341,333),z=rand(-217,250),h=rand(5,20);
      if(!clear(x,z,11+h*.22)||bridge(x,z))continue;
      const y=floor(x,z);
      if((z< -77&&x<242)&&(y<T.terrain(x,z)-.98||z< -183))continue;
      if(y>1.65)tree(x,y-.32,z,h);
    }
    for(let s=0;s<T.length;s+=2.85)for(const side of [-1,1]){
      const grove=(s>141&&s<342)||(s>580&&s<905)||(s>1452&&s<1881);
      const dense=side>0||grove;
      if((dense||rng()<.074)&&!(side<0&&overlook(s))){
        const [x,,z]=Rally.road(s,side*rand(10.4,18)),h=rand(7.8,18.6);
        if(!bridge(x,z)&&clear(x,z,9+h*.17))tree(x,floor(x,z)-.37,z,h);
      }
      if((!dense&&rng()<.64)||(side<0&&overlook(s)))continue;
      const [x,,z]=Rally.road(s,side*rand(9.4,15.7));
      if(bridge(x,z)||!clear(x,z,9))continue;
      for(let i=0;i<3;i++){
        const a=x+rand(-.84,.84),b=z+rand(-.71,.71);
        tree(a,floor(a,b)-.14,b,rand(.82,3.68),i);
      }
    }
    // Clear only the downhill lots, without changing the seeded forest around the course.
    const lots=[Rally.road(170,-29.2)];
    for(let s=0;s<T.length;s+=3)if(Riviera.onStreet(s))lots.push(Rally.road(s,-17));
    for(let i=trees.length-1;i>=0;i--){
      const [x,,z]=trees[i].info;
      if(lots.some(p=>(p[0]-x)**2+(p[2]-z)**2<12**2))trees.splice(i,1);
    }
    land.finish(trees,rocks);
    ranges(bucket,tree);
    T.plants=[];
    Riviera.build(bucket,tree,(kind,p,h)=>T.plants.push({kind,p,h}));
    RallyMeadow.scatter(T,floor,bridge,overlook);
    viaduct(bucket);
  }
  globalThis.Lume={elevation,verge,create};
})();
