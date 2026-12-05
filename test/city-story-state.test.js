import test from "node:test";
import assert from "node:assert/strict";
import { readCityStoryState, filterCityVisitorsForStory } from "../src/city-story-state.js";

const visitors = [{characterId:"a", name:"Алина"}, {characterId:"b", name:"Роман"}];
const createDb = (rows, calls = []) => async (table, params) => {
  calls.push({table, params});
  assert.ok(Object.hasOwn(rows,table), "Unexpected table " + table);
  return rows[table];
};

test("no active story leaves routine-based availability unchanged", async () => {
  const calls = [];
  const state = await readCityStoryState({db:createDb({bot_chat_state:[]},calls),chatId:1,worldId:"w"});
  assert.deepEqual(state,{active:false,occupiedIds:[]});
  assert.deepEqual(filterCityVisitorsForStory(visitors,state),visitors);
  assert.equal(calls.length,1);
});

test("members of the active story are not displayed as available elsewhere", async () => {
  const calls = [];
  const state = await readCityStoryState({
    db:createDb({bot_chat_state:[{active_story_id:"s"}],stories:[{id:"s",world_id:"w"}],story_characters:[{character_id:"a"},{character_id:"a"}]},calls),
    chatId:1,worldId:"w",
  });
  assert.deepEqual(state,{active:true,occupiedIds:["a"]});
  assert.deepEqual(filterCityVisitorsForStory(visitors,state),[visitors[1]]);
  assert.equal(calls[1].params.world_id,"eq.w");
  assert.equal(calls[2].params.story_id,"eq.s");
});

test("foreign or missing active story and unknown roster fail closed", async () => {
  const foreign = await readCityStoryState({
    db:createDb({bot_chat_state:[{active_story_id:"s"}],stories:[{id:"s",world_id:"foreign"}]}),
    chatId:1,worldId:"w",
  });
  assert.equal(foreign.active,true);
  assert.equal(foreign.uncertain,true);
  assert.deepEqual(filterCityVisitorsForStory(visitors,foreign),[]);
  assert.deepEqual(filterCityVisitorsForStory(visitors,{active:true,occupiedIds:[]}),[]);
});

test("a failed or unscoped state read never implies an idle story", async () => {
  await assert.rejects(() => readCityStoryState({db:createDb({bot_chat_state:null}),chatId:1,worldId:"w"}));
  await assert.rejects(() => readCityStoryState({db:createDb({}),chatId:1,worldId:null}));
});
