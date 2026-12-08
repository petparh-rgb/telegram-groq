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
      if (table==="character_long_term_memories") {
        assert.equal(params.character_id,"eq.ours");
        return [current, foreign, old].map(id=>({character_id:"ours",memory:`[story_id:${id}] Internal summary only`}));
      }
      if (table==="stories") {
        assert.equal(params.world_id,"eq.our-world");
        assert.equal(params.chat_id,"eq.our-chat");
        assert.doesNotMatch(params.id, new RegExp(current));
        return [
          {id:foreign,chat_id:"other-chat",world_id:"other-world",title:"FOREIGN"},
          {id:old,chat_id:"our-chat",world_id:"our-world",title:"Встреча в парке"},
        ];
      }
      assert.equal(table,"messages");
      assert.deepEqual([params.story_id,params.character_id,params.role],["eq."+old,"eq.ours","eq.assistant"]);
      return [
        {story_id:old,character_id:"ours",role:"assistant",content:"Я вернула тебе книгу у фонтана."},
        {story_id:old,character_id:"other",role:"assistant",content:"OTHER_PRIVATE"},
        {story_id:foreign,character_id:"ours",role:"assistant",content:"FOREIGN"},
        {story_id:old,character_id:"ours",role:"user",content:"USER_PRIVATE"},
      ];
    },
  });
  assert.deepEqual(seen,["character_long_term_memories","stories","messages"]);
  assert.match(evidence,/Встреча в парке/);
  assert.match(evidence,/вернула тебе книгу/);
  assert.doesNotMatch(evidence,/OTHER_PRIVATE|FOREIGN|USER_PRIVATE|Internal summary/);
});
