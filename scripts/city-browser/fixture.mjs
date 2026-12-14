import {citySofiaCanonicalPortraitUrl} from "../../src/city-civic-art.js";
import {enqueueSofiaPhoneUpdate,selectSofiaPhoneUpdates,readSofiaPhoneUpdate} from "../../src/living-world/sofia-phone-updates.js";
import {initializeMunicipalBank} from "../../src/living-world/municipal-bank-sale.js";
import {advanceSofiaCareerMemory,readSofiaCareerReputation,replyFromSofiaCareerMemory} from "../../src/living-world/sofia-career-memory.js";
import {advanceSofiaFoundation,careerPhoneOffer,prepareSofiaCareerDream,purchaseCareerListing,finalizeSofiaCareer,readSofiaCareer} from "../../src/living-world/sofia-career.js";
import {enableMaxImba,advancePlayerBusinessIncome} from "../../src/living-world/city-economy.js";
import {financeRoster} from "../../src/living-world/finance-player.js";
import {projectSofiaCityStatus} from "../../src/sofia-city-status.js";
import {buildCityMeeting} from "../../src/city-meetings.js";
import {resolveCityStoryStage} from "../../src/city-story-stage.js";
import {createCityTextDialogue} from "../../src/city-text-dialogue.js";
import {createCityTextRuntime} from "../../src/city-text-runtime.js";
import {readCitySocialArt} from "../../src/city-social-art.js";
import {advanceSofiaPhotoPosts} from "../../src/city-sofia-photo-posts.js";
import {projectInvitationMessages,resolveCityTextAction} from "../../src/city-text-actions.js";
import {parseCityFavorAction,readCityFavors,changeCityFavor} from "../../src/living-world/resident-favors.js";
import {appendCityText,readCityText,sendCityText} from "../../src/city-text-inbox.js";
import {advanceResidentSocialComments} from "../../src/city-resident-comments.js";
import { createHash, createHmac, randomBytes } from "node:crypto";
import { readFileSync } from "node:fs";
import { once } from "node:events";
import { createServer as createHttpsServer } from "node:https";
import { createCityNavigation, cityView } from "../../src/city-navigation.js";
import { cityCharacterCutout, citySofiaAvatarLook, citySofiaCanonicalAvatarLook } from "../../src/city-character-cutouts.js";
import { createCityMiniHandler } from "../../src/city-mini-server.js";
import { createHealthServer } from "../../src/health-server.js";
import { changeCitySocialLike,readCitySocial,submitCitySocialComment } from "../../src/city-social.js";
import { applyCommercePhoneAction,readCommercePhone } from "../../src/living-world/commerce-phone.js";
import {projectLiveGiftReactions} from "../../src/living-world/live-gift.js";
import { sofiaDmitryBedroom, cityDmitryId, seatedSofiaBedroom, sofiaArtemBedroom, sofiaArtemVladBedroom, cityArtemId, cityVladId, bedroomActionCompositions } from "../../src/city-story-compositions.js";

const token=randomBytes(24).toString("hex");
const user=123;
const sofia="a68131a1-65b5-4fcc-a948-6ac7bc136c70";
const anna="22345678-1234-1234-1234-123456789abc";
const art="52345678-1234-1234-1234-123456789abc";
const alina="5cd10d42-9b81-401b-91f1-ac6c96bdaf64";
const victoria="5a373c5e-a9c2-4b4c-88ba-1276f7cc947e";
const friends=[alina,victoria];
const extra="62345678-1234-1234-1234-123456789abc";
import {detectBedroomMoment} from "../../src/city-bedroom-kiss.js";
let testBedroomMoment=null, homeInvite=null;
const homeStory="82345678-1234-1234-1234-123456789abc";
const groupStory="72345678-1234-1234-1234-123456789abc";
const storyId="32345678-1234-1234-1234-123456789abc";
const world="synthetic-world";
const careerFixture=process.env.CITY_CAREER_FIXTURE==="1";
const careerRoster=[{id:sofia,name:"София",age:28}];
const careerBank=financeRoster(careerRoster,world);
const careerStart=Date.parse("2026-12-10T12:00:00Z");
let careerTime=careerStart;
let careerWorld=careerFixture?{living_world_city_economy:enableMaxImba({...careerBank,worldId:world,realMs:careerTime,cityMs:careerTime,sequence:1}).state}:{};
let careerId=homeStory,careerClosed=false,careerMessages=[];
const loanIllustration=readFileSync(new URL("../../data/city-venues/cityhall.webp",import.meta.url));
const commerceFixture=process.env.CITY_COMMERCE_FIXTURE==="1";
const npcFixture=process.env.CITY_NPC_OPENING_FIXTURE==="1";
const npcStories=new Map();let npcActive=null;
let commerceWorld={};
let callsOnlySample=null;
let location=npcFixture?"cafe":commerceFixture?"restaurant":process.env.CITY_GYM_FIXTURE==="1"?(process.env.CITY_GYM_FIXTURE_PLACE||"gym"):"residential",phase="initial",opened=false,meetCount=0;
const newResidentId="42345678-1234-1234-1234-123456789abc";
let resident=null;
const moves=[];
const now=()=>new Date(phase==="home-keys"?"2026-12-09T19:10:00Z":phase==="collect-order"?"2026-12-09T19:00:00Z":commerceFixture||phase==="club_closed"?"2026-12-09T12:00:00Z":"2026-12-09T23:15:00Z");
const getVisitors=()=>{
  if(npcFixture)return phase==="npc-one"||phase==="npc-two"?[{characterId:sofia,name:"София",locationId:location,presenceSource:"observed",activity:"Пришла"}]:[];
  if(process.env.CITY_GYM_FIXTURE==="1")return ["gym","restaurant"].includes(location) ? [
    {characterId:sofia,name:"София",locationId:location,presenceSource:"observed",activity:"Тренируется"},
    {characterId:anna,name:"Анна",locationId:location,presenceSource:"schedule",activity:"По расписанию"},
  ]:[];
  if(phase==="room-hop"&&location==="homekitchen"&&!opened)return [
    {characterId:sofia,name:"София",locationId:location,presenceSource:"local_confirmed",activity:"Находится здесь",quietActivity:"заваривает чай"},
  ];
  if(location!=="bank"||opened)return [];
  return phase==="first"
    ? [{characterId:sofia,name:"София",locationId:location,presenceSource:"observed",activity:"По делам",quietActivity:"заполняет бланк"},
       {characterId:anna,name:"Анна",locationId:location,presenceSource:"schedule",activity:"По расписанию",quietActivity:"заполняет бланк"}]
    : ["second","together","reject_meet"].includes(phase)
      ? [{characterId:anna,name:"Анна",locationId:location,presenceSource:"observed",activity:"На месте"},
         ...(["together","reject_meet"].includes(phase)?[{characterId:sofia,name:"София",locationId:location,presenceSource:"observed",activity:"По делам"}]:[])]
      : [];
};
const nav=createCityNavigation({
  resolveWorldId:async()=>world,runExclusive:async(_,action)=>action(),cityNow:async()=>now(),
  db:async(_table,_query,method,record)=>{
    if(method==="POST"){location=record.location_id;moves.push(location);}
    return [{world_id:world,location_id:location}];
  },
});
const loadState=async()=>({
  ...(careerFixture&&phase==="career-memory"?{
    sofiaStatus:{status:"unknown",location:"",activity:"Работает над проектами фонда"},
    sofiaCareerReputation:readSofiaCareerReputation({world:careerWorld,worldId:world,cityMs:careerTime})
  }:{}),
  ...(phase==="club_closed" ? {sofiaStatus:projectSofiaCityStatus({
    row:{world_state:{per_character:{[sofia]:{private_zone_id:"homekitchen",private_zone_at:now().toISOString()}}}},
    roster:[{id:sofia,name:"София",age:28}],currentId:location,now:now(),cityNow:now(),
  })} : {}),view:cityView({location_id:location},now()),cityNow:now(),paused:opened||Boolean(npcActive)||["collect-order","home-keys"].includes(phase),storyActive:opened||Boolean(npcActive)||["collect-order","home-keys"].includes(phase)||phase==="career-business"&&!careerClosed,initiative:location==="bank"&&["first","together"].includes(phase)?{characterId:phase==="first"?sofia:anna,offerId:phase==="first"?"10":"11"}:null,commerceAvailable:commerceFixture||careerFixture,phoneCallsOnly:phase.startsWith("calls-only"),venueCondition:phase==="first"&&location==="bank"?{title:"У стойки",text:"Сейчас очередь."}:null,visitors:getVisitors(),characters:[{name:"София",characterId:sofia,...(webFixture?{portraitUrl:citySofiaCanonicalPortraitUrl,profile:{age:23}}:{}),...(phase==="room-hop"?{sharedHomePresence:"confirmed"}:{})},{name:"Анна",characterId:anna},...(webFixture?[{name:"Алина",characterId:alina},{name:"Виктория",characterId:victoria}]:[]),...(resident?[resident]:[])]});
const hallFixture=process.env.CITY_HALL_VISUAL_BACKDROP
  ?{bytes:readFileSync(process.env.CITY_HALL_VISUAL_BACKDROP),contentType:"image/png"}
  :{bytes:loanIllustration,contentType:"image/webp"};
const bedroomFixture={bytes:readFileSync(new URL("../../data/city-venues/homebathroom.webp",import.meta.url)),contentType:"image/webp"};
const composedBedroom={bytes:process.env.CITY_BEDROOM_VISUAL_COMPOSITION
  ?readFileSync(process.env.CITY_BEDROOM_VISUAL_COMPOSITION):loanIllustration,contentType:"image/webp",composition:seatedSofiaBedroom};
const isBedroom=()=>["bedroom","bedroom_composed","bedroom_corrupt","bedroom_duo","bedroom_duo_seated","bedroom_pair","bedroom_trio"].includes(phase);
const sofiaFixture=process.env.CITY_HALL_VISUAL_SOFIA
  ?{bytes:readFileSync(process.env.CITY_HALL_VISUAL_SOFIA),contentType:"image/webp"}
  :cityCharacterCutout(sofia);
const socialFixture=process.env.CITY_SOCIAL_FIXTURE==="1";
const socialAt=Date.parse("2026-12-09T23:15:00Z");
let socialWorld={living_world_execution:{journal:[
  {type:"arrive",id:"lw-2",worldId:world,actorId:anna,locationId:"cafe",recordedAt:new Date(socialAt-2000000).toISOString(),cityMs:socialAt-3600000},
  {type:"arrive",id:"lw-3",worldId:world,actorId:anna,locationId:"homebedroom",recordedAt:new Date(socialAt-2000000).toISOString(),cityMs:socialAt-3600000},
  {type:"arrive",id:"lw-4",worldId:world,actorId:sofia,locationId:"gymweights",recordedAt:new Date(socialAt-2000000).toISOString(),cityMs:socialAt-3600000},
]}};
if(socialFixture){
 const firstNight=socialAt-55*60_000;
 const nightParams={world:socialWorld,worldId:world,roster:[{id:sofia,name:"София",age:28},{id:art,name:"Артём",age:30,gender:"мужской"}],
   cityMs:firstNight,realMs:firstNight,includeDiscussionTopics:true};
 const night=advanceResidentSocialComments({...nightParams,maturePosts:readCitySocial({...nightParams,mature:true}).posts});
 if(night)socialWorld={...socialWorld,city_social_resident_comments:night};
 const params={world:socialWorld,worldId:world,roster:[{id:sofia,name:"София",age:28},{id:anna,name:"Анна",age:30}],
   cityMs:socialAt,realMs:socialAt,includeDiscussionTopics:true};
 socialWorld=advanceSofiaPhotoPosts({...params,assets:new Map([["sofia-location-gym",null]])});
 params.world=socialWorld;
 socialWorld={...socialWorld,city_social_resident_comments:advanceResidentSocialComments({...params,
   publicPosts:readCitySocial(params).posts,newsPosts:readCitySocial({...params,news:true}).posts})};
}

import {readCityMoneyRequests} from "../../src/living-world/city-chat-money.js";
let textFixtureWorld=null,favorFixtureWorld={};
const naturalRoster=[{id:sofia,name:"София",age:28},{id:anna,name:"Анна",age:30}];
let naturalRow={world_id:world,updated_at:"2026-12-09T12:00:00Z",world_state:{}},naturalCalls=0;
const naturalChat=createCityTextRuntime({
 db:async(_table,query,method,body)=>{
  if(method==="PATCH"){
   if(query.updated_at!=="eq."+naturalRow.updated_at)return [];
   naturalRow={...naturalRow,...structuredClone(body)};
  }
  return [structuredClone(naturalRow)];
 },
 resolveWorldId:async()=>world,loadRoster:async()=>naturalRoster,withChatLock:async(_,action)=>action(),
 isAuthorized:id=>id===user,now:()=>now().getTime(),
 generateDialogue:createCityTextDialogue({complete:async messages=>{
  const data=JSON.parse(messages[1].content);naturalCalls++;
  if(naturalCalls===2)throw Error("provider unavailable");
  const text=data.новоеСообщениеМакса.includes("сырники")?"Сырники? Оставь два, я как раз поставлю кофе.":"Хорошо, тогда насыплю корицу прямо в чашку.";
  return {choices:[{finish_reason:"stop",message:{content:JSON.stringify({text})}}]};
 }}),
});
const miniOptions={
  botToken:token,allowedUsers:new Set([user]),loadState,
  ...(commerceFixture?{cityFavors:async(id,payload)=>{
    if(id!==user)return null;
    const args={worldId:world,roster:[{id:anna,name:"Анна",age:30},{id:sofia,name:"София",age:28}],cityMs:now().getTime()};
    if(payload){
      const changed=changeCityFavor({...args,world:favorFixtureWorld,input:parseCityFavorAction(payload)});
      if(!changed.ok)return {ok:false,message:changed.message};
      favorFixtureWorld=changed.world;
    }
    return {ok:true,...readCityFavors({...args,world:favorFixtureWorld})};
  },cityText:async(id,payload)=>{
    if(id!==user)return null;
    if(phase==="natural-text")return naturalChat(id,payload);
    if(phase==="sponsor"){
      const args={world:commerceWorld,worldId:world,roster:[{id:"e45b1892-d41c-4fdd-a206-220d289ea1ab",name:"Андрей Ветров",age:47,citySchedule:{profile_key:"city-mayor"}}],
       cityMs:now().getTime(),realMs:now().getTime()+(commerceWorld.living_world_phone_revision??0),financeEnabled:true};
      args.world=projectInvitationMessages(args);
      if(payload){
       const sent=sendCityText({...args,payload,resolveReply:p=>resolveCityTextAction({...args,payload:p})});
       if(!sent)return null;
       commerceWorld=sent.world;args.world=commerceWorld;
      }
      return readCityText(args);
    }
    const args={worldId:world,roster:[{id:sofia,name:"София",age:28},{id:anna,name:"Анна",age:30}],cityMs:now().getTime(),financeEnabled:phase==="city-text"};
    textFixtureWorld??=appendCityText({...args,world:{},senderId:anna,recipientId:sofia,
      text:"Только личное сообщение между жителями",eventKey:"npc:test"});
    if(phase==="city-text"){
     textFixtureWorld={...textFixtureWorld,...commerceWorld,city_text_inbox:textFixtureWorld.city_text_inbox??commerceWorld.city_text_inbox};
     if(commerceWorld.city_text_inbox?.rows?.some(x=>x.text.startsWith("Перевод: ")||x.text.startsWith("Подарок: ")))textFixtureWorld.city_text_inbox=commerceWorld.city_text_inbox;
    }
    if(payload){
      const sent=sendCityText({...args,world:textFixtureWorld,payload,
        resolveReply:p=>resolveCityTextAction({...args,world:textFixtureWorld,payload:p})});
      if(!sent)return null;
      textFixtureWorld=sent.world;
      if(phase==="city-text")commerceWorld=sent.world;
    }
    return {...readCityText({...args,world:textFixtureWorld}),moneyRequests:readCityMoneyRequests({...args,world:textFixtureWorld})};
  }}:{}),
  ...(npcFixture?{
    npcOpening:async(uid,room,since)=>{
      if(uid!==user||room!==location||!Number.isSafeInteger(since)||!getVisitors().length||npcStories.has(phase)||npcActive)return null;
      const id=phase==="npc-one"?homeStory:groupStory, text="Привет, Макс! У тебя есть минутка?";
      npcStories.set(phase,{id,messages:[{name:"София",role:"assistant",text}]});
      return {storyId:id,lastId:"1",characterId:sofia,characterName:"София",text};
    },
    storyAction:async(uid,action,payload)=>{
      const story=[...npcStories.values()].find(s=>s.id===payload?.id);
      if(uid!==user||!story)return {ok:false};
      if(action==="resume_npc"&&!npcActive&&getVisitors().length&&payload.locationId===location){npcActive=story.id;return {ok:true,storyId:story.id};}
      if(action==="finish"&&npcActive===story.id){npcActive=null;return {ok:true};}
      return {ok:false};
    },
  }:{}),
  ...(careerFixture?{cityText:async(uid,payload)=>{
    if(uid!==user)return null;
    const args={world:careerWorld,worldId:world,roster:careerRoster,cityMs:careerTime,realMs:careerTime};
    if(payload){
      const text=replyFromSofiaCareerMemory({...args,actorId:payload.recipient,question:payload.message});
      const result=text&&sendCityText({...args,payload,resolveReply:()=>({text})});
      if(!result)return null;
      careerWorld=result.world;
    }
    return readCityText({...args,world:careerWorld});
  }}:{}),
  ...(careerFixture?{storyAction:async(uid,action,payload)=>{
    if(uid!==user||careerClosed||payload.id!==careerId)return {ok:false};
    if(action==="purchase_career"){
      const result=purchaseCareerListing({world:careerWorld,worldId:world,storyId:careerId,
        turnId:payload.turnId,listingId:payload.listingId,roster:careerRoster,realMs:++careerTime,cityMs:careerTime});
      careerWorld=result.world;
      return {ok:result.ok,storyId:careerId,message:result.ok?"Оплачено. Передача Софии после завершения сцены.":result.reason};
    }
    if(action==="finish"){
      careerWorld=finalizeSofiaCareer({world:careerWorld,worldId:world,storyId:careerId,realMs:++careerTime,cityMs:careerTime});
      careerClosed=true;return {ok:true};
    }
    return {ok:false};
  }}:{}),
  ...(socialFixture?{citySocialArt:async(id,scene,mature)=>id!==user?null:scene==="sofia-location-gym"
    ?readCitySocialArt(async()=>[],world,scene,mature):{bytes:loanIllustration,contentType:"image/webp"},citySocial:async(id,mature,action,news)=>{
    if(id!==user)return null;
    const params={world:socialWorld,worldId:world,roster:[{id:sofia,name:"София",age:28},{id:anna,name:"Анна",age:30},{id:art,name:"Артём",age:30,gender:"мужской"}],
      cityMs:process.env.CITY_HOLIDAY_FIXTURE==="1"?Date.parse("2027-01-03T13:00:00Z"):socialAt,realMs:socialAt,mature,news,extraPublications:[{scene:"bookshop",at:socialAt-300000},{scene:"late-piano",at:socialAt-200000}]};
    if(!action)return readCitySocial({...params,includeBackgroundEngagement:true});
    const comment=typeof action.text==="string";
    const change=comment?submitCitySocialComment(params,action):changeCitySocialLike(params,action);
    if(change?.changed)socialWorld={...socialWorld,[comment?"city_social_comments":"city_social_likes"]:change.value};
    return change;
  }}:{}),
  ...((commerceFixture||careerFixture) ? {phoneAction:async(id,action,callId)=>{
    if(id===user&&phase==="calls-only-ring"&&action==="accept"&&callId===callsOnlySample?.id){phase="calls-only-live";return true;}
    if(id!==user||phase!=="missed-call"||action!=="callback"||callId!=="11111111-4c11-4b11-a111-111111111111")return false;
    phase="returned-call";return true;
  },loadPhone:async()=>phase.startsWith("calls-only")&&callsOnlySample?({
    contacts:[{id:sofia,name:"София"}],
    live:[{id:callsOnlySample.id,characterId:sofia,name:"София",status:phase==="calls-only-ring"?"ringing":"active",
      direction:"incoming",startedAt:new Date().toISOString()}],
    dialogue:phase==="calls-only-live"?{callId:callsOnlySample.id,name:"София",lastId:"1",
      messages:[{speaker:"character",text:readSofiaPhoneUpdate(callsOnlySample.context,sofia).opening,createdAt:new Date().toISOString()}]}:null,
    recent:[],blocked:false
  }):({contacts:["quick-gift","missed-call","returned-call"].includes(phase)?[{id:sofia,name:"София"}]:[],
    live:phase==="returned-call"?[{id:"33333333-4c33-4b33-a333-333333333333",characterId:sofia,name:"София",status:"active",direction:"outgoing",startedAt:now().toISOString()}]:[],
    dialogue:phase==="returned-call"?{callId:"33333333-4c33-4b33-a333-333333333333",name:"София",callback:true,lastId:"1",
      messages:[{speaker:"character",text:"Макс, спасибо, что перезвонил. Хотелось поблагодарить за букет.",createdAt:now().toISOString()}]}:null,
    recent:["missed-call","returned-call"].includes(phase)?[
    {id:"11111111-4c11-4b11-a111-111111111111",characterId:sofia,name:"София",status:"missed",direction:"incoming",startedAt:now().toISOString()},
    {id:"22222222-4c22-4b22-a222-222222222222",characterId:anna,name:"Анна",status:"declined",direction:"incoming",startedAt:now().toISOString()},
  ]:[],blocked:false}),commercePhone:async(id,request)=>{
    if(id!==user)return {ok:false,reason:"unavailable"};
    if(careerFixture){
      const params={world:careerWorld,worldId:world,characters:careerRoster,
        cityMs:careerTime,realMs:++careerTime,confirmedLocationId:location};
      if(!request)return {ok:true,state:readCommercePhone(params)};
      if(!careerClosed&&request.storyId!==careerId)return {ok:false,reason:"world_busy"};
      const result=applyCommercePhoneAction({...params,request});
      if(result.ok)careerWorld=result.world;
      return result;
    }
    const time=now().getTime();
    if(phase==="home-keys"&&!commerceWorld.living_world_city_inventory?.assets?.some(a=>a.kind==="car")){
      const roster=[{id:sofia,name:"София",age:28}];
      const input={worldId:world,characters:roster,cityMs:time-2000,realMs:time-2000,confirmedLocationId:"homehall"};
      const start={...commerceWorld,per_character:{[sofia]:{shared_home_at:new Date(time-2000).toISOString()}}};
      const read=readCommercePhone({...input,world:start});
      const funding=read.wallet.imbaEnabled?{ok:true,world:start,revision:read.revision}:applyCommercePhoneAction({...input,world:start,request:{action:"imba",revision:read.revision,payload:{}}});
      const purchased=applyCommercePhoneAction({...input,cityMs:time-1000,realMs:time-1000,world:funding.world,request:{action:"buy",revision:funding.revision,payload:{storeId:"online_auto",lines:[{sku:"car_luxury",quantity:1}]}}});
      if(!purchased.ok)throw Error("Fixture could not buy car: "+purchased.reason);
      commerceWorld=purchased.world;
    }
    if(phase==="quick-gift"&&!commerceWorld.living_world_city_inventory?.items?.length){
      const ownerId="max-"+createHash("sha256").update(world).digest("hex").slice(0,32),receiptId="a".repeat(32),sku="book";
      const itemId=createHash("sha256").update(JSON.stringify([world,receiptId,sku])).digest("hex").slice(0,32);
      commerceWorld.living_world_city_inventory={version:1,worldId:world,orders:[],items:[{id:itemId,receiptId,sku,buyerId:ownerId,ownerId,quantity:1,acquiredAt:time}],gifts:[]};
    }
    const sponsors=[{id:"e45b1892-d41c-4fdd-a206-220d289ea1ab",name:"Андрей Ветров",age:47,citySchedule:{profile_key:"city-mayor"}}];
    const args={world:commerceWorld,worldId:world,characters:phase==="sponsor"?sponsors:
      ["quick-gift","collect-order","home-keys","city-text","business-close"].includes(phase)?[{id:sofia,name:"София",age:28}]:[],cityMs:time,
      realMs:time+(commerceWorld.living_world_phone_revision??0)+(commerceWorld.city_owned_businesses?.sequence?600:0),confirmedLocationId:location};
    if(!request)return {ok:true,state:readCommercePhone(args)};
    const liveGift=["collect-order","home-keys"].includes(phase)&&request.payload?.conversationId===storyId&&request.payload?.recipientId===sofia
      ?{type:"story",id:storyId,recipientId:sofia,homeKeyHandoff:phase==="home-keys"}:null;
    const result=applyCommercePhoneAction({...args,request,liveGift});
    if(result.ok)commerceWorld=result.world;
    return result;
  }} : {}),
  hasCharacterCutout:id=>(webFixture&&friends.includes(id))||((webFixture||socialFixture)&&[sofia,anna,art,cityDmitryId].includes(id))||(process.env.CITY_GYM_FIXTURE==="1"&&id===sofia),
  loadCharacterCutout:async(chatId,id,look)=>chatId===user&&id===sofia&&[citySofiaAvatarLook,citySofiaCanonicalAvatarLook].includes(look)?cityCharacterCutout(id,look):webFixture&&friends.includes(id)&&chatId===user?cityCharacterCutout(id,look):(((webFixture||socialFixture)&&[sofia,anna,art,cityDmitryId].includes(id))||(process.env.CITY_GYM_FIXTURE==="1"&&id===sofia))&&chatId===user?(sofiaFixture??{
    bytes:Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAACklEQVR4nGNgAAIAAAUAAen63NgAAAAASUVORK5CYII=","base64"),contentType:"image/png",
  }):null,
  createResident:async(chatId,payload)=>{
    if(chatId!==user)return {error:"unavailable"};
    if(resident)return {error:"duplicate_name"};
    resident={characterId:newResidentId,name:payload.name,
      profile:{age:payload.age,profession:payload.profession,personality:payload.personality},
      locationId:payload.locationId};
    return {characterId:newResidentId,name:resident.name};
  },
  moveState:async(chatId,from,to,{stepOnly})=>{
    if(!stepOnly)throw new Error("The browser didn't request a real adjacent step");
    const view=phase==="reject"?{...cityView({location_id:location},now()),moved:false}:await nav.move(chatId,to,{directFrom:from,stepOnly});
    return {...await loadState(),view};
  },
  visualService:{backdrop:async(chatId,id)=>chatId===user&&id===location&&id==="center"?{bytes:loanIllustration,contentType:"image/webp"}:null},
  meetState:async(_id,loc,character,offerId)=>{
    if(phase==="room-hop"){
      homeInvite=buildCityMeeting({character:{id:character,name:"София",age:27},locationId:location,
        expectedLocationId:loc,confirmedSharedHome:character===sofia,initiatedByCharacter:offerId!==null});
      if(!homeInvite?.homeInvitation)return {opened:false,message:"Приглашение недоступно."};
      meetCount++;opened=true;return {opened:true,storyId,message:"Приглашение открыто"};
    }
    if((phase==="together"&&offerId!=="11")||phase==="reject_meet"||loc!==location||!getVisitors().some(p=>p.characterId===character&&p.presenceSource==="observed"))return {opened:false,message:"Собеседник уже не в этой комнате."};
    meetCount++;opened=true;return {opened:true,storyId,message:"Встреча открыта"};
  },
  loadStories:async()=>careerFixture?[{id:careerId,title:"Разговор дома — София",active:!careerClosed}]:["collect-order","home-keys"].includes(phase)?[{id:storyId,title:phase==="home-keys"?"Разговор дома — София":"Разговор с Софией",active:true}]:webFixture?[{id:groupStory,title:"Вечер без Софии",active:false},{id:homeStory,title:"Разговор дома — София",active:true}]:(opened?[{id:storyId,title:"Тестовая встреча",active:true}]:[]),
  loadStoryTranscript:async(_,id)=>careerFixture?(id===careerId?{
    id,title:"Разговор дома — София",scene:"Локация: Прихожая. Обычный разговор дома в одной комнате.",
    stageLocationId:"homehall",active:!careerClosed,lastId:String(careerMessages.length+1),messages:careerMessages,
    participants:[{characterId:sofia,name:"София"}],careerOffer:careerPhoneOffer({world:careerWorld,worldId:world,storyId:careerId}),
  }:null):phase==="room-hop"&&id===storyId&&homeInvite?{
    id,...homeInvite,active:true,stageLocationId:resolveCityStoryStage(homeInvite)?.id,messages:[],
    participants:[{characterId:sofia,name:"София"}],
  }:["collect-order","home-keys"].includes(phase)&&id===storyId?{
    id,title:phase==="home-keys"?"Разговор дома — София":"Разговор с Софией",active:true,lastId:"1",participants:[{characterId:sofia,name:"София"}],
    messages:projectLiveGiftReactions(commerceWorld,world,"story",id,sofia).map(row=>({...row,role:"assistant",name:"София"})),
  }:npcFixture?(()=>{
    const f=[...npcStories.values()].find(x=>x.id===id);return f?{...f,title:"Тест",active:npcActive===id,lastId:String(f.messages.length),participants:[{name:"София",characterId:sofia}]}:null;
  })():id===homeStory&&webFixture?{
    id,title:"Разговор дома — София",scene:"Локация: общий дом Макса и Софии.",postShower:phase==="post-shower",bedroomMoment:phase==="bedroom_pair"?testBedroomMoment:null,stageLocationId:phase==="post-shower"?"homebathroom":phase==="street-story"?"residential":isBedroom()?"homebedroom":"homehall",active:true,lastId:"1",messages:phase==="bedroom_duo"?[{id:"1",role:"assistant",name:"Дмитрий",text:"Привет! Рад вас видеть."}]:[],
    participants:[{characterId:sofia,name:"София"},...(["bedroom_pair","bedroom_trio"].includes(phase)?[{characterId:cityArtemId,name:"Артём"}]:[]),...(["bedroom_duo","bedroom_duo_seated"].includes(phase)?[{characterId:cityDmitryId,name:"Дмитрий"}]:[]),...(phase==="bedroom_trio"?[{characterId:cityVladId,name:"Влад"}]:[])],
  }:id===groupStory&&webFixture?{
    id,title:"Вечер без Софии",scene:"Локация: Ресторан.",active:false,messages:[],
    participants:[{characterId:anna,name:"Анна"},{characterId:art,name:"Артём"},
      {characterId:newResidentId,name:"Тестовый житель"},{characterId:extra,name:"Алина"}],
  }:({id:storyId,title:"Тестовая встреча",active:true,messages:[],participants:[{characterId:anna,name:"Анна"}]}),
  storyMessage:async(uid,id,lastId,message,resumeId,outfitView,sceneOutfitView)=>{
    if(careerFixture){
      const turnId=String(careerMessages.length+2);
      const offer=prepareSofiaCareerDream({world:careerWorld,worldId:world,storyId:id,turnId,spoken:message});
      if(uid!==user||id!==careerId||careerClosed||!offer)return {ok:false};
      careerWorld=offer.world;
      careerMessages.push({role:"user",name:"Макс",text:message},{role:"assistant",name:"София",text:offer.line});
      return {ok:true};
    }
    if(webFixture&&phase==="bedroom_pair"&&id===homeStory) {
      const cue=detectBedroomMoment({role:"user",character_id:null,content:message});
      if(cue)testBedroomMoment=cue==="ended"?null:cue;
    }
    if(webFixture&&message==="Во что ты одета?"){
      return {ok:outfitView?.locationId==="homebedroom"&&outfitView.key===seatedSofiaBedroom&&sceneOutfitView?.locationId==="homebedroom"&&sceneOutfitView.composition===seatedSofiaBedroom&&sceneOutfitView.people.length===0,message:"Наряд комнаты проверен."};
    }
    if(!npcFixture)return {ok:true,message:"Реплика принята."};
    const f=[...npcStories.values()].find(x=>x.id===id);
    if(uid!==user||!f||npcActive!==id||lastId!==String(f.messages.length))return {ok:false};
    f.messages.push({name:"Макс",role:"user",text:message},{name:"София",role:"assistant",text:"Да, давай поговорим."});
    return {ok:true,message:"Реплика сохранена."};
  },
  loadStoryBackdrop:async(u,id,room,requested)=>{
    if(!webFixture||u!==user)return null;
    if(id===homeStory){
      if(phase==="post-shower")return room==="homebathroom"?
        (requested?.startsWith("homebathroom-sofia-shower-")?{...composedBedroom,composition:requested}:bedroomFixture):null;
      if(phase==="street-story")return room==="residential"?hallFixture:null;
      if(!isBedroom())return room==="homehall"?hallFixture:null;
      if(room!=="homebedroom")return null;
      if(requested===sofiaDmitryBedroom&&phase==="bedroom_duo_seated")return {...composedBedroom,composition:sofiaDmitryBedroom};
      if(requested===seatedSofiaBedroom&&phase==="bedroom_composed")return composedBedroom;
      if(Object.hasOwn(bedroomActionCompositions,requested)&&phase==="bedroom_pair"&&testBedroomMoment===requested)return {...composedBedroom,composition:requested};
      if(requested===sofiaArtemBedroom&&phase==="bedroom_pair")return {...composedBedroom,composition:sofiaArtemBedroom,
        bytes:process.env.CITY_PAIR_VISUAL_COMPOSITION?readFileSync(process.env.CITY_PAIR_VISUAL_COMPOSITION):composedBedroom.bytes};
      if(requested===sofiaArtemVladBedroom&&phase==="bedroom_trio")return {...composedBedroom,composition:sofiaArtemVladBedroom};
      if(requested===seatedSofiaBedroom&&phase==="bedroom_corrupt")return {...composedBedroom,bytes:Buffer.from("invalid image")};
      return bedroomFixture;
    }
    return id===groupStory&&room==="restaurant"?{bytes:loanIllustration,contentType:"image/webp"}:null;
  },
};
let handler;
const handle=(request,response,path)=>{
  if(path==="/fixture-state"&&request.headers["x-fixture-token"]===token){
    if(request.method==="POST"){
      const next=request.headers["x-fixture-phase"];
      if(!["initial","sponsor","missed-call","city-text","natural-text","quick-gift","collect-order","home-keys","room-hop","street-story","business-close","municipal-sale","calls-only-ring","npc-one","npc-two","first","second","together","reject_meet","reject","club_closed","career-second","career-business","career-memory","bedroom","bedroom_composed","bedroom_corrupt","bedroom_duo","bedroom_duo_seated","bedroom_pair","bedroom_trio","post-shower"].includes(next)){response.writeHead(400);response.end();return true;}
      phase=next;
      if(careerFixture&&next==="career-second"){careerId=storyId;careerClosed=false;careerMessages=[];location="homehall";}
      if(careerFixture&&next==="career-business"){careerId=groupStory;careerClosed=false;careerMessages=[];location="homehall";}
      if(careerFixture&&next==="career-memory"){
        careerTime+=49*3600000;
        const args={worldId:world,roster:careerRoster,cityMs:careerTime,realMs:careerTime};
        careerWorld=advanceSofiaFoundation({...args,world:careerWorld});
        careerWorld=advanceSofiaCareerMemory({...args,world:careerWorld});
      }
      if(next==="business-close"){
        const realMs=now().getTime()+500;
        const cafe=commerceWorld.city_owned_businesses?.entries?.cafe;
        if(!cafe)throw Error("Fixture cafe is not purchased");
        const cityMs=(Math.floor(cafe.since/86400000)+2)*86400000;
        commerceWorld=advancePlayerBusinessIncome({world:commerceWorld,worldId:world,
          playerId:commerceWorld.living_world_finance_player_id,cityMs,realMs});
      }
      if(next==="calls-only-ring"){
        const cityMs=now().getTime();
        const testWorld=enqueueSofiaPhoneUpdate({world:{},worldId:world,key:"municipal:bank-concern",cityMs,
          text:"Макс, я прочитала, что пишут. Ты как? Я рядом."});
        callsOnlySample=selectSofiaPhoneUpdates({world:testWorld,worldId:world,cityMs})[0];
      }
      if(next==="municipal-sale"){
        location="homehall";
        const at=now().getTime()-1000;
        const finance=financeRoster([],world),state=enableMaxImba({...finance,worldId:world,realMs:at,cityMs:at,sequence:1}).state;
        commerceWorld=initializeMunicipalBank({world:{living_world_city_economy:state,living_world_finance_player_id:finance.playerId},
          worldId:world,roster:[],cityMs:at});
      }
      if(next==="sponsor")commerceWorld={}; // Independent sponsorship trip after the live gift scenarios.
      if(["room-hop","home-keys"].includes(next)){location="homehall";opened=false;}
    }
    response.writeHead(200,{"content-type":"application/json"});
    response.end(JSON.stringify({location,moves,meetCount,...(careerFixture?{career:readSofiaCareer(careerWorld,world),
      expenses:careerWorld.living_world_city_economy.accounts[0].spent}:{}),...(npcFixture?{npcActive,npcStories:[...npcStories.values()]}:{})}));return true;
  }
  return handler(request,response,path);
};
const webFixture=process.env.CITY_WEB_FIXTURE==="1";
const server=webFixture?createHttpsServer({
  key:readFileSync(process.env.CITY_FIXTURE_KEY),cert:readFileSync(process.env.CITY_FIXTURE_CERT),
},(request,response)=>{
  const path=String(request.url||"").split("?",1)[0];
  if(!handle(request,response,path)){response.writeHead(404);response.end();}
}):createHealthServer(()=>({ready:true}),handle);
server.listen(0,"127.0.0.1");await once(server,"listening");
const url=(webFixture?"https":"http")+"://127.0.0.1:"+server.address().port;
handler=createCityMiniHandler({...miniOptions,webAccessEnabled:webFixture,webOrigin:webFixture?url:null});
const signed=new URLSearchParams({auth_date:String(Math.floor(Date.now()/1000)),query_id:"city-test",user:JSON.stringify({id:user})});
const mac=createHmac("sha256","WebAppData").update(token).digest();
signed.set("hash",createHmac("sha256",mac).update([...signed].map(([key,value])=>key+"="+value).join("\n")).digest("hex"));
console.log(JSON.stringify({url,signed:signed.toString(),token}));
