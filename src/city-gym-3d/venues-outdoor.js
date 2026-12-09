// Memory City • Outdoor districts and subareas. All structures are 3D meshes.
// The origin is a clear, level visitor stage; local variants do not share
// another zone's scene, background image, or animation state.
const districts=Object.freeze({
  residential:["residential","resyard","resstreet","reswalk","resparking","ressquare"],
  park:["park","parkalley","parkfountain","parklake","parkbenches","parksport","parkgarden","parkrestroom"],
  center:["center","centersquare","centerstreet","centerstop","centerparking"],
  waterfront:["waterfront","waterwalk","waterpier","waterview","waterbenches","waterbeach","waterrestroom"],
});
export const outdoorVenueIds=Object.freeze(Object.values(districts).flat());
const districtFor = new Map(Object.entries(districts).flatMap(([key,ids])=>ids.map(id=>[id,key])));
const styles=Object.freeze({
  residential:{background:0x2d3e64,fogColor:0x2d3e64,floor:0x6a6274,joints:0x494656,plant:0x395e4c},
  park:{background:0x263e55,fogColor:0x263e55,floor:0x77705a,joints:0x514c44,plant:0x396c4f},
  center:{background:0x302a51,fogColor:0x302a51,floor:0x6a617d,joints:0x50485e,plant:0x4f706b},
  waterfront:{background:0x355170,fogColor:0x355170,floor:0x8b6a52,joints:0x634f4b,plant:0x496b63},
});
export function createOutdoorVenue(THREE, location) {
  const {id,name}=location??{};
  const district = districtFor.get(id);
  if (!district) return null;
  const theme=styles[district];
  const group=new THREE.Group();
  group.name=name||id;
  let seed=[...id].reduce((h,c)=>(Math.imul(h,31)+c.charCodeAt(0))>>>0,2166136261);
  const rand=()=>((seed=(1664525*seed+1013904223)>>>0)/4294967296);
  const mats=new Map(), buckets=new Map(), dummy=new THREE.Object3D();
  const g={
    b:new THREE.BoxGeometry(1,1,1),c:new THREE.CylinderGeometry(.5,.5,1,12),
    con:new THREE.ConeGeometry(.5,1,12),o:new THREE.IcosahedronGeometry(.5,0),
    s:new THREE.SphereGeometry(.5,12,8),p:new THREE.PlaneGeometry(1,1),
    t:new THREE.TorusGeometry(.38,.09,7,18)
  };
  function material(color, type="solid"){
    const k=type+":"+color;
    if(!mats.has(k)){
      const opt=type==="light"?{color,emissive:color,emissiveIntensity:1.75,roughness:.5}:
         type==="water"?{color,metalness:.26,roughness:.24,emissive:color,emissiveIntensity:.13}:
         type==="steel"?{color,metalness:.44,roughness:.46}:
         type==="glass"?{color,metalness:.1,roughness:.2,transparent:true,opacity:.31,depthWrite:false}:
         type==="back"?{color,emissive:color,emissiveIntensity:.39,roughness:1}:
         {color,roughness:.83,metalness:.035};
      mats.set(k,new THREE.MeshStandardMaterial(opt));
    }
    return mats.get(k);
  }
  function geometry(shape,color,x,y,z,w,h,d,rx=0,ry=0,rz=0,type="solid"){
    const m=material(color,type);
    const key=shape+":"+m.id;
    if(!buckets.has(key))buckets.set(key,{shape,m,entries:[]});
    dummy.position.set(x,y,z);dummy.rotation.set(rx,ry,rz);dummy.scale.set(w,h,d);
    dummy.updateMatrix();
    buckets.get(key).entries.push(dummy.matrix.clone());
  }
  const box=(...a)=>geometry("b",...a), cyl=(...a)=>geometry("c",...a);
  const ball=(...a)=>geometry("s",...a), rock=(...a)=>geometry("o",...a);
  const cone=(...a)=>geometry("con",...a);
  const ring=(...a)=>geometry("t",...a);
  const glow=(color,x,y,z,w,h,d)=>box(color,x,y,z,w,h,d,0,0,0,"light");
  const HALF=Math.PI/2;
  const C={
    coal:0x292934,stone:0x777584,darkStone:0x58596b,pale:0xbab4a8,
    wood:0x926746,darkWood:0x5e443e,iron:0x354352,silver:0x889da7,
    water:0x2a7192,waterLight:0x6dcbde,glass:0x7ab8cc,
    warm:0xffb66b,white:0xffe6be,teal:0x49d8cb,lilac:0xc491f6,
    cyan:0x83aee7,lightLeaf:0x5d8652,soil:0x424536,
    brick:0x805660,slate:0x55647d,asphalt:0x3f4356,sand:0xaf9879,
  };
  function tree(x,z,size=1, bright=false) {
    cyl(C.darkWood,x,.77*size,z,.22*size,1.53*size,.22*size);
    rock(theme.plant,x,2.1*size,z,2.1*size,2.28*size,1.85*size,0,.2,0);
    rock(bright?C.lightLeaf:theme.plant,x+.48*size,1.91*size,z+.38*size,1.4*size,1.58*size,1.4*size,0,.3,.2);
    rock(theme.plant,x-.51*size,2.04*size,z-.15*size,1.28*size,1.4*size,1.37*size);
  }
  function fir(x,z,size=1){
    cyl(C.darkWood,x,.74*size,z,.19*size,1.48*size,.19*size);
    for(let i=0;i<3;i++)cone(i===2?C.lightLeaf:theme.plant,x,(1.27+.65*i)*size,z,(2.25-i*.55)*size,1.45*size,(2.1-i*.52)*size);
  }
  function hedge(x,z,w,d){
    box(C.darkStone,x,.14,z,w+.14,.26,d+.14);
    box(theme.plant,x,.41,z,w,.45,d);
  }
  function bench(x,z,rot=0){
    const t=(dx,y,dz,bx,by,bz,m)=>box(m,x+dx*Math.cos(rot)+dz*Math.sin(rot),y,z+dz*Math.cos(rot)-dx*Math.sin(rot),bx,by,bz,0,rot);
    for (const dx of [-.67,.67]){
      t(dx,.23,0,.09,.45,.5,C.iron);
      t(dx,.61,-.22,.075,.49,.075,C.iron);
    }
    for (const dz of [-.17,-.05,.07,.19])t(0,.47,dz,1.75,.045,.099,C.wood);
    for (const y of [.64,.77])t(0,y,-.235,1.75,.099,.052,C.wood);
  }
  function lamp(x,z,mode=0){
    cyl(C.iron,x,1.50,z,.102,2.98,.102,0,0,0,"steel");
    cyl(C.darkStone,x,.06,z,.27,.12,.27);
    box(C.iron,x,2.91,z,.16,.13,.61);
    box(C.darkStone,x,2.87,z+.25,.32,.073,.27);
    glow(mode===1?C.teal:mode===2?C.lilac:C.white,x,2.826,z+.25,.24,.018,.20);
    if(mode===2)glow(C.lilac,x,.22,z,.026,.29,.118);
  }
  function bollard(x,z,type=C.warm){
    cyl(C.iron,x,.425,z,.142,.85,.142);
    cyl(type,x,.736,z,.151,.078,.151,0,0,0,"light");
    cyl(C.iron,x,.8,z,.16,.048,.16);
  }
  function plankFloor(material=C.wood,z0=0,length=18,width=17){
    box(C.darkWood,0,-.135,z0,width,.24,length);
    for(let i=0;i<50;i++){
      const dz=z0-length/2+length*(i+.5)/50;
      box(i%5===0?C.darkWood:material,0,-.026,dz,width,.052,length/50-.018);
    }
  }
  function stoneFloor(palette=theme.floor,type="tiles"){
    box(theme.joints,0,-.15,0,25,.25,28);
    if(type==="gravel"){
      box(palette,0,-.025,0,24.5,.05,27.5);
      for(let i=0;i<95;i++){
        const x=(rand()-.5)*23,z=(rand()-.5)*26;
        if(Math.hypot(x,z)>4.4)rock(rand()<.4?C.pale:theme.joints,x,.024,z,.12,.055,.10,0,rand()*3);
      }
      return;
    }
    for(let i=-5;i<=5;i++)for(let j=-5;j<=5;j++){
      box((i+j)%7===0?C.stone:palette,2.26*i,-.029,2.51*j,2.245,.058,2.495);
    }
  }
  function apartment(x,z,w,h,d,clr) {
    box(clr,x,h/2,z,w,h,d);
    box(C.coal,x,h-.035,z,w+.32,.17,d+.32);
    box(C.darkStone,x,.33,z,w+.12,.66,d+.15);
    const floors=Math.floor(h/.83), cols=Math.max(2,Math.floor(w/.92));
    for(let i=0;i<floors;i++)for(let j=0;j<cols;j++){
      if(i===0&&j===cols>>1)continue;
      const xx=x+w*((j+.5)/cols-.5),yy=.65+i*.83;
      box(C.coal,xx,yy,z+d/2+.011,.54,.52,.034);
      box(rand()<.46?C.warm:C.slate,xx,yy,z+d/2+.030,.41,.42,.015,0,0,0,rand()<.22?"light":"solid");
      if(i%3===2&&j%2===0)box(C.darkStone,xx,yy-.24,z+d/2+.10,.61,.054,.23);
    }
    box(C.iron,x,.68,z+d/2+.032,.70,1.34,.066);
    glow(C.warm,x,1.42,z+d/2+.065,.39,.055,.06);
  }
  function car(x,z,color=C.slate,rot=0){
    const t=(dx,y,dz,bx,by,bz,m,type="solid")=>box(m,x+dx*Math.cos(rot)+dz*Math.sin(rot),y,z+dz*Math.cos(rot)-dx*Math.sin(rot),bx,by,bz,0,rot,0,type);
    t(0,.33,0,1.36,.41,2.72,color,"steel"); t(0,.62,.06,1.19,.34,1.53,C.coal);
    t(0,.66,.05,1.14,.28,1.49,C.glass,"glass");
    t(0,.80,.10,1.04,.034,1.08,color,"steel");
    t(0,.30,-1.34,1.21,.095,.075,C.darkStone);
    t(0,.29,1.34,1.21,.085,.075,C.darkStone);
    for(const dx of [-.50,.50]){
      t(dx,.425,-1.369,.26,.075,.02,C.white,"light");
      t(dx,.409,1.368,.26,.075,.02,0xc64e67,"light");
      for(const dz of [-.82,.82])t(dx*1.35,.20,dz,.125,.31,.40,C.coal);
    }
  }
  function parking(cityLot=false){
    box(C.asphalt,0,-.017,-6.8,20.8,.032,5.15);
    for(let i=-4;i<=4;i++){
      const x=i*2.15+.69;
      box(C.pale,x,.003,-6.58,.034,.007,4.52);
      if(i!==-1&&i!==1&&i!==3)car(x-.97,-6.70,[C.slate,C.brick,C.iron,C.stone,C.darkWood][(i+5)%5],i%2===0?0:Math.PI);
    }
    for(const x of [-7.65,7.65]){
      lamp(x,-5.35,cityLot?2:0);for(const dz of [-.7,.1,.9])bollard(x,dz-4.5,cityLot?C.lilac:C.warm);
    }
    if(cityLot){
      box(C.darkStone,7.45,.62,-5.83,.25,1.24,.22);
      box(C.coal,7.45,1.265,-5.83,.38,.28,.22);
      glow(C.teal,7.45,1.267,-5.70,.22,.115,.014);
    }
  }
  function fountain(x,z,s=1){
    cyl(C.darkStone,x,.15,z,4.25*s,.30,4.25*s);
    cyl(C.stone,x,.34,z,3.98*s,.13,3.98*s);
    cyl(C.water,x,.416,z,3.75*s,.04,3.75*s,0,0,0,"water");
    ring(C.pale,x,.443,z,4.15*s,4.15*s,.42,-HALF);
    cyl(C.darkStone,x,.62,z,.71*s,.44,.71*s);
    cyl(C.stone,x,.9,z,1.35*s,.12,1.35*s);
    cyl(C.water,x,.984,z,1.17*s,.034,1.17*s,0,0,0,"water");
    cyl(C.waterLight,x,1.33,z,.045,1.00*s,.045,0,0,0,"glass");
    for(let j=0;j<6;j++){
      const f=j*Math.PI/3,dx=Math.sin(f)*.48*s,dz=Math.cos(f)*.48*s;
      cyl(C.waterLight,x+dx,.78,z+dz,.032,.52*s,.032,Math.cos(f)*.37,0,-Math.sin(f)*.37,"glass");
      glow(C.teal,x+Math.sin(f)*1.61*s,.438,z+Math.cos(f)*1.61*s,.096,.014,.096);
    }
  }
  function ferrule(x,z){bollard(x,z,C.teal);}
  function railing(x0,x1,z,color=C.iron){
    for(let i=0;i<=Math.ceil((x1-x0)/1.45);i++){
      const x=x0+(x1-x0)*i/Math.ceil((x1-x0)/1.45);
      box(color,x,.52,z,.07,1.043,.08);
    }
    for(const y of [.35,.67,1.02])box(color,(x0+x1)/2,y,z,x1-x0+.075,.065,.09);
  }
  function skyline(shore=false){
    for(let i=-15;i<=15;i++){
      const x=i*2.3,z=-(shore?25:17)-rand()*7,h=2+rand()*5,w=1.55+rand()*.65;
      const color=[C.slate,0x535e80,0x617185][(i+15)%3];
      box(color,x,h/2-.4,z,w,h,2.1,0,0,0,"back");
      for(let row=0; row<Math.floor(h/.57);row++) for(let col=0;col<3;col++){
        if(rand()<.47)continue;
        box(rand()<.48?C.warm:C.cyan,x+(col-1)*.34,.06+row*.53,z+1.052,.15,.13,.05,0,0,0,"back");
      }
    }
  }
  function bathroom(sand=false){
    const tint=sand?0xb7bdbe:0x86a999, tile=sand?0x7898a3:0x627b75;
    stoneFloor(tint);
    // Narrow architectural texture expressed as tile geometry rather than images.
    for(const x of [-5.7,5.7]){
      box(tint,x,1.48,0,.25,2.96,12.4);
      for(let i=-7;i<8;i++)box(tile,x+(x<0?.146:-.146),.54,i*.82,.047,1.02,.802);
      glow(sand?C.cyan:C.teal,x+(x<0?.19:-.19),2.61,0,.03,.046,10.8);
    }
    box(tint,0,1.50,-6.0,11.3,3,.26);
    box(C.darkStone,0,3.17,0,11.65,.18,12.6);
    glow(C.white,0,3.06,-.6,6.6,.049,.19);
    for(const x of [-3.88,-1.44,.99]){
      box(tile,x+.85,1.05,-4.95,.10,2.10,1.73);
      box(C.iron,x,1.09,-4.1,1.58,2.18,.11);
      box(C.silver,x+.52,1.05,-4.021,.17,.028,.045);
      box(C.darkStone,x,2.30,-4.14,.81,.19,.04);
    }
    for(const x of [3.81,4.80]){
      box(C.darkStone,x,.77,-5.58,.90,.19,.68);
      ball(C.pale,x,.93,-5.56,.60,.21,.56);
      cyl(C.silver,x,.98,-5.75,.04,.32,.04,0,0,0,"steel");
      box(C.glass,x,1.55,-5.84,.77,.73,.027,0,0,0,"glass");
    }
    box(C.iron,0,1.15,6,1.55,2.3,.22);
    glow(C.warm,0,2.43,5.89,.43,.075,.018);
  }
  switch(district){
  case "residential": {
    stoneFloor();
    apartment(-7.3,-9.6,5.4,6.8,2.95,C.brick);
    apartment(0,-11.2,6.85,7.7,2.45,C.slate);
    apartment(7.5,-9.4,5.32,6.3,2.88,C.darkStone);
    for(const x of [-9.5,9.5]){
      for(const z of [-3.1,.55,4.6])tree(x,z,.80,true);
      lamp(x,-4.3);lamp(x,6.1);
    }
    if(id==="resparking"){parking();break;}
    if(id==="resstreet"){
      box(C.asphalt,0,-.009,-5.64,24.8,.02,3.0);
      for(let i=-7;i<=7;i++)box(C.pale,i*1.51,.005,-5.64,.72,.01,.067);
      for(let i=-4;i<=4;i++)box(C.pale,i*.38,.009,-5.64,.19,.011,2.91);
      car(-6.34,-5.62,C.iron,HALF);car(5.8,-5.62,C.brick,-HALF);
      lamp(-4.83,-7.16);lamp(4.83,-7.16);
      break;
    }
    if(id==="reswalk"){
      for(let i=-5;i<=5;i++){
        box(C.darkWood,-3.04,.006,2.05*i,.13,.012,1.92);
        box(C.darkWood,3.04,.006,2.05*i,.13,.012,1.92);
      }
      for(const x of [-5.5,5.5]){
        for(const z of [-6.4,-2.16,2.15,6.45]){tree(x,z,.63);ferrule(x*.86,z);}
        bench(x,4.05,x<0?HALF:-HALF);
      }
      break;
    }
    if(id==="resyard"){
      const x=-5.25,z=-6.17;
      box(C.sand,x,.003,z,4.12,.011,3.04);
      for(const d of [-1,1]){
        box(C.darkWood,x+d*1.91,.73,z,.096,1.46,2.30);
        box(C.iron,x+d*1.72,.95,z+1.05,.12,1.90,.12);
        box(C.iron,x+d*1.72,.95,z-1.05,.12,1.90,.12);
      }
      box(C.teal,x,1.85,z+.81,3.79,.105,.11);
      for(const dx of [-.69,.75]){
         cyl(C.iron,x+dx-.24,1.17,z+.81,.025,1.27,.025,0,0,0,"steel");
         cyl(C.iron,x+dx+.24,1.17,z+.81,.025,1.27,.025,0,0,0,"steel");
         box(C.wood,x+dx,.54,z+.81,.51,.074,.23);
      }
      box(C.darkWood,5.59,.34,-6.01,2.8,.65,2.35);
      box(C.sand,5.59,.65,-6.01,2.55,.06,2.1);
      bench(5.48,4.09,Math.PI);
      break;
    }
    if(id==="ressquare"){
      cyl(C.darkStone,0,.13,-6.41,4.45,.26,4.45);
      cyl(C.soil,0,.27,-6.41,4.04,.08,4.04);
      tree(0,-6.41,1.34,true);
      for(const x of [-5.12,5.12]){bench(x,-5.4,x<0?.4:-.4);hedge(x,6.12,2.48,1.29);}
      for(const x of [-2.4,2.4])bollard(x,-4.90,C.warm);
      break;
    }
    // Main district is a shared threshold with gardens before the housing.
    for(const x of [-5.55,5.55]){
      hedge(x,-5.65,2.95,1.15);bench(x,4.35,x<0?HALF:-HALF);
    }
    break;
  }
  case "park": {
    if(id==="parkrestroom"){bathroom();break;}
    stoneFloor(theme.floor,id==="parkfountain"?"tiles":"gravel");
    for(const x of [-10.4,10.4]){
      for(const z of [-10.5,-5.8,-1.1,4.3,9.4])fir(x+(rand()-.5)*1.2,z,.86+rand()*.23);
      lamp(x*.86,-6.6);lamp(x*.86,5.4);
    }
    for(const x of [-8.4,-5.6,-2.8,0,2.8,5.6,8.4])tree(x,-11.5,.84+rand()*.4,true);
    if(id==="parkfountain"){
      fountain(0,-6.8,1.19);
      bench(-5.84,-5.8,.41);bench(5.84,-5.8,-.41);
      for(const x of [-3.18,3.18])lamp(x,-8.55);
      break;
    }
    if(id==="parklake"){
      cyl(C.darkStone,0,.075,-8.29,8.44,.15,8.44);
      cyl(C.water,0,.162,-8.29,8.09,.042,8.09,0,0,0,"water");
      for(let i=0;i<30;i++){
        const a=rand()*Math.PI*2,r=2.3+rand()*1.25;
        box(C.waterLight,Math.cos(a)*r,.187,-8.29+Math.sin(a)*r,.7+rand()*.45,.007,.037,0,rand()*.8,0,"glass");
      }
      for(const x of [-5.62,5.62]){
        for(let j=0;j<7;j++)cone(theme.plant,x+rand()*.58,.40,-7.8+j*.59,.20,.75,.22);
        bench(x,-3.51,x<0?-.44:.44);
      }
      break;
    }
    if(id==="parksport"){
      box(0x485c68,0,.002,-7.30,11.5,.012,5.32);
      for(const x of [-5.75,5.75])box(C.pale,x,.011,-7.30,.039,.014,5.25);
      for(const z of [-9.96,-4.65])box(C.pale,0,.011,z,11.5,.014,.043);
      ring(C.pale,0,.016,-7.22,2.84,2.84,.070,-HALF);
      for(const x of [-5.12,5.12]){
        box(C.iron,x,1.28,-7.4,.15,2.56,.15);
        box(C.pale,x*.87,2.51,-7.4,.082,.66,1.04);
        ring(C.warm,x*.80,2.29,-7.4,.48,.48,.12,-HALF);
        for(let j=0;j<9;j++)box(C.silver,x,.80,-10+j*.53,.026,1.60,.021);
        lamp(x*1.22,-9.75,1);
      }
      break;
    }
    if(id==="parkgarden"){
      for(const x of [-6.2,6.2]) for(const z of [-6.4,-2,2.1]){
        box(C.darkStone,x,.15,z,2.35,.29,1.77);
        box(C.soil,x,.31,z,2.18,.043,1.6);
        for(let i=0;i<17;i++){
          const xx=x+(rand()-.5)*1.97,zz=z+(rand()-.5)*1.49,h=.44+rand()*.34;
          cyl(theme.plant,xx,h/2+.28,zz,.026,h,.026);
          ball([C.lilac,C.warm,0xdd748c,C.white][i%4],xx,h+.28,zz,.18,.13,.18);
        }
      }
      for(let i=0;i<3;i++){
        const z=-9.2+i*.64;
        for(const x of [-2.31,2.31])box(C.darkWood,x,1.48,z,.15,2.96,.14);
        box(C.wood,0,2.93,z,4.78,.16,.17);
      }
      break;
    }
    if(id==="parkbenches"){
      for(const x of [-5.0,5.0]){
        for(const z of [-4.3,3.9]){bench(x,z,x<0?HALF:-HALF);hedge(x+(x<0?-.85:.85),z,1.08,2.2);}
        lamp(x,-6.9,0);
      }
      cyl(C.darkWood,0,.16,-6.82,3.60,.30,3.60);
      cyl(C.soil,0,.32,-6.82,3.30,.08,3.30);
      tree(0,-6.82,1.1,true);
      break;
    }
    if(id==="parkalley"){
      for(const x of [-4.98,4.98]) for(let i=0;i<5;i++){
        const z=-9.15+i*4.3;
        tree(x,z,.89+(i%2)*.08,i%2===1);
        if(i%2===0)lamp(x*.88,z-.60);
      }
      for(const x of [-3.09,3.09])box(C.pale,x,.005,0,.047,.01,21.6);
      break;
    }
    for(const x of [-5.46,5.46]){
      hedge(x,-5.1,2.31,1.86);bench(x,3.84,x<0?HALF:-HALF);
      tree(x,-7.3,1.04,true);
    }
    // A solid welcome arch without raster text at the garden's edge.
    for(const x of [-2.18,2.18])box(C.darkWood,x,1.40,-8.53,.22,2.8,.22);
    box(C.wood,0,2.87,-8.53,4.71,.26,.31);
    glow(C.warm,0,2.72,-8.314,1.66,.040,.032);
    break;
  }
  case "center": {
    stoneFloor();
    skyline();
    for(const x of [-10.7,10.7]){
      apartment(x,-7.9,3.15,6.7,4.65,C.darkStone);
      lamp(x*.89,3.06,2);
    }
    if(id==="centerparking"){parking(true);break;}
    if(id==="centerstop"){
      box(C.asphalt,0,-.008,-8.3,24.7,.02,5);
      for(let i=-6;i<=6;i++)box(C.pale,i*1.85,.004,-8.3,.64,.009,.05);
      const z=-5.68;
      for(const x of [-2.8,2.8]){
        box(C.iron,x,1.26,z,.11,2.52,.11);
        box(C.glass,x,1.38,z-.54,.024,1.78,1.22,0,0,0,"glass");
      }
      box(C.glass,0,1.35,z-1.0,5.53,1.85,.026,0,0,0,"glass");
      box(C.iron,0,2.51,z-.40,5.95,.124,1.54);
      glow(C.teal,0,2.425,z+.286,5.55,.027,.063);
      bench(0,z-.28);
      box(C.iron,4.13,1.29,z,.065,2.58,.065);
      box(C.teal,4.13,2.46,z+.047,.45,.32,.055);
      box(C.pale,4.13,2.46,z+.082,.25,.13,.018);
      car(-7.4,-7.3,C.brick,HALF);
      break;
    }
    if(id==="centerstreet"){
      for(let i=0;i<5;i++){
        const x=-7.6+i*3.8,z=-8.0,col=i%2===0?C.lilac:C.teal;
        box(C.darkStone,x,2.11,z,3.74,4.22,2.81);
        box(C.glass,x,1.08,z+1.425,3.01,1.83,.025,0,0,0,"glass");
        box(C.iron,x,1.06,z+1.455,.066,1.85,.044);
        box(C.coal,x,2.41,z+1.62,3.4,.38,.17);
        for(let letter=-3;letter<=3;letter++)glow(col,x+letter*.28,2.405,z+1.708,.13,.091+(letter%2)*.038,.017);
        box(i%2?C.brick:C.slate,x,2.12,z+1.71,3.42,.09,.51,-.14);
        glow(C.warm,x,1.90,z+1.445,2.83,.044,.042);
      }
      for(const x of [-5.7,5.7]){lamp(x,3.57,2);bench(x,5.05,Math.PI);}
      break;
    }
    if(id==="centersquare"){
      cyl(C.darkStone,0,.087,-6.78,4.92,.17,4.92);
      cyl(C.stone,0,.203,-6.78,4.44,.14,4.44);
      box(C.pale,0,1.19,-6.78,.57,1.77,.57,0,.24,.16);
      rock(C.teal,0,2.28,-6.78,1.45,1.69,1.28,.2,.4,.18,"light");
      for(let i=0;i<10;i++){
        const a=i/10*Math.PI*2;
        glow(i%2?C.teal:C.lilac,2.15*Math.cos(a),.28,-6.78+2.15*Math.sin(a),.09,.04,.09);
      }
      for(const x of [-5.55,5.55]){
        lamp(x,-3.9,2);bench(x,4.42,Math.PI);
        hedge(x,6.45,2.4,1.4);
      }
      break;
    }
    for(const x of [-5.92,5.92]){
      tree(x,-6.46,1.12);lamp(x,-4.75,2);bench(x,3.89,x<0?HALF:-HALF);
    }
    for(let i=-6;i<=6;i++)glow(i%2?C.teal:C.lilac,i*1.23,.019,-4.72,.332,.023,.045);
    for(const x of [-1.4,1.4]){
      box(C.coal,x,1.02,-8.27,1.16,2.04,.27);
      glow(C.lilac,x,1.28,-8.111,.97,1.24,.018);
      box(C.coal,x,1.28,-8.093,.79,1.03,.017);
      for(let i=0;i<3;i++)glow(C.teal,x,1.10+i*.18,-8.078,.53,.043,.01);
    }
    break;
  }
  case "waterfront": {
    if(id==="waterrestroom"){bathroom(true);break;}
    box(C.water,0,-.33,-16,74,.20,25,0,0,0,"water");
    for(let i=0;i<90;i++){
      const x=(rand()-.5)*62,z=-5.26-rand()*20;
      box(rand()<.51?C.waterLight:C.cyan,x,-.225,z,.2+rand()*1.84,.006,.029,0,(rand()-.5)*.24,0,"glass");
    }
    skyline(true);
    if(id==="waterbeach"){
      stoneFloor(C.sand,"gravel");
      box(C.water,0,-.012,-10.73,34,.055,9.24,0,0,0,"water");
      for(const z of [-6.19,-7.39,-9.25])for(let i=-10;i<=10;i++)box(C.waterLight,i*1.61,.023,z+(rand()-.5)*.17,1.19,.005,.033,0,.02,0,"glass");
      for(const x of [-5.95,5.95]){
        cyl(C.iron,x,1.24,4.43,.063,2.47,.063);
        cone(x<0?C.brick:C.teal,x,2.45,4.43,2.87,.40,2.87);
        box(C.wood,x,.43,4.43,1.47,.06,.96);
        }
      break;
    }
    if(id==="waterpier"){
      plankFloor(C.wood,0,10.7,10.45);
      plankFloor(C.wood,-9.1,7.7,5.69);
      railing(-5.15,-3.0,-5.22);railing(3,5.15,-5.22);
      railing(-2.87,2.87,-12.94,C.darkWood);
      for(let i=-3;i<=3;i++){
        const z=i*.96;
        for(const x of [-5.13,5.13]){bollard(x,z,C.warm);cyl(C.darkWood,x,-.255,z,.24,.51,.24);}
      }
      for(const x of [-2.73,2.73]){lamp(x,-11.72,1);bench(x*.76,-9.7,x<0?HALF:-HALF);}
      break;
    }
    plankFloor(C.wood,2.9,17.4,22);
    if(id==="waterview"){
      box(C.wood,0,-.033,-7.4,9.68,.066,3.5);
      railing(-4.81,4.81,-9.1);
      railing(-10.2,-4.8,-5.76);railing(4.8,10.2,-5.76);
      for(const x of [-3.0,3.0]){
        cyl(C.iron,x,.64,-7.72,.127,1.28,.127,0,0,0,"steel");
        box(C.darkStone,x,1.36,-7.72,.29,.18,.34,-.14);
        for(const dx of [-.085,.085])cyl(C.iron,x+dx,1.38,-7.76,.10,.46,.10,HALF,0,0,"steel");
        lamp(x*1.75,-4.87,1);
      }
      break;
    }
    railing(-10.2,10.2,-5.76,C.iron);
    if(id==="waterbenches"){
      for(const x of [-6.8,-2.72,2.72,6.8]){bench(x,-4.79,Math.PI);ferrule(x+.88,-5.61);}
      for(const x of [-5.32,5.32]){hedge(x,3.8,1.87,1.36);lamp(x,-3.02,1);}
      break;
    }
    if(id==="waterwalk"){
      for(const x of [-8.7,-5.3,0,5.3,8.7])lamp(x,-4.90,1);
      for(const x of [-7.10,7.10]){
        bench(x,4.55,x<0?HALF:-HALF);
        for(const z of [1.73,4.01,6.35])ferrule(x*.82,z);
      }
      for(let i=-8;i<=8;i++)glow(C.teal,i*1.18,.009,-5.22,.52,.014,.036);
      break;
    }
    for(const x of [-7.11,7.11]){lamp(x,-4.71,1);bench(x,-3.72,Math.PI);}
    for(const x of [-3.89,3.89])hedge(x,6.05,2.76,1.08);
    // Tiny moored boats are physical hull silhouettes behind the rails.
    for(const [x,z] of [[-5.7,-10.4],[6.8,-11.25],[9.74,-8.4]]){
      const col=x<0?C.pale:C.brick;
      box(col,x,.031,z,1.10,.28,2.67,0,.18);
      box(C.slate,x,.194,z,.77,.16,1.64,0,.18);
      cyl(C.iron,x,.94,z,.030,1.65,.030);
      cone(C.pale,x+.32,1.04,z,.53,1.24,.076,0,0,-.13);
    }
    break;
  }}

  let triangles=0,instances=0;
  for(const {shape,m,entries} of buckets.values()){
    const mesh=new THREE.InstancedMesh(g[shape],m,entries.length);
    mesh.name=shape+" • "+m.id;
    for(let i=0;i<entries.length;i++)mesh.setMatrixAt(i,entries[i]);
    mesh.instanceMatrix.needsUpdate=true;
    mesh.computeBoundingSphere();
    mesh.receiveShadow=false;
    group.add(mesh);
    triangles+=(g[shape].index?.count??g[shape].attributes.position.count)*entries.length/3;
    instances+=entries.length;
  }
  group.userData.batches=buckets.size;
  group.userData.instances=instances;
  group.userData.triangles=triangles;
  const indoors=id==="parkrestroom"||id==="waterrestroom";
  const style={background:indoors?0x263640:theme.background,fogColor:indoors?0x263640:theme.fogColor,
    fogNear:indoors?12:19,fogFar:indoors?26:58};
  return {group,camera:{radius:3.72,targetY:1.04},style};
}
