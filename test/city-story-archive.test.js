import test from "node:test";
import assert from "node:assert/strict";
import {isFreshNpcOpening} from "../src/city-story-archive.js";

test("only a fresh, never-activated NPC opening can start from an empty slot",()=>{
  const base=Date.parse("2026-12-10T10:00:00Z");
  const iso=n=>new Date(base+n).toISOString();
  const fresh={created_at:iso(1000)};
  const state={active_story_id:null,updated_at:iso(0)};
  assert.equal(isFreshNpcOpening(state,fresh,base+2000),true);
  assert.equal(isFreshNpcOpening({...state,active_story_id:"story"},fresh,base+2000),false);
  assert.equal(isFreshNpcOpening({...state,updated_at:iso(1500)},fresh,base+2000),false);
  assert.equal(isFreshNpcOpening({...state,updated_at:iso(1000)},fresh,base+2000),false);
  assert.equal(isFreshNpcOpening(state,fresh,base+302000),false);
  assert.equal(isFreshNpcOpening(state,fresh,base),false);
  assert.equal(isFreshNpcOpening(null,fresh,base+2000),false);
  assert.equal(isFreshNpcOpening(state,{},base+2000),false);
});
