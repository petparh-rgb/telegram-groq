import test from "node:test";
import assert from "node:assert/strict";
import {isCitySofiaWardrobeLook} from "../src/city-sofia-wardrobe.js";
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
 assert.ok(feed.posts.every(p=>!publicIds.has(p.id)&&isCitySofiaWardrobeLook(p.look)));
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
