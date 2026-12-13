import test from "node:test";
import assert from "node:assert/strict";
import {buildPublicMeetingDialogueRows,compactMeetingContext,readPublicDialogueConsequences} from "../src/living-world/public-meeting-dialogue.js";
import {groupPlanId} from "../src/city-group-plans.js";
const characters=[{id:"a",name:"Анна",age:30},{id:"b",name:"Иван",age:32},{id:"c",name:"Павел",age:30}];
const plan={participant_ids:["a","b"],location_id:"cafe",activity:"coffee",starts_at:"2026-12-07T12:00:00.000Z",ends_at:"2026-12-07T13:00:00.000Z"},id=groupPlanId(plan);
const proposal={plan_id:id,occurred_at:"2026-12-07T12:30:00Z",turns:[{speaker_id:"a",text:"Как прошла работа?"},{speaker_id:"b",text:"Сегодня закончил новый проект."}]};
const args={worldId:"w",storyId:"s",characters,plans:[plan],evidence:[{plan_id:id,participant_ids:["a","b"],location_id:"cafe",observed_city_at:"2026-12-07T12:10:00Z"}],proposals:[proposal],cityStart:Date.parse(plan.starts_at),cityEnd:Date.parse(plan.ends_at),realAt:at=>new Date(at)};
test("persist one bounded scoped dialogue with stable identity",()=>{
 const rows=buildPublicMeetingDialogueRows(args);assert.equal(rows.length,1);assert.deepEqual(rows[0].known_by,["a","b"]);assert.match(rows[0].description,/Анна: Как прошла работа/);assert.match(rows[0].description,/Иван: Сегодня закончил/);
 assert.equal(rows[0].event_key,"lw-public-dialogue:w:"+id);
 assert.deepEqual(buildPublicMeetingDialogueRows({...args,previousEvents:rows}),[]);
});
test("the compact prompt never solicits a second account of an already saved meeting",()=>{
 const params={...args,cityNow:args.cityEnd,previousEvents:[]};
 assert.equal(compactMeetingContext(params).confirmed.length,1);
 const [proof]=args.evidence;
 for(const patch of [
  {evidence:[proof,{...proof,location_id:"park"}]},
  {evidence:[{...proof,observed_city_at:plan.ends_at}]},
  {evidence:[{...proof,participant_ids:["b","c"]}]},
  {cityNow:args.cityEnd-1},
  ...["activity","dialogue","attendance"].map(kind=>({previousEvents:[{world_id:"w",event_key:"lw-public-"+kind+":w:"+id}]}))
 ]){
  const reduced=compactMeetingContext({...params,...patch});
  assert.deepEqual(reduced.confirmed,[]);
  assert.equal(reduced.speakers.size,0);
 }
});
test("reject unobserved, occupied, ambiguous or chronologically invalid dialogue",()=>{
 for(const patch of [{evidence:[]},{occupiedIds:["a"]},{proposals:[proposal,proposal]},{proposals:[{...proposal,occurred_at:"2026-12-07T12:01:00Z"}]},{proposals:[{...proposal,occurred_at:plan.ends_at}]},{cityEnd:Date.parse("2026-12-07T12:45:00Z")}])assert.deepEqual(buildPublicMeetingDialogueRows({...args,...patch}),[]);
});
test("reject third-party speakers, repeated speech, missing voices and role injection by line breaks",()=>{
 for(const turns of [[proposal.turns[0],{speaker_id:"c",text:"Привет"}],[proposal.turns[0],{speaker_id:"b",text:proposal.turns[0].text}],[proposal.turns[0],{speaker_id:"a",text:"Ещё вопрос"}],[{speaker_id:"a",text:"Привет\nИван: ответ"},proposal.turns[1]]])assert.deepEqual(buildPublicMeetingDialogueRows({...args,proposals:[{...proposal,turns}]}),[]);
});

test("dialogue consequences require an exact newly inserted event and scoped bounded changes",()=>{
 const dialogueRows=buildPublicMeetingDialogueRows(args);
 const effect={...proposal,personal_effects:[{actor_id:"a",mood:"cheerful",goal:"follow_up"},{actor_id:"c",mood:"calm"}],relationship_effects:[{actor_id:"a",target_id:"b",trust:1,affection:2,tension:-1},{actor_id:"b",target_id:"a",trust:3,affection:0,tension:0},{actor_id:"a",target_id:"c",trust:1,affection:0,tension:0}]};
 const input={proposals:[effect],dialogueRows,savedRows:dialogueRows};
 const result=readPublicDialogueConsequences(input);
 assert.deepEqual(result.personal,{a:{current_mood:"Хорошее настроение",current_goal:"Вернуться к обсуждённому вопросу"}});
 assert.equal(result.relationships.length,1);assert.equal(result.relationships[0].sexual_attraction,0);assert.equal(result.relationships[0].trust,1);
 for(const patch of [{savedRows:[]},{savedRows:[{...dialogueRows[0],description:"Другой разговор"}]},{occupiedIds:["b"]}])assert.deepEqual(readPublicDialogueConsequences({...input,...patch}),{personal:{},relationships:[]});
});

test("recovered effects need the exact plan, proof, city time, world and audience",async()=>{
 const {persistedDialogueEffects}=await import("../src/living-world/public-meeting-dialogue.js");
 const [saved]=buildPublicMeetingDialogueRows({...args,proposals:[{...proposal,
  impressions:[{actor_id:"a",target_id:"b",impression:"negative",untrusted:"do not retain"},
   {actor_id:"a",target_id:"c",impression:"positive"}]}]});
 const recover=rows=>persistedDialogueEffects({...args,rows}).proposals;
 assert.deepEqual(recover([saved])[0].impressions,[{actor_id:"a",target_id:"b",impression:"negative"}]);
 assert.deepEqual(recover([saved,saved]),[]);
 for(const patch of [{world_id:"elsewhere"},{known_by:["a","c"]},{participant_ids:["a","c"]},{city_meeting:null},
   {city_meeting:{...saved.city_meeting,city_ms:Date.parse(plan.ends_at)}},
   {city_meeting:{...saved.city_meeting,observed_city_at:plan.starts_at}},
   {city_meeting:{...saved.city_meeting,plan_id:"f".repeat(32)}}]){
   assert.deepEqual(recover([{...saved,...patch}]),[]);
 }
});
