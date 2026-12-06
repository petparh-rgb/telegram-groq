import test from "node:test";
import assert from "node:assert/strict";
import { storyTurnResponders,filterTurnRelationshipChanges } from "../src/story-turn-participation.js";
const a={id:"a"},b={id:"b"},c={id:"c"};
const story={characters:[a,b,c]};
test("only characters who actually responded count as participants for relationship changes",()=>{
  assert.deepEqual(storyTurnResponders(story,[{character:a,answer:"Привет"},{character:c,answer:" "},{character:{id:"outsider"},answer:"Hi"},{character:a,answer:"Ещё"},{character:b,answer:"Добрый день"}]),[a,b]);
});
test("pair changes exclude silent characters and outsiders, deduplicate directed pairs",()=>{
  const valid={character_id:"a",target_character_id:"b",trust:2};
  const reverse={character_id:"b",target_character_id:"a",trust:1};
  assert.deepEqual(filterTurnRelationshipChanges([valid,{...valid,trust:5},reverse,{character_id:"a",target_character_id:"c"},{character_id:"c",target_character_id:"a"},{character_id:"a",target_character_id:"a"}],[a,b],{pair:true}),[valid,reverse]);
});
test("player changes exclude silent characters and cannot repeat a delta",()=>{
  const valid={character_id:"a",trust:2};
  assert.deepEqual(filterTurnRelationshipChanges([valid,{character_id:"c",trust:5},{...valid,trust:4}],[a,b]),[valid]);
});
