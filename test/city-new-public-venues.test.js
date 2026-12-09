import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { cityView, createCityNavigation, getCityLocation, isStripClubOpen, validateCityMove } from "../src/city-navigation.js";
import { findPublicCityRoute } from "../src/city-world-location.js";
import { isClubRoom } from "../src/night-club.js";
import { cityOutfitPrompt } from "../src/city-character-outfit.js";

const time = (hour, minute = "00") => new Date(`2026-12-09T${hour}:${minute}:00Z`);

test("city hall and bank are reachable from the center and can persist as current location", async () => {
  let position = "center";
  const nav = createCityNavigation({resolveWorldId: async () => "world",
    cityNow: async () => time("12"), runExclusive: async (_, action) => action(),
    db: async (_table, _query, method, value) => {
      if (method === "POST") position = value.location_id;
      return [{world_id: "world", location_id: position}];
    }});
  for (const [id, title] of [["cityhall", "Мэрия"], ["bank", "Банк"]]) {
    assert.equal(getCityLocation(id).name, title);
    assert.ok(cityView({location_id: "center"}, time("12")).neighbors.some(l => l.id === id));
    assert.deepEqual(findPublicCityRoute("residential", id), ["residential", "center", id]);
    assert.equal((await nav.move(1, id)).moved, true);
    assert.equal((await nav.view(1)).location.id, id);
    assert.equal((await nav.move(1, "center")).moved, true);
  }
});

test("strip club is separate, has an adult label and an open exit after closing", () => {
  assert.equal(getCityLocation("stripclub").adultOnly, true);
  assert.match(getCityLocation("stripclub").name, /18\+/);
  assert.equal(isClubRoom("stripclub"), false);
  assert.equal(getCityLocation("nightclub").name, "Ночной клуб");
  assert.equal(isStripClubOpen(time("21", "59")), false);
  assert.equal(isStripClubOpen(time("22")), true);
  assert.equal(isStripClubOpen(time("05", "59")), true);
  assert.equal(isStripClubOpen(time("06")), false);
  assert.equal(validateCityMove("center", "stripclub", time("12")), null);
  assert.ok(validateCityMove("center", "stripclub", time("23")));
  assert.ok(validateCityMove("stripclub", "center", time("06")));
  assert.equal(validateCityMove("stripclub", "clubfoyer", time("23")), null);
  assert.match(cityOutfitPrompt("stripclub"), /Fully clothed/);
});

test("database migration adds exactly the new destinations without replacing the prior allowlist", async () => {
  const sql = await readFile(new URL("../sql/city-new-public-venues.sql", import.meta.url), "utf8");
  assert.match(sql, /pg_get_expr\(c\.conbin, c\.conrelid\)/);
  assert.match(sql, /CHECK \(\(%s\) OR location_id IN \(%L, %L, %L\)\)/);
  assert.match(sql, /current_rule, 'cityhall', 'bank', 'stripclub'/);
});

test("a confirmed map step checks the adjacent link and old position, without skipping the home entrance",async()=>{
 let location="cafe",writes=0;
 const nav=createCityNavigation({
  resolveWorldId:async()=>"world",cityNow:async()=>time("12"),runExclusive:async(_,action)=>action(),
  db:async(_table,_query,method,value)=>{
   if(method==="POST"){location=value.location_id;writes++;}
   return [{world_id:"world",location_id:location}];
  },
 });
 const step=(from,to)=>nav.move(123,to,{directFrom:from,stepOnly:true});
 assert.equal((await step("cafe","home")).moved,false);
 assert.equal((await step("park","center")).moved,false);
 assert.equal(writes,0);
 for(const [from,to] of [["cafe","center"],["center","residential"],["residential","home"],["home","homehall"],["homehall","home"],["home","homekitchen"]]){
  const result=await step(from,to);
  assert.equal(result.moved,true);
  assert.equal(result.location.id,to);
 }
 assert.equal(writes,6);
});
