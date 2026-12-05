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
