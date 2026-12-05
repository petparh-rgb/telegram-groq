import test from "node:test";
import assert from "node:assert/strict";
import {projectCityRelationshipEdges} from "../src/city-relationship-map.js";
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
