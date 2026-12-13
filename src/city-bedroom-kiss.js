import {playerSpeechOnly} from "./story-context.js";
import {citySofiaId} from "./city-sofia-wardrobe.js";
import {cityArtemId,sofiaArtemKissBedroom,sofiaArtemLeanBedroom,sofiaArtemKneelBedroom,sofiaArtemBedEdgeBedroom,sofiaArtemWindowKissBedroom,sofiaOnArtemChestBedroom,artemOnSofiaChestBedroom} from "./city-story-compositions.js";

const sofia=/(?:^|[^а-я])софи(?:я|ю|и|ей|е)(?=$|[^а-я])/u;
const artem=/(?:^|[^а-я])артем(?:а|у|ом|е)?(?=$|[^а-я])/u;
const kiss=/(?:^|[^а-я])(?:целую|целуемся|целуется|целуются|целует|поцеловала?|поцеловал(?:ась|ся)|поцеловались|целуясь|целоваться начали|слились в поцелуе)(?=$|[^а-я])/u;
const notEnacted=/(?:^|[^а-я])(?:не|если|хочешь|хочу|может|можно|давай|будет|бы|представь|вспомни|вспомнила|вспомнил|вспоминаю|вчера|тогда|прошл[а-я]*|собира[а-я]*|попрос[а-я]*|предлож[а-я]*|полож(?:у|ит|ишь|ите|ат|им)|прижм[а-я]*|ляж[а-я]*|сяд[а-я]*|представля[а-я]*)(?=$|[^а-я])/u;
export function isBedroomKissCast(ids){
 return Array.isArray(ids)&&ids.length===2&&ids.includes(citySofiaId)&&ids.includes(cityArtemId);
}

const leaning=/(?:наклоня[а-я]*|склони[а-я]*|склоня[а-я]*|навис[а-я]*)/u;
const lying=/(?:леж[аиу][а-я]*|легла|улеглась|откинулась|ложусь|полулеж[а-я]*)/u;
const bed=/(?:постел[а-я]*|кроват[а-я]*|матрас[а-я]*)/u;
const kneeling=/(?:опуска(?:ется|юсь)|опустилась|встала|встаю|стоит|стою)\s+на\s+колен[а-я]*\s+перед/u;
const endMoment=/(?:^|[^а-я])(?:отстраня[а-я]*|отстранил[а-я]*|разомкнул[а-я]* объятия|поцелуй закончился)(?=$|[^а-я])/u;
const windowSide=/(?:^|[^а-я])(?:у|возле|около|рядом с) окн(?:а|ом)(?=$|[^а-я])/u;
const edge=/(?:^|[^а-я])на кра(?:ю|й) кроват[ьи]+(?=$|[^а-я])/u;
const togetherSeated=/(?:^|[^а-я])(?:сидят|сидим|сели|уселись|садятся|садимся|сидит рядом|сел[аи]? рядом|сажусь рядом)(?=$|[^а-я])/u;
const touchingForeheads=/(?:каса[а-я]*|коснул[а-я]*|приж[а-я]*|соприк[а-я]*)\s+лбами/u;
const resting=/(?:^|[^а-я])(?:клад[а-я]*|полож[а-я]*|приж[а-я]*|прильнул[а-я]*|устро[а-я]*|опустил[а-я]*|опуска[а-я]*|леж[аиу][а-я]*|лег[ла]?|улег[ла]?[сь]*)(?=$|[^а-я])/u;
const firstPersonRest=/(?:^|[^а-я])(?:кладу|прижимаюсь|лежу|ложусь|опускаю|устраиваюсь)(?=$|[^а-я])/u;
const artemChest=/(?:на|к)\s+груд[ьи]\s+артема(?=$|[^а-я])/u;
const sofiaChest=/(?:на|к)\s+груд[ьи]\s+софии(?=$|[^а-я])/u;
function chestCue(part,row){
 for(const [chest,actor,subject,cue] of [
  [artemChest,citySofiaId,/(?:^|[^а-я])софия(?=$|[^а-я])/u,sofiaOnArtemChestBedroom],
  [sofiaChest,cityArtemId,/(?:^|[^а-я])артем(?=$|[^а-я])/u,artemOnSofiaChestBedroom],
 ]){
  const at=part.search(chest);
  if(at<0)continue;
  const before=part.slice(0,at);
  if(!resting.test(before)||!/(?:голов[а-я]*|щек[а-я]*|прильнул[а-я]*)/u.test(before))continue;
  if(subject.test(before)||row.role==="assistant"&&row.character_id===actor&&firstPersonRest.test(before))return cue;
 }
 return null;
}
const nonLip=/(?:^|[^а-я])(?:в лоб|в щеку|в макушку|в нос|в висок|в руку|руку|ладонь|кисть|пальцы|запястье|плечо)(?=$|[^а-я])/u;
export function detectBedroomMoment(row){
 const content=row?.role==="user"?playerSpeechOnly(row?.content):row?.content;
 const text=String(content??"").slice(0,2000).normalize("NFKC").toLowerCase().replace(/ё/gu,"е");
 if(/[?？]/u.test(text))return null;
 const actor=row?.character_id;
 if(row?.role==="user"?actor!=null:row?.role!=="assistant"||![citySofiaId,cityArtemId].includes(actor))return null;
 for(const part of text.replace(/«[^»]*»|“[^”]*”|"[^"]*"/gu," ").split(/[.!…\n;]+/u).reverse()){
  if(notEnacted.test(part)||/(?:пиш[а-я]*|опис[а-я]*|говор[а-я]*|сказ[а-я]*|рассказ[а-я]*)[, ]+что(?:$|[^а-я])/u.test(part))continue;
  const hasSofia=sofia.test(part),hasArtem=artem.test(part),both=hasSofia&&hasArtem;
  const own=/(?:^|[^а-я])(?:я|целую|целуемся|ложусь|опускаюсь|встаю|стою|кладу|опускаю|устраиваюсь|прижимаюсь|лежу|сажусь)(?=$|[^а-я])/u.test(part);
  const ownWithPeer=row.role==="assistant"&&own&&(actor===citySofiaId?hasArtem:hasSofia);
  if(!both&&!ownWithPeer)continue;
  if(endMoment.test(part))return "ended";
  if(kiss.test(part)&&!nonLip.test(part))return windowSide.test(part)?sofiaArtemWindowKissBedroom:sofiaArtemKissBedroom;
  const rest=chestCue(part,row);
  if(rest)return rest;
  if(edge.test(part)&&(togetherSeated.test(part)||touchingForeheads.test(part)))return sofiaArtemBedEdgeBedroom;
  if(leaning.test(part)&&lying.test(part)&&bed.test(part))return sofiaArtemLeanBedroom;
  const order=part.search(kneeling);
  if(order>=0&&artem.test(part.slice(order))&&(sofia.test(part.slice(0,order))||actor===citySofiaId&&own))return sofiaArtemKneelBedroom;
 }
 return null;
}

export async function readBedroomMomentCue({db,worldId,storyId,position,participantIds,now=Date.now()}){
 if(position?.location_id!=="homebedroom"||String(position.world_id)!==String(worldId)||!isBedroomKissCast(participantIds))return false;
 const roomAt=Date.parse(position.updated_at||"");
 if(!Number.isFinite(roomAt)||roomAt>now)return false;
 try{
  const rows=await db("messages",{story_id:"eq."+storyId,role:"in.(user,assistant)",created_at:"gte."+new Date(roomAt).toISOString(),
   select:"story_id,role,character_id,content,created_at,delivered_at,mini_story_turn,mini_reply_to_turn_id",
   order:"created_at.desc,id.desc",limit:"12"});
  if(!Array.isArray(rows))return null;
  for(const row of rows){
   if(String(row.story_id)!==storyId)continue;
   const stamp=Date.parse(row.created_at||"");
   if(!Number.isFinite(stamp)||stamp<roomAt||stamp>now)continue;
   if(row.role==="user"&&row.mini_story_turn!==true)continue;
   if(row.role==="assistant"){
    const delivered=Date.parse(row.delivered_at||"");
    if(!/^\d{1,20}$/u.test(String(row.mini_reply_to_turn_id??""))||!Number.isFinite(delivered)||delivered<stamp||delivered>now)continue;
   }
   const cue=detectBedroomMoment(row);
   if(cue)return cue==="ended"?null:cue;
  }
  return null;
 }catch{return false;}
}
