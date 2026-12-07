import test from "node:test";
import assert from "node:assert/strict";
import {advancePublicInvitations,readPublicInvitationInbox} from "../src/living-world/public-invitations-bridge.js";
const characters=[{id:"a",name:"Тест А",age:30},{id:"b",name:"Тест Б",age:31},{id:"c",name:"Тест В",age:35}];
const now=new Date("2026-12-07T12:00:00Z"),later=new Date("2026-12-07T14:00:00Z");
const proposal={host_id:"a",guest_id:"b",location_id:"cafe",activity:"coffee",starts_at:"2026-12-07T16:00:00.000Z",ends_at:"2026-12-07T17:00:00.000Z"};
const run=extra=>advancePublicInvitations({characters,now,plans:[],...extra});
test("a proposal is not an agreement; only a later guest response promotes the same plan",()=>{
 const first=run({proposals:[proposal]});
 assert.equal(first.plans.length,0);assert.equal(first.ledger.items[0].status,"pending");
 const id=first.ledger.items[0].id,response={invitation_id:id,actor_id:"b",decision:"accept"};
 assert.equal(run({proposals:[proposal],responses:[response]}).plans.length,0);
 assert.equal(readPublicInvitationInbox(first.ledger,characters,later).length,1);
 const second=run({now:later,ledger:first.ledger,responses:[response],proposals:[proposal]});
 assert.equal(second.plans.length,1);assert.equal(second.ledger.items[0].status,"accepted");
 assert.deepEqual(run({now:later,ledger:second.ledger,plans:second.plans,responses:[response]}).plans,second.plans);
 assert.equal(first.ledger.items[0].status,"pending");
});
test("wrong actor, occupied guest, ambiguous response and expired invitations cannot promote",()=>{
 const first=run({proposals:[proposal]}),id=first.ledger.items[0].id,r={invitation_id:id,actor_id:"b",decision:"accept"};
 for(const extra of [{responses:[{...r,actor_id:"a"}]},{responses:[r,r]},{responses:[r],occupiedIds:["b"]}]){
  const next=run({now:later,ledger:first.ledger,...extra});assert.equal(next.plans.length,0);assert.equal(next.ledger.items[0].status,"pending");
 }
 const declined=run({now:later,ledger:first.ledger,responses:[{...r,decision:"decline"}]});
 assert.equal(declined.plans.length,0);assert.equal(declined.ledger.items[0].status,"declined");
 const expired=run({now:new Date(proposal.starts_at),ledger:first.ledger,responses:[r]});
 assert.equal(expired.plans.length,0);assert.equal(expired.ledger.items[0].status,"expired");
});
test("existing agreements and schedule conflicts block proposals without rewriting history",()=>{
 const existing={participant_ids:["a","c"],location_id:"park",activity:"walk",starts_at:proposal.starts_at,ends_at:proposal.ends_at};
 const first=run({plans:[existing],proposals:[proposal]});
 assert.equal(first.plans.length,1);assert.equal(first.ledger.items.length,0);
 assert.equal(run({proposals:[proposal],occupiedIds:["a"]}).ledger.items.length,0);
 assert.equal(run({proposals:[{...proposal,starts_at:"2026-12-07T13:00:00.000Z",ends_at:"2026-12-07T14:00:00.000Z"}]}).ledger.items.length,0);
 const invalid={version:2,items:[]};const hold=run({ledger:invalid,plans:[existing],proposals:[proposal]});
 assert.equal(hold.valid,false);assert.equal(hold.ledger,invalid);assert.equal(hold.plans.length,1);
});
