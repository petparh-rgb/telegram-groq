/** Authored volumes for domestic, office, shopping and civic locations. */
const THEMES = {
 home:[0x393136,0x846856,0xfaab6b,0x6a3645], office:[0x303341,0x444c5c,0x59d5db,0x264f68],
 mall:[0x343646,0x6b5d77,0xdb95bf,0x684d85], cityhall:[0x52473b,0xa38965,0xffd294,0x6b383d],
 businesscenter:[0x283641,0x597282,0xf1dfbd,0x556b7c],businesscenteroffice:[0x382d2a,0x826b57,0xffddb4,0x685846],
 modelagency:[0x332f38,0x755762,0xffd5e0,0x664259],
 hotel:[0x43383b,0x806952,0xffd294,0x644940], bank:[0x273b3e,0x436969,0x76e1cc,0x2a7667],
};
const VENUES = {
 home:"townhouse",homehall:"hall",homeliving:"living",homekitchen:"kitchen",homebedroom:"bedroom",homebathroom:"bath",homebalcony:"balcony",
 hotel:"lobby",hotelroom:"bedroom",office:"quarter",officelobby:"lobby",officework:"desks",officemeeting:"conference",officebreak:"break",officerestroom:"wash",
 mall:"mallway",mallatrium:"atrium",mallshops:"shop",mallfood:"food",mallcinema:"cinema",mallparking:"garage",mallprivatelounge:"lounge",mallrestroom:"mallwash",
 cityhall:"civic",bank:"bank",businesscenter:"lobby",businesscenteroffice:"desks",modelagency:"lobby",modelagencystudio:"fashionstudio",
};
const family = id=>Object.keys(THEMES).find(k=>id.startsWith(k));
export const homeWorkVenueIds=Object.freeze(Object.keys(VENUES));

function makeStage(T,theme) {
 const [tile,wall,glow,accent]=theme;
 const group=new T.Group(), bins=new Map(), dummy=new T.Object3D();
 const geos={
   box:new T.BoxGeometry(1,1,1),
   cylinder:new T.CylinderGeometry(.5,.5,1,12),
   sphere:new T.SphereGeometry(.5,12,8),
 };
 function shape(geo,color,x,y,z,w,h,d,yaw=0,light=false,rx=0,rz=0){
   const key=geo+":"+color+":"+light;
   if(!bins.has(key))bins.set(key,{geo,color,light,matrices:[]});
   dummy.position.set(x,y,z);dummy.scale.set(w,h,d);dummy.rotation.set(rx,yaw,rz);
   dummy.updateMatrix();bins.get(key).matrices.push(dummy.matrix.clone());
 }
 const box=(...a)=>shape("box",...a), col=(...a)=>shape("cylinder",...a), bulb=(...a)=>shape("sphere",...a);
 function build(){
   for(const {geo,color,light,matrices} of bins.values()){
     const mat=light?new T.MeshBasicMaterial({color,toneMapped:false})
       :new T.MeshStandardMaterial({color,roughness:.72,metalness:.06});
     const mesh=new T.InstancedMesh(geos[geo],mat,matrices.length);
     matrices.forEach((m,i)=>mesh.setMatrixAt(i,m));mesh.instanceMatrix.needsUpdate=true;
     group.add(mesh);
   }
   for (const [name,geo] of Object.entries(geos))if(![...bins.values()].some(b=>b.geo===name))geo.dispose();
 }
 const line=(x,y,z,w,h,d,yaw)=>box(glow,x,y,z,w,h,d,yaw,true);
 function stage({exterior=false,back="panels",ceiling=true}={}){
   box(tile,0,-.085,0,15,.17,14);
   for(let p=-6;p<=6;p+=1.5){
     box(0x2b2b35,p,.001,0,.014,.006,13.8);
     box(0x2b2b35,0,.002,p,14.8,.008,.014);
   }
   if(exterior){
     box(0x344256,0,1.1,-6.7,14,.14,.12);
     for(const x of [-7,-5,-3,-1,1,3,5,7])box(0x263344,x,.57,-6.7,.1,1.15,.1);
     skyline();
     for(const x of [-6.6,6.6]){box(0x354053,x,1.7,-3.6,.18,3.4,.18);bulb(0xffe0b2,x,3.55,-3.6,.33,.32,.33,0,true);}
     return;
   }
   box(wall,0,2.1,6.9,15,4.2,.19);
   box(wall,-7.42,2.1,0,.18,4.2,14);
   box(wall,7.42,2.1,0,.18,4.2,14);
   box(0x252832,0,.21,-6.85,15,.42,.18);
   if(ceiling)box(0x292a35,0,4.28,0,15,.16,14);
   for(const x of [-7.27,7.27]){
     line(x,3.76,0,.025,.042,13.7);
     for(const z of [-4.6,0,4.6])box(accent,x,1.88,z,.17,3.73,.27);
   }
   if(back==="view"){
     skyline();
     for(const x of [-7,-4.7,-2.35,0,2.35,4.7,7])box(0x252b37,x,2.1,-6.82,.095,4.2,.18);
     box(0x333746,0,2.53,-6.82,14.8,.08,.17);
     line(0,4.04,-6.68,14.5,.04,.05);
   }else{
     box(wall,0,2.11,-6.9,15,4.22,.19);
     for(const x of [-6,-4,-2,0,2,4,6])box(accent,x,2.2,-6.74,1.67,3.1,.08);
     line(0,3.87,-6.62,14.35,.04,.05);
   }
   for(const x of [-4,0,4])line(x,4.09,0,2.16,.045,.086);
 }
 function skyline(){
   for(let i=0;i<13;i++){
     const x=-17+i*2.7,z=-12-(i%3)*1.8,h=3.1+(i*17%8)*.72;
     box([0x282e48,0x243b53,0x323d57][i%3],x,h/2-.5,z,1.9,h,1.7);
     for(let fl=1;fl<h-1;fl+=.67)for(const d of [-.54,0,.56])
       if((Math.round(fl*10)+i+Math.round(d*10))%4!==0)
         box(i%3===0?0xffba70:0x769bc5,x+d,fl,z+.856,.23,.17,.025,0,true);
   }
 }
 const fx=(x,z)=>[x,z], oak=0x9b6144, linen=0xc4b099, dark=0x252731, metal=0x665d65;
 function table(x,z,w=2,d=1,colr=oak){
   box(colr,x,.79,z,w,.16,d);
   for(const dx of [-.42,.42])for(const dz of [-.36,.36])box(dark,x+dx*w,.37,z+dz*d,.09,.75,.09);
 }
 function round(x,z,w=1.1,colr=oak){
   col(colr,x,.76,z,w,.14,w);col(metal,x,.38,z,.16,.71,.16);col(dark,x,.045,z,w*.5,.087,w*.5);
 }
 function chair(x,z,t=accent,back=-1){
   box(t,x,.48,z,.63,.17,.6);
   box(t,x,.82,z+back*.27,.64,.65,.13);
   for(const dx of [-.23,.23])for(const dz of [-.22,.22])box(dark,x+dx,.23,z+dz,.06,.47,.06);
 }
 function sofa(x,z,w=2.6,t=accent){
   box(dark,x,.17,z,w,.24,.92);
   box(t,x,.39,z,w,.28,1.05);box(t,x,.73,z-.49,w,.62,.22);
   for(const dx of [-w*.46,w*.46])box(t,x+dx,.57,z,.22,.35,1.05);
   for(const dx of [-w*.24,0,w*.24])box(t,x+dx,.56,z+.18,w*.22,.11,.58);
 }
 function rug(x,z,w,d,t=accent){box(t,x,.02,z,w,.025,d);for(const dz of [-d*.41,d*.41])box(glow,x,.035,z+dz,w*.82,.008,.02);}
 function plant(x,z,s=1){
   col(0x925c45,x,.26*s,z,.54*s,.53*s,.54*s);
   col(0x475840,x,.72*s,z,.04*s,.88*s,.04*s);
   for(let n=0;n<6;n++){
     const a=n*Math.PI/3;
     bulb(n%2?0x487565:0x2f6055,x+Math.cos(a)*.25*s,(.94+n%3*.13)*s,z+Math.sin(a)*.25*s,.47*s,.35*s,.43*s);
   }
 }
 function shelf(x,z,w=1.8,h=2.4,t=oak){
   box(dark,x,h/2,z-.29,w,h,.12);
   for(const dx of [-w/2,w/2])box(t,x+dx,h/2,z,.085,h,.6);
   for(let n=0;n<5;n++)box(t,x,.13+n*(h-.2)/4,z,w,.072,.63);
 }
 function books(x,z,w=1.6){
   shelf(x,z,w);
   for(let row=0;row<4;row++)for(let n=0;n<7;n++){
     const h=.23+((n+row*3)%4)*.045;
     box([0x7d4d62,0x846e49,0x596a70,0x496255][(n+row)%4],x+(n-3)*w/8,.18+row*.55+h/2,z+.11,.12,h,.31);
   }
 }
 function picture(x,y,z,w=1.35,h=.94){
   box(0xc29d69,x,y,z,w+.14,h+.14,.12);
   box(0x2f545d,x,y,z+.08,w,h,.015);
   box(accent,x-w*.15,y+h*.06,z+.095,w*.58,h*.43,.01);
   box(0xb58a6d,x+w*.16,y-h*.17,z+.102,w*.35,h*.24,.01);
 }
 function console(x,z,w=2,t=oak){
   box(t,x,.51,z,w,1.02,.58);
   box(dark,x,1.03,z,w+.16,.12,.68);
   for(const dx of [-.31,.31])box(metal,x+w*dx,.71,z+.303,.21,.045,.034);
 }
 function cabinet(x,z,w=1.34,h=2.33,t=oak){
   box(t,x,h/2,z,w,h,.67);
   box(dark,x,h/2,z+.34,.016,h*.91,.032);
   for(const dx of [-.088,.088])box(metal,x+dx,h*.52,z+.36,.024,.22,.033);
 }
 function fixture(x,z,type){
   if(type==="toilet"){
     box(linen,x,.64,z-.29,.54,.88,.25);
     bulb(linen,x,.36,z+.13,.59,.56,.73);
     col(0xeee2d5,x,.565,z+.13,.51,.063,.63);
   }else{
     console(x,z,1.32,0x817e79);
     bulb(0xe4dbd9,x,1.055,z+.07,.75,.15,.45);
     box(metal,x,1.27,z-.13,.055,.34,.052);
     box(metal,x,1.41,z-.04,.055,.07,.26);
     box(0x94a9b8,x,1.99,z-.29,1.11,1.03,.044);
     line(x,2.53,z-.24,1.2,.055,.048);
   }
 }
 function shower(x,z){
   box(0xb6abaa,x,.075,z,1.6,.15,1.43);
   for(const dx of [-.78,.78])box(0x41616e,x+dx,1.18,z,.07,2.32,1.43);
   box(0x607a83,x,1.18,z-.71,1.6,2.32,.055);
   box(metal,x,1.71,z-.64,.062,1.16,.062);
   box(metal,x,2.29,z-.41,.062,.06,.49);
   col(metal,x,2.26,z-.17,.25,.06,.25);
 }
 function screen(x,z,w=1.03,h=.55,y=1.2){
   box(dark,x,y,z,w,h,.14);
   box(0x3f7881,x,y,z+.082,w*.86,h*.77,.019,0,true);
   line(x,y-.27,z+.084,w*.35,.016,.018);
 }
 function pillar(x,z,colr=linen,h=3.65){
   col(colr,x,h/2,z,.47,h,.47);
   box(colr,x,.13,z,.68,.26,.68);
   box(colr,x,h-.1,z,.7,.21,.7);
 }
 function lamp(x,z,t=glow,y=2.5){
   col(dark,x,(4.1+y)/2,z,.023,4.1-y,.023);
   col(t,x,y,z,.58,.13,.58,0,true);
 }
 function parkcar(x,z,t=accent){
   box(t,x,.59,z,1.78,.44,3.3);
   box(dark,x,.97,z-.18,1.48,.5,1.55);
   box(0x547581,x,1.03,z+.57,1.35,.31,.05);
   for(const dx of [-.91,.91])for(const dz of [-1.04,1.04])box(dark,x+dx,.25,z+dz,.18,.51,.52);
   for(const dx of [-.64,.64]){box(0xffc48d,x+dx,.58,z+1.66,.25,.1,.041,0,true);box(0xb83f58,x+dx,.6,z-1.66,.28,.1,.041,0,true);}
 }
 function bench(x,z,w=2,t=accent){
   box(t,x,.53,z,w,.14,.43);
   for(const dx of [-w*.37,w*.37])box(dark,x+dx,.25,z,.13,.5,.38);
 }
 function post(x,z){col(metal,x,.51,z,.13,1.02,.13);bulb(glow,x,1.04,z,.2,.2,.2);}
 function rail(x1,x2,z,t=metal){
   for(let x=x1;x<=x2+.01;x+=1.1)col(t,x,.53,z,.066,1.06,.066);
   box(t,(x1+x2)/2,1.04,z,x2-x1,.072,.085);
 }
 return {box,col,bulb,line,build,stage,table,round,chair,sofa,rug,plant,shelf,books,picture,console,cabinet,
  fixture,shower,screen,pillar,lamp,parkcar,bench,post,rail,oak,linen,dark,metal,glow,accent,group};
}

export function createHomeWorkVenue(T,loc){
 const id=typeof loc?.id==="string"?loc.id:"";
 if(!Object.hasOwn(VENUES,id))return null;
 const use=VENUES[id], district=family(id), theme=THEMES[district];
 const S=makeStage(T,theme);
 const {box,col,bulb,line,stage,table,round,chair,sofa,rug,plant,shelf,books,picture,console,cabinet,fixture,shower,
   screen,pillar,lamp,parkcar,bench,post,rail,oak,linen,dark,metal,glow,accent,group}=S;
 const exterior=["townhouse","quarter","balcony"].includes(use);
 stage({exterior,back:["living","bedroom","lobby","desks","conference","atrium","civic","bank"].includes(use)?"view":"panels"});
 switch(use){
 case "townhouse":
   box(0x92725e,0,2.38,-5.7,8.5,4.73,.42);box(0x4e3b46,0,4.78,-5.75,9.12,.2,.72);
   box(dark,0,1.02,-5.45,1.53,2.04,.18);box(0x715048,0,1.05,-5.32,1.19,2.1,.17);
   for(const x of [-3.02,3.02])for(const y of [1.35,3.29]){
     box(dark,x,y,-5.41,1.69,1.39,.15);box(0xffc989,x,y,-5.31,1.5,1.21,.06,0,true);
     box(metal,x,y,-5.26,.055,1.24,.05);box(metal,x,y,-5.26,1.53,.055,.05);
   }
   for(const x of [-3.8,3.8]){plant(x,-4.8,1.3);line(x,2.37,-5.3,.14,.33,.14);}
   for(let n=0;n<3;n++)box(0x89736e,0,.045+n*.077,-4.9-n*.24,2.1,.09+n*.15,.38);
   rug(0,-2.48,1.4,4.0,0x6c5960);
   break;
 case "hall":
   for(const x of [-3.8,-1.9,0,1.9,3.8]){
     box(0xab7858,x,1.22,-6.55,1.3,2.44,.19);
     box(metal,x+.44,1.09,-6.39,.16,.06,.07);
   }
   console(-4,-5.2,2.1);fixture(2.4,-5.9,"basin");bench(4,-4.7,1.4,oak);
   rug(0,0,1.5,9.9,0x8c534e);plant(-5.4,-5.7);
   break;
 case "living":
   sofa(-2.1,-5.09,3.2,0x795260);sofa(2.1,-5.09,3.2,0x85626b);
   round(0,-4.27,1.27);rug(0,-3.9,5.9,4.9,0x5e4351);
   console(4.75,-4.46,2.55);screen(4.75,-4.49,2.35,1.17,1.62);books(-5.62,-5.6);plant(5.5,-5.8,1.4);
   lamp(0,-3.8,0xffd5a7,2.85);
   break;
 case "kitchen":
   for(let n=-5;n<=5;n++){
     cabinet(n,-6.41,.84,2.76,n%2?0x88785e:0x989079);
     box(0x343841,n,.97,-5.88,1.02,.1,.63);
   }
   table(0,-4.72,3.45,1.2,0xad9890);
   for(const x of [-1.1,0,1.1])chair(x,-4.02,0x90614e,1);
   bulb(0x965751,-.64,.94,-4.74,.34,.17,.34);box(dark,1,.92,-4.79,.58,.09,.44);
   lamp(0,-4.5,0xffc091);
   break;
 case "bedroom":
   box(oak,0,.26,-5.33,2.45,.49,2.57);box(linen,0,.55,-5.33,2.42,.24,2.57);
   box(accent,0,.68,-5.03,2.44,.095,1.84);box(oak,0,.95,-6.52,2.62,1.88,.18);
   for(const x of [-.63,.63])bulb(0xdac6b4,x,.71,-6.07,.91,.26,.5);
   for(const x of [-2.06,2.06]){console(x,-5.93,1);col(glow,x,1.35,-5.82,.36,.33,.36,0,true);}
   rug(0,-3.2,3.7,3.4);cabinet(-4.42,-6.07,1.61,2.55);
   break;
 case "bath":
   shower(3.64,-5.52);fixture(-3.13,-5.83,"basin");fixture(-.3,-5.83,"basin");
   box(0xada5aa,0,.28,-4.65,2.04,.38,.8);box(0xc4b5b4,0,.48,-4.65,2.08,.14,.84);
   bench(4.62,-4.4,1.12,linen);plant(-4.86,-5.74);
   break;
 case "balcony":
   rail(-6.43,6.43,-5.96,metal);round(0,-4.71,1.34);chair(-1.16,-4.93,0x654b52);chair(1.16,-4.93,0x654b52);
   for(const x of [-5.47,-3.72,3.72,5.47])plant(x,-5.50,1.07);
   for(const x of [-5.2,-2.6,0,2.6,5.2])line(x,2.65,-5.83,.1,.16,.1);
   break;
 case "quarter":
   for(const x of [-5.1,0,5.1]){
     box(0x425368,x,3.36,-6.1,4.56,6.72,.69);
     for(const dx of [-1.65,-.55,.55,1.65])for(let n=1;n<7;n++){
       box(n%3?0x668396:0xe6b993,x+dx,n*.91,-5.73,.7,.57,.047,0,n%3===0);
     }
     box(0x234759,x,1.07,-5.69,1.8,2.14,.14);line(x,2.22,-5.59,2.22,.06,.09);
   }
   bench(-3.6,-4.73,2.05);bench(3.6,-4.73,2.05);
   break;
 case "lobby":
   console(0,-4.91,4.72,0x476879);
   line(0,1.02,-4.57,4.55,.053,.045);
   for(const x of [-5.25,5.25]){pillar(x,-4.93,0x798795);plant(x,-3.81,1.14);}
   sofa(-3,-5.9,2.22,0x395467);sofa(3,-5.9,2.22,0x395467);
   lamp(0,-4.49,0xa9dfe1,2.75);
   break;
 case "desks":
   for(const x of [-4.65,-1.55,1.55,4.65]){
     table(x,-4.82,1.94,.97,0x7d7575);screen(x,-4.98);chair(x,-4.04,0x52636c,1);
     box(dark,x,.88,-4.64,.49,.032,.17);
   }
   books(-3.6,-6.3,2);books(3.6,-6.3,2);plant(0,-6,1.24);
   break;
 case "fashionstudio":
   box(0xe4cdd5,0,1.58,-6.34,6.1,3.35,.20);
   box(0xd2aaba,0,.13,-3.95,2.38,.26,4.7);
   for(const x of [-3.44,3.44]){
     pillar(x,-4.88,0x443746,2.65);
     line(x,2.53,-4.62,.83,.44,.10);
     round(x,-6.14,1.19);chair(x,-5.7,0xa46e83,2);
   }
   for(const x of [-2.4,0,2.4])lamp(x,-3.82,0xffe6ee,2.93);
   break;
 case "conference":
   table(0,-4.65,4.18,1.44,0x8e6959);
   for(const x of [-1.63,-.55,.55,1.63]){chair(x,-5.66,0x465b68);chair(x,-3.69,0x465b68,1);}
   screen(0,-6.58,2.89,1.45,2.47);
   for(const x of [-1.3,0,1.3])lamp(x,-4.55,0xffdda8,2.81);
   break;
 case "break":
   sofa(-2.9,-5.15,3.38,0x416d6e);round(-2.95,-3.85);console(2.22,-5.89,2.98,0x837167);
   box(dark,2.68,1.38,-5.86,.50,.61,.41);box(0x81d0bc,2.68,1.46,-5.637,.28,.17,.036,0,true);
   round(3.18,-4.73,1.24);chair(4.24,-4.78,0x7f5a66);plant(-5.18,-5.68,1.3);picture(0,2.28,-6.58,1.76,1.2);
   break;
 case "wash":
 case "mallwash":
   for(let n=0;n<3;n++)fixture(-4.4+n*1.45,-5.76,"basin");
   for(const x of [1.3,2.92,4.54]){
     box(accent,x,1.24,-5.92,1.51,2.48,.14);fixture(x,-5.4,"toilet");
     box(metal,x+.55,1.12,-4.82,.13,.054,.088);
     box(0x525b66,x+.78,1.2,-5.33,.075,2.41,1.2);
   }
   if(use==="mallwash")line(0,3.35,-6.53,11.3,.08,.08);
   break;
 case "mallway":
   for(const x of [-5,-1.7,1.7,5]){
     box(0x306171,x,1.68,-6.6,2.89,3.35,.25);
     box(0xaa8492,x,1.92,-6.42,2.61,2.37,.16);
     box(dark,x,1.3,-6.28,1.95,1.72,.21);
     line(x,3.19,-6.22,2.41,.11,.07);
   }
   bench(-4.25,-4.61);bench(4.25,-4.61);plant(0,-5.41,1.5);
   for(const x of [-5,-2.5,0,2.5,5])lamp(x,-4.52,0xffd7b4,3.19);
   break;
 case "atrium":
   for(const x of [-5.82,5.82])pillar(x,-5.3,0x938292);
   for(const z of [-6.07,-5.77]){
     box(oak,0,2.26,z,10.48,.2,.59);
     rail(-5.18,5.18,z,0x978494);
   }
   for(let n=0;n<12;n++){
     const a=n*Math.PI/6;
     col(0xf0cedc,Math.cos(a)*1.2,3.41,Math.sin(a)*1.2,.17,.18,.17,0,true);
   }
   col(0x55666a,0,.016,-4.7,2.48,.025,2.48);
   for(const x of [-4.25,4.25])plant(x,-4.71,1.63);
   break;
 case "shop":
   for(const x of [-4.7,-2.2,2.2,4.7]){shelf(x,-5.93,1.81,2.43);
     for(let n=0;n<4;n++)for(const d of [-.55,.08,.63])box([0x936a7c,0x75849f,0xae8f72][(n+(x>0?1:0))%3],x+d,.32+n*.5,-5.78,.35,.3,.36);
   }
   console(0,-4.72,1.61,0x7f5b75);
   picture(0,2.57,-6.63,1.15,.93);
   break;
 case "food":
   for(const x of [-4.3,0,4.3]){
     console(x,-5.91,3.28,0x7a6475);screen(x,-6.15,2.54,.55,2.18);
     round(x,-4.38,1.14,0xa37579);chair(x-.83,-3.64,0x605070,1);chair(x+.83,-3.64,0x605070,1);lamp(x,-4.51,0xffcfa9);
   }
   break;
 case "cinema":
   box(0x191724,0,2.21,-6.52,9.08,3.5,.18);
   box(0x7686a2,0,2.25,-6.39,7.93,2.87,.06,0,true);
   for(const x of [-4.61,4.61])box(0x783c58,x,2.17,-6.35,.46,3.65,.21);
   for(const z of [-3.9,-2.62,4.71])for(const x of [-5.4,-4.22,4.22,5.4])chair(x,z,0x793c59,1);
   for(const x of [-6.05,6.05])line(x,.024,0,.06,.027,9.84);
   break;
 case "garage":
   for(const x of [-5.56,5.56]){
     pillar(x,-4.16,0x666671);parkcar(x,-5.11,x<0?0x435f73:0x8f5266);
     for(const d of [-.98,.98])line(x+d,.023,-4.77,.028,.017,3.62);
   }
   box(0x6c5164,0,1.47,-6.08,3.8,2.93,.11);
   line(0,2.93,-5.98,4.23,.11,.1);
   break;
 case "lounge":
   sofa(-2.25,-4.92,3.22,0x6a4874);sofa(2.25,-4.92,3.22,0x6a4874);
   round(-1.84,-3.73,1.17,0xa78478);round(1.84,-3.73,1.17,0xa78478);
   rug(0,-3.4,6.14,4.27,0x57416d);picture(0,2.6,-6.58,2.26,1.24);
   for(const x of [-4.7,0,4.7])lamp(x,-4.67,0xd7b5ee,2.9);
   break;
 case "civic":
   for(const x of [-5.27,-3.26,3.26,5.27])pillar(x,-4.85,0xc0a37b);
   console(0,-5,4.41,0x987247);line(0,1.03,-4.6,4.3,.055,.042);
   col(0xce9e62,0,2.97,-6.56,1.04,.13,1.04,0,false,Math.PI/2);
   box(0xbd8f61,0,3.92,-5.09,10.65,.29,.29);
   rug(0,0,2.14,10.33,0x733e4a);
   for(const x of [-4.16,4.16]){plant(x,-3.61,1.1);lamp(x,-4.03,0xffd395,2.81);}
   break;
 case "bank":
   console(0,-4.98,7.14,0x306e60);
   line(0,1.15,-4.58,7.05,.072,.066);
   for(const x of [-2.94,-.98,.98,2.94]){
     box(0x648f8d,x,1.61,-4.84,1.79,1.08,.07);
     box(metal,x-.93,1.59,-4.82,.08,1.12,.088);
     line(x,2.21,-4.80,.72,.066,.094);
   }
   for(const x of [-4.05,4.05])for(const z of [-3.68,-2.7])post(x,z);
   for(const x of [-5.34,5.34])plant(x,-5.54,1.44);
   break;
 }
 S.build();
 group.name="City venue "+id;
 return {group,camera:{radius:3.72,targetY:.94},style:district==="cityhall"||district==="bank"?"formal":use==="bedroom"?"home":district==="home"?"home":"casual"};
}
