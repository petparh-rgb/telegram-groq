import test from "node:test";
import assert from "node:assert/strict";
import {FIRST_WAVE} from "../src/city-resident-catalog.js";
import {planResidentImport,projectResidentRoutine,selectBackgroundResidents,validateResidentSchedule} from "../src/city-resident-roster.js";

const worldId="world-one";
const keys=FIRST_WAVE.map(p=>p.key);
const existing=Array.from({length:11},(_,i)=>({worldId,characterId:"existing-"+i,name:"Житель "+i,portrait_url:"existing",memory:"preserved"}));
const options={worldId,existing,profiles:FIRST_WAVE,approvedKeys:keys,complete:true};
test("first wave contains twelve distinct adults with valid public schedules",()=>{
  assert.equal(FIRST_WAVE.length,12);
  assert.equal(new Set(keys).size,12);
  for(const p of FIRST_WAVE){assert.ok(p.age>=18);assert.ok(validateResidentSchedule(p.schedule));assert.equal(Object.hasOwn(p,"portraitUrl"),false);}
});
test("dry-run creates only approved residents and preserves current profiles",()=>{
  const snapshot=JSON.stringify(existing);
  const plan=planResidentImport(options);
  assert.equal(plan.ready,true);assert.equal(plan.create.length,12);assert.equal(existing.length+plan.create.length,23);
  assert.equal(JSON.stringify(existing),snapshot);
  const imported=plan.create.map((p,i)=>({worldId,characterId:"new-"+i,profileKey:p.profileKey,name:p.profile.name,schedule:p.profile.schedule}));
  imported[0].name="Edited name";
  const replay=planResidentImport({...options,existing:[...existing,...imported]});
  assert.equal(replay.create.length,0);assert.equal(replay.keep.length,12);assert.equal(replay.ready,true);
  assert.equal(imported[0].name,"Edited name");
});
test("approval is explicit and unknown or repeated keys fail",()=>{
  assert.equal(planResidentImport({...options,approvedKeys:[]}).create.length,0);
  assert.equal(planResidentImport({...options,approvedKeys:["mark"]}).create.length,1);
  assert.throws(()=>planResidentImport({...options,approvedKeys:["unknown"]}));
  assert.throws(()=>planResidentImport({...options,approvedKeys:["mark","mark"]}));
  assert.throws(()=>planResidentImport({...options,complete:false}));
});
test("name collisions are reported rather than silently adopting a character",()=>{
  const result=planResidentImport({...options,existing:[...existing,{worldId,characterId:"other",name:" Марк "}]});
  assert.equal(result.ready,false);assert.equal(result.conflicts[0].key,"mark");assert.equal(result.create.length,11);
});
test("mixed worlds, duplicated membership and invalid profiles fail closed",()=>{
  assert.throws(()=>planResidentImport({...options,existing:[...existing,{worldId:"world-two",characterId:"foreign",name:"Foreign"}]}));
  assert.throws(()=>planResidentImport({...options,existing:[...existing,existing[0]]}));
  assert.throws(()=>planResidentImport({...options,profiles:[...FIRST_WAVE,FIRST_WAVE[0]]}));
  assert.throws(()=>planResidentImport({...options,profiles:[{...FIRST_WAVE[0],age:17},...FIRST_WAVE.slice(1)]}));
  assert.throws(()=>validateResidentSchedule({...FIRST_WAVE[0].schedule,locationId:"gymchanging"}));
  assert.throws(()=>validateResidentSchedule({...FIRST_WAVE[0].schedule,start:20}));
});
test("schedule is stable by character ID through rename, scoped to world and shift",()=>{
  const p=FIRST_WAVE.find(p=>p.key==="mark"),character={id:"mark-id",name:"Edited name",age:35},membership={worldId,characterId:character.id,schedule:p.schedule};
  const get=iso=>projectResidentRoutine({worldId,character,membership,now:new Date(iso)});
  assert.equal(get("2026-12-04T22:00:00Z").locationId,"nightclub");
  assert.equal(get("2026-12-05T04:59:00Z").locationId,"nightclub");
  assert.equal(get("2026-12-05T05:00:00Z").locationId,null);
  assert.equal(get("2026-12-07T04:00:00Z").locationId,"nightclub");
  assert.equal(get("2026-12-08T04:00:00Z").locationId,null);
  assert.equal(get("2026-12-04T22:00:00Z").source,"schedule");
  assert.equal(projectResidentRoutine({worldId:"world-two",character,membership}),null);
  assert.equal(projectResidentRoutine({worldId,character:{...character,id:"other"},membership}),null);
});
for(const size of [23,50])test("bounded fair selection visits "+size+" residents",()=>{
  const members=Array.from({length:size},(_,i)=>({worldId,characterId:"npc-"+String(i).padStart(2,"0"),lastCompletedAt:null}));
  const activeIds=[members[0].characterId],priorityIds=members.slice(-2).map(x=>x.characterId),seen=new Set();
  for(let i=0;i<Math.ceil((size-1)/4);i++){
    const batch=selectBackgroundResidents({worldId,members,activeIds,priorityIds});
    assert.equal(batch.length,6);assert.equal(new Set(batch).size,6);assert.ok(!batch.includes(activeIds[0]));
    assert.deepEqual(batch,selectBackgroundResidents({worldId,members:[...members].reverse(),activeIds,priorityIds}));
    for(const id of batch){seen.add(id);members.find(m=>m.characterId===id).lastCompletedAt=new Date(1700000000000+i*1000).toISOString();}
  }
  assert.equal(seen.size,size-1);
});
test("invalid checkpoint and duplicate membership cannot enter background queue",()=>{
  assert.throws(()=>selectBackgroundResidents({worldId,members:[{worldId,characterId:"one",lastCompletedAt:"bad"}]}));
  assert.throws(()=>selectBackgroundResidents({worldId,members:[{worldId,characterId:"one"},{worldId:"other",characterId:"two"}]}));
  assert.throws(()=>selectBackgroundResidents({worldId,members:[{worldId,characterId:"one"},{worldId,characterId:"one"}]}));
});
