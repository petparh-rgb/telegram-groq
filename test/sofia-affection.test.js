import test from "node:test";
import assert from "node:assert/strict";
import {citySofiaId} from "../src/city-sofia-wardrobe.js";
import {classifySofiaAffection,pickSofiaAffectionReply,buildSofiaAffectionTurnContext} from "../src/sofia-affection.js";
const sofia={id:citySofiaId};
test("the reported turn after older roleplay immediately gets a direct warm response",()=>{
 for(const cue of ["Люблю тебя","Я тебя очень люблю!","София, люблю тебя…","Я люблю тебя, родная!"]){
  const turn={text:cue,characters:[sofia],turnId:"47"};
  const answer=pickSofiaAffectionReply(turn);
  assert.match(answer,/люблю/iu);
  assert.doesNotMatch(answer,/послуш|приказ|повину|застав|надав/u);
  assert.equal(pickSofiaAffectionReply({...turn,adult_mode:true}),answer);
 }
 assert.equal(classifySofiaAffection("Я так соскучился по тебе!"),"miss");
 assert.equal(classifySofiaAffection("Ты мне очень дорога"),"dear");
 assert.match(pickSofiaAffectionReply({text:"Скучаю по тебе",characters:[sofia],turnId:"99"}),/не хватало|скучала|соскучилась/u);
});
test("do not intercept follow-up questions, negation, quotes or a group conversation",()=>{
 for(const text of ["Я не люблю тебя","Люблю тебя?","Люблю тебя. А где ты была?","Он сказал: «Люблю тебя»","Люблю тебя и жду дома","Алина, люблю тебя","«Люблю тебя»"]){
  assert.equal(pickSofiaAffectionReply({text,characters:[sofia]}),null,text);
 }
 assert.equal(pickSofiaAffectionReply({text:"Люблю тебя",characters:[sofia,{id:"alina"}]}),null);
 assert.equal(pickSofiaAffectionReply({text:"Люблю тебя",characters:[{id:"fake",name:"София"}]}),null);
});
test("longer requests preserve their topic and get a scoped tender-tone prompt",()=>{
 assert.match(buildSofiaAffectionTurnContext(citySofiaId,"Люблю тебя. Как прошёл день?"),/ответь на его чувство прямо, коротко и ласково/u);
 assert.match(buildSofiaAffectionTurnContext(citySofiaId,"Будь со мной нежнее"),/Не оценивай послушание/u);
 assert.equal(buildSofiaAffectionTurnContext("alina","Люблю тебя"),"");
 assert.equal(buildSofiaAffectionTurnContext(citySofiaId,"Который час?"),"");
});

test("the reported mixed confession preserves both love and attraction without crude demands",()=>{
 for(const cue of ["Я тебя очень сильно люблю и дико хочу","Люблю тебя и очень хочу тебя","Я так сильно люблю тебя, и хочу тебя!"]){
  const turn={text:cue,characters:[sofia],turnId:"49"};
  assert.equal(classifySofiaAffection(cue),"love-and-desire");
  const answer=pickSofiaAffectionReply(turn);
  assert.match(answer,/люблю/iu);
  assert.match(answer,/тянет|хочется быть ближе|хочу быть с тобой ближе/iu);
  assert.doesNotMatch(answer,/послуш|приказ|повину|застав|надав/iu);
 }
 const message="Я тебя очень сильно люблю и дико хочу. Как прошёл день?";
 assert.equal(pickSofiaAffectionReply({text:message,characters:[sofia]}),null);
 assert.match(buildSofiaAffectionTurnContext(citySofiaId,message),/ответь на оба/u);
});
