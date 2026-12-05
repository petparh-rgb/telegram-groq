import test from "node:test";
import assert from "node:assert/strict";
import { projectCityProfile,sanitizeCityProfile } from "../src/city-profile.js";
test("profile facts use stored values, omit secrets and reject stale moods",()=>{
  const now=new Date("2026-12-05T12:00:00Z");
  const person={id:"p",age:29,profession:"Врач",personality:"Спокойный",secrets:"hidden"};
  const state={last_simulated_at:"2026-12-05T10:00:00Z",world_state:{per_character:{p:{current_mood:"Радость",private:"hidden"}}}};
  const profile=projectCityProfile(person,{trust:0,affection:60,tension:12},state,now);
  assert.deepEqual(profile,{age:29,profession:"Врач",personality:"Спокойный",mood:"Радость",trust:0,affection:60,tension:12,desire:{value:null,manual:false}});
  assert.equal(projectCityProfile(person,null,state,new Date("2026-12-05T16:00:00Z")).mood,null);
  assert.equal(projectCityProfile(person,null,state,new Date("2026-12-05T09:00:00Z")).mood,null);
  assert.equal(projectCityProfile(person,null,null,now).trust,null);
  assert.equal(sanitizeCityProfile({trust:101,affection:-1,tension:null,secrets:"hidden"}).trust,null);
  assert.equal(sanitizeCityProfile({secrets:"hidden"}).secrets,undefined);
});
