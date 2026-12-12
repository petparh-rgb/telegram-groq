import test from "node:test";
import assert from "node:assert/strict";
import {advancePublicInvitations,readPublicInvitationInbox,readRecentlyAcceptedPublicPlans} from "../src/living-world/public-invitations-bridge.js";
const characters=[{id:"s",name:"Тест София",age:30},{id:"b",name:"Тест Б",age:31},{id:"c",name:"Тест В",age:35}];
const proposal={host_id:"s",guest_id:"b",location_id:"cafe",activity:"coffee",starts_at:"2026-12-07T16:00:00.000Z",ends_at:"2026-12-07T17:00:00.000Z"};
const run=(now,extra)=>advancePublicInvitations({characters,now:new Date(now),plans:[],...extra});
test("independent residents retain accepted meeting evidence across checkpoints without player participation",()=>{
 const first=run("2026-12-07T12:00:00Z",{proposals:[proposal]});
 assert.equal(first.plans.length,0);
 const id=first.ledger.items[0].id;
 const second=run("2026-12-07T14:00:00Z",{ledger:JSON.parse(JSON.stringify(first.ledger)),responses:[{invitation_id:id,actor_id:"b",decision:"accept"}]});
 assert.equal(second.plans.length,1);
 assert.equal(readPublicInvitationInbox(second.ledger,characters,new Date("2026-12-07T15:00:00Z")).length,0);
 const third=run("2026-12-07T18:00:00Z",{ledger:second.ledger,plans:second.plans});
 assert.equal(third.plans.length,0);
 const evidence=readRecentlyAcceptedPublicPlans(third.ledger,characters,new Date("2026-12-07T18:00:00Z"),Date.parse("2026-12-07T15:00:00Z"));
 assert.equal(evidence.length,1);
 assert.deepEqual([...evidence[0].participant_ids].sort(),["b","s"]);
});
