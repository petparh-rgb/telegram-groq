import test from "node:test";
import assert from "node:assert/strict";
import {groundCurrentPlace,currentPlaceInstruction} from "../src/city-dialogue-location.js";
import {ownLocationReply,readDialoguePlace,sharedHomePresence} from "../src/shared-home-presence.js";
import {createPhoneLocation} from "../src/phone-home-presence.js";
import {projectSofiaCityStatus} from "../src/sofia-city-status.js";
import {createCityClock} from "../src/city-clock.js";
import {citySofiaId} from "../src/city-sofia-wardrobe.js";

const sofia={id:citySofiaId,name:"София",age:28};
const time=Date.parse("2026-12-01T10:00:00Z");
const at=new Date(time-7*60_000).toISOString();
const restaurant={kind:"public",id:"restaurant"};
const observed={public_location_id:"restaurant",public_location_at:at};
const clock={...createCityClock(time,Date.parse("2027-01-05T19:40:00Z")),rate:12,paused:true};
const state=person=>({city_clock:clock,per_character:{[sofia.id]:person}});

test("a real restaurant observation wins over a remembered home, the morning routine, and the player's position",()=>{
  for (const hour of [6,9,19]) {
    const world=state({...observed,location:"Дом",current_activity:"Дома по расписанию",shared_home_morning:true});
    const cityNow=new Date(Date.UTC(2027,0,5,hour,40));
    world.city_clock={...clock,cityAnchorMs:cityNow.getTime()};
    const now=new Date(time),row={world_state:world};
    const card=projectSofiaCityStatus({row,roster:[sofia],currentId:"homehall",now,cityNow});
    assert.equal(card.location,"Ресторан · помещение не подтверждено");
    assert.equal(card.status,"confirmed");
    assert.equal(sharedHomePresence(row,sofia,now),null);
    assert.deepEqual(readDialoguePlace(world,sofia,time),restaurant);
    assert.deepEqual(readDialoguePlace(world,sofia,time,{inbox:true}),restaurant);
    for(const text of ["София, ты где?","Ты сейчас дома?","Ты уже дома?","Ты в ресторане?","А где ты сейчас?"]){
      assert.match(ownLocationReply(row,sofia,text,now),/в ресторане/iu,text);
    }
    for (const q of ["Ты вчера была дома?","Ты дома будешь к девяти?","Помнишь, где ты была?"]) {
      assert.equal(ownLocationReply(row,sofia,q,now),null);
    }
  }
});

test("current self reports are checked without rewriting questions, other people, quotations or plans",()=>{
  for (const line of ["Сижу дома.","Я дома.","Я сейчас дома.","Я тут сижу дома.","Я уже у себя дома.","Лежу дома, отдыхаю.",
     "Да, я пока дома.","Дома сижу.","Я сейчас в кафе.","Я в парке.","Я всё ещё дома.","Я пока в дороге.","Сейчас я уже дома.","Пока дома.","Я опять дома."]) {
    assert.equal(groundCurrentPlace(line,restaurant),"Я сейчас в ресторане.",line);
  }
  for(const line of ["Ты дома?","А ты ещё дома?","Я не дома.","Вчера я сидела дома.","Я дома была утром.",
      "Я дома буду позже.","Когда я дома, люблю читать.","Я хочу побыть дома.","Если я дома, то отвечаю сразу.",
      "Завтра я дома.","Алина дома.","Я в ресторане.","Я дома у Алины была вчера.","Я сказала: «Сижу дома».",
      "Я спрашивала, ты дома?","Я в кафе была вчера.","Мы говорили о доме.","Потом поеду домой.","Я дома только сплю.","Я в центре внимания.",
      "Я дома утром была.","Я дома вечером буду.","Мне написали: «Привет. Сижу дома. Увидимся?»","Вспомнила, где была. В кафе."]) {
    assert.equal(groundCurrentPlace(line,restaurant),line,line);
  }
  assert.equal(groundCurrentPlace("Хороший вечер. Сижу дома. А ты где?",restaurant),"Хороший вечер. Я сейчас в ресторане. А ты где?");
  assert.match(groundCurrentPlace("Я дома, а ты где?",restaurant),/в ресторане.*ты где\?/iu);
  assert.equal(groundCurrentPlace("Спасибо! Сейчас дома. Ты как?",restaurant),"Спасибо! Я сейчас в ресторане. Ты как?");
  assert.equal(groundCurrentPlace("Я в ресторане.",{kind:"home"}),"Я сейчас дома.");
  assert.equal(groundCurrentPlace("Я в кафе.",{kind:"public",id:"cafepatio"}),"Я в кафе.");
  assert.equal(groundCurrentPlace("Я в ресторане.",{kind:"public",id:"resthall"}),"Я в ресторане.");
  assert.equal(groundCurrentPlace("Я дома.",{kind:"public",id:"restterrace"}),"Я сейчас на террасе ресторана.");
  assert.equal(groundCurrentPlace("Я на террасе кафе.",{kind:"public",id:"restterrace"}),"Я сейчас на террасе ресторана.");
});

test("private, expired, future, replayed and inconsistent positions never supply a public place",()=>{
  for (const change of [
    {private_zone_id:"clubvip"},{living_world_trip_id:"trip"},{living_world_vacation_id:"flight"},
    {living_world_home_rest:{}},{living_world_home_egress:{}},{shared_home_at:at},
    {living_world_historical_public_at:at},{public_location_at:new Date(time+1).toISOString()},
    {public_location_at:new Date(time-7200001).toISOString()},{public_location_id:"clubrestroom"},
    {public_location_id:"stripclub"},{public_location_id:"INVALID"},{public_location_at:"not a time"},
  ]) {
    const world=state({...observed,...change});
    for(const inbox of [true,false])assert.equal(readDialoguePlace(world,sofia,time,{inbox}),null);
    assert.doesNotMatch(ownLocationReply({world_state:world},sofia,"Ты где?",new Date(time)),/ресторан|я дома|клуб/iu);
  }
  const pending={...state(observed),city_clock:{...clock,revision:1}};
  assert.equal(readDialoguePlace(pending,sofia,time),null);
  assert.equal(readDialoguePlace(state(observed),sofia,time+9*60000,{inbox:true}),null);
  assert.doesNotMatch(groundCurrentPlace("Я дома.",null),/дома|ресторан/iu);
  assert.doesNotMatch(currentPlaceInstruction(null),/clubvip|ресторан/iu);
});

test("the travel state requires the matching live trip and never reveals its destination",()=>{
  const world=state({living_world_trip_id:"travel-1"});
  const journey={id:"travel-1",departRealMs:time-2000,toId:"restaurant",clockRevision:0};
  world.living_world_execution={journeys:{[sofia.id]:journey}};
  const point=readDialoguePlace(world,sofia,time);
  assert.deepEqual(point,{kind:"transit"});
  assert.equal(groundCurrentPlace("Я дома.",point),"Я сейчас в дороге.");
  assert.doesNotMatch(currentPlaceInstruction(point),/ресторан/iu);
  for(const patch of [{id:"other"},{clockRevision:1},{departRealMs:time+1},{departRealMs:time-46*60_000}]) {
    world.living_world_execution.journeys[sofia.id]={...journey,...patch};
    assert.equal(readDialoguePlace(world,sofia,time),null);
  }
});

test("phone location reads are scoped per world, character and moment, without trusting the player's place",async()=>{
  let calls=0;
  let result=[{world_id:"world",clock,person:observed}];
  const read=createPhoneLocation({now:()=>time,resolveWorldId:async chat=>chat==="allowed"?"world":null,db:async(table,params)=>{
    calls++;
    assert.equal(table,"bot_world_states");
    assert.equal(params.world_id,"eq.world");
    assert.ok(params.select.includes("person:world_state->per_character->"+sofia.id));
    assert.ok(params.select.includes("journey:world_state->living_world_execution->journeys->"+sofia.id));
    return result;
  }});
  assert.equal(await read("unknown",sofia),null);
  assert.equal(await read("allowed",sofia,{world_id:"other"}),null);
  assert.equal(await read("allowed",{...sofia,id:"invalid"}),null);
  assert.equal(calls,0);
  assert.deepEqual(await read("allowed",sofia),restaurant);
  result=[{world_id:"world",clock,person:{shared_home_at:at}}];
  assert.deepEqual(await read("allowed",sofia),{kind:"home"});
  result=[result[0],result[0]];
  assert.equal(await read("allowed",sofia),null);
  result=[{world_id:"other",clock,person:observed}];
  assert.equal(await read("allowed",sofia),null);
});
