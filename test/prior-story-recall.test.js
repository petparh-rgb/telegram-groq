import test from "node:test";
import assert from "node:assert/strict";
import { asksAboutPreviousStory, readPreviousStoryEvidence } from "../src/prior-story-recall.js";

const current = "00000000-0000-0000-0000-000000000001";
const old = "00000000-0000-0000-0000-000000000002";
const foreign = "00000000-0000-0000-0000-000000000003";
const story = { id:current, chat_id:"our-chat", world_id:"our-world" };
const character = { id:"ours", name:"Инга" };

test("ordinary turns and questions about this scene do not fetch old transcripts", async () => {
  for (const query of ["Продолжай", "Что было в этой сцене?", "Что было в последней сцене?"]) {
    assert.equal(asksAboutPreviousStory(query), false);
    assert.equal(await readPreviousStoryEvidence({story,character,query,db:()=>assert.fail("no query needed")}), "");
  }
});

test("explicit prior-story recall can use own original replies even without a fact in the archive", async () => {
  const seen = [];
  const evidence = await readPreviousStoryEvidence({
    story, character, query:"Что было в прошлой нашей истории?",
    formatTranscript: msgs => msgs.map(m=>m.content).join("\n"),
    db: async (table, params) => {
      seen.push(table);
      assert.equal(table,"messages");
      assert.deepEqual([params.story_id,params.character_id,params.role],["neq."+current,"eq.ours","eq.assistant"]);
      assert.equal(params["stories.world_id"],"eq.our-world");
      assert.equal(params["stories.chat_id"],"eq.our-chat");
      assert.equal(params.delivered_at,"not.is.null");
      const source={id:old,chat_id:"our-chat",world_id:"our-world",title:"Встреча в парке",story_characters:[{story_id:old,character_id:"ours"}]};
      const row={id:1,story_id:old,character_id:"ours",role:"assistant",stories:source,delivered_at:"2026-01-01T10:00:00Z"};
      return [
        {...row,id:4,character_id:"other",content:"OTHER_PRIVATE"},
        {...row,id:3,story_id:foreign,stories:{...source,id:foreign,chat_id:"other-chat",world_id:"other-world"},content:"FOREIGN"},
        {...row,id:2,role:"user",content:"USER_PRIVATE"},
        {...row,content:"Я вернула тебе книгу у фонтана."},
      ];
    },
  });
  assert.deepEqual(seen,["messages"]);
  assert.match(evidence,/Встреча в парке/);
  assert.match(evidence,/вернула тебе книгу/);
  assert.doesNotMatch(evidence,/OTHER_PRIVATE|FOREIGN|USER_PRIVATE|Internal summary/);
});
