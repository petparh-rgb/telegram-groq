import {createGymRoom} from "./room.js";

export const LEISURE_VENUE_IDS=Object.freeze([
  "cafe","cafehall","cafecounter","cafewindow","cafepatio","cafeprivateroom","caferestroom",
  "restaurant","restlobby","resthall","restterrace","restbar","restprivatehall","restroom",
  "gym","reception","gymlounge","gymcardio","gymweights","gymstudio","gymchanging","gymshower","gymrestroom",
  "nightclub","clubfoyer","clubcloakroom","clubdance","clubbar","clublounge","clubvip","clubhall",
  "clubrestroom","clubstallone","clubstalltwo","clubstallthree","stripclub",
]);

// Each exact ID describes a real layout before any resident is rendered. The
// named styles are cosmetic only: never reveal who is actually in a venue.
const layouts={
  cafe:["coffee","counter",0xc69059],cafehall:["coffee","bistro",0xc69059],
  cafecounter:["coffee","espresso",0xd99351],cafewindow:["coffee","windowTables",0xa1b9cc],
  cafepatio:["coffee","patio",0xbed392],cafeprivateroom:["coffee","cafeSalon",0xc1aa72],
  caferestroom:["tile","wash",0xa5bc8d],
  restaurant:["dining","restaurant",0xd79057],restlobby:["dining","maitre",0xbd8854],
  resthall:["dining","banquet",0xbda577],restterrace:["dining","terrace",0xd9b47d],
  restbar:["dining","restaurantBar",0xcb965b],restprivatehall:["dining","privateDining",0xe1b079],
  restroom:["tile","wash",0xd9aa95],
  reception:["fitness","gymDesk",0x7ae2ce],gymlounge:["fitness","gymLounge",0x7cabda],
  gymcardio:["fitness","cardio",0x75beda],gymweights:["fitness","weights",0xf4a96b],
  gymstudio:["fitness","studio",0xca9ae1],gymchanging:["tile","lockers",0x60b5b4],
  gymshower:["tile","showers",0x8ebec8],gymrestroom:["tile","wash",0x7abeca],
  nightclub:["night","entrance",0xe098ff],clubfoyer:["night","foyer",0x81d9c8],
  clubcloakroom:["night","cloak",0xd178b1],clubdance:["night","dance",0x71a1fd],
  clubbar:["night","clubBar",0xb49bff],clublounge:["night","clubLounge",0xd284d0],
  clubvip:["night","vip",0xeea66a],clubhall:["night","corridor",0x8a9ce4],
  clubrestroom:["tile","wash",0xb69ce1],clubstallone:["tile","stall",0x84b9c9],
  clubstalltwo:["tile","stall",0xcca1ac],clubstallthree:["tile","stall",0xbb9ada],
  stripclub:["cabaret","cabaret",0xf2a99d],
};
const palette={
  coffee:[0x302a2b,0x4d3025,0xa87251,0x5d4141],
  dining:[0x282e2e,0x393435,0x8c644c,0x4a373a],
  fitness:[0x303743,0x354451,0x71868b,0x3e5960],
  tile:[0x374852,0x465862,0x899aa1,0x315563],
  night:[0x232333,0x312c47,0x6f496d,0x4b294f],
  cabaret:[0x2d2330,0x452a39,0x9a6074,0x6b344a],
};
const gymLike=new Set(["reception","gymlounge","gymcardio","gymweights","gymstudio","gymchanging","gymshower","gymrestroom"]);

export function createLeisureVenue(THREE, place={}){
  const id=place?.id;
  if(id==="gym")return {group:createGymRoom(THREE),camera:{radius:3.85,targetY:0.92},style:"sport"};
  if(typeof id!=="string"||!Object.hasOwn(layouts,id))return null;
  const [family,variant,accent]=layouts[id];
  const [floor,wall,wood,cloth]=palette[family];
  const group=new THREE.Group();
  group.name="Leisure:"+id;
  const batches=new Map(), dummy=new THREE.Object3D();
  const geo={
    box:new THREE.BoxGeometry(1,1,1),
    cyl:new THREE.CylinderGeometry(.5,.5,1,12),
    taper:new THREE.CylinderGeometry(.35,.5,1,12),
    ball:new THREE.SphereGeometry(.5,11,8),
  };
  function add(shape,x,y,z,w,h,d,color,opts={}){
    const glow=opts.glow===true,metal=opts.metal===true,op=opts.op??1;
    const k=shape+"|"+color+"|"+glow+"|"+metal+"|"+op;
    if(!batches.has(k))batches.set(k,{shape,color,glow,metal,op,items:[]});
    const arr=batches.get(k).items;
    arr.push([x,y,z,w,h,d,opts.ry??0,opts.rx??0,opts.rz??0]);
  }
  const b=(...a)=>add("box",...a), c=(...a)=>add("cyl",...a);
  const t=(...a)=>add("taper",...a), s=(...a)=>add("ball",...a);
  const brass=0xcb9b6b, trim=0x1d2027, white=0xe0d4c6, foliage=0x476853;
  const exterior=["patio","terrace"].includes(variant);
  const stalls=variant==="stall";
  const fW=stalls?11.8:15.4, fD=stalls?11.7:14.6;
  const hw=fW/2,hd=fD/2, height=exterior?3:4.15;
  const pane={op:.22};
  const glow={glow:true};
  function glowBar(x,y,z,w,h,d,color=accent){b(x,y,z,w,h,d,color,glow);}
  function rail(){
    for(let x=-hw+.5;x<hw;x+=1.35)b(x,.53,-hd+.15,.055,1.08,.055,trim);
    b(0,1.08,-hd+.12,fW,.07,.07,brass);
    b(0,.27,-hd+.13,fW,.04,.05,trim);
    for(const a of [-1,1]){
      b(a*(hw-.16),1.08,0,.07,.07,fD,brass);
      for(let z=-hd;z<hd;z+=1.65)b(a*(hw-.16),.53,z,.05,1.08,.07,trim);
    }
  }
  function windowStrip(){
    for(let x=-hw+.65;x<hw;x+=1.43){
      b(x,2.29,-hd+.1,1.38,2.46,.04,0x62a4c0,pane);
      b(x-.7,2.29,-hd+.14,.045,2.52,.07,trim);
    }
    for(const y of [1.01,2.52,3.55])b(0,y,-hd+.13,fW,.055,.064,trim);
  }
  function skyline(){
    for(let ix=0;ix<14;ix++){
      const x=-19+ix*2.85,z=-11.2-(ix%3)*1.6,h=2.3+(ix*7%8)*.7;
      b(x,h/2-.65,z,2.25,h,1.3,ix%2?0x223447:0x2f4861);
      for(let r=1;r<Math.floor(h/.65);r++)for(let q=0;q<2;q++){
        if((ix+r+q)%4!==0)glowBar(x+(q-.5)*.8,r*.62-.42,z+.655,.27,.15,.016,(ix+r)%2?0xa9d2dc:0xfacb93);
      }
    }
  }
  function lamp(x,z,drop=.42){
    b(x,height-drop*.5,z,.025,drop,.025,brass);
    t(x,height-drop,z,.42,.18,.42,trim);
    c(x,height-drop-.094,z,.28,.02,.28,accent,glow);
  }
  function plant(x,z,scale=1){
    t(x,.24*scale,z,.51*scale,.48*scale,.51*scale,0x786052);
    for(let i=0;i<5;i++){
      const a=i/5*Math.PI*2;
      s(x+Math.sin(a)*.18*scale,(.63+(i%2)*.13)*scale,z+Math.cos(a)*.18*scale,.26*scale,.46*scale,.19*scale,i%2?0x648568:foliage,{rz:(i-2)*.39});
    }
  }
  function sofa(x,z,w=2.2,a=0,col=cloth){
    const p=(u,v)=>[x+Math.cos(a)*u+Math.sin(a)*v,z-Math.sin(a)*u+Math.cos(a)*v];
    b(x,.28,z,w,.37,.86,col,{ry:a});
    const [bx,bz]=p(0,-.36);b(bx,.66,bz,w,.60,.25,col,{ry:a});
    for(const k of [-1,1]){
      const [ax,az]=p(k*(w/2-.10),0);b(ax,.55,az,.19,.38,.82,col,{ry:a});
      const [lx,lz]=p(k*(w/2-.28),.3);b(lx,.09,lz,.10,.18,.10,brass,{ry:a});
    }
  }
  function chair(x,z,a=0,col=wood){
    b(x,.46,z,.44,.07,.45,col,{ry:a});
    const ox=Math.sin(a)*-.19,oz=Math.cos(a)*-.19;
    b(x+ox,.72,z+oz,.43,.45,.07,col,{ry:a});
    for(const u of [-.14,.14])for(const v of [-.13,.13]){
      b(x+u*Math.cos(a)+v*Math.sin(a),.21,z-u*Math.sin(a)+v*Math.cos(a),.047,.42,.047,trim,{ry:a});
    }
  }
  function table(x,z,w=1.1,form="round",cover=wood){
    const a=form==="round"?c:b;
    a(x,.77,z,w,.07,w*.93,cover);
    c(x,.37,z,.11,.73,.11,trim);
    c(x,.03,z,.51,.055,.51,trim);
  }
  function setting(x,z,rot=.0){
    c(x,.824,z,.24,.028,.24,white);
    c(x+.22,.885,z-.04,.068,.13,.068,accent);
    b(x-.16,.83,z,.017,.024,.20,brass,{ry:rot,metal:true});
  }
  function smallTable(x,z,linen=false){
    table(x,z,1.17,"round",linen?white:wood);
    chair(x-.72,z,Math.PI*.5,linen?cloth:wood);chair(x+.72,z,-Math.PI*.5,linen?cloth:wood);
    setting(x,z-.19); setting(x,z+.20);
  }
  function bar(x,z,w,col=wood,coffee=false){
    b(x,.56,z,w,1.12,.84,col);
    b(x,1.15,z,w+.14,.10,.97,0x29272e);
    glowBar(x,.93,z+.431,w*.92,.038,.02);
    for(let xx=-w*.4;xx<=w*.4+.1;xx+=.86){
      c(x+xx,.40,z+.98,.09,.78,.09,trim);
      c(x+xx,.80,z+.98,.32,.06,.32,col);
    }
    const back=z-.85;
    for(const y of [1.24,1.80,2.35]){
      b(x,y,back,w,.048,.3,col);
      for(let i=0;i<Math.floor(w*3);i++){
        const sx=x-w*.46+i*.31,yh=.15+(i%3)*.035;
        if(coffee){c(sx,y+.075,back,.11,.13,.11,i%2?white:accent);}
        else{
          c(sx,y+yh*.5,back,.11,yh,.105,[0x548477,0x93603d,0x7365b4][i%3]);
          c(sx,y+yh+.036,back,.047,.061,.049,brass);
        }
      }
    }
    if(coffee){
      b(x+.56,1.40,z-.15,.83,.43,.42,0x879397,{metal:true});
      b(x+.56,1.45,z+.081,.63,.24,.045,trim);
      glowBar(x+.65,1.49,z+.107,.13,.045,.009,0x93e2b9);
      for(const q of [-1,1])c(x+.58+q*.17,1.23,z+.18,.115,.09,.115,white);
      b(x-1.10,1.33,z+.02,.47,.29,.45,0x657584,pane);
      b(x-1.10,1.20,z+.02,.51,.04,.49,wood);
    }
  }
  function doorway(x,z,w=1.4){
    b(x,1.30,z,w,2.60,.11,0x24212c);
    b(x-w/2,1.5,z+.075,.07,2.75,.09,brass);b(x+w/2,1.5,z+.075,.07,2.75,.09,brass);
    b(x,2.74,z+.075,w+.11,.07,.09,brass);
    glowBar(x,2.94,z+.09,w*.55,.061,.035);
  }
  function lockers(x,z,n,color){
    for(let i=0;i<n;i++){
      const xx=x+i*.46;
      b(xx,1.1,z,.445,2.15,.42,color);
      b(xx,1.1,z+.216,.410,1.95,.026,i%2?wood:color);
      b(xx+.11,1.02,z+.239,.032,.24,.03,brass);
      for(let k=0;k<3;k++)b(xx,1.83-k*.043,z+.238,.21,.019,.012,trim);
    }
  }
  function sink(x,z,col=white){
    b(x,.64,z,.83,.90,.48,wood);
    b(x,.93,z+.06,.84,.105,.52,col);
    c(x,1.035,z+.06,.46,.13,.36,col);
    c(x,1.103,z+.065,.37,.024,.29,0x778893);
    b(x,1.17,z-.12,.04,.22,.035,brass);
    b(x,1.27,z-.075,.047,.035,.16,brass);
    b(x,1.66,z-.245,.71,.72,.034,0x93b3c6);
    glowBar(x,2.05,z-.216,.75,.035,.04);
  }
  function toilet(x,z){
    b(x,.60,z-.29,.46,.53,.22,white);c(x,.26,z,.29,.51,.34,white);
    s(x,.47,z+.05,.48,.26,.56,white);
    c(x,.60,z+.06,.43,.043,.48,white);
    c(x,.624,z+.07,.31,.013,.35,0x60727d);
  }
  function shower(x,z,number){
    b(x,.055,z+.56,1.31,.10,1.45,0x77868e);
    for(const sign of [-1,1]){
      b(x+sign*.655,1.08,z+.63,.055,2.16,1.53,0x7ba4ae,{op:.39});
      b(x+sign*.655,1.04,z+1.40,.035,2.08,.045,trim);
    }
    b(x,2.07,z+1.4,1.36,.06,.055,trim);
    b(x,1.49,z+.021,.04,.93,.045,brass);
    b(x,1.94,z+.19,.045,.045,.37,brass);
    c(x,1.923,z+.38,.30,.043,.30,brass);
    c(x,.042,z+.67,.21,.027,.21,trim);
    if(number%2===0)b(x+.604,1.42,z-.02,.21,.40,.05,white);
  }
  function treadmill(x,z,a=0){
    b(x,.145,z,1.11,.25,1.98,trim,{ry:a});
    b(x,.28,z-.06,.82,.055,1.72,0x434755,{ry:a});
    for(let v=-.7;v<=.7;v+=.19)b(x,.315,z+v,.78,.010,.025,0x697280,{ry:a});
    for(const sign of [-1,1]){
      b(x+sign*.43,.72,z-.76,.087,.99,.09,wood,{rx:.10});
      b(x+sign*.44,1.11,z-.42,.06,.067,.71,trim);
    }
    b(x,1.21,z-.71,.88,.25,.20,trim,{rx:-.24});
    glowBar(x,1.26,z-.60,.33,.083,.012,0x84e4d8);
  }
  function barbell(x,y,z,w=1.14){
    c(x,y,z,w,.042,.042,0x9eabb3,{rz:Math.PI*.5});
    for(const d of [-1,1]){
      c(x+d*(w*.39),y,z,.31,.07,.31,trim,{rz:Math.PI*.5});
      c(x+d*(w*.46),y,z,.23,.055,.23,0x515669,{rz:Math.PI*.5});
    }
  }
  function salon(x,z,special=false){
    sofa(x,z-.85,2.55,0,special?0x614457:cloth);
    sofa(x-1.8,z+.13,1.18,Math.PI*.5);
    sofa(x+1.8,z+.13,1.18,-Math.PI*.5);
    b(x,.37,z,1.20,.09,.66,wood);
    for(const a of [-1,1])b(x+a*.43,.17,z,.06,.32,.06,brass);
    s(x,.51,z,.18,.19,.19,brass);
  }

  b(0,-.12,0,fW,.24,fD,floor);
  const grid=stalls?.9:1.35;
  for(let x=-hw+.45;x<hw;x+=grid)b(x,.003,0,.013,.006,fD,trim);
  for(let z=-hd+.35;z<hd;z+=grid)b(0,.003,z,fW,.006,.013,trim);
  if(exterior){rail();skyline();}
  else {
    b(0,height+.055,0,fW,.11,fD,trim);
    for(const sign of [-1,1]){
      b(sign*(hw+.055),height/2,0,.11,height,fD,wall);
      b(sign*(hw-.015),.15,0,.039,.30,fD,wood);
    }
    if(["windowTables","bistro","counter","restaurant","banquet","cardio"].includes(variant)){
      b(0,.48,-hd+.04,fW,.96,.08,wall);windowStrip();skyline();
    }else{
      b(0,height*.5,-hd+.045,fW,height,.09,wall);
      for(let x=-hw+.38;x<hw;x+=family==="tile"?1.1:.50)
        b(x,1.89,-hd+.101,.045,3.71,.045,wood);
    }
    b(0,height*.5,hd+.043,fW,height,.09,wall);
    for(const sign of [-1,1]){
      glowBar(sign*(hw-.42),height-.10,0,.040,.035,fD*.93);
      glowBar(sign*(hw-.06),height-.70,0,.055,.023,fD*.92,brass);
    }
  }

  const rear=-hd+1.13;
  switch(variant){
    case "counter":bar(-1.6,rear,5.1,wood,true);smallTable(4.85,-3.95);plant(hw-.72,-1.7);lamp(-1,rear);break;
    case "bistro":for(const a of [-1,1]){for(const z of [-4.7,-1.8,1.6,4.7])smallTable(a*(hw-2),z);plant(a*(hw-.72),rear);lamp(a*4.6,-4.7);}break;
    case "espresso":bar(0,rear,7.35,wood,true);b(-hw+.52,.53,-1,.58,1.06,5.7,wood);for(const y of [1.18,1.74,2.27])b(-hw+.62,y,-1,.31,.085,5.7,wood);lamp(-2,rear);lamp(1.7,rear);break;
    case "windowTables":for(let x=-5.4;x<6;x+=2.7){smallTable(x,rear+.54);lamp(x,rear);plant(x+1.12,-hd+.76,.8);}break;
    case "patio":for(const a of [-1,1])for(const z of [-4.9,-1.65,2.9]){const x=a*(hw-1.65);smallTable(x,z);c(x,1.52,z,.042,2.85,.042,trim);t(x,2.52,z,1.83,.18,1.83,0x9c8170);plant(a*(hw-.54),z+.68,.72);}break;
    case "cafeSalon":salon(0,rear);plant(-hw+.6,rear);plant(hw-.7,rear);for(const x of [-4,0,4])lamp(x,rear,.6);break;
    case "restaurant":smallTable(-4.9,-4.8,true);smallTable(4.9,-4.8,true);bar(0,rear,4.6,wood);for(const x of [-4.9,0,4.9])lamp(x,rear,.64);break;
    case "maitre":doorway(0,-hd+.15,2.1);b(2.4,.62,-5.7,1.42,1.23,.57,wood);b(2.4,1.24,-5.7,1.48,.093,.65,brass);b(2.5,1.33,-5.65,.45,.063,.30,white,{rz:.14});sofa(-4.4,-5.62,2.15);lamp(-4.5,-5.3);plant(5.5,-5.8,1.5);break;
    case "banquet":for(const a of [-1,1])for(const z of [-4.72,-1.55,1.54,4.62]){const x=a*5.5;smallTable(x,z,true);lamp(x,z,.69);}break;
    case "terrace":for(const a of [-1,1])for(const z of [-4.7,0,4.62])smallTable(a*5.47,z,true);
      for(const a of [-1,1])for(let x=-hw+.28;x<hw;x+=.5)glowBar(x,3.04-((x/8)**2)*.6,a*5.2,.085,.084,.085,0xffcf9a);break;
    case "restaurantBar":bar(.65,rear,7.28,wood);salon(-5.3,4.0);for(const x of [-2,1,4])lamp(x,rear,.83);break;
    case "privateDining":b(0,.73,rear+1,4.2,.10,1.55,white);for(const x of [-1.56,-.52,.52,1.56]){chair(x,rear+1.99,0,cloth);chair(x,rear+.05,Math.PI,cloth);setting(x,rear+1.35);setting(x,rear+.63);}for(const a of [-1,1]){b(a*1.6,.35,rear+1,.10,.71,1.3,wood);lamp(a*1.62,rear+1,.65);}plant(-6.3,rear);plant(6.3,rear);break;
    case "gymDesk":doorway(-4.9,-hd+.17,1.69);b(.4,.60,rear,5.1,1.2,1.30,wood);b(.4,1.25,rear,5.2,.11,1.34,trim);glowBar(.4,.84,rear+.659,4.86,.06,.022);for(const x of [-1.2,1.94]){b(x,1.49,rear,.46,.30,.05,trim,{rx:.12});glowBar(x,1.49,rear+.033,.41,.247,.015);}plant(5.87,rear);break;
    case "gymLounge":salon(.02,rear,true);b(-5.5,1.23,rear,.82,2.44,.63,0x526372);glowBar(-5.5,1.35,rear+.327,.55,1.54,.02,0x88c8df);b(5.75,.78,rear,.69,1.54,.47,0x457087);s(5.75,1.55,rear,.45,.50,.40,0x6a9da9);break;
    case "cardio":for(let x=-5.5;x<=5.7;x+=1.81)treadmill(x,rear+.30);for(const a of [-1,1])glowBar(a*6.6,3.82,-2,.14,.026,6.6);break;
    case "weights":for(let x=-5.76;x<=5.7;x+=2.85){
      for(const side of [-.57,.57])b(x+side,1.19,rear-.1,.104,2.38,.11,wood);
      b(x,2.34,rear-.1,1.38,.10,.14,wood);barbell(x,1.46,rear+.14,1.48);b(x,.42,rear+.63,.52,.11,1.39,cloth);b(x,.21,rear+.63,.12,.43,1.08,trim);
    }
    for(const y of [.53,.84]){b(-hw+.60,y,.2,.56,.052,5.64,wood);for(let z=-2.2;z<2.8;z+=.52)barbell(-hw+.54,y+.10,z,.42);}break;
    case "studio":for(let x=-6.1;x<6.2;x+=1.11){b(x,1.91,-hd+.13,1.03,2.59,.036,0x98aab6,{metal:true});glowBar(x,3.27,-hd+.17,.96,.049,.048);}
      for(const a of [-1,1])for(const z of [-3.9,-.85,2.5])b(a*4.75,.016,z,1.28,.026,2.23,a===1?accent:cloth);
      b(0,1.09,-hd+.28,fW*.82,.075,.069,wood);break;
    case "lockers":lockers(-5.8,rear,25,0x526877);for(const a of [-1,1]){b(a*5.79,.49,-2.6,.49,.078,4.2,wood);for(const z of [-4,-1])b(a*5.79,.25,z,.08,.51,.077,trim);}break;
    case "showers":for(let i=0;i<5;i++)shower(-4.7+i*2.35,-hd+.39,i);b(-hw+.62,.49,-1.7,.50,.087,3.7,wood);for(let y of [1.10,1.58,2.16]){b(hw-.63,y,rear,.57,.068,2.16,wood);for(let j=0;j<4;j++)b(hw-.64,y+.09,rear-.64+j*.36,.37,.13,.31,white);}break;
    case "wash":{
      const authored={
        caferestroom:{sink:[-4.9,-3.45],cabins:[2.27,4.31],panel:0x5c806b},
        restroom:{sink:[-5.62,-3.75,-1.89],cabins:[2.12,4.68],panel:0x805b64},
        gymrestroom:{sink:[-5.87,-4.47,-3.07,-1.67],cabins:[1.0,2.59,4.16,5.75],panel:0x496b7f},
        clubrestroom:{sink:[-5.05,-2.66],cabins:[.87,2.66,4.63],panel:0x655385},
      }[id];
      for(const x of authored.sink)sink(x,rear);
      for(const x of authored.cabins){b(x+.65,1.1,rear+.38,.062,2.1,1.68,authored.panel);b(x,1.08,rear+1.13,1.12,2.05,.049,authored.panel);b(x+.38,1.0,rear+1.16,.038,.13,.025,brass);}
      if(id==="caferestroom")plant(.27,rear,1.22);
      if(id==="restroom"){lamp(-4.7,rear,.6);lamp(-2.78,rear,.6);lamp(-.91,rear,.6);}
      if(id==="gymrestroom")b(6.51,.49,-1.85,.49,.078,3.54,wood);
      if(id==="clubrestroom")glowBar(0,2.42,-hd+.14,6.75,.071,.053,0xda95e5);
      break;
    }
    case "stall":{
      const n=["clubstallone","clubstalltwo","clubstallthree"].indexOf(id);
      b(0,1.38,-hd+.52,3.7,2.76,.12,cloth);glowBar(0,2.76,-hd+.61,3.5,.034,.044);
      toilet((n-1)*.92,-hd+1.06);sink(n===1?-2.25:2.27,-hd+.92);
      for(const q of [-1,1])b(q*2.46,1.14,-hd+.95,.044,2.27,1.63,wood);
      break;
    }
    case "entrance":doorway(0,rear,3.45);for(const a of [-1,1]){b(a*3.35,1.47,rear,1.94,2.94,.18,cloth);glowBar(a*3.35,2.98,rear+.111,2.04,.063,.033);plant(a*5.6,rear);}glowBar(0,3.49,rear+.16,3.55,.105,.07);break;
    case "foyer":doorway(0,-hd+.20,2.36);for(const a of [-1,1]){sofa(a*4.82,rear,2.03,0);lamp(a*4.82,rear,.61);b(a*4.61,.011,-4.23,2.97,.018,1.71,0x4a405d);}break;
    case "cloak":bar(0,rear,6.21,wood,true);for(const x of [-5.62,5.62])for(let j=0;j<5;j++){b(x,1.78,-3.1+j*.29,.037,.32,.036,brass);b(x,1.58,-3.1+j*.29,.27,.053,.12,brass);b(x,1.07,-3.1+j*.29,.34,.82,.20,[0x444854,0x74535e,0x814958][j%3]);}break;
    case "dance":for(let i=-3;i<=3;i++)for(let j=-3;j<=3;j++)glowBar(i*1.06,.011,j*1.06,1.02,.010,1.02,(i+j+16)%2?0x493972:0x3d466f);
      b(0,.41,rear,4.25,.84,1.20,trim);glowBar(0,.70,rear+.618,4.25,.10,.037);
      for(const a of [-1,1]){b(a*2.8,1.0,rear,.72,2.0,.62,trim);for(let y of [.43,1.26])c(a*2.8,y,rear+.317,.47,.041,.47,wood,{rx:Math.PI*.5});}
      for(let z=-4.9;z<4.9;z+=1.29)glowBar(0,3.9,z,11.7,.041,.17);break;
    case "clubBar":bar(0,rear,8.35,wood);for(const x of [-3.8,-1.3,1.3,3.8])lamp(x,rear,.68);break;
    case "clubLounge":salon(-4.2,rear,true);salon(4.2,rear,true);glowBar(0,2.6,-hd+.2,2.15,.116,.06);plant(0,rear);break;
    case "vip":salon(0,rear,true);for(const a of [-1,1]){for(let i=0;i<10;i++)b(a*(2.45+i*.29),1.95,-hd+.18,.26,3.90,.17,i%2?0x694258:0x7b5065);lamp(a*4.85,rear,.62);}glowBar(0,3.14,-hd+.36,3.5,.059,.046,0xecc88d);break;
    case "corridor":doorway(0,-hd+.20,1.46);for(const a of [-1,1])for(let z=-5.8;z<5.7;z+=1.7){
      b(a*5.8,1.95,z,.15,3.9,.45,wood);glowBar(a*5.70,2.08,z,.074,2.94,.16);b(a*5.7,.052,z,.15,.10,.62,trim);
    }break;
    case "cabaret":
      c(0,.34,rear,4.6,.67,2.80,0x4f2e43);
      for(let x=-4.6;x<=4.6;x+=.29)b(x,1.91,-hd+.22,.25,3.83,.30,Math.round((x+4.6)/.29)%2?0x6c2c49:0x552138);
      for(const a of [-1,1]){b(a*2.58,1.84,rear-.56,.14,3.68,.22,brass);b(a*4.85,.62,rear+.8,1.36,.07,.57,wood);sofa(a*5.56,2,2.33,a*Math.PI*-.5,cloth);}
      glowBar(0,3.59,rear-.55,5.24,.088,.12,0xec99a6);
      glowBar(0,.085,rear+1.16,2.67,.042,.064,0xea9db1);
      for(let x=-1.38;x<1.6;x+=.61)c(x,3.67,rear+.28,.21,.21,.21,accent,glow);
      break;
  }

  // Distinct deterministic materials and geometry signatures. No untrusted
  // location names, image URLs, placeholder photos, or network activity enter.
  for(const entry of batches.values()){
    const useBasic=entry.glow;
    const opts={color:entry.color,transparent:entry.op<1,opacity:entry.op,depthWrite:entry.op===1};
    const material=useBasic?new THREE.MeshBasicMaterial(opts):new THREE.MeshStandardMaterial({...opts,roughness:entry.metal?.37:.76,metalness:entry.metal?.58:.10});
    const mesh=new THREE.InstancedMesh(geo[entry.shape],material,entry.items.length);
    entry.items.forEach(([x,y,z,w,h,d,ry,rx,rz],i)=>{
      dummy.position.set(x,y,z);dummy.scale.set(w,h,d);dummy.rotation.set(rx,ry,rz);
      dummy.updateMatrix();mesh.setMatrixAt(i,dummy.matrix);
    });
    mesh.instanceMatrix.needsUpdate=true;
    mesh.computeBoundingSphere();
    group.add(mesh);
  }
  const style=gymLike.has(id)?"sport":family==="night"||family==="cabaret"||family==="dining"?"evening":"default";
  return {group,camera:{radius:stalls?3.4:3.95,targetY:.94},style};
}
