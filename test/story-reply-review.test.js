import test from "node:test";
import assert from "node:assert/strict";
import {getStoryOutputViolation} from "../src/story-output-guard.js";
import {readStoryReplyReview} from "../src/story-reply-review.js";

const draft="Макс, я помню тот разговор. Мне было волнительно.";
const leaked="Черновик реплики Софии полностью соответствует правилам: он отвечает на прямой вопрос пользователя. Возвращаю текст без изменений.";

test("scene reviewer commentary from the City screenshot cannot become a reply",()=>{
 assert.equal(readStoryReplyReview(leaked,draft),"");
 assert.equal(readStoryReplyReview(JSON.stringify({status:"edited",text:leaked}),draft),"");
 assert.equal(readStoryReplyReview('{"status":"unchanged"}',leaked),"");
 assert.equal(getStoryOutputViolation(leaked)?.type,"review_commentary");
});

test("only explicit verdicts preserve a draft or provide a clean edit",()=>{
 assert.equal(readStoryReplyReview('{"status":"unchanged"}',draft),draft);
 const edit="Макс, мне было неловко об этом говорить.";
 assert.equal(readStoryReplyReview(JSON.stringify({status:"edited",text:edit}),draft),edit);
 const fence=String.fromCharCode(96).repeat(3);
 assert.equal(readStoryReplyReview(fence+"json\n"+JSON.stringify({status:"edited",text:edit})+"\n"+fence,draft),edit);
 assert.equal(getStoryOutputViolation(edit),null);
 assert.equal(getStoryOutputViolation("Макс, мне нравится, что мы можем об этом говорить."),null);
});

test("a rejected, malformed or ambiguous review never bypasses verification",()=>{
 for(const bad of [draft,"НЕ УВЕРЕНА",'{"status":"reject"}','{"status":"edited"}',
  '{"status":"unchanged","reason":"looks good"}','["unchanged"]','{"status":"approved"}',
  '{"status":"unchanged"}\nКомментарий','вердикт: {"status":"unchanged"}']){
  assert.equal(readStoryReplyReview(bad,draft),"");
 }
});
