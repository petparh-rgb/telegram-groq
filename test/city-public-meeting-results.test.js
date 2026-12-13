import test from "node:test";
import assert from "node:assert/strict";
import {groupPlanId,mergePublicPlanResults} from "../src/city-group-plans.js";
import {advancePublicAppointmentLifecycle,publicAppointmentResults,formatPublicAppointmentMemory,projectPublicAppointmentCalendar} from "../src/living-world/public-appointment-lifecycle.js";
import {cityHolidayCalendar} from "../src/city-holiday-season.js";
import {readCityNews} from "../src/city-news.js";
import {CITY_NEW_YEAR_FRIENDS} from "../src/night-club.js";
import {advanceNewYearToast} from "../src/living-world/new-year-toast.js";
import {projectUnifiedActivity} from "../src/living-world/live-activity.js";
import {projectSofiaFriendCityEvents} from "../src/living-world/sofia-friend-life.js";

const H=3600000,worldId="winter",now=Date.parse("2027-01-03T08:30:00Z");
const iso=at=>new Date(at).toISOString();
const [sofia,alina]=CITY_NEW_YEAR_FRIENDS;
const roster=[...CITY_NEW_YEAR_FRIENDS,"m"].map((id,i)=>({id,age:30,name:["София","Алина","Артём","Роман","Михаил Корнев"][i]}));
const calendar=(world,at=now,storyState={},scope=worldId)=>projectPublicAppointmentCalendar(
 {world,worldId:scope,characters:roster,realMs:at,cityMs:at,storyState});
function winter(){
 let world={living_world_public_invitations:{version:1,items:[]},living_world_presence:{version:1,events:[]},public_group_plan_results:[]};
 for(const [guestId,location_id,activity,start,duration,delay] of [
  ["m","cafe","coffee","2027-01-01T17:00:00Z",1,15],
  [alina,"park","walk","2027-01-02T18:00:00Z",2,35]
 ]){
  const at=Date.parse(start),end=at+duration*H,cityMs=at+delay*60000;
  const ids=[guestId,sofia].sort();
  const plan={participant_ids:ids,location_id,activity,starts_at:iso(at),ends_at:iso(end)};
  const id=groupPlanId(plan);
  world.living_world_public_invitations.items.push({id,hostId:sofia,guestId,plan,status:"accepted",createdAt:iso(at-5*H),resolvedAt:iso(at-4*H)});
  world.living_world_presence.events.push({id:"presence-"+id,type:"public_co_presence",worldId,locationId:location_id,
   cityMs,recordedAt:iso(cityMs),participantIds:ids,knownBy:ids});
  world=advancePublicAppointmentLifecycle({world,worldId,characters:roster,realMs:end,cityMs:end});
  // Old snapshots classified a missing activity as an entirely unconfirmed meeting.
  world.public_group_plan_results.push({...plan,plan_id:id,status:"unconfirmed",resolved_at:iso(end+6*H),description:"private text"});
 }
 return world;
}
test("a legacy calendar distinguishes being together from completing the activity, for both participants",()=>{
 const world=winter(),before=JSON.stringify(world);
 assert.deepEqual(world.living_world_public_appointment_outcomes.items.map(a=>a.status),["met","met"]);
 const rows=calendar(world);
 assert.equal(rows.length,4);
 for(const place of ["cafe","park"]){
  const meeting=world.living_world_public_invitations.items.find(r=>r.plan.location_id===place);
  const own=rows.filter(r=>r.planId===meeting.id);
  assert.deepEqual(own.map(p=>p.characterId).sort(),meeting.plan.participant_ids);
  assert.ok(own.every(r=>r.status==="presence_confirmed"&&r.observedAt===world.living_world_presence.events.find(e=>e.locationId===place).recordedAt));
 }
 assert.doesNotMatch(JSON.stringify(rows),/private text|knownBy|recordedAt|worldId/);
 assert.equal(JSON.stringify(world),before);
 assert.deepEqual(calendar(world,now,{active:true,occupiedIds:[sofia]}),[]);
 assert.deepEqual(calendar(world,now+7*24*H),[]);
 const history=publicAppointmentResults({world,worldId,characters:roster,realMs:now,cityMs:now});
 const saved={...world,public_group_plan_results:history};
 assert.deepEqual(calendar(JSON.parse(JSON.stringify(saved))),rows);
 const news=readCityNews({world:saved,worldId,roster,cityMs:now,id:(_w,_k,id)=>id,liked:new Set()});
 assert.ok(!news.posts.some(p=>rows.some(r=>r.planId===p.id)));
});
test("a pending narrative pass or a provider outage cannot hide confirmed attendance or fabricate a conversation",()=>{
 const world=winter();
 delete world.public_group_plan_results;
 const rows=calendar(world);
 assert.equal(rows.length,4);
 assert.ok(rows.every(r=>r.status==="presence_confirmed"));
 assert.deepEqual(calendar(world,Date.parse("2027-01-01T17:55:00Z")),[]);
 assert.deepEqual(calendar(world,now,{}, "other-world"),[]);
});
test("the two memories use observed city time, without disclosing the other resident's meeting or backdating to the scheduled time",()=>{
 const legacy=winter(),fresh=winter();
 for(const a of legacy.living_world_public_appointment_outcomes.items)delete a.observedCityAt;
 delete fresh.living_world_public_invitations;
 delete fresh.living_world_presence;
 for(const world of [legacy,fresh]){
  const memory=actorId=>formatPublicAppointmentMemory({world,worldId,actorId,characters:roster,cityMs:now,realMs:now});
  assert.match(memory(sofia),/Михаил Корнев.*17:15/u);
  assert.match(memory(sofia),/Алина.*18:35/u);
  assert.match(memory(alina),/София.*18:35/u);
  assert.doesNotMatch(memory(alina),/Михаил|17:15|20:00|private text/u);
  assert.doesNotMatch(memory("m"),/Алина|18:35|18:00|private text/u);
  assert.equal(memory(CITY_NEW_YEAR_FRIENDS[2]),"");
  assert.ok(calendar(world).every(r=>r.observedAt));
 }
});
test("legacy journal summaries survive observation rotation without inventing timestamps or overriding decisions",()=>{
 const world=winter();
 for(const a of world.living_world_public_appointment_outcomes.items)delete a.observedCityAt;
 delete world.living_world_presence;
 const confirmed=()=>calendar(world).filter(p=>p.status==="presence_confirmed");
 assert.equal(confirmed().length,4);
 assert.ok(confirmed().every(p=>!p.observedAt));
 assert.ok(calendar(world,now,{},"unrelated").every(p=>p.status==="unconfirmed"));
 world.living_world_presence={version:1,events:Array.from({length:128},(_,i)=>({
  worldId,id:"later-"+i,cityMs:now-1000+i,recordedAt:iso(now-1000+i)
 }))};
 assert.equal(confirmed().length,4);
 world.living_world_public_invitations.items[0].status="declined";
 assert.equal(confirmed().length,2);
 world.public_group_plan_results[1].status="cancelled";
 assert.equal(confirmed().length,0);
});
test("the participant's two-week memory outlives the one-week calendar without trusting another audience",()=>{
 const world=winter(),at=now+8*24*H;
 delete world.living_world_public_invitations;
 const memory=when=>formatPublicAppointmentMemory({world,worldId,actorId:"m",characters:roster,realMs:when,cityMs:when});
 assert.deepEqual(calendar(world,at),[]);
 assert.match(memory(at),/София.*17:15/u);
 assert.equal(memory(at+7*24*H),"");
 world.living_world_presence.events[0].knownBy=[alina,"m"];
 assert.equal(memory(at),"");
});
test("a met flag, another world, conflicting observations or a rejected plan cannot upgrade the calendar",()=>{
 for(const bad of ["absent","world","actor","scope","late","future","unknown","room","duplicate","declined"]){
  const world=winter();
  const e=world.living_world_presence.events[0];
  if(bad==="absent")world.living_world_presence.events.shift();
  if(bad==="world")e.worldId="other";
  if(bad==="actor")e.participantIds=[sofia,alina];
  if(bad==="scope")e.knownBy=[sofia,alina];
  if(bad==="late")e.cityMs=Date.parse(world.public_group_plan_results[0].ends_at);
  if(bad==="future")e.recordedAt=iso(now+1);
  if(bad==="unknown")e.id="presence-other";
  if(bad==="room")e.locationId="park";
  if(bad==="duplicate")world.living_world_presence.events.push({...e,cityMs:e.cityMs+1});
  if(bad==="declined")world.living_world_public_invitations.items[0].status="declined";
  const rows=calendar(world).filter(r=>r.planId===world.public_group_plan_results[0].plan_id);
  assert.equal(rows.length,2,bad);
  assert.ok(rows.every(r=>r.status==="unconfirmed"&&!r.observedAt),bad);
  const memory=formatPublicAppointmentMemory({world,worldId,actorId:"m",characters:roster,realMs:now,cityMs:now});
  assert.doesNotMatch(memory,/присутствие.*» подтверждено|17:15/u,bad);
  const withoutNames=formatPublicAppointmentMemory({world,worldId,actorId:"m",realMs:now,cityMs:now});
  assert.equal(withoutNames,"",bad);
 }
});
test("the public journal shows the park observation once, at its city time instead of the scheduled end",()=>{
 const world=winter();
 const row=world.living_world_public_appointment_outcomes.items[1];
 world.sofia_friendship_outcomes={worldId,items:[{...row,activity:"walk"}]};
 const args={world,worldId,realMs:now,characters:roster};
 const activity=projectUnifiedActivity({...args,roster});
 assert.equal(activity.filter(e=>e.id==="presence-"+row.planId).length,1);
 assert.deepEqual(projectSofiaFriendCityEvents({...args,activity}),[]);
 const fallback=projectSofiaFriendCityEvents(args);
 assert.equal(fallback.length,1);
 assert.match(fallback[0].text,/18:35.*совместное присутствие подтверждено/u);
 assert.doesNotMatch(fallback[0].text,/20:00|private text/u);
 delete world.living_world_presence;
 assert.deepEqual(projectSofiaFriendCityEvents(args),[]);
});
test("a verified result can supersede an attendance-only result without downgrading a completed or cancelled plan",()=>{
 const world=winter(),args={world,worldId,characters:roster,cityMs:now,realMs:now};
 const history=publicAppointmentResults(args);
 const done={...world.public_group_plan_results[0],status:"completed"};
 const cancelled={...world.public_group_plan_results[1],status:"cancelled"};
 const merge=(a,b)=>mergePublicPlanResults(a,b,roster,new Date(now)).find(r=>r.plan_id===done.plan_id);
 assert.equal(merge(history,[done]).status,"completed");
 assert.equal(merge([done],history).status,"completed");
 assert.equal(merge([done],history).observed_city_at,undefined);
 assert.equal(publicAppointmentResults({...args,world:{...world,public_group_plan_results:[cancelled]}})[0].status,"cancelled");
 for(const characters of [roster,[]]){
  const cancelledWorld={...world,public_group_plan_results:[cancelled]};
  assert.equal(formatPublicAppointmentMemory({...args,world:cancelledWorld,actorId:alina,characters}),"");
 }
});
test("the New Year programme alone supplies neither a toast nor a joint meeting",()=>{
 const at=Date.parse("2027-01-01T00:01:00Z");
 const programme=cityHolidayCalendar(new Date(at),roster);
 assert.ok(programme.some(p=>p.kind==="holiday"&&p.activity.includes("встреча")));
 const world=advanceNewYearToast({world:{public_group_plans:programme},roster,worldId,realMs:at,cityMs:at});
 assert.equal(world.living_world_new_year_toast,undefined);
 assert.deepEqual(calendar(world,at),[]);
});
