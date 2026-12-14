import {advanceResidentSocialComments} from "../src/city-resident-comments.js";
import test from "node:test";
import assert from "node:assert/strict";
import {advanceMaxInterviewDesk,readMaxInterviewNews} from "../src/living-world/max-interview-desk.js";
import {createCityTextRuntime} from "../src/city-text-runtime.js";
import {appendCityText} from "../src/city-text-inbox.js";
import {socialCommentCue} from "../src/city-resident-comment-copy.js";
import {readCitySocial} from "../src/city-social.js";

const journal={id:"8e9161d9-11ac-427f-879a-4522b22da129",name:"Дарья Лебедева",age:32,citySchedule:{profile_key:"city-journalist"}};
const other={id:"8462bddd-5287-43cb-b206-3412ea646b60",name:"Алина",age:28};
const worldId="desk-test",roster=[journal,other];
const D=86400000,start=Date.parse("2026-12-07T10:00:00Z");
function harness(){
 let now=start,state={world_id:worldId,world_state:{},updated_at:new Date(start).toISOString()},nonce=0,provider=0;
 const get=()=>state.world_state;
 const advance=at=>{
  now=at;
  state={...state,world_state:advanceMaxInterviewDesk({world:get(),worldId,roster,cityMs:now})};
 };
 const runtime=createCityTextRuntime({db:async(_table,q,method,body)=>{
  if(method==="PATCH"){
   assert.equal(q.updated_at,"eq."+state.updated_at);
   state={...state,...structuredClone(body)};
  }
  return [structuredClone(state)];
 },loadRoster:async()=>roster,resolveWorldId:async()=>worldId,withChatLock:async(_,action)=>action(),
 isAuthorized:x=>x==="authorized",generateDialogue:async()=>{provider++;return null;},now:()=>now});
 const rows=()=>get().city_text_inbox?.rows??[];
 const request=(message,recipient=journal.id,replyTo=rows().at(-1)?.id??null)=>({message,recipient,replyTo,nonce:"b7a6457b-17e5-4e8f-aad5-"+String(++nonce).padStart(12,"0")});
 const send=p=>runtime("authorized",p);
 const news=()=>readMaxInterviewNews({world:get(),worldId,roster,cityMs:now});
 const thread=()=>rows().filter(r=>r.sender===journal.id||r.recipient===journal.id);
 return {advance,get,send,request,news,thread,provider:()=>provider,now:()=>now,
  addUnrelated:()=>{state={...state,world_state:appendCityText({world:get(),worldId,roster,cityMs:now,senderId:journal.id,recipientId:"max",
   text:"Есть другая тема.",eventKey:"unrelated"})}}};
}

test("actual Max inbox: two refusals, delayed follow-ups, sharp question, exact approved Q&A, no provider dependency",async()=>{
 const x=harness();x.advance(start);
 assert.match(x.thread().at(-1).text,/письменное интервью/);
 const first=x.request("нет");await x.send(first);await x.send(first);
 assert.equal(x.get().living_world_max_interview.refusals.length,1);
 x.advance(start+D-1);
 assert.equal(x.get().living_world_max_interview.attempts,1);
 x.advance(start+D);
 assert.equal(x.get().living_world_max_interview.attempts,2);
 await x.send(x.request("не сейчас"));
 x.advance(start+2*D);
 assert.equal(x.get().living_world_max_interview.attempts,3);
 await x.send(x.request("да"));
 assert.match(x.thread().at(-1).text,/несколько раз отказывался.*Почему так долго/u);
 assert.deepEqual(x.news(),[]);
 await x.send(x.request("Не хотел отвечать до публикации условий проекта."));
 assert.match(x.thread().at(-1).text,/важнее/);
 await x.send(x.request("Всегда сначала спрашиваю, кто будет отвечать за сроки."));
 await x.send(x.request("Самый простой способ — проверить результат на месте."));
 assert.match(x.thread().at(-1).text,/Вот текст интервью/);
 assert.deepEqual(x.news(),[]);
 const confirmed=x.request("да");
 await x.send(confirmed);await x.send(confirmed);
 const post=x.news()[0];
 assert.equal(post.byline,journal.name);
 assert.match(post.text,/Макс: Не хотел отвечать до публикации условий проекта\./);
 assert.match(post.text,/Дарья: Ты несколько раз отказывался/);
 assert.ok(socialCommentCue(post,"news").lines.length>=3);
 assert.equal(x.provider(),0);
 const opts={world:x.get(),worldId,roster,news:true,cityMs:x.now()+45*60000,realMs:x.now()+45*60000,includeDiscussionTopics:true};
 const feed=readCitySocial(opts);
 assert.equal(feed.posts[0].title,post.title.replace("с Максом","с Максимом"));
 const comments=advanceResidentSocialComments({...opts,newsPosts:feed.posts});
 const read=readCitySocial({...opts,world:{...x.get(),city_social_resident_comments:comments}});
 assert.equal(read.posts[0].comments?.[0]?.author,other.name,"another resident, not the journalist, comments after publication");
 assert.match(read.posts[0].comments[0].text,/проект|вопрос|результат|продолжение|дворам/u);
});

test("an unrelated reply or explicit stop does not publish or trigger a sharp question",async()=>{
 const x=harness();x.advance(start);
 const old=x.thread().at(-1).id;x.addUnrelated();
 await x.send(x.request("да",journal.id,old));
 assert.equal(x.get().living_world_max_interview.status,"offered");
 await x.send(x.request("согласен на интервью"));
 assert.doesNotMatch(x.thread().at(-1).text,/отказывался|почему тогда/iu);
 await x.send(x.request("Не публикуй"));
 x.advance(start+2*D);
 assert.equal(x.get().living_world_max_interview.status,"quiet");
 assert.deepEqual(x.news(),[]);
});
