import test from "node:test";
import assert from "node:assert/strict";
import { getSharedWorldChatId, normalizeSharedWorldRequest, distinctChatStorageKeys } from "../src/world-scope.js";
import {readFocusAcrossAccounts} from "../src/city-focus-idle.js";

const allowedUserIds = new Set([965384840, 8881644748]);
const options = { sharedWorldId: 965384840, allowedUserIds };

test("both authorized Telegram accounts resolve to one shared world key", () => {
  assert.equal(getSharedWorldChatId(965384840, options), "965384840");
  assert.equal(getSharedWorldChatId(8881644748, options), "965384840");
});

test("unknown chat identifiers are not merged into the owner's world", () => {
  assert.equal(getSharedWorldChatId(123456789, options), "123456789");
  assert.equal(getSharedWorldChatId(null, options), null);
});

test("chat-scoped Supabase filters and payloads are normalized consistently", () => {
  const result = normalizeSharedWorldRequest(
    "stories",
    { chat_id: "eq.8881644748", select: "*" },
    { title: "Shared", chat_id: "8881644748" },
    options
  );
  assert.equal(result.params.chat_id, "eq.965384840");
  assert.equal(result.body.chat_id, "965384840");
});

test("chat_id IN filters normalize every authorized account without merging outsiders", () => {
  const result = normalizeSharedWorldRequest("stories", { chat_id: "in.(965384840,8881644748,123456789)" }, null, options);
  assert.equal(result.params.chat_id, "in.(965384840,965384840,123456789)");
});

test("chat_id NOT IN filters normalize the authorized account", () => {
  const result = normalizeSharedWorldRequest("stories", { chat_id: "not.in.(8881644748,123456789)" }, null, options);
  assert.equal(result.params.chat_id, "not.in.(965384840,123456789)");
});

test("RPC lock and active-story parameters use the same canonical world key", () => {
  const result = normalizeSharedWorldRequest(
    "rpc/set_bot_active_story",
    {},
    { p_chat_id: "8881644748", p_story_id: "story-id" },
    options
  );
  assert.equal(result.body.p_chat_id, "965384840");
});

test("portrait upload wizards remain isolated per Telegram chat", () => {
  const result = normalizeSharedWorldRequest(
    "bot_pending_portrait_uploads",
    { chat_id: "eq.8881644748" },
    { chat_id: "8881644748", character_id: "character-id", mode: "normal" },
    options
  );
  assert.equal(result.params.chat_id, "eq.8881644748");
  assert.equal(result.body.chat_id, "8881644748");
});

test("focus reads shared storage once but leaves independent chats distinct",async()=>{
 const ids=[...allowedUserIds];
 const keys=distinctChatStorageKeys(ids,options);
 assert.deepEqual(keys,[String(options.sharedWorldId)]);
 assert.deepEqual(distinctChatStorageKeys([...ids,123456789],options),[String(options.sharedWorldId),"123456789"]);
 assert.deepEqual(distinctChatStorageKeys(ids,{allowedUserIds:new Set()}),ids.map(String));
 let stories=0,calls=0;
 const read=()=>readFocusAcrossAccounts(keys,{readActiveStory:async()=>{stories++;return null;},readCalls:async()=>{calls++;return [];},isLiveCall:()=>false});
 assert.equal(await read(),false);
 assert.equal(stories,1);assert.equal(calls,1);
 assert.equal(await read(),false);
 assert.equal(stories,2);assert.equal(calls,2);
});
