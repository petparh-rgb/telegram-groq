import test from "node:test";
import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {citySofiaId} from "../src/city-sofia-wardrobe.js";
import {formatPublicBusinessOwnership,readPublicMaxWealth,replyFromPublicBusinessOwnership,isPublicBusinessQuestion} from "../src/living-world/city-business-staff.js";
import {cityTextDialogueInput} from "../src/city-text-dialogue.js";
import {economyPlanningContext} from "../src/living-world/economy-world-step.js";
const worldId="public-wealth-test",realMs=Date.parse("2026-12-30T00:00Z"),cityMs=realMs,playerId="max";
const residents=[{id:playerId,name:"Макс",age:32},{id:citySofiaId,name:"София",age:28},{id:"roman",name:"Роман",age:30}];
const eventKey="worldlife:"+worldId+":max-owner-ceiling:"+playerId,capital=999999995000;
const receipt={id:createHash("sha256").update(JSON.stringify([worldId,playerId,eventKey])).digest("hex").slice(0,32),eventKey,kind:"capital",category:"owner_ceiling",amount:capital,balanceAfter:1000000000000,realAt:realMs-1,cityAt:cityMs-1};
const world={
 living_world_finance_player_id:playerId,
 living_world_city_economy:{version:1,worldId,accounts:[
  {actorId:playerId,ownerCeilingGrant:capital,balance:1000000000000,earned:0,spent:0,lastIncomeDay:null,lastRealAt:realMs-1,journal:[receipt]},
  {actorId:"roman",balance:5000,earned:0,spent:0,lastIncomeDay:null,lastRealAt:null,journal:[]}
 ]},
 city_owned_businesses:{worldId,ownerId:playerId,sequence:1,entries:{bank:{since:cityMs-1000}}},
};
const scope={world,worldId,cityMs,realMs,roster:residents};
test("shared wealth is grounded in the wallet, does not disclose other accounts or receipts",()=>{
 assert.deepEqual(readPublicMaxWealth(scope),{balance:1000000000000,label:"триллионер"});
 for(const actorId of [citySofiaId,"roman"]){
  const context=formatPublicBusinessOwnership({...scope,actorId});
  assert.match(context,/Макс — триллионер/);
  assert.match(context,/1 000 000 000 000/);
  assert.match(context,/Городской банк — Макс/);
  assert.doesNotMatch(context,/5 000 игровых|owner-ceiling|Роман —/);
  for(const question of ["Ты знаешь, что я очень богат?","Сколько денег у Макса?","Какой у меня баланс?"]){
   assert.match(replyFromPublicBusinessOwnership({...scope,actorId,question}),/1 000 000 000 000/);
  }
  assert.equal(isPublicBusinessQuestion("Сколько у Романа денег?"),false);
  assert.equal(isPublicBusinessQuestion("Если я богат, что будет?"),false);
 }
 assert.equal(readPublicMaxWealth({...scope,worldId:"different"}),null);
 assert.equal(readPublicMaxWealth({...scope,world:{...world,living_world_finance_player_id:"unknown"}}),null);
 const corrupted=structuredClone(world);corrupted.living_world_city_economy.accounts[0].balance=1;
 assert.equal(readPublicMaxWealth({...scope,world:corrupted}),null);
});
test("public context reaches each resident's chat and autonomous planning",()=>{
 for(const recipient of [citySofiaId,"roman"]){
  const input=cityTextDialogueInput({...scope,payload:{recipient,message:"Как дела?"}});
  assert.match(JSON.parse(input.messages[1].content).владельцыГорода,/Макс — триллионер/);
  const direct=cityTextDialogueInput({...scope,payload:{recipient,message:"Сколько у меня денег?"}});
  assert.match(direct.careerReply,/1 000 000 000 000/);
 }
 assert.match(economyPlanningContext({...scope,characters:residents,occupiedIds:[]}).join("\n"),/Макс — триллионер/);
});
