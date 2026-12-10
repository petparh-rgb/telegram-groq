import test from "node:test";
import assert from "node:assert/strict";
import {localPrivateMeetingPresence} from "../src/city-meetings.js";
import {projectQuietPresenceActivity,readQuietPresenceActivity} from "../src/city-quiet-presence.js";

const character={id:"00000000-0000-4000-8000-000000000001",name:"София",age:30};
const now=new Date("2026-12-10T18:00:00Z");
const at=now.toISOString();

test("Sofia's kitchen activity is attached only to a currently confirmed private visitor",()=>{
 const kitchen={private_zone_id:"homekitchen",private_zone_at:at,current_activity:"Заваривает чай"};
 const args={character,person:kitchen,locationId:"homekitchen",now};
 assert.equal(localPrivateMeetingPresence(args)?.quietActivity,"заваривает чай");
 assert.equal(localPrivateMeetingPresence({...args,locationId:"homeliving"}),null);
 assert.equal(localPrivateMeetingPresence({...args,blocked:true}),null);
 assert.equal(localPrivateMeetingPresence({...args,now:new Date(+now+2*3600000+1)}),null);
 const bathroom={...kitchen,private_zone_id:"homebathroom",current_activity:"Принимает душ"};
 assert.equal(localPrivateMeetingPresence({...args,locationId:"homebathroom",person:bathroom})?.quietActivity,undefined);
 assert.equal(localPrivateMeetingPresence({...args,person:{...kitchen,current_activity:"Секретные дела"}})?.quietActivity,undefined);
});

test("public activities use an exact observed room and observation timestamp, not routines",()=>{
 const person={public_location_id:"cafewindow",public_location_at:at,current_activity:"Пьёт кофе"};
 const visit={presenceSource:"observed",locationId:"cafewindow",observedAt:at};
 assert.equal(projectQuietPresenceActivity(visit,person),"пьёт кофе");
 assert.equal(projectQuietPresenceActivity({...visit,presenceSource:"schedule"},person),null);
 assert.equal(projectQuietPresenceActivity({...visit,observedAt:undefined},person),null);
 assert.equal(projectQuietPresenceActivity({...visit,locationId:"cafehall"},person),null);
 assert.equal(projectQuietPresenceActivity({...visit,observedAt:new Date(+now-1000).toISOString()},person),null);
 assert.equal(readQuietPresenceActivity("homeliving",readQuietPresenceActivity("homeliving","Отдыхает в гостиной")),"отдыхает");
});
