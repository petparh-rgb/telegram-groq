import test from "node:test";
import assert from "node:assert/strict";
import {createCityStoryDrafts,filterCityJournal,cityStoryTemplates} from "../src/city-companion-ux.js";
import {cityMiniHtml,cityMiniWebHtml,cityMiniScript} from "../src/city-mini-page.js";

test("drafts are isolated, bounded, clearable, and never write to persistent storage",()=>{
  const drafts=createCityStoryDrafts(2);
  drafts.save("a","Первый черновик");drafts.save("b","Другой черновик");
  assert.equal(drafts.read("a"),"Первый черновик");
  drafts.save("c","Новый");assert.equal(drafts.read("a"),"");
  drafts.drop("b");assert.equal(drafts.read("b"),"");
  drafts.save("c"," ");assert.equal(drafts.has(),false);
  drafts.save("a","x".repeat(2001));assert.equal(drafts.has(),false);
  drafts.save("a","Новый");drafts.clear();assert.equal(drafts.has(),false);
});
test("journal filtering is bounded, case insensitive and handles Russian ё and multiple terms",()=>{
  const source=["Артём, София — кафе","София — парк","Кафе: Влад",null];
  assert.deepEqual(filterCityJournal(source,"артем КАФЕ"),[source[0]]);
  assert.deepEqual(filterCityJournal(source,"София"),source.slice(0,2));
  assert.equal(filterCityJournal(Array(70).fill("событие"),"").length,50);
});
test("ready templates are editable starts with unique IDs, and both clients expose the tools",()=>{
  assert.equal(new Set(cityStoryTemplates.map(t=>t.id)).size,cityStoryTemplates.length);
  for(const entry of cityStoryTemplates){assert.ok(entry.title&&entry.scene);assert.ok(entry.scene.length<2000);}
  for(const html of [cityMiniHtml,cityMiniWebHtml]){
    assert.match(html,/id="mini-story-template"/);
    assert.match(html,/id="journal-search"/);
  }
  assert.match(cityMiniScript,/storyDrafts\.save\(transcriptId/);
  assert.match(cityMiniScript,/storyDrafts\.drop\(id\)/);
  assert.doesNotMatch(cityMiniScript,/localStorage[^\n]*storyDrafts/);
});
