import * as THREE from "./three.module.min.js";
import {cityResidentStyle,createCityVenue3D} from "./venues.js";
import {createCityResident} from "./characters.js";

const clamp=(v,lo,hi)=>Math.max(lo,Math.min(hi,v));
const turn=2*Math.PI;
const normalize=s=>((s+Math.PI)%turn+turn)%turn-Math.PI;

export function mountCityGym3D({canvas,controls,location,residents,onError}){
  const venue=createCityVenue3D(THREE,location);
  const look=venue.style||{};
  const start={yaw:.39,pitch:.145,distance:clamp(venue.camera?.radius??3.7,2.7,4.2)};
  const appearance=cityResidentStyle(location);
  let renderer;
  try {
    renderer=new THREE.WebGLRenderer({canvas,antialias:true,powerPreference:"low-power",alpha:false});
  } catch {
    throw new Error("WebGL2 unavailable");
  }
  renderer.setPixelRatio(Math.min(1.45,window.devicePixelRatio||1));
  renderer.outputColorSpace=THREE.SRGBColorSpace;
  renderer.toneMapping=THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure=1.22;
  const scene=new THREE.Scene();
  scene.background=new THREE.Color(look.background??0x151b29);
  scene.fog=new THREE.Fog(look.fogColor??look.background??0x151b29,look.fogNear??13,look.fogFar??38);
  scene.add(venue.group);
  const castGroup=new THREE.Group(),shadows=new THREE.Group();scene.add(castGroup,shadows);
  const camera=new THREE.PerspectiveCamera(45,1,.075,58);
  const target=new THREE.Vector3(0,venue.camera?.targetY??.92,0);
  const state={...start};
  scene.add(new THREE.HemisphereLight(0xffe6c6,0x354968,2.05));
  const key=new THREE.DirectionalLight(0xffebcd,2.1);key.position.set(1.7,4.2,2.7);scene.add(key);
  const rim=new THREE.DirectionalLight(0x79c4f6,1.3);rim.position.set(-2.8,2.6,-2.5);scene.add(rim);
  const roomLight=new THREE.PointLight(0xffca8c,46,16,2);roomLight.position.set(0,4,.9);scene.add(roomLight);
  const shadeGeo=new THREE.CircleGeometry(.33,22);
  const shadeMat=new THREE.MeshBasicMaterial({color:0x100f17,transparent:true,opacity:.22,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1});
  let cast=[],castKey="",viewerKey="";
  function release(group){
    const geometries=new Set(),materials=new Set();
    group.traverse(obj=>{
      if(obj.geometry)geometries.add(obj.geometry);
      for(const mat of Array.isArray(obj.material)?obj.material:[obj.material])if(mat)materials.add(mat);
    });
    for(const geometry of geometries)geometry.dispose();
    for(const material of materials)material.dispose();
  }
  function setResidents(people=[]){
    const list=people.slice(0,6);
    const nextKey=JSON.stringify(list.map(person=>[person.id,person.name]));
    if(castKey===nextKey)return;
    const newCast=list.map((person,i)=>{
      const actor=createCityResident(THREE,person,{style:appearance});
      if(!actor?.group?.isGroup)throw new Error("Invalid 3D resident");
      actor.group.position.set(i===0?0:((i%2===0?1:-1)*Math.ceil(i/2)*.75),0,i===0?0:-.63-Math.floor((i-1)/2)*.32);
      actor.group.rotation.y=i===0?0:actor.group.position.x*.22;
      return actor;
    });
    release(castGroup);castGroup.clear();shadows.clear();
    cast=newCast;castKey=nextKey;
    for(const actor of cast){
      castGroup.add(actor.group);
      const shadow=new THREE.Mesh(shadeGeo,shadeMat);
      shadow.rotation.x=-Math.PI/2;
      shadow.position.copy(actor.group.position);shadow.position.y=.008;
      shadow.scale.y=.74;shadows.add(shadow);
    }
    canvas.dataset.residents=String(cast.length);
    redraw();
  }
  function setGallery(person){
    if(!person?.id)return;
    viewerKey=person.id;setResidents([person]);canvas.dataset.gallery="true";
    Object.assign(state,start);redraw();
  }
  function setLive(people){
    if(viewerKey){viewerKey="";delete canvas.dataset.gallery;Object.assign(state,start);}
    setResidents(people);
  }
  canvas.dataset.place=location.id;
  const reduce=matchMedia("(prefers-reduced-motion: reduce)");
  const life=new AbortController();
  const on=(el,event,handler,extra={})=>el.addEventListener(event,handler,{...extra,signal:life.signal});
  const pointers=new Map();
  let dead=false,raf=0,lastPaint=-Infinity,dirty=true,previous=performance.now(),elapsed=0;
  let width=0,height=0,orbit=false;
  const observer=typeof ResizeObserver==="function"?new ResizeObserver(()=>{dirty=true;queue();}):null;
  observer?.observe(canvas);
  function paint(now){
    if(dead||document.hidden)return;
    const w=canvas.clientWidth,h=canvas.clientHeight;
    if(!w||!h)return;
    if(w!==width||h!==height){width=w;height=h;camera.aspect=w/h;camera.updateProjectionMatrix();renderer.setSize(w,h,false);dirty=true;}
    if(w/h<.76){
      camera.fov=49;
    }else{
      camera.fov=44;
    }
    camera.updateProjectionMatrix();
    const dt=clamp((now-previous)/1000,0,.085);
    previous=now;
    if(!reduce.matches){
      elapsed+=dt;
      cast.forEach((actor,i)=>actor.update?.(elapsed+i*.37));
      if(orbit)state.yaw=normalize(state.yaw+dt*.43);
    }
    const horizontal=state.distance*Math.cos(state.pitch);
    camera.position.set(Math.sin(state.yaw)*horizontal,target.y+Math.sin(state.pitch)*state.distance,Math.cos(state.yaw)*horizontal);
    camera.lookAt(target);
    renderer.render(scene,camera);
    canvas.dataset.viewReady="true";
    canvas.dataset.cameraAzimuth=String(Math.round(state.yaw*1000));
    canvas.dataset.drawCalls=String(renderer.info.render.calls);
    canvas.dataset.triangles=String(renderer.info.render.triangles);
    dirty=false;lastPaint=now;
  }
  function frame(now){
    raf=0;
    if(dead||document.hidden)return;
    if(dirty||(!reduce.matches&&now-lastPaint>40)){
      try{paint(now);}catch{onError?.();return;}
    }
    if(!reduce.matches)queue();
  }
  function queue(){if(!dead&&!document.hidden&&!raf)raf=requestAnimationFrame(frame);}
  function redraw(){dirty=true;queue();}
  function zoom(delta){state.distance=clamp(state.distance+delta,2.05,Math.max(4.0,start.distance+.6));redraw();}
  function stopOrbit(){
    orbit=false;controls.querySelector("[data-gym-action='orbit']")?.setAttribute("aria-pressed","false");
  }
  function tap(action){
    if(action==="orbit"){
      if(reduce.matches){state.yaw=normalize(state.yaw+Math.PI/4);}
      else{orbit=!orbit;controls.querySelector("[data-gym-action='orbit']")?.setAttribute("aria-pressed",String(orbit));}
    }else{
      stopOrbit();
      if(action==="left")state.yaw=normalize(state.yaw-.52);
      if(action==="right")state.yaw=normalize(state.yaw+.52);
      if(action==="closer")zoom(-.55);
      if(action==="reset")Object.assign(state,start);
    }
    redraw();
  }
  on(controls,"click",event=>{
    const action=event.target.closest?.("[data-gym-action]")?.dataset.gymAction;
    if(action)tap(action);
  });
  on(canvas,"keydown",event=>{
    const action={ArrowLeft:"left",ArrowRight:"right","+":"closer","=":"closer",Home:"reset"}[event.key];
    if(action){event.preventDefault();tap(action);}
    else if(event.key==="-"){event.preventDefault();zoom(.5);}
  });
  on(canvas,"pointerdown",event=>{
    if(event.pointerType==="mouse"&&event.button!==0)return;
    stopOrbit();
    try{canvas.setPointerCapture(event.pointerId);}catch{/* Native gestures can cancel capture. */}
    pointers.set(event.pointerId,{x:event.clientX,y:event.clientY});
  });
  on(canvas,"pointermove",event=>{
    const old=pointers.get(event.pointerId);if(!old)return;
    const next={x:event.clientX,y:event.clientY};
    if(pointers.size===2){
      const other=[...pointers].find(([id])=>id!==event.pointerId)[1];
      const drift=Math.hypot(next.x-other.x,next.y-other.y)-Math.hypot(old.x-other.x,old.y-other.y);
      zoom(-drift*.014);
    }else if(pointers.size===1){
      state.yaw=normalize(state.yaw-(next.x-old.x)*.012);
      state.pitch=clamp(state.pitch+(next.y-old.y)*.007,-.055,.46);
      redraw();
    }
    pointers.set(event.pointerId,next);
  });
  for(const name of ["pointerup","pointercancel","lostpointercapture"])on(canvas,name,event=>pointers.delete(event.pointerId));
  on(canvas,"wheel",event=>{event.preventDefault();stopOrbit();zoom(event.deltaY*.004);},{passive:false});
  on(window,"resize",redraw);
  on(reduce,"change",()=>{stopOrbit();redraw();});
  on(document,"visibilitychange",()=>{
    if(document.hidden){cancelAnimationFrame(raf);raf=0;stopOrbit();}
    else{previous=performance.now();redraw();}
  });
  on(canvas,"webglcontextlost",event=>{event.preventDefault();onError?.();});
  function destroy(){
    if(dead)return;dead=true;cancelAnimationFrame(raf);raf=0;
    life.abort();observer?.disconnect();pointers.clear();stopOrbit();
    release(scene);
    shadeGeo.dispose();shadeMat.dispose();
    renderer.dispose();
    renderer.forceContextLoss();
    for(const name of ["viewReady","cameraAzimuth","drawCalls","triangles","place","residents","gallery","galleryId"])delete canvas.dataset[name];
  }
  try{setResidents(residents);paint(performance.now());}catch(error){destroy();throw error;}
  queue();
  return {destroy,setLive,setGallery};
}
