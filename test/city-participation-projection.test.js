import test from "node:test";
import assert from "node:assert/strict";
import {projectParticipationControls} from "../src/city-mini-server.js";
const id="12345678-1234-1234-1234-123456789abc";
test("participation offer exposes only a validated available action and neutral reason",()=>{
 const p={locationId:"cafe",actions:[{characterId:id,action:"return_scene",name:"Анна",private:"hidden"}],offer:{characterId:id,action:"return_scene",offerId:"123",reason:"resume_conversation",private:"hidden"}};
 assert.deepEqual(projectParticipationControls(p),{locationId:"cafe",actions:[{characterId:id,action:"return_scene",name:"Анна"}],offer:{characterId:id,action:"return_scene",offerId:"123",reason:"resume_conversation"}});
 for(const patch of [{reason:"rest"},{action:"leave_scene"},{offerId:"bad"},{characterId:"unknown"}])assert.equal(projectParticipationControls({...p,offer:{...p.offer,...patch}}).offer,undefined);
 assert.equal(projectParticipationControls({...p,locationId:"home"}),null);
});
