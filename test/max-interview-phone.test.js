import test from "node:test";
import assert from "node:assert/strict";
import {createCityClock,setCityClockPaused} from "../src/city-clock.js";
import {advanceMaxInterviewDesk,selectMaxInterviewCall,finishMaxInterviewCall,resolveMaxInterviewText,readMaxInterviewNews} from "../src/living-world/max-interview-desk.js";
import {interviewOpening,replyToInterviewCall,readInterviewCallDraft} from "../src/living-world/max-interview-phone.js";

const cityMs=Date.parse("2026-12-30T12:00:00Z");
const world={city_clock:createCityClock(cityMs)},worldId="editorial-fixture";
const actor={id:"99b2b099-9d7a-4bf1-84ad-6ae826d25461",citySchedule:{profile_key:"city-journalist"},age:32,name:"Дарья Лебедева"};
const roster=[actor];
const args={worldId,roster,cityMs,phone:true};
const scheduled=advanceMaxInterviewDesk({...args,world});
const candidate=selectMaxInterviewCall({...args,world:scheduled});
const turn=(rows,answer)=>[...rows,{speaker_type:"user",content:answer},{speaker_type:"character",content:replyToInterviewCall(candidate.context,rows,answer)}];
const opening=[{speaker_type:"character",content:interviewOpening(candidate.context)}];
const reply=(state,message)=>resolveMaxInterviewText({...args,world:state,payload:{recipient:actor.id,message,replyTo:state.city_text_inbox.rows.at(-1).id}});

test("phone offer is unique, quiet while paused, not a written interview",()=>{
 assert.ok(candidate);
 assert.equal(advanceMaxInterviewDesk({...args,world:scheduled}),scheduled);
 assert.match(candidate.id,/^[a-f0-9-]{36}$/u);
 assert.equal(selectMaxInterviewCall({...args,world:scheduled}).id,candidate.id);
 assert.equal(scheduled.city_text_inbox,undefined);
 const paused={...scheduled,city_clock:{...setCityClockPaused(world.city_clock,cityMs,true),manualPause:true}};
 assert.equal(selectMaxInterviewCall({...args,world:paused}),null);
 assert.equal(advanceMaxInterviewDesk({...args,world:paused}),paused);
 assert.match(opening[0].content,/итоги года/);
});

test("phone keeps precise saved quotes, probes the answer, and uses the existing explicit approval",()=>{
 let rows=turn(opening,"Да");
 rows=turn(rows,"Парк уже открыт, я оплатил его освещение.");
 rows=turn(rows,"Я доверяю Софии и поддерживаю её.");
 assert.match(rows.at(-1).content,/Ты говоришь о поддержке/);
 rows=turn(rows,"Городские проекты проверяются по смете, а не по семейным слухам.");
 const params={...args,world:scheduled,actorId:actor.id,context:candidate.context,transcript:rows};
 const draft=finishMaxInterviewCall(params);
 assert.equal(draft.living_world_max_interview.status,"review");
 assert.deepEqual(readMaxInterviewNews({...args,world:draft}),[]);
 assert.equal(finishMaxInterviewCall({...params,world:draft}),draft);
 assert.equal(finishMaxInterviewCall({...params,actorId:"other"}),scheduled);
 const result=reply(draft,"да");
 assert.match(readMaxInterviewNews({...args,world:result.world})[0].text,/Макс: Я доверяю Софии и поддерживаю её\./u);
 assert.equal(reply(draft,"не публикуй").world.living_world_max_interview.status,"quiet");
});

test("refusal, truncated transcript and an unrelated reply never reach news review",()=>{
 const start=turn(opening,"Да"),one=turn(start,"Я не знаю, какие результаты подтверждены.");
 assert.match(one.at(-1).content,/отличить объявленное финансирование/);
 assert.equal(readInterviewCallDraft(candidate.context,turn(opening,"Нет")),null);
 assert.equal(readInterviewCallDraft(candidate.context,one),null);
 assert.equal(readInterviewCallDraft(candidate.context,[...one,{speaker_type:"user",content:"Я уже ответил"}]),null);
 const full=turn(turn(one,"Попросить их опубликовать график"),"К понедельнику будут сроки.");
 assert.equal(readInterviewCallDraft(candidate.context,turn(full,"Не публикуй")),null);
});

test("club employment is a question only with confirmed roster job and location",()=>{
 const sofia={id:"a68131a1-65b5-4fcc-a948-6ac7bc136c70",name:"София",age:28,profession:"Модель и блогер",citySchedule:{schedule_location:"gymweights"}};
 for(const confirmed of [false,true]){
  const person=confirmed?{...sofia,profession:"Танцовщица",citySchedule:{schedule_location:"stripclub"}}:sofia;
  const {context}=selectMaxInterviewCall({...args,roster:[actor,person],world:scheduled});
  const first=[{speaker_type:"character",content:interviewOpening(context)}];
  const initialQuestion=replyToInterviewCall(context,first,"Да");
  const rows=[...first,{speaker_type:"user",content:"Да"},{speaker_type:"character",content:initialQuestion}];
  assert.equal(/стрип-клубе/u.test(replyToInterviewCall(context,rows,"Финансировал освещение парка.")),confirmed);
 }
});

test("declining a call is durable and changes the next attempt's opening question",()=>{
 const w=finishMaxInterviewCall({...args,world:scheduled,actorId:actor.id,context:candidate.context,status:"declined"});
 assert.equal(w.living_world_max_interview.status,"declined");
 assert.deepEqual(w.living_world_max_interview.refusals,[cityMs]);
 assert.equal(selectMaxInterviewCall({...args,world:w}),null);
 const later={...args,cityMs:cityMs+86400000};
 const retry=selectMaxInterviewCall({...later,world:advanceMaxInterviewDesk({...later,world:w})});
 assert.notEqual(retry.id,candidate.id);
 assert.match(replyToInterviewCall(retry.context,[{speaker_type:"character",content:interviewOpening(retry.context)}],"Да"),/раньше отказывался/u);
});
