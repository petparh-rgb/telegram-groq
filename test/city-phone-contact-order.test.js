import test from "node:test";
import assert from "node:assert/strict";
import {rankCityPhoneContacts} from "../src/city-phone-contact-order.js";
import {cityCharacterCutout,isCityPortraitLook,kiraProfileLook} from "../src/city-character-cutouts.js";
import {kiraId} from "../src/city-executive-assistant.js";

test("phone contact ranking hides strangers and ranks actual exchanges ahead of ignored incoming messages",()=>{
 const people=[{id:"spouse",name:"София"},{id:"stranger",name:"Тимур"},{id:"a",name:"Алина"},{id:"b",name:"Борис"},{id:"c",name:"Виктория"}];
 const calls=[{id:"dupe",characterId:"b",status:"completed",startedAt:"2026-12-10"},{id:"dupe",characterId:"b",status:"completed",startedAt:"2026-12-10"},{id:"missed",characterId:"c",status:"missed",startedAt:"2026-12-11"}];
 const threads=[{id:"a",messages:[{mine:true,at:1},{mine:true,at:2},{mine:true,at:3}]},{id:"c",messages:Array.from({length:20},(_,i)=>({mine:false,at:i}))}];
 assert.deepEqual(rankCityPhoneContacts(people,threads,calls,["spouse"]).map(r=>r.id),["a","b","c","spouse"]);
 assert.equal(rankCityPhoneContacts(people,threads,calls,["spouse"],"stranger")[0].id,"stranger");
});
test("Kira portrait is a private-route avatar variant, not a room cutout",()=>{
 assert.ok(isCityPortraitLook(kiraId,"avatar-v1"));
 assert.equal(cityCharacterCutout(kiraId,"avatar-v1")?.contentType,"image/webp");
 assert.equal(cityCharacterCutout(kiraId,kiraProfileLook)?.contentType,"image/webp");
 assert.equal(isCityPortraitLook("aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",kiraProfileLook),false);
 assert.equal(cityCharacterCutout(kiraId),null);
 assert.equal(cityCharacterCutout("aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa","avatar-v1"),null);
});
