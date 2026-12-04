import test from "node:test";
import assert from "node:assert/strict";
import { createScopedMap } from "../src/scoped-map.js";

test("authorized account keys share one in-memory world cache", () => {
  const store = createScopedMap((chatId) =>
    ["965384840", "8881644748"].includes(String(chatId)) ? "965384840" : String(chatId)
  );
  store.set(965384840, { story: "shared" });
  assert.equal(store.get(8881644748).story, "shared");
  assert.equal(store.has(8881644748), true);
  assert.equal(store.size, 1);
});

test("unrelated chat keys remain isolated", () => {
  const store = createScopedMap((chatId) =>
    ["965384840", "8881644748"].includes(String(chatId)) ? "965384840" : String(chatId)
  );
  store.set(965384840, "owner");
  store.set(8881644748, "secondary");
  store.set(123456789, "outsider");
  assert.equal(store.get(965384840), "secondary");
  assert.equal(store.get(123456789), "outsider");
  assert.equal(store.size, 2);
});

test("deleting through either shared account clears the same cache entry", () => {
  const store = createScopedMap((chatId) =>
    ["965384840", "8881644748"].includes(String(chatId)) ? "965384840" : String(chatId)
  );
  store.set(965384840, "story");
  assert.equal(store.delete(8881644748), true);
  assert.equal(store.has(965384840), false);
});

test("invalid scope results fail closed", () => {
  const store = createScopedMap(() => null);
  assert.throws(() => store.get("chat"), /scoped map key/i);
});
