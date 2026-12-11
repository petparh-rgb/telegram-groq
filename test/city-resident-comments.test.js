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
 for(const [post,pattern] of [[park,/аллеи|фонарей|дорожек/u],[venue,/бронь|террасу|порывами/u]]){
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
