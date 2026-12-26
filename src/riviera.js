/* Lake Lume. The quay, houses and bell towers share one local coordinate system.
   X follows a facade, +Z faces the street, Y is measured from the pavement. */
(() => {
  "use strict";
  const {TAU,add,sub,mul,unit,cross,blend,random,mix,noise,color:C,point,pose,compose}=Geo;
  const {box,face,pipe}=CoachMesh;
  const stone=C("c7b9a1"), cornice=C("f6e6cb"), bronze=C("473b30"), iron=C("253436");
  const walls=["f6dfae","d98860","ebbc73","e7b59e","fff1d4","dba26a","e8d7b9","c87e5b"].map(C);
  const tiles=["af5235","974b37","d37b4e","bc6643","85503b"].map(C);
  const arcades=[[165,242],[421,511]];
  const onStreet=s=>arcades.some(([a,b])=>s>a-6 && s<b+6);
  function at(s,d,dy=0) {
    const p=Rally.road(s,d),v=sub(Rally.road(s+.4),Rally.road(s-.4));
    p[1]=Rally.road(s)[1]+dy;
    return pose(p,Math.atan2(v[2],v[0]));
  }

  // One material, tagged UV ranges. Coordinates count bays and storeys on the
  // plaster and metres on tiled roofs. Untagged cornices use plain limestone.
  const plaster=10,arcade=20,roof=40,quay=90,clock=100;
  function panel(b,m,points,tag,w,h,tint,top=w,shade=1) {
    const p=points.map(q=>point(m,q)),n=unit(cross(sub(p[1],p[0]),sub(p[2],p[0])));
    const k=b.vertex(p[0],n,mul(tint,shade),[tag,0]);
    b.vertex(p[1],n,mul(tint,shade),[tag+w,0]);
    b.vertex(p[2],n,tint,[tag+(w+top)*.5,h]);
    b.vertex(p[3],n,tint,[tag+(w-top)*.5,h]);
    b.triangle(k,k+1,k+2);b.triangle(k,k+2,k+3);
  }
  function sides(m,w,d,fn){
    for(let i=0;i<4;i++){
      const width=i%2?d:w,depth=i%2?w:d;
      fn(compose(m,pose([0,0,0],i*TAU/4)),width,depth*.5,i);
    }
  }
  function rect(b,m,width,z,y,h,tag,c,n=1,f=1,shade=1){
    const x=width/2;
    panel(b,m,[[-x,y,z],[x,y,z],[x,y+h,z],[-x,y+h,z]],tag,n,f,c,n,shade);
  }
  function hipped(b,m,w,d,y,rise,tint){
    const run=Math.min(w,d)*.41;
    box(b,[0,y-.115,0],[w,.185,d],bronze,m);
    sides(m,w,d,(t,u,z)=>{
      panel(b,t,[[-u/2,y,z],[u/2,y,z],[u/2-run,y+rise,z-run],[-u/2+run,y+rise,z-run]],
        roof,u,Math.hypot(run,rise),tint,u-2*run,.8);
    });
    box(b,[0,y+rise,0],[w-2*run+.09,.145,d-2*run+.09],mul(tint,.91),m);
  }
  function balcony(b,m,x,y,z,w,plant) {
    const front=z+.96;
    box(b,[x,y,z+.46],[w+.22,.19,1.11],stone,m);
    for(const h of [.22,.93])box(b,[x,y+h,front],[w,.056,.065],iron,m);
    for(const side of [-1,1]){
      box(b,[x+side*w/2,y+.93,z+.49],[.05,.063,.96],iron,m);
      box(b,[x+side*(w/2-.29),y-.20,z+.27],[.21,.35,.61],stone,m);
    }
    const bars=Math.round(w/.215);
    for(let j=0;j<=bars;j++)
      box(b,[x+w*(j/bars-.5),y+.51,front],[.034,.88,.037],iron,m);
    box(b,[x,y+.76,front+.13],[w*.68,.21,.26],C("995235"),m);
    for(let j=0;j<w*2;j++)plant("roses",point(m,[x+.65*w*(j/(Math.ceil(w*2)-1)-.5),y+.81,front+.14]),.44);
  }
  function canopy(b,m,x,y,z,w,c){
    const n=Math.round(w/.259),step=w/n;
    for(let i=0;i<n;i++){
      const a=x-w/2+i*step,d=a+step,t=i%2?cornice:c;
      face(b,[[a,y,z],[d,y,z],[d,y-.49,z+1.43],[a,y-.49,z+1.43]].map(q=>point(m,q)),t);
      face(b,[[a,y-.49,z+1.43],[d,y-.49,z+1.43],[d,y-.66,z+1.43],
        [(a+d)/2,y-.707,z+1.43],[a,y-.66,z+1.43]].map(q=>point(m,q)),mul(t,.87));
    }
    for(const a of [x-w*.42,x+w*.42])
      pipe(b,[[a,y-1.04,z],[a,y-.5,z+1.39]].map(q=>point(m,q)),.029,iron,4,1);
  }
  function arch(b,m,x,z,w,step){
    const h=step*.502,rx=w*.348,ry=step*.348;
    const rim=(i,grow,d=.135)=>point(m,[x+(rx+grow)*Math.cos(i*Math.PI/12),
       h+(ry+grow)*Math.sin(i*Math.PI/12),z+d]);
    for(let i=0;i<12;i++){
      face(b,[rim(i,0),rim(i+1,0),rim(i+1,.137),rim(i,.137)],i%3===0?stone:cornice);
      face(b,[rim(i,0),rim(i+1,0),rim(i+1,0,0),rim(i,0,0)],stone);
    }
    for(let a of [-1,1]){
      const px=x+a*(rx+.067);
      box(b,[px,h/2,z+.067],[.134,h,.136],cornice,m);
      box(b,[px,h,z+.091],[.264,.146,.18],stone,m);
      box(b,[px,.166,z+.093],[.243,.33,.19],stone,m);
    }
    box(b,[x,h+ry+.08,z+.101],[.23,.27,.216],stone,m);
  }
  // The front of each inn has its own floor height, roof pitch and bay rhythm.
  function building(b,m,w,d,levels,style,range,plant=null){
    const close=!!plant,step=range(2.87,3.32),eaves=levels*step;
    const stucco=walls[style%walls.length],roofTint=tiles[(style*3+levels)%tiles.length];
    sides(m,w,d,(t,width,z,i)=>{
      const bays=Math.max(2,Math.round(width/(close?2.98:2.63)));
      const open=(style%3!==2||!i);
      rect(b,t,width,z,0,step,open?arcade:plaster,mul(stucco,.94),bays,1,.63);
      rect(b,t,width,z,step,eaves-step,plaster,stucco,bays,levels-1);
      if(!close)return;
      for(const side of [-1,1]){
        box(b,[side*(width*.5-.134),eaves/2,z+.035],[.258,eaves,.13],stone,t);
        if(i===0)box(b,[side*(width*.5-.22),eaves/2,z+.16],[.085,eaves,.08],bronze,t);
      }
      if(i===2||i===3)return;
      for(let j=0;j<bays;j++){
        const x=((j+.5)/bays-.5)*width;
        if(open)arch(b,t,x,z,width/bays,step);
        if(open && (i===0||style%2) && style%4!==1)
          canopy(b,t,x,step*.884,z,width/bays*.90,style%2?C("a03524"):C("23625b"));
        for(let f=1;f<levels;f++){
          box(b,[x,(f+.181)*step,z+.079],[1.41,.111,.226],cornice,t);
          if((j+style+i)%2===0 && f===1+(style%2) && f<levels)
            balcony(b,t,x,f*step+.20,z,Math.min(2.03,width/bays-.32),plant);
        }
      }
    });
    box(b,[0,step,0],[w+.24,.21,d+.24],stone,m);
    box(b,[0,eaves-.31,0],[w+.31,.22,d+.31],cornice,m);
    hipped(b,m,w+.83,d+.83,eaves,Math.min(2.7,d*range(.19,.33)),roofTint);
    const ch=[-.26*w,eaves+.98,d*.175];
    box(b,ch,[.69,2.86,.72],mul(stucco,.85),m);
    box(b,add(ch,[0,1.45,0]),[.96,.19,.97],bronze,m);
    if(!close)return;
    for(let x=-w*.5;x<=w*.5;x+=.58)box(b,[x,eaves-.252,d/2+.19],[.105,.19,.41],bronze,m);
    for(let i=0;i<2;i++)box(b,[w*.29+i*.39,eaves+1.67,-.91],[.23,2.14,.29],bronze,m);
  }

  function belfry(b,m,height,style){
    const w=4.65,z=w/2;
    box(b,[0,height/2,0],[w,height,w],C("ebce9e"),m);
    for(const y of [.55,height*.44,height-4.22,height-.21]){
      box(b,[0,y,0],[w+.47,.39,w+.47],stone,m);
      box(b,[0,y+.204,0],[w+.24,.1,w+.24],bronze,m);
    }
    sides(m,w,w,(t,_,depth)=>{
      rect(b,t,w-.52,depth+.015,.22,height-4.1,quay,C("f7deb4"));
      rect(b,t,2.68,depth+.03,height-7.47,2.68,clock,cornice);
      rect(b,t,w-.7,depth+.03,height-3.96,3.28,arcade,cornice,2);
      const bellFrame=compose(t,pose([0,height-3.96,0]));
      for(const dir of [-1,1])arch(b,bellFrame,dir*(w-.7)*.25,depth+.031,(w-.7)*.5,3.28);
      for(let side of [-1,1]){
        box(b,[side*(z-.16),height*.5,z],[.31,height,.16],stone,t);
        box(b,[side*(z-.46),height-2.16,z+.08],[.23,3.42,.21],cornice,t);
      }
      box(b,[0,height-2.17,z+.08],[.22,3.41,.24],cornice,t);
      box(b,[0,height*.31,z+.035],[.49,1.77,.08],iron,t);
    });
    const crown=style%2?[[0,3.36],[.79,2.39],[1.26,2.44],[2.11,2.19],[3.77,.83],[4.31,.59],[4.86,.15]]:
      [[0,3.50],[1.23,2.26],[1.45,2.18],[7,.10]];
    const spire=style%2?C("568078"):C("4c5957");
    const n=style%2?12:4;
    for(let k=1;k<crown.length;k++)for(let j=0;j<n;j++){
      const pt=(l,i)=>{const [h,r]=crown[l],a=(i+.5)*TAU/n;
        return point(m,[r*Math.cos(a),height+h,r*Math.sin(a)]);};
      face(b,[pt(k-1,j),pt(k-1,j+1),pt(k,j+1),pt(k,j)],spire);
    }
    const top=height+crown.at(-1)[0];
    box(b,[0,top+.72,0],[.10,1.75,.10],bronze,m);
    box(b,[0,top+1,0],[1.09,.086,.086],bronze,m);
    box(b,[0,top+.09,0],[.47,.48,.47],C("dfae4c"),m);
  }

  // A rough, tapered crown with small sprays breaking its silhouette.
  function cypress(b,p,h,seed,plant){
    const r=h*(.089+.039*noise(seed,1.72)),tint=blend(C("21402c"),C("566631"),noise(seed,7.3));
    box(b,add(p,[0,h*.11,0]),[r*.32,h*.28,r*.32],C("534131"));
    const at=(v,u,gain)=>{
      const a=TAU*u,dx=Math.cos(a),dz=Math.sin(a);
      const e=noise(dx*3.5+seed,dz*1.71+v*12);
      const w=r*(.66+.49*e)*gain*(Math.sin(Math.PI*v)**.49)*(1.38-.9*v);
      return {p:add(p,[dx*w+.17*r*v*v,h*(.082+.925*v),dz*w]),
        c:mul(tint,(.52+.78*e)*(.69+.5*v)),n:unit([dx,.18+.49*v,dz])};
    };
    b.surface(16,9,(v,u)=>at(v,u,plant ? .83 : 1),{wrapV:true});
    if(plant)for(let k=0;k<88;k++){
      const v=.046+.885*k/88,a=at(v,k*.382,.78);
      plant("spray",a.p,h*(.067+.075*noise(k,seed))*(1-v*.63));
    }
    for(let k=0;k<92;k++){
      const v=.09+.77*Geo.hash(k,seed),u=Geo.hash(seed,k);
      const a=at(v,u,1.19);
      face(b,[at(v-.047,u-.054,.85).p,at(v-.04,u+.057,.88).p,a.p,
        at(v+.105,u,1.14).p],a.c,a.n);
    }
  }
  // Continuous promenade with closed stone abutments against the hillside.
  function promenade(bucket,plant,range) {
    for(const [start,end] of arcades){
      const place=(s,d,h)=>{
        const p=Rally.road(s,-d);
        p[1]=Rally.road(s)[1]+h;
        return p;
      };
      for(const s of [start,end]){
        const b=bucket("village",Rally.road(s));
        panel(b,pose(),[place(s,8.3,-8),place(s,13.2,-8),place(s,13.2,-.26),place(s,8.3,-.26)],quay,1,1,stone,1,.65);
      }
      for(let s=start;s<end;s+=2){
        const q=Math.min(end,s+2),b=bucket("village",Rally.road(s));
        const p=(d,y)=>[place(s,d,y),place(q,d,y)];
        function strip(d,y,x,z,c) { face(b,[...p(d,y),...p(x,z).reverse()],c); }
        strip(8.3,-.26,13.2,-.26,C("b4a48e"));
        strip(8.3,-.26,8.3,-8,stone);
        strip(13.2,-.26,13.2,-8,stone);
        strip(8.44,-.26,8.44,.28,stone);
        strip(8.37,.28,8.76,.28,cornice);
        strip(8.76,.28,8.76,-.28,stone);
        strip(8.76,.12,10.14,.12,C("524c32"));
        strip(10.14,.12,10.14,-.26,stone);
        for(let j=0;j<4;j++){
          const pos=mix(s,q,(j+.5)/4);
          plant("bush",place(pos,9.87,.09),range(.62,1.04));
          if(j%2===0)plant("bloom",place(pos,9.48,.09),range(.74,1.19));
          if(j%2===1)plant("roses",place(pos,9.16,.12),range(.52,.92));
        }
        if((s-start)%12===0){
          const m=at(s,-9.21,-.26);
          box(b,[0,.28,0],[.41,.62,.41],iron,m);
          box(b,[0,2.07,0],[.112,4.22,.112],iron,m);
          box(b,[0,3.84,0],[.43,.12,.43],iron,m);
          box(b,[0,4.18,0],[.44,.61,.44],C("ffdf92"),m);
          for(let i of [-1,1])for(let j of [-1,1])
            box(b,[i*.204,4.19,j*.204],[.039,.66,.039],iron,m);
          box(b,[0,4.55,0],[.57,.13,.57],iron,m);
          box(b,[0,4.72,0],[.26,.21,.26],iron,m);
        }
      }
    }
    for(const [s,w,d,n,id] of [[172,10,8,2,2],[187,12,8,3,5],[202,9,7,2,7],[215,10,8,3,4],
      [231,9,8,2,0],[430,11,9,3,4],[444,12,8,3,1],[458,10,9,2,6],[475,12,8,4,2],[489,10,7,3,7],[503,9,8,2,3]]){
      const m=at(s,-(12.35+d/2),-.255),b=bucket("village",Rally.road(s));
      sides(m,w+.78,d+1.18,(t,width,z)=>rect(b,t,width,z,-15.2,15.19,quay,stone,1,1,.53));
      box(b,[0,-.091,0],[w+.89,.18,d+1.54],stone,m);
      building(b,m,w,d,n,id,range,plant);
    }
    const ch=at(170,-29.2,-8.35);
    const b=bucket("village",Rally.road(170));
    sides(ch,9,8,(t,width,z)=>rect(b,t,width,z,-9,9,quay,stone,1,1,.46));
    box(b,[0,-.11,0],[9.27,.26,8.3],cornice,ch);
    belfry(b,ch,15.64,1);
    for(let j=0;j<3;j++)cypress(b,point(ch,[-3.36,0,3.27-j*2.88]),5.18+j*1.18,125+j);
    let i=0;
    for(const s of [166,179,196,209,222,240,422,437,452,466,468,483,496,509]){
      cypress(bucket("village",Rally.road(s)),point(at(s,-11.46,-.35),[0,0,0]),range(6,11),++i,plant);
    }
  }
  // Concentric stone terraces keep every facade above the water. Streets
  // on the rim follow the ellipse rather than a rectangular city grid.
  function islands(bucket,tree,range){
    let seed=401;
    for(const [x,z,r,h,id] of [[-21,-276,47,9,0],[139,-329,48,18,1],[365,35,55,16,2],[-310,212,43,9,3]]){
      const b=bucket("village",[x,0,z],112);
      const quayRock=bucket("crag",[x,0,z],112);
      const shore=(a,f,y)=>[x+r*f*Math.cos(a),y,z+r*f*.69*Math.sin(a)];
      const level=f=>1.56+h*(1-f*f);
      for(let i=0;i<40;i++){
        const a=TAU*i/40,e=TAU*(i+1)/40;
        const span=(f,y)=>[shore(a,f,y),shore(e,f,y)];
        const [px,,pz]=shore(a,1.005,-.3);
        Stoneworks.block(quayRock,px,-.35,pz,range(.88,2.07),range(.44,1.49),seed++,C("776f62"),8);
        for(const [f,next,top,bottom] of [[1,.66,1.5,-1.3],[.66,.33,level(.63),1.4],[.33,0,level(.32),level(.63)-.1]]){
          const m=pose();
          panel(b,m,[...span(f,bottom),...span(f,top).reverse()],quay,1,1,stone,1,.49);
          face(b,[...span(f,top),...span(next,top).reverse()],C("8a8a5b"));
          face(b,[...span(f*1.007,top+.08),...span(f*.973,top+.08).reverse()],cornice);
        }
      }
      for(const [f,count,y] of [[.816,22,1.51],[.486,13,level(.63)]]){
        for(let j=0;j<count;j++){
          const a=TAU*(j+id*.42)/count,p=shore(a,f,y);
          if((j*7+id)%6===2 || (j===0&&f<.6)){
            tree(p[0],y-.31,p[2],range(5.7,10.1));
            cypress(b,add(p,[2.11,0,.76]),range(7.8,11.68),seed++);
            continue;
          }
          const gap=Math.hypot(...sub(shore(a+.5*TAU/count,f,y),shore(a-.5*TAU/count,f,y)));
          const m=pose(p,Math.atan2(Math.sin(a),.69*Math.cos(a))-TAU/4);
          const w=gap*range(.73,.925),d=r*.119;
          building(b,m,w,d,range(0,1)<.32?2:3,Math.floor(range(0,8)),range);
          if(j%2===1)cypress(b,point(m,[w/2+.82,0,d*.33]),range(5.8,10.3),seed++);
        }
      }
      const top=level(.32),tower=pose([x-3.7,top,z],-.21);
      belfry(b,tower,13+id*1.14,id);
      building(b,pose([x+4.7,top,z],.21),9.6,10.24,2,4,range);
      for(let i=0;i<8;i++){
        const p=shore(TAU*i/8,.974,1.53);
        cypress(b,p,range(4.7,8.49),seed++);
      }
    }
  }
  function boats(bucket,range){
    for(const [x,z] of [[-115,-224],[-70,-240],[-43,-223],[22,-212],[78,-302],[242,-241],[333,-156],
        [-325,-125],[-302,-156],[-61,281],[115,243],[103,116],[-17,258]]){
      const b=bucket("boat",[x,0,z],96),h=range(8.4,12.3);
      const m=pose([x,0,z],range(-.69,.47),0,range(-.14,.09)),pt=q=>point(m,q);
      b.surface(13,11,(u,v)=>{
        const f=u**1.8,w=1.34*(.66+.47*Math.sin(u*Math.PI)-.63*f),a=v*Math.PI;
        return {p:pt([h*.806*(u-.5),.71+.26*f-1.15*Math.sin(a),w*Math.cos(a)]),
          c:v<.051||v>.949?C("45372c"):v<.126||v>.874?C("f8efda"):C("1d4151")};
      });
      box(b,[-.53,.71,0],[h*.43,.35,1.51],C("cec8bc"),m);
      box(b,[-.55,.95,0],[h*.33,.22,1.32],iron,m);
      box(b,[-.55,1.11,0],[h*.34,.13,1.47],cornice,m);
      pipe(b,[pt([0,.6,0]),pt([0,h,0])],.053,bronze,5,2);
      for(const side of [-1,1]){
        const tip=pt([side*.07,h*(side>0?.95:.82),0]);
        pipe(b,[tip,pt([side*.381*h,.7,0])],.015,bronze,3,2);
        b.surface(7,10,(u,v)=>{
          const move=u*(1-v),edge=move*h*(side>0?.335:.385);
          return {p:pt([side*(.096+edge),mix(1.49+.38*u,h*(side>0?.95:.82),v),
             edge*.19+.105*h*(1-v)*Math.sin(u*Math.PI)]),
            c:mix(1.49+.38*u,h*(side>0?.95:.82),v)>h*.79&&side>0?C("b74a32"):
              mul(C(side>0?"fffae9":"d8dfdf"),.93+.05*Math.cos(v*45))};
        });
      }
    }
  }
  function build(bucket,tree,plant){
    const rng=random(5865),range=(a,b)=>mix(a,b,rng());
    islands(bucket,tree,range);
    promenade(bucket,plant,range);
    boats(bucket,range);
  }
  globalThis.Riviera={onStreet,build,building};
})();
