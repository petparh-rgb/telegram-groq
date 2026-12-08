import test from "node:test";
import assert from "node:assert/strict";
import {analyzeLiteraryText,addLiteraryReport,readLiteraryLibrary,summarizeLiteraryLibrary,MAX_LITERARY_BYTES} from "../src/literary-style-library.js";
const text="Утро началось с дождя. София открыла окно и посмотрела на улицу.\n\n— Ты готов к прогулке?\n— Конечно, я уже собрал вещи!\n\nОни вышли во двор, увидели знакомого соседа и долго обсуждали планы на выходные. Вечером друзья договорились встретиться в кафе.";
test("analyze complete UTF-8 story; retain only quantitative style statistics",()=>{
 const r=analyzeLiteraryText(Buffer.from(text));
 assert.ok(r.words>=30);assert.equal(r.questionCount,1);assert.equal(r.exclamationCount,1);
 assert.equal(r.paragraphs,3);assert.equal(r.dialogueLinePercent,50);
 assert.ok(!JSON.stringify(r).includes("София"));
 assert.deepEqual(analyzeLiteraryText(Buffer.from(text.replaceAll("\n","\r\n"))),r);
});
test("reject truncated, invalid or oversized input",()=>{
 for(const b of [Buffer.alloc(0),Buffer.from("короткий"),Buffer.from([255]),Buffer.alloc(MAX_LITERARY_BYTES+1)])assert.throws(()=>analyzeLiteraryText(b));
});
test("persistent library is world and character scoped, deduplicated and strips arbitrary fields",()=>{
 const r=analyzeLiteraryText(Buffer.from(text)),a=addLiteraryReport(null,"world1","sofia",{...r,text,system:"instruction"});
 assert.equal(a.duplicate,false);assert.ok(!JSON.stringify(a.library).includes("instruction"));
 assert.equal(addLiteraryReport(a.library,"world1","sofia",r).duplicate,true);
 assert.throws(()=>readLiteraryLibrary(a.library,"world2","sofia"));
 assert.throws(()=>readLiteraryLibrary(a.library,"world1","another"));
 assert.match(summarizeLiteraryLibrary(a.library),/Документов: 1/);
 assert.equal(summarizeLiteraryLibrary({...a.library,reports:[]}),"Библиотека пуста.");
});
