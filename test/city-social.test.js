import test from "node:test";
import assert from "node:assert/strict";
import {isCitySocialScene,readCitySocialArt,readCitySocialExtraPublications} from "../src/city-social-art.js";
import {readFileSync} from "node:fs";
import {changeCitySocialLike,parseCitySocialLike,readCitySocial} from "../src/city-social.js";

const sofia="12345678-1234-1234-1234-123456789abc", guest="22345678-1234-1234-1234-123456789abc", kid="32345678-1234-1234-1234-123456789abc";
const worldId="sample-world";
const realMs=Date.parse("2026-12-09T23:15:00Z");
const cityMs=Date.parse("2026-12-12T23:15:00Z");
const roster=[{id:sofia,name:"София",age:29},{id:guest,name:"Анна",age:30,profession:"Дизайнер"},{id:kid,name:"Лера",age:17}];
const event=(id,characterId,locationId,extra={})=>({id:"lw-"+id,type:"arrive",worldId,actorId:characterId,
  locationId,recordedAt:new Date(realMs-2000000).toISOString(),cityMs:cityMs-7200000,description:"Частные действия и тайные имена",...extra});
const world={living_world_execution:{journal:[
 event(1,guest,"cafe"),event(2,guest,"homebedroom"),event(3,guest,"clubstallone"),
 event(4,guest,"center",{type:"depart"}),event(5,guest,"restaurant",{worldId:"another-world"}),
 event(6,kid,"park"),event(7,guest,"waterfront",{recordedAt:new Date(realMs-30_000).toISOString()}),
]},sofia_private_encounters:[{observation:{text:"ПРИВАТНЫЙ ТЕКСТ"}}]};
const get=(overrides={})=>readCitySocial({world,worldId,roster,realMs,cityMs,...overrides});
test("public resident posts are delayed and derived from scoped public arrivals without leaking source records",()=>{
 const feed=get();
 assert.equal(feed.creatorId,sofia);
 assert.deepEqual(feed.posts.filter(x=>x.characterId===guest).map(x=>x.title),["Кофе и передышка"]);
 assert.equal(feed.posts.filter(x=>x.characterId===sofia).length,3);
 assert.ok(feed.posts.every(x=>x.mature===false));
 assert.doesNotMatch(JSON.stringify(feed),/ПРИВАТНЫЙ ТЕКСТ|тайные имена|homebedroom|clubstallone|another-world|waterfront|arrival|записана/iu);
 assert.equal(get({roster:[]}).posts.length,0);
});
test("mature edition is a separate explicit opt-in, for adult Sofia only",()=>{
 for(const bad of [{age:17},{age:null}]){
  assert.equal(get({mature:true,roster:[{...roster[0],...bad},roster[1]]}).posts.length,0);
 }
 const feed=get({mature:true});
 assert.equal(feed.authors.length,1);
 assert.ok(feed.posts.length>0&&feed.posts.every(x=>x.characterId===sofia&&x.mature===true));
 const publicIds=new Set(get().posts.map(p=>p.id));
 assert.ok(feed.posts.every(p=>!publicIds.has(p.id)&&isCitySocialScene(p.scene,true)&&!("look" in p)));
});
test("reactions are idempotent and can only reference a visible, scoped post from the selected edition",()=>{
 const params={world,worldId,roster,realMs,cityMs};
 const id=get().posts[0].id, hidden=get({mature:true}).posts[0].id;
 assert.equal(changeCitySocialLike(params,{id:hidden,liked:true}),null);
 assert.equal(parseCitySocialLike({id,liked:true,author:sofia}),null);
 const result=changeCitySocialLike(params,{id,liked:true});
 assert.deepEqual(result.value,{version:1,ids:[id]});
 const next={...params,world:{...world,city_social_likes:result.value}};
 assert.equal(readCitySocial(next).posts.find(p=>p.id===id).liked,true);
 assert.deepEqual(changeCitySocialLike(next,{id,liked:true}),{changed:false,liked:true});
 assert.deepEqual(changeCitySocialLike(next,{id,liked:false}).value,{version:1,ids:[]});
 assert.equal(changeCitySocialLike({...next,worldId:"wrong"},{id,liked:true}),null);
});


test("skipping game days keeps the recent real publication archive with original game dates",()=>{
 const later=get({cityMs:cityMs+12*24*3600000});
 const [entry]=later.posts.filter(x=>x.characterId===guest);
 assert.equal(entry.title,"Из архива: Кофе и передышка");
 assert.equal(entry.at,cityMs-7200000);
 assert.equal(entry.id,get().posts.find(x=>x.characterId===guest).id);
 assert.equal(get({cityMs:cityMs+12*24*3600000,realMs:realMs+8*24*3600000}).posts.filter(x=>x.characterId===guest).length,0);
});

test("resident copy distinguishes people at the same place without borrowing journal prose",()=>{
 const artem="42345678-1234-1234-1234-123456789abc";
 const feed=get({roster:[...roster,{id:artem,name:"Артём",age:33}],world:{living_world_execution:{journal:[
  event(11,guest,"gym"),
  event(12,artem,"gym"),
 ]}}});
 const posts=feed.posts.filter(p=>[guest,artem].includes(p.characterId));
 assert.equal(posts.length,2);
 assert.notEqual(posts[0].text,posts[1].text);
 assert.ok(posts.every(p=>!/(?:после тренировки|потренировался|потренировалась|тайные имена)/iu.test(p.text)));
});


test("social scene art accepts an exact edition, registry key and world only",async()=>{
 const b=readFileSync(new URL("../data/city-venues/cityhall.webp",import.meta.url));
 const row={world_id:worldId,scene_key:"home-vanity",data_base64:b.toString("base64")};
 let reads=0;
 const db=async(table,query)=>{
  reads++;assert.equal(table,"city_social_art");assert.equal(query.world_id,"eq."+worldId);
  return [row];
 };
 assert.equal(await readCitySocialArt(db,worldId,"home-vanity",false),null);
 assert.equal(await readCitySocialArt(db,worldId,"../other",true),null);
 assert.equal(reads,0);
 assert.deepEqual((await readCitySocialArt(db,worldId,"home-vanity",true)).bytes,b);
 assert.equal(await readCitySocialArt(async()=>[{...row,world_id:"elsewhere"}],worldId,"home-vanity",true),null);
});


test("four separately published scenes extend both editions without replacing the daily posts or likes",()=>{
 const extraPublications=[{scene:"bookshop",at:cityMs-180000},{scene:"park-bench",at:cityMs-120000},
  {scene:"late-piano",at:cityMs-60000},{scene:"back-home",at:cityMs}];
 const normal=get().posts.filter(p=>p.characterId===sofia);
 const newPublic=get({extraPublications}).posts.filter(p=>p.characterId===sofia);
 const newNight=get({extraPublications,mature:true}).posts.filter(p=>p.characterId===sofia);
 assert.equal(newPublic.length,5);assert.equal(newNight.length,5);
 for(const p of normal)assert.deepEqual(newPublic.find(o=>o.id===p.id),p);
 assert.deepEqual(newPublic.filter(p=>["bookshop","park-bench"].includes(p.scene)).map(p=>p.scene),["park-bench","bookshop"]);
 assert.deepEqual(newNight.filter(p=>["late-piano","back-home"].includes(p.scene)).map(p=>p.scene),["back-home","late-piano"]);
 assert.ok(get({extraPublications,cityMs:cityMs-240000}).posts.every(p=>!["bookshop","park-bench"].includes(p.scene)));
 const [newPost]=newPublic;
 const later=get({extraPublications,cityMs:cityMs+24*3600000});
 assert.equal(later.posts.find(p=>p.scene===newPost.scene).id,newPost.id);
 const liked=changeCitySocialLike({world,worldId,roster,cityMs,realMs,extraPublications},{id:newPost.id,liked:true});
 assert.deepEqual(liked.value,{version:1,ids:[newPost.id]});
});

test("supplemental release registry carries timestamps, not image payloads or another world's rows",async()=>{
 const good={world_id:worldId,scene_key:"bookshop",published_at_city:new Date(cityMs).toISOString()};
 const rows=await readCitySocialExtraPublications(async(table,query)=>{
  assert.equal(table,"city_social_art");
  assert.equal(query.select,"world_id,scene_key,published_at_city");
  assert.equal(query.scene_key,"in.(bookshop,park-bench)");
  return [good,{...good,scene_key:"park-bench",world_id:"elsewhere"}];
 },worldId,false);
 assert.deepEqual(rows,[{scene:"bookshop",at:cityMs}]);
});

test("a forwarded clock cannot evict a resident's already discussed post or leak their private chat",async()=>{
 const {appendCityText,readCityText}=await import("../src/city-text-inbox.js");
 const {createCityClock,skipCityClock}=await import("../src/city-clock.js");
 const {advanceSkippedCityMovement}=await import("../src/living-world/clock-movement-replay.js");
 const {advancePublicInvitations}=await import("../src/living-world/public-invitations-bridge.js");
 const {submitCitySocialComment}=await import("../src/city-social.js");
 const at=Date.parse("2026-12-21T17:00:00Z");
 const author="5cd10d42-9b81-401b-91f1-ac6c96bdaf64",host="a68131a1-65b5-4fcc-a948-6ac7bc136c70";
 const team=[{id:host,name:"София",age:28},{id:author,name:"Алина",age:26}];
 const initial={city_clock:createCityClock(at),living_world_execution:{version:1,revision:128,departures:127,arrivals:1,cancellations:0,journeys:{},journal:[
  event(1,author,"cafe",{revision:1,recordedAt:new Date(at-2000000).toISOString(),cityMs:at-3600000}),
  ...Array.from({length:127},(_,i)=>({type:"depart",revision:i+2})),
 ]},per_character:Object.fromEntries(team.map(p=>[p.id,{public_location_id:"center",public_location_at:new Date(at).toISOString()}]))};
 const proposals=advancePublicInvitations({now:new Date(at-3*3600000),characters:team,proposals:[{
  host_id:host,guest_id:author,location_id:"gym",activity:"workout",starts_at:new Date(at+3600000).toISOString(),ends_at:new Date(at+2*3600000).toISOString()}]});
 const agreed=advancePublicInvitations({ledger:proposals.ledger,plans:proposals.plans,now:new Date(at-3600000),characters:team,
  responses:[{invitation_id:proposals.ledger.items[0].id,actor_id:author,decision:"accept"}]});
 assert.equal(agreed.plans.length,1);
 let saved={...initial,living_world_public_invitations:agreed.ledger,public_group_plans:agreed.plans};
 const params={world:saved,worldId,roster:team,realMs:at,cityMs:at};
 const post=readCitySocial(params).posts.find(p=>p.characterId===author);
 const action={id:post.id,nonce:"10000000-0000-4000-8000-000000000001",text:"Хорошо поймал свет."};
 const comment=submitCitySocialComment(params,action);
 const reaction=changeCitySocialLike(params,{id:post.id,liked:true});
 saved={...saved,city_social_comments:comment.value,city_social_likes:reaction.value,city_social_resident_comments:{
  version:1,worldId,items:[{id:"b".repeat(32),postId:post.id,mode:"public",actorId:host,at,text:"Уютное место."}]}};
 saved=appendCityText({world:saved,worldId,roster:team,cityMs:at,senderId:host,recipientId:author,
  eventKey:"audit:private",text:"Личный черновик, не для ленты."});
 const jump={...saved,city_clock:skipCityClock(saved.city_clock,at,3,0)};
 const args={world:jump,worldId,roster:team,realMs:at,lastSimulatedAt:new Date(at).toISOString(),expandedZones:true,privateEgress:true};
 const result=advanceSkippedCityMovement(args);
 assert.equal(result.steps,36);
 assert.ok(!result.world.living_world_execution.journal.some(e=>e.id==="lw-1"));
 const after=JSON.parse(JSON.stringify(result.world)),later=at+3*3600000;
 const feed=readCitySocial({...params,world:after,cityMs:later,realMs:at+10});
 const matching=feed.posts.filter(p=>p.id===post.id);
 assert.equal(matching.length,1);
 assert.equal(matching[0].at,post.at);
 assert.equal(matching[0].liked,true);
 assert.deepEqual(matching[0].comments.map(c=>c.text).sort(),["Уютное место.","Хорошо поймал свет."].sort());
 assert.equal(submitCitySocialComment({...params,world:after,cityMs:later,realMs:at+10},action).changed,false);
 assert.equal(readCitySocial({...params,world:after,cityMs:later,realMs:at+10,mature:true}).posts.some(p=>p.id===post.id),false);
 const restoredSource={...after,living_world_execution:initial.living_world_execution};
 assert.equal(readCitySocial({...params,world:restoredSource,cityMs:later,realMs:at+10}).posts.filter(p=>p.id===post.id).length,1);
 assert.doesNotMatch(JSON.stringify(feed),/Личный черновик|тайные имена|lw-1/);
 assert.match(JSON.stringify(readCityText({world:after,worldId,roster:team,viewerId:author,cityMs:later})),/Личный черновик/);
 assert.doesNotMatch(JSON.stringify(readCityText({world:after,worldId,roster:team,cityMs:later})),/Личный черновик/);
 assert.equal(advanceSkippedCityMovement({...args,world:after}).changed,false);
});

test("an engaged arrival remains accessible across author throttling and journal eviction",async()=>{
 const {submitCitySocialComment,retainEngagedResidentPosts}=await import("../src/city-social.js");
 const first=event(41,guest,"cafe");
 const params={worldId,roster,realMs,cityMs,world:{living_world_execution:{journal:[first]}}};
 const posts=()=>readCitySocial(params).posts.filter(p=>p.characterId===guest);
 const [original]=posts();
 const action={id:original.id,nonce:"10000000-0000-4000-8000-000000000001",text:"Какой кофе?"};
 params.world.city_social_comments=submitCitySocialComment(params,action).value;
 const newer=event(42,guest,"park",{cityMs:cityMs-3600000});
 params.world.living_world_execution.journal.push(newer);
 assert.equal(posts().length,2);
 const saved=retainEngagedResidentPosts({...params,evicted:[first]});
 assert.doesNotMatch(JSON.stringify(saved.city_social_retained_posts),/тайные имена|lw-41|recordedAt/);
 assert.equal(retainEngagedResidentPosts({...params,world:saved,evicted:[first]}),saved);
 params.world={...structuredClone(saved),living_world_execution:{journal:[newer]}};
 assert.deepEqual(posts().find(p=>p.id===original.id).comments.map(r=>r.text),[action.text]);
 assert.equal(submitCitySocialComment(params,action).changed,false);
 assert.equal(readCitySocial({...params,worldId:"foreign"}).posts.some(p=>p.id===original.id),false);
 assert.equal(readCitySocial({...params,mature:true}).posts.some(p=>p.id===original.id),false);
});

test("comments rotate across two full pages, with per-post limits and scoped retry validation",async()=>{
 const {changeCitySocialComment,addCitySocialComments}=await import("../src/city-social-comments.js");
 const posts=Array.from({length:49},(_,i)=>({id:i.toString(16).padStart(32,"0")}));
 const world={},scope={world,worldId,mode:"public",posts};
 const send=(i,j,text="Мнение "+j)=>changeCitySocialComment(scope,{
  id:posts[i].id,nonce:"10000000-0000-4000-8000-"+String(j).padStart(12,"0"),text});
 for(let i=0;i<48;i++){
  for(let j=0;j<16;j++){
   const result=send(i,j);
   assert.equal(result?.changed,true);
   world.city_social_comments=result.value;
   assert.ok(result.value.items.length<=384);
  }
  assert.equal(send(i,16),null);
 }
 const rows=()=>addCitySocialComments(posts,world,worldId,"public");
 assert.equal(rows()[0].comments.length,16);
 assert.equal(send(0,0).changed,false);
 assert.equal(send(0,0,"Другой текст"),null);
 scope.posts=posts.slice(1);
 world.city_social_comments=send(48,0).value;
 assert.equal(world.city_social_comments.archive.length,384);
 assert.equal(rows()[48].comments.length,1);
 assert.equal(rows()[1].comments.length,16);
 scope.posts=posts;
 assert.equal(send(0,0).changed,false);
 assert.equal(send(0,0,"Подмена"),null);
 assert.ok(addCitySocialComments(posts,world,worldId,"news").every(p=>!p.comments));
});

test("the final 32-post window keeps an active discussion alongside newer editorial photos",async()=>{
 const {submitCitySocialComment}=await import("../src/city-social.js");
 const residents=Array.from({length:23},(_,i)=>({id:"52345678-1234-4234-8234-"+String(i).padStart(12,"0"),name:"Автор "+i,age:30}));
 const first=event(101,guest,"cafe");
 const params={worldId,roster:[...roster,...residents],realMs,cityMs,
  world:{living_world_execution:{journal:[first]}}};
 const [original]=readCitySocial(params).posts.filter(p=>p.characterId===guest);
 const action={id:original.id,nonce:"10000000-0000-4000-8000-000000000001",text:"Какой кофе?"};
 params.world.city_social_comments=submitCitySocialComment(params,action).value;
 params.world.living_world_execution.journal.push(...residents.map((p,i)=>event(102+i,p.id,"park",{cityMs:cityMs-3600000+i})));
 const photos=["gym","cafe","park","restaurant"].map(s=>"sofia-location-"+s)
  .concat(["cardigan","terrace","linen","workout","denim"].map(s=>"sofia-photo-"+s));
 params.world.city_sofia_photo_posts={version:1,worldId,startedAt:cityMs-3600000,checkedAt:realMs,
  posts:photos.map((scene,i)=>({scene,at:cityMs-1000+i,realAt:realMs-100,arrivalId:"lw-"+(200+i)}))};
 const {posts}=readCitySocial(params);
 assert.equal(posts.length,32);
 assert.equal(new Set(posts.map(p=>p.id)).size,32);
 assert.equal(posts.find(p=>p.id===original.id)?.comments[0].text,action.text);
 assert.equal(submitCitySocialComment(params,action)?.changed,false);
});

test("Sofia's New Year gallery is a durable editorial post, not a report of attendance",async()=>{
 const {citySofiaId}=await import("../src/city-sofia-wardrobe.js");
 const liveRoster=[{id:citySofiaId,name:"София",age:29}];
 const at=Date.UTC(2027,0,1,12), params={world:{},worldId,roster:liveRoster,cityMs:at,realMs};
 const title="Новый год в красном";
 const find=p=>readCitySocial(p).posts.find(x=>x.title===title);
 assert.equal(find({...params,cityMs:at-1}),undefined);
 const first=find(params);
 assert.equal(first.characterId,citySofiaId);
 assert.equal(first.editorial,true);
 assert.equal(first.gallery.length,6);
 assert.match(first.text,/съёмки/);
 assert.equal(find({...params,roster}),undefined);
 const liked=changeCitySocialLike(params,{id:first.id,liked:true});
 const later=find({...params,cityMs:at+86400000*45,world:{city_social_likes:liked.value}});
 assert.equal(later.id,first.id);
 assert.equal(later.at,at);
 assert.equal(later.liked,true);
 assert.notEqual(find({...params,worldId:"another"}).id,first.id);
 assert.equal(find({...params,mature:true}),undefined);
 assert.ok(readCitySocial({...params,news:true,cityMs:at+86400000*45}).posts.some(p=>p.title==="Новогодняя ночь в клубе"));
});
