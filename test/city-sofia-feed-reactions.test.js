import test from "node:test";
import assert from "node:assert/strict";
import {advanceSofiaFeedReactions,formatSofiaFeedReactions} from "../src/living-world/sofia-feed-reactions.js";
import {readCityText} from "../src/city-text-inbox.js";
import {citySofiaId} from "../src/city-sofia-wardrobe.js";
import {readCitySocial} from "../src/city-social.js";

const H=3_600_000, M=60_000, now=Date.UTC(2026,11,11,22), worldId="flirt-fixture", man="b8b7189f-29d0-4f06-8a43-d91912128f5f";
const tiny="01234567-aaaa-4bba-abbb-0123456789ab";
const roster=[{id:citySofiaId,name:"София",age:28},{id:man,name:"Роман",age:30},{id:tiny,name:"Влад",age:17}];
const publicPosts=readCitySocial({world:{},worldId,roster,realMs:now,cityMs:now}).posts;
const maturePosts=readCitySocial({world:{},worldId,roster,realMs:now,cityMs:now,mature:true}).posts;
const publicPost=publicPosts.find(c=>c.at<now-H);
const maturePost=maturePosts.find(c=>c.at<now-H);
assert.ok(publicPost&&maturePost);
const line="Ты такая сексуальная. Глаз не отвести.";
const make=(text=line,opts={})=>({city_social_resident_comments:{version:1,worldId,items:[{
 id:"a".repeat(32),postId:publicPost.id,actorId:man,mode:"public",at:now-H,text,...opts
}]}});
const doTick=(world,relations,extra={})=>advanceSofiaFeedReactions({world,worldId,cityMs:now,roster,relations,publicPosts,maturePosts,...extra});
const relation={character_id:citySofiaId,target_character_id:man,trust:58,affection:40,tension:3,sexual_attraction:70};
const type=w=>w.city_sofia_feed_reactions?.items.at(-1)?.kind;

test("the same respectful flirt can flatter, make Sofia curious, or land flat with different context",()=>{
 const plain=doTick(make(),[]);
 assert.equal(type(plain),"flattered");
 assert.equal(plain.city_text_inbox,undefined);
 const busy=doTick({...make(),per_character:{[citySofiaId]:{current_mood:"устала"}}},[relation]);
 assert.equal(type(busy),"ignore");
 const tension=doTick(make(),[{...relation,tension:65}]);
 assert.equal(type(tension),"ignore");
 const reverse=doTick(make(),[{...relation,character_id:man,target_character_id:citySofiaId}]);
 assert.equal(type(reverse),"flattered");

 const curious=doTick(make(),[relation]);
 assert.equal(type(curious),"curious");
 assert.equal(curious.public_group_plans,undefined);
 assert.equal(curious.living_world_public_invitations,undefined);
 assert.equal(readCityText({world:curious,worldId,cityMs:now,roster}).threads.length,0);
 assert.match(readCityText({world:curious,worldId,cityMs:now,roster,viewerId:man}).threads[0].messages[0].text,/комментарий я заметила/u);
 assert.equal(doTick(curious,[relation]),curious);
 assert.match(formatSofiaFeedReactions({world:curious,worldId,cityMs:now,roster,actorId:citySofiaId}),/заинтриговал/u);
 assert.equal(formatSofiaFeedReactions({world:curious,worldId,cityMs:now,roster,actorId:man}),"");
 assert.equal(formatSofiaFeedReactions({world:curious,worldId,cityMs:now+50*H,roster,actorId:citySofiaId}),"");
 assert.doesNotMatch(JSON.stringify(curious.city_sofia_feed_reactions),/Глаз не отвести/u);
});

test("pressuring comments establish a boundary, and repeats do not turn it into attraction",()=>{
 const push=doTick(make("Ты обязана ответить. Я не приму отказ."),[relation]);
 assert.equal(type(push),"boundary");
 assert.equal(push.city_text_inbox,undefined);
 const fresh=make(line,{id:"b".repeat(32)});
 const after=doTick({...push,city_social_resident_comments:fresh.city_social_resident_comments},[relation]);
 assert.equal(type(after),"ignore");
 assert.equal(after.city_text_inbox,undefined);
});

test("only adult fictional senders and genuinely visible photos qualify, with strict edition boundaries",()=>{
 for(const bad of [
  make("🔥😍"),make(line,{actorId:tiny}),make(line,{postId:"b".repeat(32)}),
  make(line,{mode:"news"}),make(line,{postId:maturePost.id,mode:"public"}),
  make(line,{replyTo:"a".repeat(32)}),make(line,{at:now+H}),make(line,{at:now-5*M}),
 ]){
   assert.equal(doTick(bad,[relation]),bad);
 }
 const night=doTick(make(line,{postId:maturePost.id,mode:"mature"}),[relation]);
 assert.equal(type(night),"curious");
 const publicAfter=readCitySocial({world:night,worldId,roster,realMs:now,cityMs:now});
 assert.doesNotMatch(JSON.stringify(publicAfter),/комментарий я заметила|Глаз не отвести/u);
});
