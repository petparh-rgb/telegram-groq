import test from "node:test";
import assert from "node:assert/strict";
import {currentSceneSnapshot,buildSceneCastGuard,sceneCastInstruction} from "../src/story-scene-continuity.js";

const sofia={name:"София"}, dmitry={name:"Дмитрий"}, artem={name:"Артём"}, alina={name:"Алина Соколова"};
const known=[sofia,dmitry,artem,alina];
test("a stale scene snapshot is not trusted after a newer saved response",()=>{
 const snapshot={state:"Книга на столе",updated_at:"2026-01-01T10:00:00Z"};
 assert.equal(currentSceneSnapshot(snapshot,{created_at:"2026-01-01T10:00:01Z"}),"");
 assert.equal(currentSceneSnapshot(snapshot,{created_at:"2026-01-01T09:59:59Z"}),snapshot.state);
 assert.equal(currentSceneSnapshot(snapshot,{created_at:"bogus"}),"");
});
test("rejects off-roster live action and speaker tags",()=>{
 const check=buildSceneCastGuard([sofia,dmitry],known);
 for(const line of ["Артем вошёл в комнату.", "В комнату вошла Алина Соколова.", "**Артём:** Я тут.", "Пока они читали, Артём вдруг появился у двери."]){
   assert.equal(check(line,"fallback"),"fallback",line);
 }
});
test("allows the current cast, reported events and mentions in quotes",()=>{
 const check=buildSceneCastGuard([sofia,dmitry],known);
 for(const line of ["Дмитрий подошёл к окну.", "София сказала: «Артём ответил мне вчера».", "Вчера Артём зашёл за книгой.", "Артёма здесь нет."]){
   assert.equal(check(line,"fallback"),line);
 }
 assert.equal(buildSceneCastGuard([sofia,dmitry,artem],known)("Артём подошёл к окну.","fallback"),"Артём подошёл к окну.");
 assert.match(sceneCastInstruction([sofia,dmitry]),/Макс, София, Дмитрий/);
});

test("detects an indirect current arrival without suppressing a recollection",()=>{
 const check=buildSceneCastGuard([sofia,dmitry],known);
 for(const line of ["В дверях показался Артём.","София заметила Артёма у двери."]) assert.equal(check(line,"fallback"),"fallback");
 const recall="Вчера София заметила Артёма у двери.";
 assert.equal(check(recall,"fallback"),recall);
});
test("detects another participant speaking inside a contribution",async()=>{
 const {hasOtherSceneVoice}=await import("../src/story-scene-continuity.js");
 assert.equal(hasOtherSceneVoice("Дмитрий ответил: «Оставь книгу»",["Дмитрий","Макс"]),true);
 assert.equal(hasOtherSceneVoice("Дмитрий ответил вчера, что вернётся.",["Дмитрий"]),false);
 assert.equal(hasOtherSceneVoice("София сказала: «Пойдём».",["Дмитрий"]),false);
});

test("multi-character replies keep speech and named actions anchored to one actor",async()=>{
 const {hasUnownedSceneParagraph,sceneVoiceFormat}=await import("../src/story-scene-continuity.js");
 const check=text=>hasUnownedSceneParagraph(text,"София",["Дмитрий","Макс"]);
 assert.equal(check("Я закрываю книгу.\n\n— Макс, я слушаю."),true);
 assert.equal(check("София отложила книгу.\n\n— Пойдём, — ответил Дмитрий."),true);
 assert.equal(check("София отложила книгу.\n\nДмитрий подошёл к окну."),true);
 assert.equal(check("София отложила книгу.\n\n— Дмитрий, я слушаю."),false);
 assert.equal(check("«Я слушаю, Дмитрий»."),false);
 assert.match(sceneVoiceFormat("София",true),/начиная его с имени София/);
 assert.equal(sceneVoiceFormat("София",false),"");
});
