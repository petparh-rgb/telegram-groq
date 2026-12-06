import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { CITY_LOCATIONS, getCityLocation, cityView, validateCityMove, createCityNavigation } from "../src/city-navigation.js";

test("every city connection is valid and bidirectional", () => {
  for (const location of CITY_LOCATIONS) {
    for (const id of location.links) {
      assert.ok(getCityLocation(id)?.links.includes(location.id));
    }
  }
  assert.equal(new Set(CITY_LOCATIONS.map(x => x.id)).size, CITY_LOCATIONS.length);
});
test("city starts at home and rejects direct jumps", () => {
  assert.equal(cityView(null).location.id, "home");
  assert.equal(validateCityMove("home", "center"), null);
  assert.equal(validateCityMove("home", "invalid"), null);
  assert.equal(validateCityMove("home", "residential").id, "residential");
});
test("movement is saved in registered world and shared by its authorized accounts", async () => {
  const states = new Map();
  let locked = false;
  let writes = 0;
  const city = createCityNavigation({
    resolveWorldId: async chatId => chatId === 1 || chatId === 2 ? "world-a" : chatId === 3 ? "world-b" : null,
    now: () => new Date("2026-12-05T12:00:00Z"),
    runExclusive: async (id, task) => {
      assert.equal(id, "world-a");
      locked = true;
      try { return await task(); } finally { locked = false; }
    },
    db: async (table, params, method, body) => {
      assert.equal(table, "bot_city_positions");
      if (method === "POST") {
        assert.equal(locked, true);
        writes++;
        states.set(body.world_id, body);
        return [body];
      }
      const state = states.get(params.world_id.slice(3));
      return state ? [state] : [];
    }
  });
  assert.equal((await city.view(1)).location.id, "home");
  assert.equal((await city.move(1, "center")).moved, false);
  assert.equal(writes, 0);
  assert.equal((await city.move(1, "residential")).moved, true);
  assert.equal((await city.view(2)).location.id, "residential");
  assert.equal((await city.view(3)).location.id, "home");
  await assert.rejects(() => city.view(4), /not registered/);
});
test("a move is not acknowledged without a matching stored result", async () => {
  const city = createCityNavigation({
    resolveWorldId: async () => "world-a",
    runExclusive: async (_id, task) => task(),
    db: async () => [],
  });
  await assert.rejects(() => city.move(1, "residential"), /not confirmed/);
});

test("the gym connects to the mall and its public facilities", () => {
  assert.equal(validateCityMove("mall", "gym").id, "gym");
  assert.equal(validateCityMove("gym", "mall").id, "mall");
  assert.equal(validateCityMove("center", "gym"), null);
  assert.deepEqual(cityView({location_id: "gym"}).neighbors.map(x => x.id), ["mall", "reception", "gymlounge", "gymcardio", "gymweights", "gymstudio", "gymchanging", "gymshower", "gymrestroom"]);
  assert.equal(validateCityMove("gym", "reception").id, "reception");
  assert.equal(validateCityMove("gym", "gymlounge").id, "gymlounge");
  assert.equal(validateCityMove("mall", "gymlounge"), null);
  assert.match(getCityLocation("gym").description, /душевые/);
});

test("nightclub uses virtual opening hours and allows exit even after closure",async()=>{
  let location_id="center",time=new Date("2026-12-06T21:59:00Z");
  const city=createCityNavigation({
    resolveWorldId:async()=>"world",runExclusive:async(_id,fn)=>fn(),
    cityNow:async()=>time,now:()=>new Date("2026-12-06T12:00:00Z"),
    db:async(_table,_params,method,body)=>{
      if(method==="POST"){location_id=body.location_id;return [body];}
      return [{world_id:"world",location_id}];
    }
  });
  assert.equal((await city.move(1,"nightclub")).moved,false);
  time=new Date("2026-12-06T22:00:00Z");
  for(const id of ["nightclub","clubfoyer","clubhall","clubrestroom","clubstallone"])
    assert.equal((await city.move(1,id)).moved,true);
  time=new Date("2026-12-07T06:00:00Z");
  for(const id of ["clubrestroom","clubhall","clubfoyer","nightclub","center"])
    assert.equal((await city.move(1,id)).moved,true);
  assert.equal((await city.move(1,"nightclub")).moved,false);
});

test("each district has local zones connected to its parent",()=>{
  for(const id of ["home","residential","park","center","cafe","office","mall","gym","restaurant","waterfront"]){
    const areas=CITY_LOCATIONS.filter(l=>l.parent===id);
    assert.ok(areas.length>=4);
    for(const area of areas){
      assert.equal(validateCityMove(id,area.id)?.id,area.id);
      assert.equal(validateCityMove(area.id,id)?.id,id);
    }
  }
  assert.equal(getCityLocation("homebedroom").private,true);
  assert.equal(getCityLocation("gymshower").private,true);
  assert.equal(getCityLocation("parkfountain").private,false);
  assert.equal(validateCityMove("parkalley","gymshower"),null);
});

test("the separate apartment toilet is private and accessible only from home", async () => {
  const { getCityVisitors } = await import("../src/city-routines.js");
  const { normalizePublicLocation } = await import("../src/city-world-location.js");
  const toilet = getCityLocation("hometoilet");
  assert.equal(toilet.parent, "home");
  assert.equal(toilet.private, true);
  assert.notEqual(toilet.id, getCityLocation("homebathroom").id);
  assert.deepEqual(toilet.links, ["home"]);
  assert.equal(validateCityMove("home", toilet.id), toilet);
  assert.equal(validateCityMove("homebathroom", toilet.id), null);
  assert.equal(normalizePublicLocation(toilet.id), null);
  assert.deepEqual(getCityVisitors([{ id: "roman", name: "Роман", age: 30 }], toilet.id), []);
});


test("the SQL position constraint accepts exactly the current map IDs", async () => {
  const migration = await readFile(new URL("../sql/city-home-toilet.sql", import.meta.url), "utf8");
  const ids = [...migration.matchAll(/'([a-z][a-z0-9]+)'/g)].map(match => match[1]);
  assert.deepEqual(ids.sort(), CITY_LOCATIONS.map(location => location.id).sort());
});
