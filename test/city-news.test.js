import test from "node:test";
import assert from "node:assert/strict";
import {groupPlanId} from "../src/city-group-plans.js";
import {readCitySocial} from "../src/city-social.js";

test("City news publishes only delayed completed public calendar material, not movement or private context",()=>{
 const cityMs=Date.UTC(2026,11,10,20),worldId="city-news";
 const roster=[
  {id:"a68131a1-65b5-4fcc-a948-6ac7bc136c70",name:"София",age:28},
  {id:"a68131a1-65b5-4fcc-a948-6ac7bc136c71",name:"Анна",age:28},
 ];
 const at=h=>new Date(cityMs+h*3600000).toISOString();
 const plan=(location_id,activity,status,when)=>{
  const raw={location_id,activity,status,participant_ids:roster.map(c=>c.id),starts_at:at(when),ends_at:at(when+1),resolved_at:at(when+1.5)};
  return {...raw,plan_id:groupPlanId(raw),description:"Секретное описание"};
 };
 const world={
  public_group_plan_results:[plan("park","walk","completed",-5),plan("cafe","coffee","cancelled",-6),plan("restaurant","meal","completed",-2),plan("clubvip","coffee","completed",-18),plan("homebedroom","meal","completed",-5)],
  living_world_execution:{journal:[{type:"arrive",worldId,id:"lw-1",actorId:roster[0].id,locationId:"homehall",cityMs,recordedAt:at(0)}]},
  living_world_operator_telemetry:{secret:"Операционная запись"},
 };
 const params={world,worldId,roster,realMs:cityMs,cityMs,news:true};
 const feed=readCitySocial(params);
 assert.equal(feed.news,true);
 assert.equal(feed.posts.filter(p=>p.at!==null).length,1);
 assert.equal(feed.posts[0].title,"Прогулка");
 assert.ok(feed.posts.some(p=>p.title==="Набережная"&&p.at===null));
 assert.ok(feed.posts.every(p=>!p.liked&&p.comments===undefined));
 assert.doesNotMatch(JSON.stringify(feed),/София|Анна|Секретное|Операционная|clubvip|homehall|homebedroom/);
 assert.equal(readCitySocial({...params,worldId:"another"}).posts[0].id===feed.posts[0].id,false);
});
