import test from "node:test";
import assert from "node:assert/strict";
import { createCityJournal } from "../src/city-journal.js";

test("journal reads only the registered world and valid recent moves", async () => {
  const read = createCityJournal({
    resolveWorldId: async () => "world-a",
    db: async (table, params) => {
      assert.equal(table, "bot_city_movements");
      assert.equal(params.world_id, "eq.world-a");
      assert.equal(params.limit, "15");
      assert.equal(params.order, "occurred_at.desc,id.desc");
      return [
        {world_id:"world-a",from_location_id:"home",to_location_id:"residential",occurred_at:"2026-12-05T13:00:00Z"},
        {world_id:"world-b",from_location_id:"gym",to_location_id:"mall",occurred_at:"2026-12-05T12:00:00Z"},
        {world_id:"world-a",from_location_id:"invalid",to_location_id:"mall",occurred_at:"2026-12-05T12:00:00Z"},
        {world_id:"world-a",from_location_id:"home",to_location_id:"residential",occurred_at:"invalid"},
      ];
    },
  });
  const result = await read(1);
  assert.equal(result.length, 1);
  assert.match(result[0], /Дом → Жилой район/);
});
test("journal rejects unregistered worlds and failed reads", async () => {
  const read = createCityJournal({
    resolveWorldId: async () => null,
    db: async () => { throw new Error("must not query"); },
  });
  await assert.rejects(() => read(1), /not registered/);
  const invalid = createCityJournal({resolveWorldId:async () => "a",db:async () => null});
  await assert.rejects(() => invalid(1), /Invalid movement journal/);
});

test("web journal accepts a larger bounded recent window but normal callers keep fifteen",async()=>{
  const counts=[];
  const read=createCityJournal({resolveWorldId:async()=>"world-a",db:async(_table,params)=>{
    counts.push(params.limit);
    return Array.from({length:60},(_,i)=>({world_id:"world-a",from_location_id:"home",to_location_id:"cafe",occurred_at:new Date(1760000000000-i*60000).toISOString()}));
  }});
  assert.equal((await read(1)).length,15);
  assert.equal((await read(1,{limit:80})).length,50);
  assert.deepEqual(counts,["15","50"]);
});
