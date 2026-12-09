import {createSofia} from './sofia-v2.js';

// Each entry has an authored silhouette, hairstyle, skin/hair palette and outfit.
// The ordered name lookup means ID format/database changes do not break portraits.
const descriptions={
  max:['m',1.84,.99,0xca967e,0x231e21,0x253961,0x1e2330,'crop',0xa3bdc8],
  alina:['f',1.66,.92,0xe6b29a,0x713b24,0xb46a44,0x322722,'ponytail',0xffc98d],
  victoria:['f',1.76,1.02,0xc38979,0x171c23,0x643a5b,0x29232e,'bob',0xf3b5ea],
  darya:['f',1.69,.99,0xc99a82,0x714125,0x343d68,0x363245,'waves',0xb7bfed],
  artem:['m',1.87,1.12,0xbd8668,0x282222,0x31534d,0x232e2e,'fade',0x8cdfb7],
  dmitry:['m',1.81,1.05,0xb17a63,0x3e3027,0x5c3438,0x353038,'beard',0xefb58c],
  ilya:['m',1.91,.94,0xdda58a,0x674529,0x4f4d65,0x251f37,'wave',0xebbf8d],
  vlad:['m',1.86,1.09,0xb57c69,0x271f23,0x582e40,0x27232c,'crop',0xe8a9ab],
  mark:['m',1.82,.97,0xcd987e,0x583322,0x414d5f,0x2d2e31,'wave',0xadc9e8],
  roman:['m',1.88,1.12,0xb98971,0x252326,0x28292f,0x303641,'fade',0xb6b8bf],
  anna:['f',1.72,.96,0xe0b19b,0x925439,0x51775d,0x293329,'bob',0xeecf9f],
  suzy:['f',1.70,1.03,0xbd866a,0x221b1d,0x851f40,0x3d2734,'waves',0xffb49e],
};
const accents=[0x4f6e86,0x7d5065,0x365a4d,0x76513d,0x665a77,0x896348,0x31557b,0x645061];
const names={
  макс:'max', максим:'max', max:'max',
  софия:'sofia', софья:'sofia', sofia:'sofia', sofya:'sofia', sophia:'sofia',
  алина:'alina', alina:'alina', виктория:'victoria', victoria:'victoria', viktoria:'victoria',
  дарья:'darya', дария:'darya', даша:'darya', darya:'darya', daria:'darya',
  артем:'artem', artem:'artem', artyom:'artem', дмитрий:'dmitry', дима:'dmitry', dmitry:'dmitry', dmitriy:'dmitry',
  илья:'ilya', ilya:'ilya', влад:'vlad', владислав:'vlad', vlad:'vlad',
  марк:'mark', mark:'mark', роман:'roman', рома:'roman', roman:'roman',
  анна:'anna', anna:'anna', сюзи:'suzy', сюзианна:'suzy', suzy:'suzy', susie:'suzy',
};
const officialIds={
  "a68131a1-65b5-4fcc-a948-6ac7bc136c70":"sofia",
  "0129819b-5b1b-4509-bca6-8b4fc08f99ca":"artem",
  "a06945e9-f483-4c2b-afdc-de9aff345243":"vlad",
  "7e04ae83-60ac-4260-9d50-799602c05762":"mark",
  "b8b7189f-29d0-4f06-8a43-d91912128f5f":"roman",
};
const clean=value=>typeof value==="string"?value.normalize("NFKC").replace(/[\p{C}\p{Zl}\p{Zp}]/gu," ").replace(/\s+/g," ").trim().slice(0,60):"";
const hash=text=>{
  let value=2166136261;
  for(const ch of text)value=Math.imul(value^ch.codePointAt(0),16777619)>>>0;
  return value;
};
export function resolveCityResident(resident={}){
  const name=clean(resident?.name)||"Житель города";
  const id=clean(resident?.id||resident?.characterId);
  const known=Object.hasOwn(officialIds,id.toLowerCase())?officialIds[id.toLowerCase()]:null;
  const token=name.toLocaleLowerCase("ru-RU").replaceAll("ё","е").split(/[\s-]/u)[0];
  const key=known||(Object.hasOwn(names,token)?names[token]:null);
  const h=hash((id||"")+":"+name);
  if(key==="sofia")return {key,name,id,height:1.763,hash:h};
  const generic=[
    resident?.gender==="female"?"f":resident?.gender==="male"?"m":(h%2?"m":"f"),
    (1.64+(h%25)/100),.9+((h>>>5)%19)/100,
    [0xce9578,0xbd8269,0xe0ac91,0x965e50,0x71493c][(h>>>11)%5],
    [0x312325,0x4c342e,0x251f24,0x784c35,0x57352c][(h>>>4)%5],
    accents[h%accents.length],accents[(h%accents.length+3)%accents.length],
    ["crop","wave","bob","ponytail","fade","waves"][(h>>>7)%6],
    accents[(h%accents.length+5)%accents.length],
  ];
  const [gender,height,build,skin,hair,top,bottom,hairStyle,accent]=key?descriptions[key]:generic;
  return {key:key||"resident-"+h.toString(36),name,id,gender,height,build,skin,hair,top,bottom,hairStyle,accent,hash:h};
}

export function createCityResident(THREE,resident={},options={}){
  const p=resolveCityResident(resident);
  const style=["sport","home","evening","formal","default"].includes(options?.style)?options.style:"default";
  if(p.key==="sofia"){
    const sofia=createSofia(THREE,{style});Object.assign(sofia.group.userData,{residentKey:p.key,displayName:p.name,residentId:p.id});return sofia;
  }
  const {Group,Vector3,Mesh,MeshStandardMaterial,SphereGeometry,BufferGeometry,
    Float32BufferAttribute,CatmullRomCurve3,TubeGeometry,Color}=THREE;
  const v=(x=0,y=0,z=0)=>new Vector3(x,y,z), mat=(color,roughness=.8)=>new MeshStandardMaterial({color,roughness});
  const formal=style==="evening"||style==="formal", sport=style==="sport", female=p.gender==="f";
  const shirt=formal?new Color(p.top).multiplyScalar(.61):sport?new Color(p.top).lerp(new Color(0x282633),.39):p.top;
  const colors={
    skin:mat(p.skin,.65), lip:mat(new Color(p.skin).lerp(new Color(0x8b3c58),.40),.61),
    hair:mat(p.hair,.64), highlight:mat(new Color(p.hair).lerp(new Color(0x74504a),.37),.62),
    white:mat(0xece1d4,.58), pupil:mat([0x291e1d,0x263936,0x49332b,0x46342a][p.hash%4],.4),
    top:mat(shirt), hem:mat(new Color(shirt).lerp(new Color(0x292634),.37)),
    bottom:mat(formal?0x2a2630:p.bottom), trim:mat(p.accent,.66), shoe:mat(0x22242d,.83),sole:mat(sport?0xc0bcbc:0x594a50,.83),
  };
  const group=new Group(), core=new Group(), head=new Group(), arms=[];
  group.name=p.name; group.userData={residentKey:p.key,displayName:p.name,residentId:p.id,style};
  group.add(core);core.add(head);head.position.set(0,1.455,.005);
  const sphere=new SphereGeometry(1,12,8), build=p.build, shoulder=(female?.165:.205)*build, hips=(female?.145:.139)*build,
    waist=(female?.117:.149)*build;
  function put(parent,geometry,material){
    const o=new Mesh(geometry,material);
    o.castShadow=true;parent.add(o);return o;
  }
  function ell(parent,m,x,y,z,sx,sy,sz,rx=0,ry=0,rz=0){
    const o=put(parent,sphere,m);o.position.set(x,y,z);o.scale.set(sx,sy,sz);o.rotation.set(rx,ry,rz);return o;
  }
  function loft(parent,m,stations,n=14){
    const points=stations.map(t=>v(...t.slice(0,3))), widths=stations.map(t=>v(t[3],t[4],0));
    const path=new CatmullRomCurve3(points),profile=new CatmullRomCurve3(widths),rows=Math.max(15,3*points.length),p0=[],f0=[];
    for(let i=0;i<=rows;i++){
      const u=i/rows,c=path.getPoint(u),t=path.getTangent(u),q=profile.getPoint(u);
      const x=v(1).addScaledVector(t,-t.x).normalize(),z=x.clone().cross(t);
      for(let j=0;j<n;j++){
        const a=j/n*Math.PI*2;
        const f=c.clone().addScaledVector(x,Math.max(.00025,q.x)*Math.cos(a)).addScaledVector(z,Math.max(.00025,q.y)*Math.sin(a));
        p0.push(f.x,f.y,f.z);
      }
    }
    for(let i=0;i<rows;i++)for(let j=0;j<n;j++){
      const a=i*n+j,b=i*n+(j+1)%n,c=b+n,d=a+n;f0.push(a,d,b,b,d,c);
    }
    for(let j=1;j<n-1;j++)f0.push(0,j,j+1,rows*n,rows*n+j+1,rows*n+j);
    const g=new BufferGeometry();
    g.setAttribute("position",new Float32BufferAttribute(p0,3));g.setIndex(f0);g.computeVertexNormals();
    return put(parent,g,m);
  }
  const bands=(parent,m,a,n=18)=>loft(parent,m,a.map(([y,w,d,z=0])=>[0,y,z,w,d]),n);
  const line=(parent,m,a,r=.002)=>put(parent,new TubeGeometry(new CatmullRomCurve3(a.map(i=>v(...i))),8,r,5,false),m);
  // All core objects remain solid even away from the original viewing angle.
  bands(core,colors.bottom,[[.825,.10,.063,-.012],[.882,hips*1.10,.092,-.008],[.955,hips,.088,0],[1.003,waist,.082,0]]);
  bands(core,colors.top,[
    [.977,waist,.087],[1.051,waist,.081],[1.125,waist*1.03,.082],
    [1.207,shoulder*.86,.096,.008],[1.301,shoulder*.98,.094,.004],
    [1.353,shoulder,.072,-.008],[1.390,shoulder*.82,.061,-.008],
    [1.42,.054,.044,.001],
  ]);
  if(formal){
    line(core,colors.trim,[[-.072,1.398,.051],[-.045,1.31,.102],[.012,1.203,.109],[.004,1.061,.089]],.003);
    line(core,colors.trim,[[.073,1.398,.051],[.047,1.302,.104],[.012,1.203,.109]],.003);
    if(!female)ell(core,colors.trim,.105,1.304,.086,.023,.005,.004,0,.2,-.08);
  } else if(sport){
    for(const s of [-1,1])line(core,colors.trim,[[s*.113,1.39,.025],[s*.142,1.365,.044],[s*.164,1.337,.054]],.0031);
  } else {
    line(core,colors.trim,[[0,1.407,.045],[.0,1.34,.075],[0,1.265,.101],[.0,1.005,.091]],.0022);
    ell(core,colors.trim,.074,1.293,.089,.015,.006,.003);
  }
  bands(core,colors.skin,[[1.405,.051,.041],[1.438,.041,.039],[1.486,.041,.040,.008]]);
  for(const side of [-1,1]){
    const x=side*hips*.55;
    loft(group,colors.bottom,[
      [x,.904,-.009,hips*.57,.087],[x,.803,.0,hips*.56,.075],[x*.98,.671,.007,hips*.48,.062],
      [x*.97,.523,.024,hips*.39,.051],[x*1.04,.390,-.015,hips*.36,.046],
      [x*1.07,.229,-.009,hips*.30,.039],[x*1.12,.071,.002,hips*.25,.033],
    ],15);
    ell(group,colors.sole,x*1.12,.014,.047,.044,.014,.09,0,side*.1,0);
    ell(group,colors.shoe,x*1.12,.050,.042,.042,.034,.084,0,side*.1,0);
    const arm=new Group();arm.position.set(side*(shoulder-.035),1.357,-.005);core.add(arm);arms.push(arm);
    const thickness=(female?.037:.043)*build;
    loft(arm,colors.top,[[0,.039,0,.028,.027],[side*.025,.006,.002,thickness,.041],
      [side*.052,-.058,0,thickness*.92,.038],[side*.068,-.114,.002,thickness*.82,.033],
      [side*.078,sport?-.137:-.195,.006,thickness*.77,.032]]);
    const exposed=formal?-.342:sport?-.115:-.177;
    if(formal)loft(arm,colors.hem,[[side*.078,-.195,.006,.032,.031],[side*.092,-.267,.011,.029,.028],[side*.098,-.343,.02,.020,.023]]);
    loft(arm,colors.skin,[
      [side*(formal?.099:.079),exposed,.013,.024,.024],
      [side*.093,-.225,.014,.027,.027],[side*.100,-.279,.023,.022,.023],[side*.105,-.365,.042,.017,.017]
    ].filter((_,i)=>!formal||i===0||i===3),12);
    ell(arm,colors.skin,side*.107,-.389,.046,.023,.037,.018);
    ell(arm,colors.skin,side*.09,-.381,.059,.009,.019,.010,-.3,0,-side*.22);
  }
  const skull=female?.075:.083, broad=(p.key==="roman"||p.key==="dmitry"?1.07:1);
  bands(head,colors.skin,[[.003,.018,.026,.008],[.023,skull*.66,.047,.005],[.065,skull*.94*broad,.067,.002],
    [.105,skull,.069,-.006],[.15,skull,.068,-.009],[.187,skull*.81,.055,-.015],[.207,.026,.031,-.018],[.219,.001,.004,-.02]],28);
  ell(head,colors.skin,0,.094,.068,.017,.018,.018,.25,0,0);
  ell(head,colors.lip,0,.067,.063,.021,.005,.005,0,0,.02);
  for(const s of [-1,1]){
    ell(head,colors.skin,s*skull,.087,.002,.013,.023,.014);
    if(female)ell(head,colors.trim,s*(skull+.009),.063,.01,.004,.008,.0034);
    ell(head,colors.white,s*.030,.116,.061,.014,.006,.006,0,s*.14,s*.06);
    ell(head,colors.pupil,s*.029,.116,.066,.0058,.0058,.003);
    line(head,colors.hair,[[s*.016,.132,.066],[s*.031,.137,.064],[s*.044,.132,.060]],female?.0019:.0023);
  }
  if(p.hairStyle==="beard"){
    ell(head,colors.hair,0,.041,.032,.060,.038,.045);
    ell(head,colors.skin,0,.063,.065,.028,.011,.006);
    ell(head,colors.lip,0,.064,.071,.017,.003,.003);
  }
  ell(head,colors.hair,0,.153,-.026,skull*1.045,.076,.064,.125,0,0);
  ell(head,colors.hair,-.016,.183,-.007,skull*.86,.043,.061,.11,0,.19);
  switch(p.hairStyle){
    case "waves":
      for(const s of [-1,1]){
        loft(head,colors.hair,[[s*.050,.194,-.014,.028,.037],[s*.071,.142,.006,.023,.029],
          [s*.078,.068,-.022,.025,.023],[s*.069,.013,-.024,.027,.032],
          [s*.064,-.09,-.035,.035,.038],[s*.09,-.139,-.043,.010,.022]],10);
      }break;
    case "bob":
      for(const s of [-1,1])ell(head,colors.hair,s*.062,.100,-.017,.024,.075,.050,0,s*.08,s*.13);
      ell(head,colors.highlight,-.034,.177,.034,.034,.024,.025,0,0,-.52);
      break;
    case "ponytail":
      ell(head,colors.trim,0,.160,-.084,.017,.016,.018);
      loft(head,colors.hair,[[0,.170,-.091,.021,.026],[.008,.124,-.112,.028,.032],
        [.018,.067,-.11,.023,.029],[.020,.006,-.101,.021,.019],[.034,-.087,-.085,.009,.008]],10);
      ell(head,colors.highlight,-.033,.176,.02,.041,.025,.032,0,0,-.52);
      break;
    case "wave":
      for(let i=0;i<3;i++)ell(head,i===1?colors.highlight:colors.hair,-.016+i*.024,.189+i*.003,.020,.037,.034,.045,0,0,-.34);
      break;
    case "fade":
      ell(head,colors.highlight,0,.199,-.007,.064,.022,.059);
      break;
    default:
      ell(head,colors.highlight,-.021,.192,.007,.051,.03,.046,0,0,.18);
  }
  function bake(parent){
    const bins=new Map();
    for(const o of [...parent.children]){
      if(!o.isMesh)continue;
      o.updateMatrix();
      const g=o.geometry.index?o.geometry.toNonIndexed():o.geometry.clone();
      g.applyMatrix4(o.matrix);
      const b=bins.get(o.material)||[[],[]];
      b[0].push(g.attributes.position.array);b[1].push(g.attributes.normal.array);bins.set(o.material,b);
      parent.remove(o);g.dispose();if(o.geometry!==sphere)o.geometry.dispose();
    }
    const join=chunks=>{
      const a=new Float32Array(chunks.reduce((sum,c)=>sum+c.length,0));let at=0;
      for(const c of chunks){a.set(c,at);at+=c.length;}return a;
    };
    for(const [m,[p0,n0]] of bins){
      const g=new BufferGeometry();g.setAttribute("position",new Float32BufferAttribute(join(p0),3));g.setAttribute("normal",new Float32BufferAttribute(join(n0),3));g.computeBoundingSphere();put(parent,g,m);
    }
  }
  bake(group);bake(core);bake(head);arms.forEach(bake);sphere.dispose();
  const nominal=new THREE.Box3().setFromObject(group,true).max.y;
  group.scale.setScalar(p.height/nominal);
  const seed=(p.hash%63)/10;
  function update(timeSeconds=0){
    const t=Number.isFinite(timeSeconds)?timeSeconds:0;
    core.rotation.z=Math.sin(t*.62+seed)*.008;
    core.rotation.y=Math.sin(t*.55+seed)*.024;
    head.rotation.y=Math.sin(t*.79+seed)*.063;
    head.rotation.x=Math.sin(t*.51+seed)*.022;
    for(let i=0;i<arms.length;i++){
      const a=arms[i],s=i?1:-1;
      a.rotation.z=-s*.012+Math.sin(.57*t+seed+i)*.010;
      a.rotation.x=Math.sin(.70*t+seed+i*.75)*.025;
    }
  }
  update(0);
  return {group,update,height:p.height};
}
