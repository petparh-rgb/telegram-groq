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
