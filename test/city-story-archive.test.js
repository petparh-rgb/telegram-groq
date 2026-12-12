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

test("closing an NPC opening keeps the archived transcript read-only across restart",()=>{
 const t=Date.parse("2026-12-10T10:00:00Z");
 const opening={story_id:"opening-story",created_at:new Date(t+1000).toISOString()};
 const openSlot={active_story_id:null,updated_at:new Date(t).toISOString()};
 assert.equal(isFreshNpcOpening(openSlot,opening,t+1500),true);
 const archived=JSON.parse(JSON.stringify({active_story_id:null,updated_at:new Date(t+2200).toISOString()}));
 const reloadedOpening=JSON.parse(JSON.stringify(opening));
 // This is still within the five-minute offer window, but the activated
 // story has since been closed. A stale browser CTA must be refused.
 assert.equal(isFreshNpcOpening(archived,reloadedOpening,t+2400),false);
});
