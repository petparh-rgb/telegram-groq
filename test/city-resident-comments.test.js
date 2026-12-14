import test from "node:test";
import assert from "node:assert/strict";
import {advanceResidentSocialComments,readResidentSocialComments,residentSocialCommentDue} from "../src/city-resident-comments.js";
import {readCitySocial,submitCitySocialComment} from "../src/city-social.js";

const worldId="city-fixture",cityMs=Date.UTC(2026,11,10,19),H=3600000;
const character=(name,n,age=28)=>({id:"a68131a1-65b5-4fcc-a948-"+String(n).padStart(12,"0"),name,age});
const [sofia,alina,victoria,artem,max,child]=[
 character("София",1),character("Алина",2),character("Виктория",3),character("Артём",4),character("Макс",5),character("Не взрослый",6,15)
];
const roster=[sofia,alina,victoria,artem,max,child];
const params={world:{},worldId,roster,cityMs,realMs:cityMs};
const feeds=(args)=>({publicPosts:readCitySocial({...args,includeDiscussionTopics:true}).posts,newsPosts:readCitySocial({...args,news:true,includeDiscussionTopics:true}).posts});
test("NPCs autonomously post as verified residents in both public sections, once per slot",()=>{
 const value=advanceResidentSocialComments({...params,...feeds(params)});
 assert.equal(value.items.length,2);
 const [first,second]=value.items;
 assert.equal(first.mode,"public");
 assert.ok([alina.id,victoria.id].includes(first.actorId));
 assert.notEqual(first.actorId,sofia.id);
 assert.equal(second.mode,"news");
 assert.notEqual(second.actorId,first.actorId);
 assert.ok(![max.id,child.id].includes(second.actorId));
 const world={city_social_resident_comments:value};
 const again={...params,world};
 assert.equal(residentSocialCommentDue(world,worldId,cityMs),false);
 assert.equal(advanceResidentSocialComments({...again,...feeds(again)}),null);
 assert.ok(readCitySocial(again).posts.some(p=>p.id===first.postId&&p.comments.some(c=>c.id===first.id&&c.author!=="Макс")));
 assert.ok(readCitySocial({...again,news:true}).posts.some(p=>p.id===second.postId&&p.comments.some(c=>c.id===second.id)));
 assert.ok(readCitySocial({...again,mature:true}).posts.every(p=>!p.comments));
 assert.ok(readCitySocial({...again,worldId:"different"}).posts.every(p=>!p.comments));
 assert.equal(readResidentSocialComments([{id:first.postId}],{...again,mode:"public",cityMs:cityMs-10})[0].comments,undefined);
 const result=submitCitySocialComment(again,{id:first.postId,nonce:"4f0e83d2-7654-44b1-9374-be7aaac725cb",text:"Хорошая фотография"});
 assert.equal(result.comment.author,"Макс");
 const both={...world,city_social_comments:result.value};
 assert.equal(readCitySocial({...params,world:both}).posts.find(p=>p.id===first.postId).comments.length,2);
});
test("no comments on premature, private, stale or unknown publications; no impersonation",()=>{
 const list=[
   {id:"a".repeat(32),characterId:sofia.id,mature:true,at:cityMs-H,discussionTopic:"home"},
   {id:"b".repeat(32),characterId:sofia.id,at:cityMs-19*60_000,discussionTopic:"home"},
   {id:"c".repeat(32),characterId:sofia.id,at:cityMs-73*H,discussionTopic:"home"},
   {id:"d".repeat(32),characterId:sofia.id,at:cityMs-H,discussionTopic:"secrets"},
 ];
 assert.equal(advanceResidentSocialComments({...params,publicPosts:list,newsPosts:[]}),null);
 assert.equal(advanceResidentSocialComments({...params,roster:[sofia,max,child],publicPosts:[{...list[0],mature:false}],newsPosts:[]}),null);
 assert.equal(advanceResidentSocialComments({...params,publicPosts:[{...list[0],mature:false}],newsPosts:[],skipActors:roster.map(p=>p.id)}),null);
});

test("night fashion draws varied fictional voices and optional threaded Sofia replies; never leaks into public news",()=>{
 const vlad=character("Влад",7);
 const roman=character("Роман",8);
 const names=[sofia,artem,vlad,roman,victoria,alina,max,child];
 let totalReplies=0;
 let quietThreads=0;
 for(let n=0;n<16;n++){
  const worldId="fashion-world-"+n;
  const post={id:String(n).padStart(32,"0"),characterId:sofia.id,scene:"new-dress",discussionTopic:"fashion-night",
    mature:true,title:"Вечерний кадр",text:"Фотография из вечерней подборки.",at:cityMs-30*60_000};
  let world={};
  for(let offset=0;offset<=5*H;offset+=H){
   const value=advanceResidentSocialComments({world,worldId,roster:names,cityMs:cityMs+offset,maturePosts:[post]});
   if(value)world={city_social_resident_comments:value};
  }
  const rows=world.city_social_resident_comments.items;
  assert.ok(rows.some(x=>x.actorId===artem.id));
  assert.ok(rows.some(x=>x.actorId===vlad.id));
  assert.ok(rows.some(x=>/завис|смотришь|сексуально|прошёл|хороша|кадр|взгляд|заметил|секунду/iu.test(x.text)));
  assert.equal(new Set(rows.map(x=>x.text)).size,rows.length);
  assert.ok(rows.every(x=>x.actorId!==max.id&&x.actorId!==child.id));
  const ownerReplies=rows.filter(x=>x.actorId===sofia.id);
  if(!ownerReplies.length)quietThreads++;
  totalReplies+=ownerReplies.length;
  assert.ok(ownerReplies.length<=1);
  const scope={world,worldId,roster:names,cityMs:cityMs+6*H};
  const [night]=readResidentSocialComments([post],{...scope,mode:"mature"});
  assert.equal(night.comments.length,rows.length);
  for(const reply of ownerReplies){
   const i=night.comments.findIndex(x=>x.id===reply.id);
   assert.ok(i>0);
   assert.equal(night.comments[i-1].id,reply.replyTo);
   assert.equal(night.comments[i].author,"София");
  }
  assert.equal(readResidentSocialComments([{...post,mature:false}],{...scope,mode:"public"})[0].comments,undefined);
  assert.equal(readResidentSocialComments([{...post,mature:false}],{...scope,mode:"news"})[0].comments,undefined);
 }
 assert.ok(totalReplies>0&&quietThreads>0);
});
test("civic news responds to verified budget or venue changes, not generic lifestyle or romance copy",()=>{
 const park={id:"e".repeat(32),at:cityMs-3*H,title:"Макс поддержал проект: Освещение аллей городского парка",text:"Деньги выделены, но работы ещё не подтверждены.",discussionTopic:"cityhall",mature:false};
 const venue={id:"f".repeat(32),at:cityMs-2*H,title:"Кафе закрыло террасу из-за ветра",text:"Внутренний зал продолжает работать.",discussionTopic:"cafe",mature:false};
 for(const [post,pattern] of [[park,/алле|фонар|дорож/u],[venue,/бронь|террасу|порывами/u]]){
  const value=advanceResidentSocialComments({...params,newsPosts:[post]});
  assert.equal(value.items.length,1);
  assert.match(value.items[0].text,pattern);
  assert.equal(value.items[0].replyTo,undefined);
 }
});

test("archived photo captions do not borrow actions from the old version",async()=>{
 const {socialCommentCue,residentCommentLines,residentReplyLines}=await import("../src/city-resident-comment-copy.js");
 for(const [scene,topic,forbidden,mature] of [
   ["bookshop","book",/открытка|оборот/u,false],["park-bench","park",/половина|сухо|села/u,false],
   ["late-piano","fashion-night",/нот[ауые]|клавиш|сыгра/u,true],
   ["back-home","fashion-night",/туфл|пальто|вешалк/u,true],
 ]){
   const cue=socialCommentCue({scene,discussionTopic:topic,title:"Из черновиков: фото",mature},mature?"mature":"public");
   assert.ok(cue);
   for(const name of ["Артём","Роман","Алина","Виктория"])
     assert.doesNotMatch([...residentCommentLines(cue,{name}),...residentReplyLines(cue)].join(" "),forbidden);
 }
});

test("one public thread gets distinct grounded opinions on Maxim after the original comments",()=>{
 const mayor={...character("Андрей Ветров",31),profession:"мэр"};
 const journalist=character("Дарья Лебедева",32),other=character("Максим",33);
 const post={id:"ab".repeat(16),characterId:journalist.id,byline:journalist.name,at:cityMs-6*H,
   title:"Максим купил городской банк",text:"Сделка завершена; требуются отдельные вложения.",discussionTopic:"municipal-bank-sale"};
 const supporters=[character("Роман",10),character("Михаил",11),character("Алексей",12)];
 const skeptics=[character("Елена",13),character("Вера",14),character("Кира",15)];
 const maxRelations=[
   ...supporters.map(c=>({character_id:c.id,trust:100,affection:100,tension:0})),
   ...skeptics.map(c=>({character_id:c.id,trust:0,affection:0,tension:100})),
 ];
 const old={id:"ef".repeat(16),postId:post.id,actorId:artem.id,mode:"news",text:"Ждём отчёт.",at:cityMs-3*H};
 let world={city_social_resident_comments:{version:1,worldId,items:[old]}};
 const fullRoster=[...supporters,...skeptics,artem,max,child,mayor,journalist,other];
 for(let i=0;i<4;i++){
  const value=advanceResidentSocialComments({...params,world,cityMs:cityMs+i*3*H,roster:fullRoster,maxRelations,newsPosts:[post]});
  if(value)world={city_social_resident_comments:value};
 }
 const items=world.city_social_resident_comments.items;
 assert.deepEqual(items[0],old);
 const opinions=items.filter(x=>x.maxOpinion);
 assert.ok(opinions.some(x=>x.maxOpinion==="supportive"&&supporters.some(c=>c.id===x.actorId)));
 assert.ok(opinions.some(x=>x.maxOpinion==="skeptical"&&skeptics.some(c=>c.id===x.actorId)));
 assert.ok(opinions.every(x=>/Максим/u.test(x.text)&&/банк|договор|услови/u.test(x.text)));
 assert.ok(items.every(x=>![mayor.id,journalist.id,max.id,child.id,other.id].includes(x.actorId)));
 const [projected]=readResidentSocialComments([post],{...params,world,roster:fullRoster,cityMs:cityMs+12*H,mode:"news"});
 assert.ok(projected.comments.every(c=>!("maxOpinion" in c)&&!("trust" in c)));
});

test("context changes the same resident's reaction without inventing reports or bank purchases",async()=>{
 const {maxOpinionTopic,maxOpinionStance,maxOpinionLines}=await import("../src/city-max-post-opinions.js");
 const topics=[
  [{title:"Мэрия выставила городской банк на продажу",discussionTopic:"municipal-bank-plan"},"news",null],
  [{title:"Результат городского проекта: Парк",text:"Макс участвовал в финансировании."},"news","result"],
  [{title:"Максим отклонил заявку: Мастерская"},"news","refusal"],
  [{title:"София поделилась интервью Макса",discussionTopic:"interview-max"},"public","interview"],
  [{title:"Новый подарок",text:"Смотрите, что мне Макс подарил.",discussionTopic:"gift"},"public","gift"],
  [{title:"Новый подарок",text:"Смотрите, что мне подарили.",discussionTopic:"gift"},"public",null],
  [{title:"Гранов сделал молчание Максима частью кампании",discussionTopic:"municipal-bank-debate"},"news","silence"],
  [{title:"Максим ответил на вопросы о городском банке",discussionTopic:"municipal-bank-debate"},"news","statement"],
  [{title:"Максим ответил",mature:true},"mature",null],
 ];
 for(const [post,mode,want] of topics)assert.equal(maxOpinionTopic(post,mode),want);
 assert.equal(maxOpinionStance({trust:60,affection:15},0,"park"),"supportive");
 assert.equal(maxOpinionStance({trust:60,affection:15},0,"silence"),"measured");
 assert.equal(maxOpinionStance({trust:50},0,"silence"),"skeptical");
 assert.ok(maxOpinionLines("debate","skeptical").every(text=>!/(?:Максим (?:купил|виноват)|банк спасён)/u.test(text)));
});

test("project threads retain practical questions alongside gratitude and doubts about motives",()=>{
 const supporter=character("Роман",51),skeptic=character("Елена",52),reader=character("Антон",53);
 const post={id:"cc".repeat(16),at:cityMs-4*H,discussionTopic:"cityhall",
   title:"Максим поддержал проект: Обновление читального зала",text:"Целевой взнос подтверждён. Работы ещё не начались."};
 let world={};
 const maxRelations=[
   {character_id:supporter.id,trust:100,affection:100,tension:0},
   {character_id:skeptic.id,trust:0,affection:0,tension:100},
   {character_id:reader.id,trust:50,affection:0,tension:0},
 ];
 // Sequentially expose a supporter, a skeptic and a reader. A reader should
 // be able to ask about the project without being made to praise the donor.
 for(const [i,actor] of [supporter,skeptic,reader].entries()){
   const value=advanceResidentSocialComments({...params,world,cityMs:cityMs+i*3*H,
     roster:[supporter,skeptic,reader],skipActors:[supporter,skeptic,reader].filter(p=>p!==actor).map(p=>p.id),maxRelations,newsPosts:[post]});
   assert.ok(value);
   world={city_social_resident_comments:value};
 }
 const [positive,negative,practical]=world.city_social_resident_comments.items;
 assert.equal(positive.maxOpinion,"supportive");
 assert.match(positive.text,/свои деньги|деньги Максима/u);
 assert.match(positive.text,/читального зала/u);
 assert.equal(negative.maxOpinion,"skeptical");
 assert.match(negative.text,/репутаци|своего интереса/u);
 assert.match(negative.text,/читального зала|этому проекту/u);
 assert.doesNotMatch(negative.text,/сговор|купил|виноват/u);
 assert.equal(practical.maxOpinion,undefined);
 assert.match(practical.text,/смету|работ/u);
 assert.match(practical.text,/читального зала/u);
});

test("partial support, refusal and result do not pretend the same financial event happened",async()=>{
 const {maxOpinionTopic,maxOpinionLines,maxProjectTopicLines}=await import("../src/city-max-post-opinions.js");
 for(const [prefix,key,pattern] of [
   ["Максим частично поддержал проект","partial",/остаток|оставшиеся работы/u],
   ["Максим отклонил заявку","refusal",/не обязан|распоряжается сам/u],
   ["Результат городского проекта","result",/результат есть|показали итог/iu],
 ]){
   const post={title:prefix+": Школьная мастерская",text:"Максим указан в публикации."};
   assert.equal(maxOpinionTopic(post,"news"),key);
   assert.ok(maxOpinionLines(key,"supportive",post).every(line=>pattern.test(line)));
   assert.ok(maxProjectTopicLines(key,post).every(line=>line.includes("Школьная мастерская")));
 }
});
