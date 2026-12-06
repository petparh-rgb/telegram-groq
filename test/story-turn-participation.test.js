import test from "node:test";
import assert from "node:assert/strict";
import { storyTurnResponders,filterTurnRelationshipChanges,restrictJoinedStoryContext } from "../src/story-turn-participation.js";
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

test("late arrival receives only post-join history without global historical summaries",()=>{
  const original={id:"story",title:"Earlier secret",scene:"Private conversation",summary:"Hidden past",characters:[a,b]};
  const history=[{id:"100",content:"Private"},{id:"101",content:"Arrival"},{id:"102",content:"Hello"}];
  const context=restrictJoinedStoryContext({story:original,history,joinMessageId:"101",sceneState:"old scene",storySummary:"old summary",groupPlan:"old plan"});
  assert.deepEqual(context.history,history.slice(1));
  assert.equal(context.story.scene,"");
  assert.equal(context.story.summary,"");
  assert.equal(context.sceneState,"");
  assert.equal(context.storySummary,"");
  assert.doesNotMatch(context.groupPlan,/old plan/);
  assert.equal(original.scene,"Private conversation");
  assert.equal(context.story.id,original.id);
  assert.deepEqual(context.story.characters,original.characters);
});
test("original participants keep scene continuity and complete history",()=>{
  const history=[{id:"100",content:"Earlier"}];
  const original={story,history,sceneState:"scene",storySummary:"summary",groupPlan:"plan"};
  assert.deepEqual(restrictJoinedStoryContext(original),original);
});
test("invalid join boundaries fail closed",()=>{
  assert.throws(()=>restrictJoinedStoryContext({story,history:[],joinMessageId:"broken"}),/Invalid story join boundary/);
});
