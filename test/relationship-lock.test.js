import test from "node:test";
import assert from "node:assert/strict";
import { buildRelationshipLockKey, withRelationshipLock } from "../src/relationship-lock.js";

test("relationship pair locks are independent of character ordering", () => {
  assert.equal(
    buildRelationshipLockKey("pair", ["char-b", "char-a"]),
    buildRelationshipLockKey("pair", ["char-a", "char-b"])
  );
});

test("player relationship locks use a separate namespace", () => {
  assert.notEqual(
    buildRelationshipLockKey("player", ["owner", "char-a"]),
    buildRelationshipLockKey("pair", ["owner", "char-a"])
  );
});

test("relationship lock delegates the task through the distributed lock", async () => {
  let receivedKey = null;
  let ran = false;
  const withChatLock = async (key, task) => {
    receivedKey = key;
    return task();
  };

  const result = await withRelationshipLock(
    withChatLock,
    "player",
    ["owner", "char-a"],
    async () => {
      ran = true;
      return "updated";
    }
  );

  assert.equal(receivedKey, "relationship:player:char-a:owner");
  assert.equal(ran, true);
  assert.equal(result, "updated");
});

test("invalid lock inputs fail before touching the database lock", async () => {
  let called = false;
  const withChatLock = async () => { called = true; };
  assert.throws(() => buildRelationshipLockKey("pair", []), /identifier/i);
  assert.throws(() => withRelationshipLock(null, "pair", ["a", "b"], async () => {}), /distributed lock/i);
  assert.equal(called, false);
});
