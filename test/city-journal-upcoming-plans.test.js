import test from "node:test";
import assert from "node:assert/strict";
import {groupPlanId} from "../src/city-group-plans.js";
import {projectUnifiedActivity} from "../src/living-world/live-activity.js";
const a="11111111-1111-4111-8111-111111111111",b="22222222-2222-4222-8222-222222222222";
const worldId="world-journal",roster=[{id:a,name:"София",age:28},{id:b,name:"Андрей",age:46}];
const realMs=Date.parse("2026-12-10T18:00:00Z");
const base={participant_ids:[a,b],location_id:"cafe",activity:"coffee",starts_at:"2026-12-10T19:00:00.000Z",ends_at:"2026-12-10T20:00:00.000Z"};
test("Events shows the accepted plan with names, room and city time, without an arrival or action button",()=>{
 const world={public_group_plans:[base]};
 const [entry]=projectUnifiedActivity({worldId,world,roster,realMs});
 assert.match(entry.text,/План на .*19:00.*София, Андрей.*[Кк]афе.*Прибытие ещё не подтверждено/);
 assert.equal(entry.id,"plan-"+groupPlanId(base));
 assert.ok(!entry.text.includes("Обсудить"));
});
test("Do not turn expired plans or private places into journal activities",()=>{
 const world={public_group_plans:[{...base,location_id:"cafeprivateroom"},base]};
 assert.equal(projectUnifiedActivity({worldId,world,roster,realMs}).length,1);
 assert.equal(projectUnifiedActivity({worldId,world,roster,realMs:realMs+3*3600000}).length,0);
});
test("an unaccepted appointment is not injected in Events",()=>{
 const appointment={id:"88888888-8888-4888-8888-888888888888",characterId:a,direction:"to_max",locationId:"cafe",
   createdAt:realMs-3600000,startsAt:realMs+3600000,endsAt:realMs+3*3600000,status:"pending"};
 const activity=status=>projectUnifiedActivity({worldId,world:{city_player_invitations:{version:1,items:[{...appointment,status}]}},roster,realMs});
 assert.equal(activity("pending").length,0);
 assert.match(activity("accepted")[0].text,/План.*Макс, София.*не подтверждено/);
});
