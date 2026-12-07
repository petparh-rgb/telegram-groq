import test from "node:test";
import assert from "node:assert/strict";
import {preserveResidentIntent} from "../src/living-world/resident-goal-continuity.js";
const now="2026-12-07T12:00:00.000Z",at="2026-12-07T10:00:00.000Z";
const old={current_goal:"Завершить проект",current_mood:"Спокойное настроение",living_world_goal_changed_at:at,living_world_goal_source:"background"};
test("empty, missing or punctuation-only equivalent fields preserve goal history",()=>{
 for(const patch of [{},{current_goal:" ",current_mood:null},{current_goal:"Завершить проект!"}])assert.deepEqual(preserveResidentIntent(old,patch,now),old);
});
test("a new goal carries the current checkpoint and its actual source",()=>{
 assert.deepEqual(preserveResidentIntent(old,{current_goal:"Позвонить коллеге"},now,{source:"dialogue"}),{...old,current_goal:"Позвонить коллеге",living_world_goal_changed_at:now,living_world_goal_source:"dialogue"});
 assert.deepEqual(preserveResidentIntent(old,{current_mood:"Радость"},now),{...old,current_mood:"Радость"});
});
test("occupied residents retain their own prior intent and legacy history is not fabricated",()=>{
 assert.deepEqual(preserveResidentIntent(old,{current_goal:"Другая цель",current_mood:"Грусть"},now,{occupied:true}),old);
 assert.deepEqual(preserveResidentIntent({current_goal:"Старая цель"},{},now),{current_goal:"Старая цель",current_mood:"",living_world_goal_changed_at:null,living_world_goal_source:null});
});
