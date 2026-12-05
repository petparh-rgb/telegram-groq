import test from "node:test";
import assert from "node:assert/strict";
import {projectCityRelationshipEdges,validateCityRelationshipEdit,saveCityRelationshipEdit} from "../src/city-relationship-map.js";
test("relationship graph preserves directions and zero values without private details",()=>{
 const people=[{characterId:"a"},{characterId:"b"}];
 const result=projectCityRelationshipEdges([
 {character_id:"a",target_character_id:"b",trust:0,affection:null,tension:80,history:"PRIVATE"},
 {character_id:"b",target_character_id:"a",trust:20,affection:55,tension:200},
 {character_id:"a",target_character_id:"outside",trust:99},
 {character_id:"a",target_character_id:"a",trust:99},
 {character_id:"a",target_character_id:"b",trust:100}],people);
 assert.deepEqual(result,[{fromId:"a",toId:"b",trust:0,affection:null,tension:80},{fromId:"b",toId:"a",trust:20,affection:55,tension:null}]);
 assert.deepEqual(projectCityRelationshipEdges(result,people),result);
 assert.doesNotMatch(JSON.stringify(result),/PRIVATE/);
});

test("manual edit updates only one metric and rejects stale expectations",async()=>{
 const fromId="12345678-1234-1234-1234-123456789abc",toId="12345678-1234-1234-1234-123456789abd";
 const edit=validateCityRelationshipEdit({fromId,toId,field:"trust",mode:"manual",value:0,expectedValue:50,expectedManual:false});
 let row={id:"r",character_id:fromId,target_character_id:toId,trust:50,affection:65,tension:10,trust_manual:false,affection_manual:true,tension_manual:false},writes=0;
 const db=async(table,params,method,body)=>{if(method==="PATCH"){writes++;assert.deepEqual(Object.keys(body).sort(),["trust","trust_manual","updated_at"]);row={...row,...body};}return [row];};
 const edge=await saveCityRelationshipEdit(db,edit);
 assert.equal(edge.trust,0);assert.equal(edge.manual.trust,true);assert.equal(edge.affection,65);assert.equal(edge.manual.affection,true);
 assert.equal(await saveCityRelationshipEdit(db,edit),null);assert.equal(writes,1);
});
