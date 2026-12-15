import test from "node:test";
import assert from "node:assert/strict";
import {citySofiaId} from "../src/city-sofia-wardrobe.js";
import {applyCommercePhoneAction,readCommercePhone,parseCommercePhoneAction} from "../src/living-world/commerce-phone.js";
import {enableMaxImba} from "../src/living-world/city-economy.js";
import {readBusinessStoryNews,formatSofiaShowContext,readBusinessStories} from "../src/living-world/novolend-business-stories.js";

const worldId="novolend-test",playerId="max-id",cityMs=1801000000000, H=3600000;
const vera="3932830f-c7be-43fa-abf3-a96a37ec1ad4";
const characters=[{id:playerId,name:"Макс",age:33},{id:citySofiaId,name:"София",age:25},{id:vera,name:"Вера Лаврова",age:43}];
const base={worldId,characters,playerId,cityMs,realMs:cityMs};
const funded=enableMaxImba({...base,sequence:1});
assert.ok(funded.ok);
const original={
 living_world_finance_player_id:playerId,
 living_world_phone_revision:0,
 living_world_city_economy:funded.state,
 city_owned_businesses:{worldId,ownerId:playerId,entries:{bank:{managerId:vera},florist:{recipientId:citySofiaId}}},
 city_business_staff:{worldId,entries:{bank:{managerId:vera}}},
 city_sofia_career:{worldId,agency:{ownerId:citySofiaId}},
 city_municipal_bank:{keep:true},
 living_world_project_funding:{keep:true},
 living_world_group_vacation:{status:"returned"},
};
const scope=(world=original,t=1)=>({...base,world,cityMs:cityMs+t,realMs:cityMs+t});
const req=(kind,revision,amount)=>({action:"business_story",revision,payload:{kind,...(amount===undefined?{}:{amount})}});
const act=(world,kind,t,amount)=>applyCommercePhoneAction({...scope(world,t),request:req(kind,world.living_world_phone_revision,amount)});
const get=(w,k,t,amount)=>{const r=act(w,k,t,amount);assert.equal(r.ok,true,r.reason);return r.world};

test("independent playable stories, no early news, no automatic funding",()=>{
 assert.equal(readCommercePhone(scope()).businessStories.length,3);
 assert.deepEqual(readBusinessStoryNews(scope()),[]);
 for(const b of ["factory_call","factory_restructure"]){
  const first=get(original,"factory_brief",2);
  assert.deepEqual(readBusinessStoryNews(scope(first,9)),[]);
  const bank=get(first,b,10);
  const show=get(get(bank,"sofia_proposal",11),"sofia_listen",12);
  assert.equal(show.living_world_city_economy,original.living_world_city_economy);
  assert.equal(readBusinessStoryNews(scope(show,20)).length,1);
  assert.equal(readBusinessStoryNews(scope(show,4*H)).length,3);
  assert.equal(readBusinessStoryNews(scope(show,25*H)).at(-1).key,"greenhouse-show");
  assert.match(formatSofiaShowContext(scope(show,50)),/готовим/);
  assert.match(formatSofiaShowContext(scope(show,25*H)),/прошёл/);
 }
 assert.equal(readBusinessStories(scope({...original,living_world_group_vacation:{status:"away"}})).length,2);
});
test("loan relief debits only Max, validates exact quote and does not pay twice",()=>{
 const start=readCommercePhone(scope()).wallet.balance;
 assert.equal(act(original,"debt_all",2,1).ok,false);
 assert.equal(parseCommercePhoneAction(req("debt_all",0)),null);
 const paid=get(original,"debt_essential",3,900000);
 assert.equal(readCommercePhone(scope(paid,4)).wallet.balance,start-900000);
 assert.equal(act(paid,"debt_essential",4,900000).ok,false);
 assert.equal(act(paid,"debt_all",4,2700000).ok,false);
 const finished=get(paid,"debt_housing",5,1800000);
 assert.equal(readCommercePhone(scope(finished,6)).wallet.balance,start-2700000);
 assert.equal(finished.city_municipal_bank,original.city_municipal_bank);
 assert.equal(finished.living_world_project_funding,original.living_world_project_funding);
 assert.equal(readBusinessStoryNews(scope(finished,8)).length,2);
 const all=get(original,"debt_all",7,2700000);
 assert.equal(readBusinessStoryNews(scope(all,8)).length,1);
 assert.equal(act(all,"debt_all",8,2700000).ok,false);
 assert.equal(applyCommercePhoneAction({...scope(all,9),request:req("debt_all",0,2700000)}).reason,"stale_revision");
});
