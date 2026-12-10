import test from "node:test";
import assert from "node:assert/strict";
import {formatVerifiedCityDialoguePlace,replyToConfirmedHomeCorrection,verifiedCityDialoguePlace} from "../src/city-verified-dialogue.js";
import {stripInternalPlannerText} from "../src/output-sanitizer.js";
import {limitProviderMessages} from "../src/story-context.js";
import {buildCityMeeting} from "../src/city-meetings.js";

const sofiaId="a68131a1-65b5-4fcc-a948-6ac7bc136c70";
const character={id:sofiaId,name:"София",age:27};
const base={worldId:"w",chatId:"22",activeId:"s",locationId:"homehall"};
const story=(meeting)=>({...meeting,id:"s",world_id:"w",chat_id:"22"});
const home=story(buildCityMeeting({character,locationId:"home",expectedLocationId:"home",confirmedSharedHome:true}));
test("car gift scene: the home correction uses verified place, not earlier car narration",()=>{
 const p=verifiedCityDialoguePlace({...base,story:home});
 assert.ok(p.sharedHomeConfirmed);
 assert.match(formatVerifiedCityDialoguePlace(p),/Прихожая/u);
 assert.match(formatVerifiedCityDialoguePlace(p),/уже дома.*не разыгрывай повторный приезд/su);
 const answer=replyToConfirmedHomeCorrection(p,{name:"Премиальный автомобиль"},"Так мы уже дома");
 assert.match(answer,/мы же дома/);
 assert.match(answer,/Спасибо тебе за машину, Макс/);
 assert.doesNotMatch(answer,/вышла из машины|подъехали к дому|ты рад такому подарку/u);
 assert.equal(replyToConfirmedHomeCorrection(null,{},"Так мы уже дома"),null);
 assert.equal(replyToConfirmedHomeCorrection(p,{},"Мы уже дома?"),null);
 assert.equal(replyToConfirmedHomeCorrection(p,{},"Так мы уже дома. Расскажи, как прошёл твой день"),null);
 assert.doesNotMatch(replyToConfirmedHomeCorrection(p,null,"Так мы уже дома"),/машин/u);
});
test("no guessed companion position, external or stale scene location",()=>{
 const scheduled=story(buildCityMeeting({character,locationId:"home",expectedLocationId:"home",scheduledSharedHome:true}));
 const p=verifiedCityDialoguePlace({...base,locationId:"home",story:scheduled});
 assert.equal(p.sharedHomeConfirmed,false);
 assert.match(formatVerifiedCityDialoguePlace(p),/Конкретная комната не подтверждена/);
 assert.doesNotMatch(formatVerifiedCityDialoguePlace(p),/София и Макс уже дома/);
 assert.equal(replyToConfirmedHomeCorrection(p,{},"Мы уже дома"),null);
 for(const wrong of [{worldId:"other"},{chatId:"123"},{activeId:"past"},{locationId:"restaurant"}])
   assert.equal(verifiedCityDialoguePlace({...base,story:home,...wrong}),null);
 assert.equal(verifiedCityDialoguePlace({...base,story:{...home,title:"Авторская фантазия"}}),null);
});
test("public City conversation requires the same confirmed table area",()=>{
 const meeting=story(buildCityMeeting({character,locationId:"cafe",expectedLocationId:"cafe",
   presence:{locationId:"cafe",characterId:sofiaId,presenceSource:"observed"}}));
 const p=verifiedCityDialoguePlace({...base,story:meeting,locationId:"cafe"});
 assert.equal(p?.id,"cafe");
 assert.match(formatVerifiedCityDialoguePlace(p),/Текущее место Макса: «Кафе»/);
 assert.equal(verifiedCityDialoguePlace({...base,story:meeting,locationId:"park"}),null);
});
test("internal identity markers never appear in written character dialogue",()=>{
 assert.equal(stripInternalPlannerText("София [ID: "+sofiaId+"]: — Точно, мы дома."),"София: — Точно, мы дома.");
 assert.equal(stripInternalPlannerText("Заказ № 581 остаётся."),"Заказ № 581 остаётся.");
});

test("verified City facts survive compact provider prompt limits",()=>{
 const place=verifiedCityDialoguePlace({...base,story:home});
 const system="Вступление. "+"[[KEEP:VERIFIED_CITY_PLACE]]"+formatVerifiedCityDialoguePlace(place)+"[[/KEEP]]"+
  "[[KEEP:VERIFIED_CITY_GIFT]]Макс подарил машину Софии.[[/KEEP]]"+
  "[[KEEP:RECALL_EVIDENCE]]"+"Старый звонок. ".repeat(1200)+"[[/KEEP]]";
 const messages=limitProviderMessages([{role:"system",content:system},{role:"user",content:"Так мы уже дома"}],5000,{systemBudgetChars:2400});
 assert.match(messages[0].content,/Макс подарил машину Софии/u);
 assert.match(messages[0].content,/София и Макс уже дома/u);
 assert.doesNotMatch(messages[0].content,/\[\[KEEP/u);
});
