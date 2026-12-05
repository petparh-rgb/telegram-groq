import test from "node:test";
import assert from "node:assert/strict";
import { deliverGroupSceneItems } from "../src/group-scene-delivery.js";

test("delivers and marks each group contribution before moving to the next", async () => {
  const events = [];
  const result = await deliverGroupSceneItems([
    { row: { id: "m1" }, character: { name: "София" }, answer: "A" },
    { row: { id: "m2" }, character: { name: "Анна" }, answer: "B" },
  ], {
    deliverCharacterReply: async (item) => {
      events.push("send:" + item.row.id);
      return "telegram:" + item.row.id;
    },
    markDelivered: async (id) => events.push("mark:" + id),
  });

  assert.deepEqual(events, ["send:m1", "mark:m1", "send:m2", "mark:m2"]);
  assert.equal(result, "telegram:m2");
});

test("stops at a failed contribution and leaves later replies pending", async () => {
  const events = [];
  await assert.rejects(() => deliverGroupSceneItems([
    { row: { id: "m1" } },
    { row: { id: "m2" } },
    { row: { id: "m3" } },
  ], {
    deliverCharacterReply: async (item) => {
      events.push("send:" + item.row.id);
      if (item.row.id === "m2") throw new Error("Telegram timeout");
      return item.row.id;
    },
    markDelivered: async (id) => events.push("mark:" + id),
  }), /Telegram timeout/u);

  assert.deepEqual(events, ["send:m1", "mark:m1", "send:m2"]);
});
