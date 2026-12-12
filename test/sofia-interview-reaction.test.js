import test from "node:test";
import assert from "node:assert/strict";
import {createCityClock} from "../src/city-clock.js";
import {citySofiaId} from "../src/city-sofia-wardrobe.js";
import {advanceMaxInterviewDesk,selectMaxInterviewCall,finishMaxInterviewCall,resolveMaxInterviewText} from "../src/living-world/max-interview-desk.js";
import {interviewOpening,replyToInterviewCall} from "../src/living-world/max-interview-phone.js";
import {advanceSofiaInterviewReaction,projectSofiaInterviewSocial,selectSofiaInterviewCalls,readSofiaInterviewCall,rememberSofiaInterviewCall,formatSofiaInterviewMemory} from "../src/living-world/sofia-interview-reaction.js";
import {readCitySocial} from "../src/city-social.js";

const cityMs=Date.parse("2026-12-30T12:00:00Z");
const base={city_clock:createCityClock(cityMs)},worldId="sofia-reaction-fixture";
const journal={id:"99b2b099-9d7a-4bf1-84ad-6ae826d25461",citySchedule:{profile_key:"city-journalist"},age:32,name:"Дарья Лебедева"};
const sofia={id:citySofiaId,age:28,name:"София"};
const roster=[journal,sofia],args={worldId,roster,cityMs,realMs:cityMs,phone:true};
function publish({funding="Я оплатил ремонт парка, он уже открыт.",family="Я доверяю Софии."}={}){
 const planned=advanceMaxInterviewDesk({...args,world:base}),call=selectMaxInterviewCall({...args,world:planned});
 const rows=[{speaker_type:"character",content:interviewOpening(call.context)}];
 for(const content of ["Да",funding,family,"Обсудим это отдельно."]){
  const next=replyToInterviewCall(call.context,rows,content);rows.push({speaker_type:"user",content},{speaker_type:"character",content:next});
 }
 const review=finishMaxInterviewCall({...args,world:planned,actorId:journal.id,context:call.context,transcript:rows});
 const {world}=resolveMaxInterviewText({...args,world:review,payload:{recipient:journal.id,message:"да",replyTo:review.city_text_inbox.rows.at(-1).id}});
 return {world,review};
}

test("no reaction on a draft, manual pause, or while away; public comment linked once",()=>{
 const {world,review}=publish();
 assert.equal(advanceSofiaInterviewReaction({...args,world:review}),review);
 const pause={...world,city_clock:{...world.city_clock,paused:true,manualPause:true}};
 assert.equal(advanceSofiaInterviewReaction({...args,world:pause}),pause);
 const away={...world,per_character:{[citySofiaId]:{living_world_vacation_id:"vacation"}}};
 assert.equal(advanceSofiaInterviewReaction({...args,world:away}),away);
 const next=advanceSofiaInterviewReaction({...args,world});
 assert.equal(advanceSofiaInterviewReaction({...args,world:next}),next);
 const post=readCitySocial({...args,world:next,news:true}).posts.find(p=>p.title.startsWith("Интервью"));
 assert.match(post.comments[0].text,/результатах/);
 assert.equal(post.comments[0].author,"София");
 assert.equal(projectSofiaInterviewSocial({...args,world:next})[0].postId,post.id);
});

test("hurt reaction calls once by stable ID; private memory distinguishes reading from a real conversation",()=>{
 const {world}=publish({family:"Я не доверяю Софии."});
 const reacted=advanceSofiaInterviewReaction({...args,world});
 const [call]=selectSofiaInterviewCalls({...args,world:reacted});
 assert.ok(call);
 assert.equal(selectSofiaInterviewCalls({...args,world:reacted})[0].id,call.id);
 const opening=readSofiaInterviewCall(call.context,citySofiaId).opening;
 assert.equal(readSofiaInterviewCall(call.context,journal.id),null);
 assert.match(opening,/задело/);
 assert.match(formatSofiaInterviewMemory({...args,world:reacted,actorId:citySofiaId}),/Не утверждай/);
 const params={...args,world:reacted,actorId:citySofiaId,context:call.context};
 assert.equal(rememberSofiaInterviewCall({...params,transcript:[{speaker_type:"character",content:opening}]}),reacted);
 const done=rememberSofiaInterviewCall({...params,transcript:[
  {speaker_type:"character",content:opening},{speaker_type:"user",content:"Я сказал неудачно. Давай поговорим дома."},{speaker_type:"character",content:"Давай."},
 ]});
 assert.equal(selectSofiaInterviewCalls({...args,world:done}).length,0);
 const privateMemory=formatSofiaInterviewMemory({...args,world:done,actorId:citySofiaId});
 assert.match(privateMemory,/действительно поговорили.*Давай поговорим дома/);
 assert.equal(formatSofiaInterviewMemory({...args,world:done,actorId:journal.id}),"");
 assert.equal(JSON.stringify(readCitySocial({...args,world:done,news:true})).includes("поговорим дома"),false);
});

test("unrelated refusal isn't misread as family distrust; Sofia can wait and discuss privately",()=>{
 const {world}=publish({funding:"Не знаю сроков ремонта.",family:"Я не знаю."});
 const tired={...world,per_character:{[citySofiaId]:{current_mood:"устала"}}};
 const reacted=advanceSofiaInterviewReaction({...args,world:tired,relationship:{trust:20,tension:60,affection:25}});
 assert.equal(reacted.city_sofia_interview_reactions.items[0].mode,"later");
 assert.equal(selectSofiaInterviewCalls({...args,world:reacted}).length,0);
});

test("proud reaction on funding without a family answer can repost the actual publication",()=>{
 const {world}=publish({funding:"Не знаю, когда откроется парк, но мы оплатили ремонт.",family:"На сайте будет отчет."});
 const next=advanceSofiaInterviewReaction({...args,world,relationship:{trust:80,affection:80,tension:5}});
 const originals=readCitySocial({...args,world:next,news:true}).posts;
 const posts=readCitySocial({...args,world:next}).posts;
 const repost=posts.find(p=>p.relatedNewsId);
 assert.ok(repost);
 assert.equal(repost.characterId,citySofiaId);
 assert.equal(originals.find(p=>p.id===repost.relatedNewsId).byline,journal.name);
});
