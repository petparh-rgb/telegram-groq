import test from "node:test";
import assert from "node:assert/strict";
import {cityStoryCamera,storyCameraTransform,storyFrameSource} from "../src/city-story-camera.js";
import {citySofiaId} from "../src/city-sofia-wardrobe.js";

const anna="11111111-2222-4333-8444-555555555555";
const other="22222222-2222-4333-8444-555555555555";
const cast=[{characterId:anna,name:"Анна"}];
const first={role:"assistant",name:"Анна",speakerId:anna,frameKey:"31",text:"Привет!"};
const user={role:"user",text:"Говорит Анна. Сменить кадр",name:"Макс"};
const story={active:true,participants:cast,messages:[user,first]};
test("the camera source requires a delivered character reply",()=>{
 const row={id:31,character_id:anna,role:"assistant",created_at:"2026-12-10T08:59:58Z",delivered_at:"2026-12-10T09:00:00Z"};
 const now=Date.parse(row.delivered_at);
 assert.deepEqual(storyFrameSource(row,now),{speakerId:anna,frameKey:"31"});
 for(const patch of [{id:undefined},{role:"user"},{character_id:null},{delivered_at:null},{created_at:"bad"},
   {delivered_at:"2026-12-10T08:00:00Z"},{delivered_at:"2026-12-10T10:00:00Z"},
   {delivered_at:"bad"},{delivered_at:1},{delivered_at:undefined}]){
  assert.deepEqual(storyFrameSource({...row,...patch},now),{});
 }
});
test("the living-room pose follows only Sofia's direct actions after entering this room",()=>{
 const room={active:true,stageLocationId:"homeliving",stageSince:"2026-12-10T08:45:00Z",
   participants:[{characterId:citySofiaId,name:"София"}]};
 const camera=(messages,patch={})=>cityStoryCamera({...room,messages,...patch},Date.parse("2026-12-10T09:00:00Z"));
 const sit={...first,speakerId:citySofiaId,createdAt:"2026-12-10T08:47:01Z",text:"*Сажусь на диван* Привет!"};
 const stand={...sit,frameKey:"33",text:"София встаёт с дивана. «Пойдём?»"};
 assert.deepEqual(camera([sit]),{speakerId:citySofiaId,shot:"wide",pose:"sit"});
 assert.equal(camera([sit,{...sit,frameKey:"32",text:"Я тебя слушаю."}]).pose,"sit");
 assert.equal(camera([sit,stand]).pose,"stand");
 assert.equal(camera([{...sit,createdAt:"2026-12-10T08:44:59Z"}]),null);
 assert.equal(camera([{...stand,createdAt:"2026-12-10T09:15:00Z"}]),null);
 assert.equal(camera([{...sit,role:"user"}]),null);
 assert.equal(camera([{...sit,speakerId:anna}]),null);
 for(const patch of [{stageLocationId:"restaurant"},{stageSince:null},{participants:[...cast,...room.participants]}]){
   assert.equal(camera([sit],patch).pose,undefined);
 }
 for(const text of ["Я не сажусь на диван.","Встаю с дивана?","*Встаю с дивана*?",
   "«Я сажусь на диван».","Вчера я села на диван.","София хочет встать с дивана.","Если я сажусь на диван, то отдыхаю."]){
   assert.equal(camera([{...sit,text}]).pose,undefined,text);
 }
});
test("a delivered line changes the shot once and a repeated transcript keeps it",()=>{
 const view=cityStoryCamera(story);
 assert.deepEqual(view,{speakerId:anna,shot:"medium"});
 assert.deepEqual(cityStoryCamera(structuredClone(story)),view);
 const messages=[user,first,user,{...first,frameKey:"33"}];
 assert.deepEqual(cityStoryCamera({...story,messages}),{speakerId:anna,shot:"close"});
 assert.deepEqual(cityStoryCamera({...story,messages:[...messages,user,{...first,frameKey:"35"}]}),{speakerId:anna,shot:"wide"});
 assert.deepEqual(cityStoryCamera({...story,processing:true,messages:[user,first,user]}),view);
 assert.deepEqual(cityStoryCamera({...story,processing:true,messages:[user,first,user,{role:"assistant",name:"Анна",text:"Черновик"}]}),view);
 assert.deepEqual(cityStoryCamera({...story,processing:false,pendingTurnId:"33",messages:[user,first,user]}),view);
});
test("the speaker must be a current participant, even with overlapping names",()=>{
 const twins=[...cast,{characterId:other,name:"Анна"}];
 const messages=[first,{...first,speakerId:other,frameKey:"32"}];
 assert.equal(cityStoryCamera({...story,participants:twins,messages}).speakerId,other);
 for(const patch of [{active:false},{messages:[]},{messages},{participants:[]},{messages:[user]},
  {messages:[{...first,speakerId:null}]},{messages:[{...first,frameKey:null}]},
  {messages:[first,{role:"event",name:"Анна",text:"Ушла."}]},
  {messages:[{role:"user",speakerId:anna,frameKey:"34",text:"Говорю за Анну"}]}]){
   assert.equal(cityStoryCamera({...story,...patch}),null);
 }
});
test("shots continue changing past the 60 message window without exposing message IDs",()=>{
 const after=id=>cityStoryCamera({...story,hasOlder:true,messages:[{...first,frameKey:id}]});
 assert.notEqual(after("90071992547409930").shot,after("90071992547409932").shot);
 assert.deepEqual(Object.keys(after("90071992547409930")).sort(),["shot","speakerId"]);
 assert.deepEqual(cityStoryCamera({...story,hasOlder:true,messages:[first,{role:"event"},first]}),
   {speakerId:anna,shot:"medium"});
});
test("camera zoom never exposes an empty strip or pushes the speaker's head above the viewport",()=>{
 for(const shot of ["wide","medium","close","speaker"]){
  for(const x of [0,.15,.5,.75,1])for(const y of [.05,.25,.60,.82]){
   const {zoom,panX,panY}=storyCameraTransform(shot,x,y);
   assert.ok(zoom>=1&&zoom<=2);
   assert.ok(panX<=0&&panY<=0&&panX+zoom>=1-1e-8&&panY+zoom>=1-1e-8);
   assert.ok(y*zoom+panY>=0&&y*zoom+panY<=1);
   if(shot==="wide")assert.deepEqual({zoom,panX,panY},{zoom:1,panX:0,panY:0});
  }
 }
});
test("the top of the figure clears the full screen controls even in landscape",()=>{
 for(const toolbar of [.1,.16,.3]){
  for(const shot of ["wide","medium","speaker","close"]){
   const {zoom,panY}=storyCameraTransform(shot,.6,toolbar+.12,toolbar,toolbar);
   assert.ok(toolbar*zoom+panY>=toolbar-1e-8);
   assert.ok(panY<=0 && panY+zoom>=1-1e-8);
  }
 }
});
