/* Nikodem 3D · The bay. Each lot has a local street frontage at +Z.
   Depths, window widths, continuous balcony rails and floor heights are in metres. */
(() => {
  "use strict";
  const {TAU,add,sub,mul,point,unit,pose,blend,mix,random,noise,color:C}=Geo;
  const {box,face,pipe}=CoachMesh;
  const iron=C("29393e"),clay=C("a05c41"),limestone=C("eedfc1"),brass=C("aa7444"),edge=C("e8dac7");
  const warm=C("ffae61"),blue=C("8bdef8"),roof=C("465254");
  const plaster=["eac990","daa786","f3ddd1","d1c5a5","cd8269","f2e7ca"].map(C);
  // A rounded corner is made of real vertical bays. The glazing follows the
  // same perimeter as the projecting slab instead of intersecting a box.
  function outline(w,d,r,steps=3){
    const path=[];
    for(let i=0;i<4;i++){
      const x=(i===0||i===3?1:-1)*(w/2-r),z=(i<2?1:-1)*(d/2-r);
      for(let j=0;j<=steps;j++){
        const a=(i+j/steps)*Math.PI/2;
        path.push([x+r*Math.cos(a),z+r*Math.sin(a)]);
      }
    }
    return path;
  }
  function lot(bucket,x,z,angle,level=1){
    const p=[x,level,z],m=pose(p,angle);
    const masonry=bucket("village",p,88),glass=bucket("litWindows",p,88),lamps=bucket("lights",p,88);
    const at=(x,y,z)=>point(m,[x,y,z]);
    const solid=(center,size,c,b=masonry)=>box(b,center,size,c,m);
    const vertices=(path,h)=>path.map(([x,z])=>at(x,h,z));
    function band(path,y,thick,c,cap=false,b=masonry){
      const bottom=vertices(path,y),top=vertices(path,y+thick);
      for(let i=0;i<path.length;i++){
        const j=(i+1)%path.length;
        face(b,[bottom[i],bottom[j],top[j],top[i]],c);
      }
      if(cap){
        face(b,top,c,[0,1,0]);
        face(b,bottom,mul(c,.59),[0,-1,0]);
      }
    }
    function windows(path,y,levels,pitch,bay,tint,seed){
      let column=seed;
      const v=vertices(path,y);
      for(let i=0;i<v.length;i++){
        const a=v[i],b=v[(i+1)%v.length],e=sub(b,a),n=unit([e[2],0,-e[0]]);
        const panes=Math.max(1,Math.round(Math.hypot(...e)/bay));
        const first=glass.vertex(a,n,tint,[column,seed]);
        glass.vertex(b,n,tint,[column+panes,seed]);
        glass.vertex(add(b,[0,pitch*levels,0]),n,tint,[column+panes,seed+levels]);
        glass.vertex(add(a,[0,pitch*levels,0]),n,tint,[column,seed+levels]);
        glass.triangle(first,first+1,first+2);glass.triangle(first,first+2,first+3);
        column+=panes;
      }
    }
    return {m,masonry,glass,lamps,at,solid,band,windows};
  }
  function sign(l,y,width){
    // Individually mounted channel letters on the sea-facing canopy.
    const strokes=[[[0,1],[0,0],[.67,0]],[[.98,1],[.98,0]],
      [[1.38,0],[1.38,1],[1.77,1],[2.04,.78],[2.04,.22],[1.77,0],[1.38,0]],
      [[2.55,0],[2.36,.21],[2.36,.79],[2.55,1],[2.94,1],[3.13,.79],[3.13,.21],[2.94,0],[2.55,0]]];
    for(const line of strokes)for(let k=1;k<line.length;k++)
      pipe(l.lamps,line.slice(k-1,k+1).map(([x,h])=>l.at((x-1.56)*width,y+h*width,0)),width*.048,C("ff834d"),6,1);
    for(const x of [-1.52,-.58,.04,1.21]) l.solid([x*width,y+.37*width,-.13],[.083,width*1.41,.09],iron);
  }
  function resort(l,w,d,levels,variant,close,plant){
    const {at,solid,band,windows,lamps}=l;
    const c=plaster[variant%plaster.length],r=Math.min(d,w)*.29,floor=3.12;
    const wall=outline(w,d,r),terrace=outline(w+2.42,d+2.58,r+1.21);
    solid([0,-.17,0],[w+3.1,.54,d+3.1],roof);
    // Recessed lobby and a colonnade under the first floor.
    windows(outline(w-1.25,d-1.25,r-.61),.04,1,3.98,1.46,C("d0ab71"),variant*17);
    for(let i=-3;i<=3;i++)solid([i*w*.138,2,d*.5+.53],[.34,4,.45],c);
    const front=d*.5+1.3,top=4+floor*levels;
    windows(wall,4,levels,floor,2.38,C("677878"),variant*11);
    for(let k=0;k<=levels;k++){
      const y=4+floor*k;
      band(terrace,y-.21,.26,c,true);
      if(k===levels)break;
      band(terrace,y+.1,.51,variant%2?C("658189"):C("968472"));
      band(terrace,y+.87,.08,iron);
      if(close){
        for(let j=-5;j<=5;j++){
          solid([w*.076*j,y+.50,front],[.05,.86,.06],iron);
          if((j+5)%4===0){
            solid([w*.076*j,y+1.64,d*.5+.36],[.12,3,.94],limestone);
            solid([w*.076*j+.65,y+.76,front],[1.15,.32,.38],clay);
            for(const h of [.31,.66,1.02])plant("roses",at(w*.076*j+h,y+.87,front),.42);
          }
        }
        if(k%2===0)band(terrace,y-.22,.049,warm,false,lamps);
      }
    }
    // A recessed roof pavilion and equipment screened by vertical fins.
    const cab=outline(w*.65,d*.66,r*.44);
    windows(cab,top,1,2.57,1.38,C("937556"),variant*8);
    band(outline(w*.68,d*.7,r*.48),top+2.56,.36,c,true);
    solid([w*.29,top+1.26,-d*.28],[w*.31,2.63,d*.34],roof);
    if(close&&variant===2)sign(l,top+3.26,1.85);
    for(const side of [-1,1]){
      solid([side*w*.24,top*.5,-d*.45],[.64,top,d*.23],limestone);
      solid([side*(w*.5+.89),2,.2],[.52,4,.58],c);
      solid([side*w*.31,3.61,front-.5],[w*.26,.08,.23],warm,lamps);
    }
  }
  // Narrow arcade, projecting oriels and a copper roof above the old quay.
  function arcade(l,w,d,n,seed){
    const {at,solid,windows,band,lamps,masonry}=l;
    const stucco=plaster[seed%plaster.length],patina=seed%2?C("47666a"):C("524642");
    const pitch=3.31,rise=4.36,h=rise+pitch*n,front=d*.5;
    const count=Math.max(3,Math.floor(w/3.3)),span=w/count;
    windows(outline(w-.61,d-1.42,.26,1),0,1,rise,2.1,iron,seed);
    windows(outline(w-.18,d-.16,.35,1),rise,n,pitch,span,C("c3996c"),seed+15);
    for(let i=0;i<=count;i++){
      const x=-w/2+i*span;
      solid([x,2.16,front+.34],[.49,4.32,.68],limestone);
      solid([x,.32,front+.34],[.79,.67,.91],brass);
      solid([x,h*.5+rise*.5,front+.09],[.58,h-rise,.43],stucco);
      if(i===count)break;
      for(let j=0;j<7;j++){
        const pt=(k,depth)=>[x+span*k/7,2.74+Math.sin(k/7*Math.PI)*1.23,front+depth];
        const a=pt(j,.73),b=pt(j+1,.73);
        face(masonry,[at(...a),at(...b),at(b[0],rise,b[2]),at(a[0],rise,a[2])],stucco);
        face(masonry,[at(...a),at(...b),at(...pt(j+1,-.38)),at(...pt(j,-.38))],brass);
      }
      solid([x+.5*span,3.54,front+.084],[.61,.12,.43],warm,lamps);
    }
    for(let j=0;j<=n;j++){
      const y=rise+pitch*j;
      band(outline(w+.56,d+1.35,.61,1),y-.24,.41,stucco,true);
      solid([0,y+.19,front+.59],[w+.88,.13,.46],limestone);
      if(j===0||j===n)continue;
      solid([0,y+.86,front+.53],[w-.28,.089,.092],iron);
      for(let x=-w*.49;x<w*.5;x+=.41)solid([x,y+.51,front+.53],[.051,.66,.05],iron);
    }
    const e=outline(w+.82,d+1.29,.49,1),cap=outline(w-3.1,d-3.8,.29,1);
    for(let i=0;i<e.length;i++){
      const j=(i+1)%e.length;
      const pos=(k,v)=>at(k[0],h+v,k[1]);
      face(masonry,[pos(e[i],.18),pos(e[j],.18),pos(cap[j],2.42),pos(cap[i],2.42)],patina);
    }
    band(cap,h+2.36,.27,brass,true);
    for(let i=0;i<count;i++){
      const x=span*(i+.5)-w*.5;
      solid([x,h+1.02,front-.61],[1.3,1.51,2.51],patina);
      solid([x,h+.94,front+.65],[.81,1.04,.073],i%3?iron:warm,i%3?masonry:lamps);
      solid([x,h+1.83,front-.59],[1.58,.18,2.89],patina);
    }
  }
  // Elliptical balconies follow a twisting plan. The lift core and its lit
  // vertical slot rise through the roof, producing a different silhouette.
  function crescent(l,w,d,n,seed){
    const {at,solid,windows,band,lamps}=l,pitch=3.11;
    const tint=seed%2?C("8c715c"):C("4b777a"),finish=seed%2?limestone:C("b5bfc4");
    const ring=(j,extra)=>Array.from({length:18},(_,i)=>{
      const a=i/18*TAU,t=j/n,bulge=.46*Math.cos(j*.46+seed+2*a);
      return [(w*.467+extra+bulge)*Math.cos(a),(d*.472+extra+bulge)*Math.sin(a)+.98*Math.sin(t*5.)];
    });
    for(let i=0;i<n;i+=2){
      windows(ring(i,-.31),i*pitch,Math.min(2,n-i),pitch,1.51,tint,seed+i);
      for(let j=i;j<Math.min(n,i+2);j++){
        const edge=ring(j,.76);
        band(edge,j*pitch,.21,finish,true);
        band(edge,j*pitch+.68,.098,iron);
      }
    }
    const h=pitch*n;
    band(ring(n,.74),h,.37,finish,true);
    band(ring(n,.746),h-.042,.088,seed%2?warm:blue,false,lamps);
    solid([-w*.27,h*.5+1,-d*.31],[w*.31,h+2,d*.4],tint);
    solid([-w*.43,h*.5+1.21,-d*.31],[.123,h+2.42,.21],warm,lamps);
    solid([0,h+.84,0],[w*.52,1.57,d*.48],roof);
  }
  function highrise(l,w,d,n,style,seed){
    const {solid,at,band,windows,lamps}=l,pitch=3.27;
    const c=[C("91a6b0"),C("465867"),C("af946e"),C("476f78")][style];
    const trim=[limestone,iron,brass,C("acbfc3")][style];
    const r=style===0?2.9:.46,steps=style===0?3:1;
    let y=0;
    const tiers=style===2||seed%5===0?[n]:n>13?[n-6,4,2]:n>6?[n-2,2]:[n];
    for(const floors of tiers){
      const ring=outline(w,d,r,steps),slab=outline(w+.39,d+.39,r+.18,steps);
      windows(ring,y,floors,pitch,style===2?2.6:1.75,c,seed);
      for(let i=0;i<floors;i+=style===0?2:4)band(slab,y+pitch*i,.24,trim);
      const fins=style===2?5:style===3?1:2;
      for(let j=-fins;j<=fins;j++){
        const x=j*(w*.5-r)/fins;
        const lip=style===2?1.08+2.83*(1.-Math.abs(j)/fins):0;
        solid([x,y+(floors*pitch+lip)*.5,d*.5+.08],[style===2?.22:.18,floors*pitch+lip,.48],trim);
      }
      y+=pitch*floors;
      band(slab,y-.32,.38,trim,true);
      if((style===1||n>18)&&seed%3!==0)band(slab,y-.45,.119,style===2?warm:blue,false,lamps);
      w*=.824;d*=.833;
    }
    solid([w*.13,y+1.2,-.12*d],[w*.58,2.41,d*.68],roof);
    if(n>=14&&seed%3!==0){
      const q=at(w*.1,y+7+style*2,0);
      pipe(l.masonry,[at(w*.1,y,0),q],.11,iron,5,2);
      box(lamps,q,[.32,.37,.31],C("f32f17"));
    }
  }
  function palm(b,p,h,seed){
    const rng=random(seed+583),dx=(rng()-.5)*h*.235;
    const top=add(p,[dx,h,.23]);
    Geo.tube(b,[[...add(p,[0,-.2,0]),.21],[...add(p,[dx*.61,h*.57,.12]),.15],[...top,.21]],
      {steps:11,sides:7,tint:(t,a)=>mul(C("826048"),(.64+.17*Math.cos(21*t)+.18*Math.cos(a*3)))});
    for(let i=0;i<13;i++){
      const a=i*2.3999,cs=Math.cos(a),sn=Math.sin(a),s=[-sn,0,cs],reach=(.28+.17*rng())*h;
      const frond=t=>add(top,[cs*reach*t,h*(Math.sin(t*2.87)*.139+(.21-i*.036)*t),sn*reach*t]);
      const c=blend(C("67743b"),C("273e2b"),i/13);
      for(let j=0;j<15;j++){
        const t=j/15,k=frond(t),q=frond(t+.083);
        const w=(.045+.128*Math.sin(t*3.1))*reach;
        for(const sign of [-1,1]){
          const leaf=add(frond(t+.17),add(mul(s,w*sign),[0,-w*(.36+.7*rng()),0]));
          face(b,[k,q,leaf,add(leaf,mul([cs,0,sn],-.012*reach))],mul(c,.68+.58*rng()));
        }
      }
    }
  }
  function create(T,bucket){
    const rng=random(0xdac0),range=(a,b)=>mix(a,b,rng());
    T.plants=[];
    const plant=(kind,p,h)=>T.plants.push({kind,p,h});
    // Hotels at the outer turns occupy real stone piers, separate from the
    // causeway. The long promenade is low enough to see the skyline behind it.
    function waterfront(x,z,angle,length,seed){
      const base=lot(bucket,x,z,angle,1.71),{at,solid,lamps,masonry}=base;
      solid([0,-1.16,0],[length,2.27,25],C("79746a"));
      solid([0,-.115,0],[length+.22,.22,25.33],edge);
      // Only the east pier is separated from the quay by open water.
      if(x>0){
        const gap=16,back=-12.38-gap*.5,u=-length*.38;
        solid([u,-.28,back],[5.3,.52,gap+.22],limestone);
        for(const side of [-1,1]){
          solid([u+side*2.52,.83,back],[.073,.08,gap+.26],iron);
          for(let i=0;i<gap;i+=2.6)
            solid([u+side*2.52,-.65,-12.47-i],[.11,3.04,.11],iron);
        }
      }
      for(let j=0;j<length-1;j+=6.3){
        const dx=j-length*.5+.65;
        solid([dx,-.58,12.67],[.41,2.43,.41],iron);
        solid([dx,.69,12.67],[.32,.132,.32],warm,lamps);
        if(j>2 && j<length-5){
          palm(masonry,at(dx,0,9.52),range(5.5,9.73),seed+Math.floor(j));
          solid([dx,.25,9.53],[1.68,.56,1.68],limestone);
          for(let k=0;k<4;k++)plant("bush",at(dx+.65*Math.sin(k*1.57),.48,9.54+.65*Math.cos(k*1.57)),.98);
        }
      }
      let j=0;
      for(let start=-length*.5+2;start<length*.5-11;j++){
        const hotel=j===1||j===5,w=hotel?19.5:range(9.7,13.7);
        if(start+w>length*.5)break;
        const [u,,v]=at(start+w*.5,0,range(-3.2,-1.46));
        const l=lot(bucket,u,v,angle,1.72),levels=2+(j+seed)%3;
        if(hotel)resort(l,w,12,levels+1,(seed+j)%6,true,plant);
        else Riviera.building(l.masonry,l.m,w,range(8,11),levels,(j+seed)%8,range,plant);
        start+=w+range(2.07,3.54);
      }
    }
    waterfront(338,91,TAU/4,96,1);
    waterfront(-111,198,TAU/2,112,4);
    waterfront(-363,101,-TAU/4,84,6);
    // Lay out blocks on the four banks. Vary the width of each parcel and
    // leave view corridors to the suspension bridge and the high ground.
    function district(x,z,angle,length,rows){
      const base=pose([x,0,z],angle);
      // Continuous land beneath every parcel. Split the quay into short
      // sections so the renderer can cull the far side of the harbour.
      const front=angle===0||angle===TAU/2?11:20;
      const depth=front+rows*20+5,span=length+32;
      const segments=Math.ceil(span/42),block=span/segments;
      for(let j=0;j<segments;j++){
        const [u,,v]=point(base,[block*(j+.5)-span*.5,0,0]);
        const {solid,lamps}=lot(bucket,u,v,angle,0);
        solid([0,-.49,front-depth/2],[block+.01,2.62,depth],C("615d56"));
        solid([0,.66,front],[block+.013,.29,.45],C("b9a789"));
        if(front===20)for(let k=0;k<5;k++){
          const dx=block*((k+.5)/5-.5);
          solid([dx,.12,front+.23],[.41,1.93,.44],iron);
          solid([dx,1.16,front+.23],[.32,.19,.32],warm,lamps);
        }
      }
      for(let row=0;row<rows;row++){
        let edge=-length/2+range(0,8),n=0;
        while(edge<length/2-12){
          const w=range(11.9,22.7),d=range(10.6,15.2);
          const along=edge+w/2;
          const [u,,v]=point(base,[along,0,-row*20+range(-1.3,1.3)]);
          edge+=w+range(3.64,8.52);n++;
          if((z<0&&v< -165&&u< -271&&row===0)||(v>200&&Math.abs(u+108)<70&&row===0))continue;
          const l=lot(bucket,u,v,angle,.83);
          const sky=.19+.81*noise(along*.017+4,row*.61+x);
          const levels=Math.round(3+row*2+sky*sky*range(6,23));
          if(!row&&n%4===0)resort(l,w,d,3+n%3,n,false,plant);
          else if(!row&&n%3===0)Riviera.building(l.masonry,l.m,w*.82,d,2+n%3,n,range);
          else {
            const style=Math.floor(rng()*4),seed=Math.floor(range(12,134));
            if(!row&&n%2===1&&seed%4!==1)arcade(l,w,d,2+seed%3,seed);
            else if(row===1&&seed%5===0)crescent(l,w,d,Math.min(19,levels+3),seed);
            else if(row===2&&seed%5===1)continue;
            else highrise(l,w,d,Math.max(4,Math.round(levels*(row===2?1.16:row?.91:.64))),style,seed);
          }
        }
      }
    }
    district(0,-232,0,722,3);district(0,230,TAU/2,716,3);
    district(386,16,TAU/4,345,3);district(-388,18,-TAU/4,348,3);
    for(const s of [-1,1])for(let i=0;i<47;i++){
      const p=[-348+i*15+range(-1,1),1.01,s>0?211:-216];
      if(p[2]>0&&Math.abs(p[0]+111)<66)continue;
      palm(bucket("village",p,88),p,range(5.2,10.43),613+i+s);
    }
  }
  globalThis.BayCity={create};
})();
