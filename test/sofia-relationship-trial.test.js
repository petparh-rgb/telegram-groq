import {test} from "node:test";
import assert from "node:assert/strict";
import {citySofiaId as s} from "../src/city-sofia-wardrobe.js";
import {cityArtemId as a,cityVladId as v,cityDmitryId as d} from "../src/city-story-compositions.js";
import {formatOwnSofiaRelationshipTrial,readSofiaRelationshipTrial} from "../src/living-world/sofia-relationship-trial.js";
import {chooseSofiaRomanticOpening} from "../src/sofia-romantic-initiative.js";

const now=1780000000000, worldId="city";
const row={worldId,version:1,active:true,partnerIds:[a,v,d],startedAt:now};
const spec={world:{city_sofia_relationship_trial:row},worldId,realMs:now};

test("the trial is visible only to each confirmed participant and remains active until the owner stops it",()=>{
 assert.match(formatOwnSofiaRelationshipTrial({...spec,actorId:s}),/Артём, Влад и Дмитрий — мои любовники/);
 for(const id of [a,v,d]){
  const own=formatOwnSofiaRelationshipTrial({...spec,actorId:id});
  assert.match(own,/София — моя любовница/);
  assert.doesNotMatch(own,/Артём|Влад|Дмитрий/);
 }
 assert.equal(formatOwnSofiaRelationshipTrial({...spec,actorId:"mayor"}),"");
 assert.equal(formatOwnSofiaRelationshipTrial({...spec,actorId:s,worldId:"different"}),"");
 assert.deepEqual(readSofiaRelationshipTrial({...spec,realMs:now-1}),[]);
 assert.deepEqual(readSofiaRelationshipTrial({...spec,realMs:now+7*86400000}),[a,v,d]);
 assert.deepEqual(readSofiaRelationshipTrial({...spec,world:{city_sofia_relationship_trial:{...row,active:false}}}),[]);
 assert.deepEqual(readSofiaRelationshipTrial({...spec,world:{city_sofia_relationship_trial:{...row,partnerIds:[a,a,d]}}}),[]);
});

test("the trial prioritizes eligible partners without overriding cooldown, interest or availability",()=>{
 const other="other";
 const characters=[{id:s,name:"София",age:"23",initiative:9},...[[a,"Артём"],[v,"Влад"],[d,"Дмитрий"],[other,"Другой"]].map(([id,name])=>({id,name,age:"30"}))];
 const attraction=(id,n)=>[{character_id:s,target_character_id:id,sexual_attraction:n},{character_id:id,target_character_id:s,sexual_attraction:n}];
 const setup={characters,relationships:[...attraction(a,83),...attraction(v,62),...attraction(d,75),...attraction(other,98)],
  now,cooldownMs:3600000,occupiedIds:[],history:[],cooldowns:{}};
 assert.equal(chooseSofiaRomanticOpening(setup).other_id,other);
 const preferredPartnerIds=readSofiaRelationshipTrial(spec);
 assert.equal(chooseSofiaRomanticOpening({...setup,preferredPartnerIds}).other_id,a);
 assert.equal(chooseSofiaRomanticOpening({...setup,preferredPartnerIds,occupiedIds:[a]}).other_id,d);
 const cool={...setup,preferredPartnerIds,occupiedIds:[d],cooldowns:{[[a,s].sort().join(":")]:new Date(now-5000).toISOString()}};
 assert.equal(chooseSofiaRomanticOpening(cool).other_id,other);
 assert.equal(chooseSofiaRomanticOpening({...setup,preferredPartnerIds,occupiedIds:[s]}),null);
});

test("the actual City inbox prompt gets only the recipient's own active status",async()=>{
 const {cityTextDialogueInput}=await import("../src/city-text-dialogue.js");
 const roster=[{id:s,name:"София",age:23},{id:a,name:"Артём",age:30},{id:"mayor",name:"Мэр",age:45}];
 const input=(recipient,at=now)=>cityTextDialogueInput({...spec,roster,realMs:at,cityMs:now,payload:{recipient,message:"Как дела?"}}).messages[0].content;
 assert.match(input(a),/София — моя любовница/);
 assert.doesNotMatch(input(a),/Влад|Дмитрий/);
 assert.doesNotMatch(input("mayor"),/ЛИЧНЫЙ СТАТУС ОТНОШЕНИЙ/);
 assert.match(input(a,now+7*86400000),/София — моя любовница/);
});

test("owner-enabled shared knowledge reaches all four and no outsiders",async()=>{
 const world={city_sofia_relationship_trial:{...row,sharedKnowledge:true}};
 for(const [id,otherNames] of [[a,["Влад","Дмитрий"]],[v,["Артём","Дмитрий"]],[d,["Артём","Влад"]]]){
  const text=formatOwnSofiaRelationshipTrial({...spec,world,actorId:id});
  assert.match(text,/София — моя любовница/);
  for(const name of otherNames)assert.ok(text.includes(name));
  assert.match(text,/не означает, что мы знакомы ближе, видимся вместе или знаем подробности/);
 }
 for(const actorId of ["mayor","max","daria"])assert.equal(formatOwnSofiaRelationshipTrial({...spec,world,actorId}),"");
 const {cityTextDialogueInput}=await import("../src/city-text-dialogue.js");
 const roster=[{id:a,name:"Артём",age:30},{id:"mayor",name:"Мэр",age:45}];
 const input=recipient=>cityTextDialogueInput({...spec,world,roster,cityMs:now,payload:{recipient,message:"Как дела?"}}).messages[0].content;
 assert.match(input(a),/Влад и Дмитрий/);
 assert.doesNotMatch(input("mayor"),/ЛИЧНЫЙ СТАТУС ОТНОШЕНИЙ/);
});
