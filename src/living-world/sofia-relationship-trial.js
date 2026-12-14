import {citySofiaId} from "../city-sofia-wardrobe.js";
import {cityArtemId,cityVladId,cityDmitryId} from "../city-story-compositions.js";

const HOUR=3600000;
const partners=new Map([[cityArtemId,"Артём"],[cityVladId,"Влад"],[cityDmitryId,"Дмитрий"]]);

// An owner-controlled, time-limited canon overlay. It cannot change base
// relationship rows, create a memory, reveal a partner to another partner, or
// turn a possible invitation into consent or a completed meeting.
export function readSofiaRelationshipTrial({world,worldId,realMs}){
 const row=world?.city_sofia_relationship_trial;
 if(typeof worldId!=="string"||!worldId||row?.worldId!==worldId||row.version!==1||
    !Number.isSafeInteger(realMs)||!Number.isSafeInteger(row.startedAt)||!Number.isSafeInteger(row.endsAt)||
    row.startedAt>realMs||row.endsAt<=realMs||row.endsAt-row.startedAt>24*HOUR||
    !Array.isArray(row.partnerIds)||row.partnerIds.length!==partners.size||
    new Set(row.partnerIds).size!==partners.size||row.partnerIds.some(id=>!partners.has(id)))return [];
 return [...row.partnerIds];
}

export function formatOwnSofiaRelationshipTrial({actorId,...scope}){
 const ids=readSofiaRelationshipTrial(scope);
 if(!ids.length)return "";
 const relation=actorId===citySofiaId
   ? "Артём, Влад и Дмитрий — мои любовники; это три отдельные добровольные связи."
   : ids.includes(actorId)?"София — моя любовница; это наши личные отношения.":"";
 return relation ? "ЛИЧНЫЙ СТАТУС ОТНОШЕНИЙ: "+relation+
   " Это не публичный факт: не считай, что Макс или другие жители уже знают, и не раскрывай автоматически. Статус не подтверждает встреч, обещаний, поступков или согласия на что-либо. В конкретном разговоре действуй по своему характеру и ситуации; не выдумывай прошлое и не соглашайся автоматически.":"";
}
