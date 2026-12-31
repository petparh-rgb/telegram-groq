import test from "node:test";
import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {readCityInventory} from "../src/living-world/city-inventory.js";
import {CITY_CATALOG} from "../src/living-world/city-catalog.js";

test("historical store orders remain valid after catalog expansion",()=>{
 const worldId="catalog-test", receiptId="a".repeat(32), paidAt=Date.parse("2026-12-01T12:00:00Z");
 const id=createHash("sha256").update(JSON.stringify([worldId,receiptId,"order"])).digest("hex").slice(0,32);
 const previous={version:1,worldId,items:[],gifts:[],orders:[{
  id,receiptId,buyerId:"max",payerId:"max",storeId:"online_intimate",lines:[{sku:"condoms",quantity:1}],
  paidAt,readyAt:paidAt+6*3600000,status:"paid",receivedAt:null
 }]};
 assert.deepEqual(readCityInventory(previous,worldId,paidAt,paidAt),previous);
 assert.equal(CITY_CATALOG.condoms.price,350);
 for(const venue of ["online_intimate","mallshops","online_market"]) assert.ok(CITY_CATALOG.condoms.locations.includes(venue));
});
