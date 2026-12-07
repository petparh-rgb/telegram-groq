import test from "node:test";
import assert from "node:assert/strict";
import {projectDailyNeeds,describeDailyNeeds,advanceDailyNeeds} from "../src/living-world/resident-needs.js";
const at=Date.parse("2026-12-07T10:00:00Z"),hour=3600000;
const characters=[{id:"a",name:"Анна",age:30},{id:"b",name:"Иван",age:35},{id:"max",name:"Макс",age:35}];
const initial=projectDailyNeeds(null,at);
test("initialize without reconstructing the past and advance only forward by bounded elapsed hours",()=>{
 assert.deepEqual(initial,{version:1,updatedAt:at,rest:30,recreation:30,social:30});
 assert.equal(projectDailyNeeds(initial,at+2*hour).rest,36);
 assert.deepEqual(projectDailyNeeds(initial,at-hour),initial);
 assert.equal(projectDailyNeeds(initial,at+100*hour).recreation,78);
 assert.equal(describeDailyNeeds(initial,at+2*hour).energy,64);
});
test("occupied residents preserve needs while clock moves forward; player excluded",()=>{
 const result=advanceDailyNeeds({previous:{a:initial},characters,occupiedIds:["a"],cityMs:at+hour});
 assert.equal(result.a.rest,30);assert.equal(result.a.updatedAt,at+hour);
 assert.equal(result.b.rest,30);assert.equal(result.max,undefined);
});
test("newly saved scoped activity or dialogue reduces only the appropriate need once",()=>{
 const event={world_id:"w",event_type:"offscreen",event_key:"run:event:0",description:"Анна отдохнула",occurred_at:new Date(at+hour).toISOString(),participant_ids:["a"],known_by:["a"]};
 const dialogue={...event,event_key:"lw-public-dialogue:w:"+"a".repeat(32),description:"Обычный разговор",participant_ids:["a","b"],known_by:["a","b"]};
 const args={previous:{a:initial,b:initial},characters,cityMs:at+2*hour,realStart:at,realEnd:at+2*hour,worldId:"w",runKey:"run",proposals:[{actor_id:"a",need:"rest",event_description:event.description}],savedRows:[event,dialogue]};
 const r=advanceDailyNeeds(args);
 assert.equal(r.a.rest,16);assert.equal(r.b.rest,36);assert.equal(r.a.social,19);assert.equal(r.b.social,19);
 assert.equal(advanceDailyNeeds({...args,savedRows:[]}).a.rest,36);
 assert.equal(advanceDailyNeeds({...args,occupiedIds:["b"]}).a.social,34);
 assert.equal(advanceDailyNeeds({...args,previous:r}).a.rest,16);
});
