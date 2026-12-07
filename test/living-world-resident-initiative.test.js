import test from "node:test";
import assert from "node:assert/strict";
import {readInitiativeOptions,advanceInitiative,readInitiativeChoices,applyInitiativeRoutine} from "../src/living-world/resident-initiative.js";
import {advanceLivePublicMovement} from "../src/living-world/live-executor.js";
const H=3600000,t=Date.parse("2026-12-07T17:10:00Z");
const characters=[{id:"a",name:"Алина",age:26},{id:"b",name:"Макс",age:30}];
const world={per_character:{a:{public_location_id:"office",public_location_at:new Date(t).toISOString(),living_world_leisure_habits:{version:1,visits:[{locationId:"park",cityDay:"2026-12-05"},{locationId:"park",cityDay:"2026-12-06"}]}}}};
const base={worldId:"w",characters,cityMs:t,world};
const proposal={actor_id:"a",choice:"stay",reason:"quiet"};
const seed=()=>advanceInitiative({...base,proposals:[proposal]});
test("options reflect existing habits, require free adult and one explicit valid choice",()=>{
 const options=readInitiativeOptions(base);
 assert.equal(options.length,1);assert.equal(options[0].actor_id,"a");assert.equal(options[0].options[0].choice,"park");
 assert.equal(seed().items[0].choice,"stay");
 for(const patch of [{occupiedIds:["a"]},{cityMs:Date.parse("2026-12-07T12:00:00Z")},{proposals:[{...proposal,choice:"home"}]},{proposals:[{...proposal,actor_id:"b"}]},{proposals:[proposal,{...proposal,choice:"park"}]}]){
  assert.equal(advanceInitiative({...base,proposals:[proposal],...patch}).items.length,0);
 }
});
test("choices persist on omission, do not renew by repetition, expire and allow changed priorities",()=>{
 const s=seed(),later=t+10*60000;
 assert.deepEqual(advanceInitiative({...base,previous:s,cityMs:later}),s);
 assert.deepEqual(advanceInitiative({...base,previous:s,cityMs:later,proposals:[proposal]}),s);
 const changed=advanceInitiative({...base,previous:s,cityMs:later,proposals:[{...proposal,choice:"park",reason:"change_of_mind"}]});
 assert.equal(changed.items[0].choice,"park");assert.equal(changed.items[0].chosenAt,later);
 assert.equal(readInitiativeChoices(changed,"w",changed.items[0].until).size,0);
});
test("initiative cannot override obligations, important needs, life plans or private locations",()=>{
 const choice={choice:"park",chosenAt:t,until:t+H};
 const r={locationId:"cafe",activity:"Свободное время"};
 assert.equal(applyInitiativeRoutine(r,{choice,cityMs:t}).locationId,"park");
 for(const candidate of [{...r,activity:"Рабочие дела"},{...r,meetingId:"m"},{...r,needKind:"rest"},{...r,lifePlanId:"p"},{...r,locationId:"home"},{...r,scheduledZoneId:"zone"}]){
  assert.equal(applyInitiativeRoutine(candidate,{choice,cityMs:t}),candidate);
 }
 assert.equal(applyInitiativeRoutine(r,{choice,cityMs:t,registered:true}),r);
 assert.equal(applyInitiativeRoutine(r,{choice,cityMs:t+H}),r);
});
test("live executor honors stay without inventing a movement or completed activity",()=>{
 const input={worldId:"w",world:{...world,living_world_resident_initiative:seed()},roster:characters,cityMs:t,realMs:t,lastSimulatedAt:new Date(t).toISOString()};
 const result=advanceLivePublicMovement(input);
 assert.equal(result.departures,0);assert.equal(result.changed,false);
 assert.equal(result.world.per_character.a.public_location_id,"office");
 const alternative=advanceInitiative({...base,proposals:[{...proposal,choice:"park",reason:"interest"}]});
 const moved=advanceLivePublicMovement({...input,world:{...world,living_world_resident_initiative:alternative}});
 assert.equal(moved.departures,1);assert.equal(moved.world.living_world_execution.journal[0].initiativeChoice,"park");
 assert.deepEqual(moved.world.living_world_resident_initiative,alternative);
});
