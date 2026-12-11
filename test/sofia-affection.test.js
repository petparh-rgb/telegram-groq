import test from "node:test";
import assert from "node:assert/strict";
import {citySofiaId} from "../src/city-sofia-wardrobe.js";
import {classifySofiaAffection,pickSofiaAffectionReply,buildSofiaAffectionTurnContext,keepSofiaReplyTender,getSofiaRelationalPressure} from "../src/sofia-affection.js";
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

test("the reported compliment gets tenderness and a proof-of-love demand is not delivered",()=>{
 const userText="Ты у меня заслуживаешь самого лучшего";
 const characters=[sofia];
 const turn={characterId:citySofiaId,characters,userText,turnId:3};
 assert.equal(classifySofiaAffection(userText),"compliment");
 const draft="София улыбнулась. — Но я хочу, чтобы ты не просто говорил, а показал мне, что я для тебя самое лучшее.";
 assert.equal(getSofiaRelationalPressure({...turn,text:draft}),true);
 const result=keepSofiaReplyTender({...turn,text:draft});
 assert.equal(result,"София улыбнулась. "+pickSofiaAffectionReply({characters,text:userText,turnId:3}));
 assert.match(result,/спасибо|нежно/iu);
 assert.doesNotMatch(result,/докажи|показал|послуш/iu);
});
test("different demands toward Max are caught, but warmth and boundaries are not commands",()=>{
 const solo={characterId:citySofiaId,characters:[sofia]};
 for(const text of ["Докажи, что любишь меня.","Макс, ты должен показать, что дорожишь мной.","— Слушайся меня!","Ты меня любишь? Тогда докажи.","Я приказываю тебе встать."]){
  assert.equal(getSofiaRelationalPressure({...solo,text}),true,text);
  assert.notEqual(keepSofiaReplyTender({...solo,text}),text);
 }
 for(const text of ["Ты не должен ничего доказывать.","Побудешь со мной?","Мне важно сказать нет.","Давай поговорим об этом.","Макс, я тебя очень люблю."]){
  assert.equal(keepSofiaReplyTender({...solo,text}),text);
 }
 const draft="— Докажи, что любишь меня.";
 assert.equal(keepSofiaReplyTender({characterId:"alina",characters:[sofia],text:draft}),draft);
 assert.equal(keepSofiaReplyTender({characterId:citySofiaId,characters:[sofia,{id:"alina"}],text:draft}),draft);
 assert.notEqual(keepSofiaReplyTender({characterId:citySofiaId,characters:[sofia,{id:"alina"}],text:"Макс, докажи, что любишь меня."}),"Макс, докажи, что любишь меня.");
 assert.notEqual(keepSofiaReplyTender({characterId:citySofiaId,phone:true,text:draft}),draft);
});

test("the scene keeps the specific reaction before and after the unwanted demand",()=>{
 const userText="*обнимаю тебя, оставаясь рядом*";
 const text="Мне хорошо в твоих объятиях.\n— Докажи, что любишь меня! Мне хочется ещё немного побыть рядом.";
 const repaired=keepSofiaReplyTender({characterId:citySofiaId,characters:[sofia],userText,text});
 assert.equal(repaired,"Мне хорошо в твоих объятиях.\nМне хочется ещё немного побыть рядом.");
 assert.equal(keepSofiaReplyTender({characterId:citySofiaId,characters:[sofia],userText,text:repaired}),repaired);
});

test("pressure-only answer after a hug acknowledges the hug rather than asking a stock question",()=>{
 const turn={characterId:citySofiaId,characters:[sofia],text:"Ты меня любишь? Тогда докажи.",userText:"*обнимаю, улыбаясь*"};
 assert.match(buildSofiaAffectionTurnContext(citySofiaId,turn.userText),/реагируй на объятие/iu);
 assert.match(keepSofiaReplyTender(turn),/в твоих объятиях/u);
 for(const userText of ["«обнимаю тебя»","Обнимаю Алину.","Обнимаю тебя?"]){
  assert.equal(buildSofiaAffectionTurnContext(citySofiaId,userText),"");
  assert.doesNotMatch(keepSofiaReplyTender({...turn,userText}),/в твоих объятиях/u);
 }
 assert.doesNotMatch(keepSofiaReplyTender({...turn,characters:[sofia,{id:"alina"}],text:"Макс, докажи, что любишь меня."}),/в твоих объятиях/u);
 assert.doesNotMatch(keepSofiaReplyTender({...turn,phone:true}),/в твоих объятиях/u);
});

test("preserves safe boundaries and topic-specific information in the phone pipeline",()=>{
 const text="Нет, сегодня я не готова. Я добралась в клуб в десять. **Макс, замолчи!** Дома расскажу, что помню.";
 const turn={characterId:citySofiaId,phone:true,userText:"Как прошёл вечер?",text};
 const result=keepSofiaReplyTender(turn);
 assert.equal(result,"Нет, сегодня я не готова. Я добралась в клуб в десять. Дома расскажу, что помню.");
 assert.equal(getSofiaRelationalPressure({...turn,text:result}),false);
});
