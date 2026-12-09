// An original stylized Sofia: fully modeled surfaces and baked local meshes.
// Meter scale. Feet on y=0, eyes toward +Z. No external files or textures.
export function createSofia(THREE,{style="default"}={}) {
  const gown=style==="evening"||style==="formal";
  const { Group, Vector3, Mesh, MeshStandardMaterial, SphereGeometry, BufferGeometry,
    Float32BufferAttribute, CatmullRomCurve3, TubeGeometry } = THREE;
  const vec=(x=0,y=0,z=0)=>new Vector3(x,y,z);
  const surface=(color,roughness=.58,metalness=0)=>new MeshStandardMaterial({color,roughness,metalness});
  const m={
    skin:surface(0xb88370,.65), lip:surface(0x9b4e56,.61), lipLower:surface(0xb96770,.48),
    mouth:surface(0x5b3336), ear:surface(0xa36758), white:surface(0xe4d9d3),
    iris:surface(0x6a4830), pupil:surface(0x201a1b,.38), glint:surface(0xf8efe4,.32),
    lash:surface(0x261c1c), brow:surface(0x342323,.78), hair:surface(0x181416,.57), lock:surface(0x201a1c,.57),
    sheen:surface(0x31282a,.57), fabric:surface(0x242329,.89), seams:surface(0x383740,.9),
    piping:surface(0xc3b7ac,.9), sole:surface(0xaaa3a0,.82),
    outsole:surface(0x3f3a41,.89), shoe:surface(0x29272b,.78),
    gold:surface(0xe4a764,.38,.55), topDark:surface(0x171820,.82),
  };
  const group=new Group();group.name="Sofia";
  const trunk=new Group();group.add(trunk);
  const head=new Group();head.position.y=1.492;trunk.add(head);
  const limbs=[];
  const sphere=new SphereGeometry(1,16,12);
  function put(parent,geometry,mat) {
    const mesh=new Mesh(geometry,mat);
    mesh.castShadow=true;mesh.receiveShadow=false;parent.add(mesh);return mesh;
  }
  function ell(parent,mat,x,y,z,sx,sy,sz,rx=0,ry=0,rz=0){
    const o=put(parent,sphere,mat);
    o.position.set(x,y,z);o.scale.set(sx,sy,sz);o.rotation.set(rx,ry,rz);return o;
  }
  // Loft along a smooth path. Sizes are cross-section radii. By default X and Z
  // widths are measured across and forward on the character, not the camera.
  function loft(parent,mat,stations,radial=16,samples=0){
    // stations: [x,y,z, halfWidth, halfDepth]
    const path=new CatmullRomCurve3(stations.map(a=>vec(...a.slice(0,3))));
    const profile=new CatmullRomCurve3(stations.map(a=>vec(a[3],a[4],0)));
    const n=samples||Math.max(stations.length*3,8);
    const pos=[],tri=[];
    for(let i=0;i<=n;i++){
      const u=i/n,c=path.getPoint(u),t=path.getTangent(u),pr=profile.getPoint(u);
      const ref=Math.abs(t.x)<.94?vec(1,0,0):vec(0,0,1);
      const tx=ref.clone().addScaledVector(t,-ref.dot(t)).normalize();
      const tz=tx.clone().cross(t).normalize();
      for(let j=0;j<radial;j++){
        const a=j/radial*Math.PI*2;
        const p=c.clone().addScaledVector(tx,Math.max(pr.x,.00015)*Math.cos(a))
          .addScaledVector(tz,Math.max(pr.y,.00015)*Math.sin(a));
        pos.push(p.x,p.y,p.z);
      }
    }
    for(let i=0;i<n;i++)for(let j=0;j<radial;j++){
      const a=i*radial+j,b=i*radial+(j+1)%radial,c=b+radial,d=a+radial;
      tri.push(a,d,b,b,d,c);
    }
    // Caps face out even for a downward-running path.
    for(let j=1;j<radial-1;j++){
      tri.push(0,j,j+1,n*radial,n*radial+j+1,n*radial+j);
    }
    const g=new BufferGeometry();g.setAttribute("position",new Float32BufferAttribute(pos,3));
    g.setIndex(tri);g.computeVertexNormals();return put(parent,g,mat);
  }
  const rings=(parent,mat,p,radial=28)=>loft(parent,mat,p.map(([y,w,d,z=0])=>[0,y,z,w,d]),radial);
  const line=(parent,mat,list,r=.003,n=12)=>put(parent,new TubeGeometry(new CatmullRomCurve3(list.map(a=>vec(...a))),n,r,6,false),mat);
  // A continuous skinned core rather than stacked primitive joints.
  rings(trunk,m.skin,[
    [1.024,.125,.070,-.005],[1.035,.13,.073,-.005],[1.095,.12,.068,0],[1.151,.127,.074,.008],
    [1.223,.151,.093,.017],[1.297,.166,.096,.018],[1.355,.166,.08,.008],
    [1.399,.172,.062,-.008],[1.427,.135,.055,-.01],[1.453,.066,.044,-.006],
    [1.468,.042,.041,-.005],[1.516,.039,.037,-.004],[1.527,.036,.034,-.004],
  ]);
  rings(trunk,m.topDark,[
    [1.195,.145,.093,.011],[1.208,.152,.096,.012],[1.245,.166,.109,.016],
    [1.293,.174,.112,.016],[1.333,.173,.102,.008],[1.355,.169,.091,.007],
  ]);
  rings(trunk,m.seams,[
    [1.194,.147,.095,.011],[1.207,.153,.098,.012],[1.212,.155,.098,.012],
  ]);
  if(gown){
    // True 3D dress shell with an open hem slit and open waist cutout.
    const satin=surface(0x17151c,.59),around=52;
    satin.side=THREE.DoubleSide;
    const rows=[
      [.02,.222,.192,.005,.26],[.14,.190,.158,-.003,.22],[.29,.166,.133,-.008,.14],
      [.45,.154,.124,-.012,.05],[.60,.172,.124,-.008,.002],[.79,.182,.128,-.01,0],
      [.9,.172,.113,-.020,0],[.969,.160,.099,-.016,0],[1.04,.141,.088,-.002,0],
      [1.124,.137,.086,.004,0],
    ],p=[],faces=[];
    for(let j=0;j<rows.length;j++){
      const [h,w,d,z,gap]=rows[j];
      for(let i=0;i<=around;i++){
        const a=1.99+gap+i/around*(Math.PI*2-gap*2);
        const fold=(1-j/(rows.length-1))*(.004*Math.sin(6*a+j*.37)+.003*Math.cos(10*a-j*.33));
        const dip=j===rows.length-1?.073*Math.pow(Math.max(0,Math.sin(a)),12)-.086*Math.pow(Math.max(0,-Math.sin(a)),1.6):0;
        p.push((w+fold)*Math.cos(a),h-dip,z+(d+fold)*Math.sin(a));
      }
    }
    for(let j=0;j<rows.length-1;j++)for(let i=0;i<around;i++){
      const a=j*(around+1)+i,b=a+1,c=b+around+1,d=a+around+1;faces.push(a,d,b,b,d,c);
    }
    const dress=new BufferGeometry();
    dress.setAttribute("position",new Float32BufferAttribute(p,3));dress.setIndex(faces);dress.computeVertexNormals();
    put(trunk,dress,satin);
    for(const side of [-1,1]){
      loft(trunk,satin,[[side*.117,1.08,-.003,.020,.060],[side*.115,1.15,.016,.024,.072],
        [side*.107,1.21,.028,.043,.081],[side*.101,1.282,.028,.055,.093],
        [side*.116,1.344,.011,.046,.078],[side*.136,1.396,-.014,.033,.053]],18);
    }
    const clasp=[];
    for(let i=0;i<=20;i++){
      const a=Math.PI*2*i/20;clasp.push([.009*Math.cos(a)-.005,1.213+.014*Math.sin(a),.111]);
    }
    line(trunk,m.gold,clasp,.0025,20);
    line(trunk,m.gold,clasp.map(([x,y,z])=>[x+.012,y+.004,z-.001]),.0023,20);
  }
  // Shoulder straps travel over the shoulder and join at the back.
  if(!gown)for(const s of [-1,1]){
    line(trunk,m.topDark,[[s*.113,1.332,.083],[s*.128,1.375,.057],[s*.131,1.411,.014],
      [s*.118,1.397,-.053],[s*.084,1.355,-.077],[s*.065,1.328,-.077]],.008,20);
    line(trunk,m.seams,[[s*.114,1.203,.068],[s*.125,1.237,.082],[s*.122,1.264,.093]],.0016,7);
  }
  if(!gown)rings(trunk,m.fabric,[
    [.843,.082,.057,-.027],[.866,.137,.085,-.027],[.909,.166,.101,-.027],
    [.955,.163,.099,-.022],[.989,.147,.089,-.011],[1.02,.137,.080,-.006],
  ]);
  if(!gown)rings(trunk,m.seams,[[1.015,.141,.087,-.006],[1.034,.137,.085,-.004],[1.046,.134,.084,-.004]]);
  for(const s of [-1,1]){
    // Long tapered legs with separate calf and knee controls in the same smooth mesh.
    loft(group,m.skin,[
      [s*.082,.82,-.011,.075,.069],
      [s*.087,.743,.001,.071,.068],[s*.085,.642,.012,.058,.056],
      [s*.084,.554,.022,.045,.043],[s*.087,.503,.023,.04,.04],
      [s*.088,.47,.008,.039,.037],[s*.092,.408,-.016,.047,.045],
      [s*.095,.34,-.03,.043,.041],[s*.098,.245,-.027,.035,.035],
      [s*.102,.148,-.013,.026,.027],[s*.102,.082,0,.026,.028],
    ],20);
    if(!gown)loft(group,m.fabric,[
      [s*.078,.915,-.025,.074,.070],[s*.079,.886,-.026,.082,.077],
      [s*.083,.847,-.017,.084,.08],[s*.087,.795,-.006,.082,.077],
    ],20);
    // White piping hugs the outer seam and traced hem.
    if(!gown)line(group,m.piping,[[s*.153,.99,-.007],[s*.163,.919,-.02],[s*.173,.85,-.016],[s*.168,.80,-.006]],.0028,12);
    const hem=[];
    for(let j=0;j<=20;j++){
      const a=(j===20?0:j)/20*Math.PI*2;
      hem.push([s*.087+.081*Math.cos(a),.795+s*.004*Math.cos(a),-.006+.076*Math.sin(a)]);
    }
    if(!gown)line(group,m.piping,hem,.0033,28);
    // Low-profile athletic shoe, contrast midsole and toe-safe ground clearance.
    const shoeX=s*.102;
    ell(group,m.outsole,shoeX,.012,.051,.041,.012,.088,0,s*.12,0);
    ell(group,gown?m.shoe:m.sole,shoeX,.026,.051,.042,.016,.089,0,s*.12,0);
    ell(group,m.shoe,shoeX,.058,.053,.041,.037,.086,0,s*.12,0);
    ell(group,m.fabric,shoeX,.077,.022,.034,.030,.052,0,s*.12,0);
    for(let j=0;j<3;j++){
      const z=.042+j*.013;
      line(group,m.seams,[[shoeX-.023,.09-j*.005,z],[shoeX,.096-j*.005,z+.001],[shoeX+.023,.09-j*.005,z]],.0018,6);
    }
    // Arms anchored at the shoulders. Small joint rotations move the whole forearm.
    const arm=new Group();arm.position.set(s*.153,1.395,-.003);trunk.add(arm);limbs.push(arm);
    loft(arm,gown?m.topDark:m.skin,[
      [-s*.010,.021,0,.029,.035],[s*.024,-.006,.003,.045,.045],
      [s*.049,-.059,.001,.037,.037],[s*.067,-.145,.001,.032,.033],
      [s*.083,-.205,.008,.027,.028],[s*.092,-.238,.01,.025,.025],
      [s*.10,-.27,.022,.029,.028],[s*.108,-.315,.035,.022,.022],
      [s*.115,-.381,.056,.017,.018],
    ],18);
    ell(arm,m.skin,s*.116,-.413,.059,.021,.043,.016,-.11,0,s*.09);
    // Bent fingertips are modeled in the palm plane, small enough not to dominate the face.
    for(let j=0;j<4;j++){
      const f=s*(.102+j*.0085);
      ell(arm,m.skin,f,-.448-(j===1?.005:0),.059-j*.001,.006,.023-j*.0012,.007,-.16,0,s*.03);
    }
    ell(arm,m.skin,s*.097,-.418,.077,.008,.024,.009,-.47,0,-s*.24);
    if(s===1){
      loft(arm,m.gold,[[s*.114,-.375,.054,.018,.02],[s*.115,-.382,.056,.018,.02]],12,5);
    }
  }
  // Facial landmarks are separate modeled volumes on a continuous jaw, cheek
  // and forehead mesh. +Z is the front in all cameras.
  rings(head,m.skin,[
    [.003,.024,.029,.010],[.017,.040,.045,.007],[.036,.056,.057,.003],
    [.063,.068,.068,-.002],[.098,.079,.074,-.006],[.129,.080,.075,-.01],
    [.165,.076,.068,-.015],[.192,.065,.060,-.02],[.215,.039,.038,-.023],
    [.228,.002,.003,-.024],
  ],36);
  // Small nose bridge and tip, lower lip, expression.
  loft(head,m.skin,[[0,.087,.065,.014,.006],[0,.099,.080,.016,.013],[0,.111,.077,.010,.011],
    [0,.133,.068,.011,.007],[0,.143,.062,.007,.004]],16);
  ell(head,m.skin,0,.094,.080,.015,.010,.012);
  for(const s of [-1,1]){
    ell(head,m.skin,s*.074,.085,-.002,.013,.024,.011,0,0,-s*.15);
    ell(head,m.ear,s*.082,.084,.003,.004,.014,.006);
    ell(head,m.gold,s*.081,.064,.007,.0045,.006,.0038);
    const hoop=[];
    for(let j=0;j<=14;j++){
      const a=j/14*Math.PI*2;
      hoop.push([s*.080+.006*Math.cos(a),.052+.012*Math.sin(a),.008+.001*Math.cos(a)]);
    }
    line(head,m.gold,hoop,.0018,18);
    ell(head,m.white,s*.034,.119,.0605,.0175,.0067,.0068,0,s*.25,s*.02);
    ell(head,m.iris,s*.0325,.1185,.0664,.007,.0065,.0022,0,s*.17,0);
    ell(head,m.pupil,s*.0325,.1185,.0682,.0033,.0045,.0013);
    ell(head,m.glint,s*.031,.1209,.0691,.0013,.0013,.0006);
    line(head,m.lash,[[s*.017,.120,.066],[s*.028,.125,.067],[s*.044,.124,.063],[s*.052,.121,.057]],.00155,12);
    line(head,m.brow,[[s*.016,.139,.064],[s*.026,.1415,.065],[s*.041,.142,.061],[s*.051,.139,.056]],.0018,15);
    line(head,m.brow,[[s*.049,.1395,.0565],[s*.054,.1365,.053],[s*.056,.135,.051]],.0010,9);
    ell(head,m.skin,s*.015,.091,.076,.007,.007,.007);
  }
  for(const s of [-1,1])ell(head,m.lip,s*.008,.070,.069,.013,.0047,.0058,0,s*.06,-s*.10);
  ell(head,m.lipLower,0,.063,.071,.020,.0056,.0058);
  line(head,m.mouth,[[-.018,.068,.070],[-.008,.067,.075],[.002,.066,.075],[.013,.067,.073],[.02,.071,.069]],.0009,11);
  // The chosen portrait has straight black hair and an exposed central part.
  // Three-dimensional locks hang behind the shoulders, away from outfit detail.
  ell(head,m.hair,0,.151,-.025,.084,.085,.064,.10,0,0);
  const partLock=(side,k,material)=>{
    const x=side*k;
    loft(head,material,[
      [side*.006+x*.04,.226,.030,.007,.010],
      [side*.042+x*.25,.214,.051,.030,.013],
      [side*.075+x*.35,.179,.033,.026,.014],
      [side*.087+x*.46,.127,.013,.018,.016],
      [side*.091+x*.70,.042,-.030,.018,.019],
      [side*.109+x,-.085,-.110,.030,.019],
      [side*.102+x,-.220,-.132,.033,.016],
      [side*.088+x,-.360,-.123,.028,.015],
      [side*.079+x,-.439,-.114,.002,.003],
    ],16);
  };
  for(const s of [-1,1]){
    partLock(s,.003,m.hair);
    partLock(s,.024,m.lock);
    loft(head,m.hair,[
      [s*.041,.174,-.053,.038,.043],[s*.043,.069,-.066,.054,.031],
      [s*.049,-.094,-.119,.061,.024],[s*.047,-.237,-.140,.056,.021],
      [s*.045,-.392,-.131,.046,.017],[s*.055,-.452,-.118,.009,.006],
    ],18);
    for(let i=0;i<4;i++){
      const d=i*.005;
      line(head,m.sheen,[
        [s*(.009+d*.55),.227-d*.45,.041],[s*(.053+d*.68),.211-d*.38,.063-d*.33],
        [s*(.084+d*.49),.164,.036-d*.55],[s*(.102+d*.73),.061,-.018-d*.48],
        [s*(.117+d*.55),-.077,-.101-d*.29],[s*(.112+d*.46),-.209,-.123-d*.22],
        [s*(.093+d*.47),-.362,-.115-d*.25],[s*(.091+d*.41),-.415,-.109-d*.24],
      ],.00075,26);
    }
  }
  line(trunk,m.gold,[[-.039,1.47,.024],[-.067,1.438,.044],[-.035,1.403,.064],
    [0,1.389,.074],[.034,1.402,.064],[.066,1.437,.045],[.039,1.47,.025]],.0016,24);
  ell(trunk,m.gold,0,1.381,.076,.005,.007,.0022);
  // Bake each rig part by material to avoid dozens of small CPU draw submissions.
  function bake(parent) {
    const bins=new Map();
    for(const o of [...parent.children]){
      if(!o.isMesh)continue;
      o.updateMatrix();
      const g=o.geometry.index?o.geometry.toNonIndexed():o.geometry.clone();
      g.applyMatrix4(o.matrix);
      const b=bins.get(o.material)||{p:[],n:[]};
      b.p.push(g.attributes.position.array);b.n.push(g.attributes.normal.array);
      bins.set(o.material,b);g.dispose();
      parent.remove(o);
      if(o.geometry!==sphere)o.geometry.dispose();
    }
    const join=chunks=>{
      const len=chunks.reduce((n,a)=>n+a.length,0),out=new Float32Array(len);
      let offset=0;for(const c of chunks){out.set(c,offset);offset+=c.length;}return out;
    };
    for(const [mat,b] of bins){
      const g=new BufferGeometry();
      g.setAttribute("position",new Float32BufferAttribute(join(b.p),3));
      g.setAttribute("normal",new Float32BufferAttribute(join(b.n),3));
      g.computeBoundingSphere();put(parent,g,mat);
    }
  }
  bake(group);bake(trunk);bake(head);limbs.forEach(bake);sphere.dispose();
  function update(timeSeconds=0) {
    const t=Number.isFinite(timeSeconds)?timeSeconds:0;
    trunk.rotation.y=Math.sin(t*.61)*.025;
    trunk.rotation.z=Math.sin(t*.74)*.006;
    head.rotation.y=Math.sin(t*.78+.4)*.060;
    head.rotation.z=Math.sin(t*.58)*.026;
    head.rotation.x=Math.sin(t*.92)*.012;
    limbs[0].rotation.x=Math.sin(t*.84)*.02;
    limbs[1].rotation.x=Math.sin(t*.84+1.6)*.02;
    limbs[0].rotation.z=.023+Math.sin(t*.73)*.011;
    limbs[1].rotation.z=-.023+Math.sin(t*.73+1.9)*.011;
  }
  group.userData.style=gown?"evening":"sport";
  update(0);
  return {group,update,height:1.763};
}
