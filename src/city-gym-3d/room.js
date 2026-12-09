// Memory City • Night Atlas fitness club
// Everything in this environment is opaque/transparent mesh geometry, with no external assets.
// Y is up, the finished floor is Y=0, and the unobstructed center is at X=Z=0.
export function createGymRoom(THREE) {
  const room = new THREE.Group();
  room.name = "Night Atlas · Тренажёрный зал";
  const mat = (color, roughness = .8, metalness = 0, more = {}) =>
    new THREE.MeshStandardMaterial({ color, roughness, metalness, ...more });
  const graphite = mat(0x171d24,.73,.11);
  const ceiling = mat(0x23252d,.91,.05);
  const wall = mat(0x303743,.87,.08);
  const wallDark = mat(0x19262f,.92,.07);
  const trim = mat(0x383c46,.64,.27);
  const paint = mat(0x343b45,.62,.34);
  const steel = mat(0x626e76,.42,.49);
  const rackSteel = mat(0x272d34,.62,.26);
  const upholstery = mat(0x19222a,.96,.01);
  const rubber = mat(0x11151c,.97,0);
  const plank = mat(0x4c3b34,.8,.03);
  const plankDark = mat(0x392d2b,.88,.03);
  const floor = mat(0x2b2c33,.92,.07);
  const floorAlt = mat(0x303037,.9,.09);
  const floorTrack = mat(0x3e3a42,.91,.04);
  const floorLine = mat(0x63616a,.89,.02);
  const brass = mat(0xa3673c,.56,.4);
  const sage = mat(0x405e4e,.9,.03);
  const leaf = mat(0x477756,.91,0);
  const teal = mat(0x36c8c0,.46,.08,{emissive:0x1bbcae,emissiveIntensity:1.55});
  const amber = mat(0xffc28b,.48,.08,{emissive:0xff9d50,emissiveIntensity:1.7});
  const dial = mat(0x416b6a,.55,.09,{emissive:0x42baa6,emissiveIntensity:.8});
  const silver = mat(0xaaaeb4,.48,.48);
  const glass = new THREE.MeshBasicMaterial({color:0x90d9f3, transparent:true, opacity:.055, depthWrite:false});
  const city = [
    new THREE.MeshBasicMaterial({color:0x2d3f57}),
    new THREE.MeshBasicMaterial({color:0x25354b}),
    new THREE.MeshBasicMaterial({color:0x344964}),
    new THREE.MeshBasicMaterial({color:0x3e4c62}),
    new THREE.MeshBasicMaterial({color:0x213753}),
  ];
  const cityLit = [
    new THREE.MeshBasicMaterial({color:0xcd9872}),
    new THREE.MeshBasicMaterial({color:0x738fae}),
    new THREE.MeshBasicMaterial({color:0x4c627d}),
    new THREE.MeshBasicMaterial({color:0xe6b587})
  ];
  const farGround = new THREE.MeshBasicMaterial({color:0x26374d});
  const geometries = {
    box:new THREE.BoxGeometry(1,1,1),
    cyl:new THREE.CylinderGeometry(.5,.5,1,12),
    leaf:new THREE.SphereGeometry(.5,8,6)
  };
  const sets = new Map(), stamp = new THREE.Object3D();
  function add(shape, material, x,y,z, a,b,c, rx=0,ry=0,rz=0){
    const key = shape + ":" + material.id;
    if(!sets.has(key))sets.set(key,{shape,material, matrices:[]});
    stamp.position.set(x,y,z);stamp.rotation.set(rx,ry,rz);stamp.scale.set(a,b,c);
    stamp.updateMatrix();
    sets.get(key).matrices.push(stamp.matrix.clone());
  }
  const B=(...args)=>add("box",...args);
  const C=(...args)=>add("cyl",...args);
  const E=(...args)=>add("leaf",...args);
  // Rail between two endpoints. Cylinder local Y is the sole longitudinal axis.
  const dv = new THREE.Vector3(), up = new THREE.Vector3(0,1,0), q = new THREE.Quaternion();
  const ang = new THREE.Euler();
  function rail(material,x1,y1,z1,x2,y2,z2,d){
    dv.set(x2-x1,y2-y1,z2-z1);
    const l=dv.length();
    q.setFromUnitVectors(up,dv.multiplyScalar(1/l));
    ang.setFromQuaternion(q);
    C(material,(x1+x2)/2,(y1+y2)/2,(z1+z2)/2,d,l,d,ang.x,ang.y,ang.z);
  }
  const H = Math.PI/2;
  // Floor grid: narrow recessed graphite joints are the actual dark backing,
  // not lines painted above the surface. The warm central path stays wide open.
  B(graphite,0,-.17,0,18.3,.28,16.3);
  for(let ix=0;ix<12;ix++)for(let iz=0;iz<10;iz++){
    const x=-8.25+ix*1.5,z=-7.20+iz*1.6;
    const central=(Math.abs(x)<2.5);
    B(central?floorTrack:(ix+iz)%3===0?floorAlt:floor,x,-.03,z,1.485,.06,1.585);
  }
  for(const x of [-2.30,2.30]){
    for(let i=0;i<8;i++){
      B(floorLine,x,.001,-6.82+i*1.78,.023,.002,.61);
      B(floorLine,x+(x<0?-.18:.18),.001,-6.82+i*1.78,.10,.002,.023);
    }
  }

  // Side walls, framing and baseboards.
  for(const side of [-1,1]){
    B(wallDark,side*8.95,2.28,.2,.26,4.56,15.2);
    B(trim,side*8.80,.14,.2,.15,.28,15.2);
    B(plankDark,side*8.80,2.36,.40,.10,2.45,12.5);
    for(let z=-5.65;z<=6.3;z+=.27)B(plank,side*8.72,2.36,z,.11,2.48,.065);
    for(const z of [-6.6,-2.55,1.75,6.65]){
      B(graphite,side*8.65,2.29,z,.5,4.58,.53);
      B(teal,side*8.36,2.22,z,.022,2.95,.055);
    }
    B(amber,side*8.55,3.8,.12,.028,.04,13.8);
  }
  // Facing the glass wall and the city. Distinct sill, vertical mullions,
  // discreet transparent panes, overhead soffit, and teal edge lighting.
  B(wall,-.06,.22,-7.77,18.1,.44,.28);
  B(wall,-.06,4.20,-7.77,18.1,.65,.31);
  B(trim,-.06,.48,-7.67,18.1,.09,.43);
  B(brass,-.06,.516,-7.42,17.92,.025,.025);
  B(trim,-.06,3.77,-7.68,18.1,.09,.28);
  B(trim,-.06,1.81,-7.69,18.1,.042,.087);
  for(let i=0;i<=8;i++){
    const x=-8.8+i*2.2;
    B(graphite,x,2.12,-7.69,i===0||i===8?.35:.10,3.36,.23);
    if(i<8)B(glass,x+1.1,2.12,-7.70,2.10,3.21,.012);
  }
  B(teal,-.06,3.73,-7.51,17.88,.016,.027);
  // Geometric roof and an upholstered-wood entrance on the opposite wall.
  B(ceiling,0,4.62,0,18.2,.25,16.15);
  for(const z of [-6.3,-3.04,.24,3.52,6.5]){
    B(graphite,0,4.43,z,18.0,.13,.32);
    for(const x of [-5.37,0,5.37]){
      B(amber,x,4.349,z,3.34,.023,.09);
    }
  }
  for(const x of [-7.15,7.15])B(amber,x,4.348,.2,.06,.02,12.6);
  B(wall,0,2.25,7.96,18.08,4.5,.24);
  for(const x of [-6.2,6.2]){
    B(wallDark,x,2.10,7.79,4.3,3.3,.18);
    B(plank,x,1.1,7.65,4.3,1.14,.11);
  }
  B(graphite,0,1.45,7.74,2.35,2.9,.14);
  for(const x of [-.54,.54]){
    B(wallDark,x,1.44,7.61,1.035,2.77,.12);
    B(dial,x,1.86,7.536,.68,1.40,.016);
    B(silver,x*.25,1.12,7.505,.034,.22,.03);
  }
  for(const x of [-1.17,1.17])B(teal,x,1.44,7.56,.04,2.82,.035);
  B(teal,0,2.88,7.56,2.38,.037,.035);
  // A small 3D gym emblem in lieu of raster signage.
  for(let k=0;k<3;k++){
    const x=-.30+k*.3;
    B(k===1?amber:brass,x,3.38,7.773,.24,.055,.06,0,0,(k-1)*.52);
  }

  // City skyline in three depth layers. The windows are tiny boxes batched
  // by material, not a backdrop. Camera motion creates their real parallax.
  let seed=339815;
  const rand=()=>((seed=(1664525*seed+1013904223)>>>0)/4294967296);
  B(farGround,0,-1.7,-28,95,.12,37);
  for(let layer=0;layer<3;layer++){
    const z=-12-layer*8.3, n=layer===0?17:20, cell=layer===0?2.36:3.3;
    for(let i=0;i<n;i++){
      const w=cell*(.55+rand()*.32), h=2+rand()*2.5+layer*.62+(i%6===1?1.38:0);
      const x=(i-(n-1)/2)*cell+(rand()-.5)*.8;
      const d=1.2+rand()*1.45, zz=z-rand()*3;
      B(city[(i*3+layer)%city.length],x,h/2-1.6,zz,w,h,d);
      B(city[(i+2+layer)%city.length],x,h-1.56,zz,w*.85,.11,d*.81);
      if(i%6===1 && layer!==0){
        B(city[1],x,h-1.35,zz,w*.32,.46,.55);
        B(cityLit[0],x,h-.82,zz,.04,.65,.04);
      }
      const cols=layer===0?5:4, rows=Math.floor(h/.45);
      for(let f=1;f<rows;f++){
        const yy=-1.52+f*.42;
        for(let col=0;col<cols;col++){
          if(rand()<.38)continue;
          const xx=x+w*((col+.5)/cols-.5);
          const m=cityLit[Math.floor(rand()*cityLit.length)];
          B(m,xx,yy,zz+d*.501,w*.115,.105,.015);
        }
      }
    }
  }

  // Treadmills along the glass. Shaped rails, rear adjustment rollers,
  // running deck/belt and illuminated monitor. Main aisle is left clear.
  function treadmill(x,z) {
    B(rackSteel,x,.13,z,1.04,.23,2.00);
    B(steel,x,.205,z,.99,.075,1.93);
    B(rubber,x,.250,z,.75,.029,1.73);
    for(let i=0;i<6;i++)B(trim,x,.266,z-.76+i*.287,.73,.002,.008);
    for(const s of [-1,1]){
      B(rubber,x+s*.40,.065,z+.79,.22,.14,.22);
      B(paint,x+s*.46,.235,z,.08,.105,1.9);
      rail(steel,x+s*.42,.23,z-.65,x+s*.40,1.18,z-.77,.081);
      rail(rubber,x+s*.40,1.15,z-.76,x+s*.43,1.05,z-.19,.074);
    }
    B(rackSteel,x,1.205,z-.79,.89,.18,.23,-.27);
    B(dial,x,1.287,z-.782,.47,.02,.113,-.27);
    B(amber,x+.274,1.284,z-.775,.055,.02,.055,-.27);
    C(steel,x,.172,z+.93,.145,.92,.145,0,0,H);
  }
  for(const x of [-5.45,-2.72,0,2.72,5.45])treadmill(x,-5.75);

  // Dumbbells and padded benches along the west side. Heavy plates and
  // knurled grips are distinct pieces rather than flat decals.
  function dumbbell(x,y,z, w, dia){
    C(silver,x,y,z,.073,w,.073,0,0,H);
    for(const s of [-1,1]){
      const xx=x+s*(w*.42);
      C(rubber,xx,y,z,dia,.062,dia,0,0,H);
      C(steel,xx+s*.035,y,z,dia*.47,.019,dia*.47,0,0,H);
    }
  }
  for(const z of [-2.05,2.42]){
    const x=-7.25;
    B(rackSteel,x,.51,z,1.15,.095,3.28);
    B(steel,x,.93,z,1.15,.10,3.28);
    for(const dz of [-1.46,1.46])B(paint,x,.47,z+dz,1.2,.89,.10);
    for(let i=0;i<6;i++){
      const dz=(i-2.5)*.5;
      dumbbell(x,.66,z+dz,.66,.20+.013*i);
      dumbbell(x,1.085,z+dz,.66,.18+.014*i);
    }
  }
  function bench(x,z,angled){
    B(steel,x,.11,z,.34,.15,1.52);
    for(const dz of [-.65,.65]){
      B(paint,x,.09,z+dz,.77,.145,.14);
      B(steel,x,.27,z+dz,.12,.40,.14);
    }
    B(upholstery,x,.397,z+.43,.515,.114,.50);
    B(upholstery,x,angled?.54:.397,z-.22,.515,.115,.94,angled?-.40:0);
    B(trim,x,.364,z-.28,.47,.022,.86);
  }
  bench(-5.65,-.72,false);bench(-5.65,2.65,true);
  bench(6.31,1.32,true);bench(6.31,-2.64,false);
  // Squat cage and plate trees on the east side.
  for(const z of [-2.52,1.42]){
    const x=6.55;
    for(const sx of [-1,1]) for(const sz of [-1,1]){
      const xx=x+sx*.75, zz=z+sz*.70;
      B(rackSteel,xx,1.24,zz,.119,2.48,.119);
      B(steel,xx,.067,zz,.26,.095,.26);
      for(let i=0;i<7;i++)B(steel,xx+(sx<0?.067:-.067),.65+i*.18,zz,.014,.025,.043);
    }
    for(const sz of [-1,1])B(steel,x,2.43,z+sz*.70,1.67,.103,.112);
    for(const sx of [-1,1])B(steel,x+sx*.75,2.43,z,.112,.103,1.52);
    C(silver,x,1.23,z-.19,.06,2.27,.06,0,0,H);
    for(const sx of [-1,1]){
      C(rubber,x+sx*.86,1.23,z-.19,.43,.075,.43,0,0,H);
      C(steel,x+sx*.91,1.23,z-.19,.14,.04,.14,0,0,H);
    }
  }

  // Detail near the entrance and window edges.
  for(const [x,z] of [[-7.40,-6.80],[7.38,-6.87],[-6.74,6.46],[6.68,6.47]]){
    C(sage,x,.24,z,.50,.48,.50);
    C(rubber,x,.467,z,.47,.021,.47);
    for(let i=0;i<7;i++){
      const theta=i*2.3999, len=.25+rand()*.32;
      const dx=Math.cos(theta)*len*.65,dz=Math.sin(theta)*len*.65;
      rail(sage,x,.45,z,x+dx,.65+len,z+dz,.019);
      E(i%2?leaf:sage,x+dx,.71+len,z+dz,.13,.38,.096,Math.sin(theta)*.74,theta,Math.cos(theta)*.75);
    }
  }

  let instances=0;
  let triangles=0;
  for(const {shape,material,matrices} of sets.values()){
    const geometry=geometries[shape];
    const objects=new THREE.InstancedMesh(geometry,material,matrices.length);
    objects.name=(shape==="box"?"Architectural batch":"Prop detail batch")+":"+material.id;
    for(let i=0;i<matrices.length;i++)objects.setMatrixAt(i,matrices[i]);
    objects.instanceMatrix.needsUpdate=true;
    objects.computeBoundingSphere();
    // Real-time shadows on the entire static room cost a separate mobile pass.
    // The local lights still shade the meshes; the player can use contact shadow.
    objects.castShadow=false;objects.receiveShadow=true;
    room.add(objects);
    instances+=matrices.length;
    triangles+=(geometry.index?.count??geometry.attributes.position.count)/3*matrices.length;
  }
  room.userData.floorY=0;
  room.userData.cameraRadiusClear=3.8;
  room.userData.batchCount=sets.size;
  room.userData.instances=instances;
  room.userData.triangles=triangles;
  return room;
}
