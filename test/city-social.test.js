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
