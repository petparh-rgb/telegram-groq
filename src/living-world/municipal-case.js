import {randomInt} from "node:crypto";

const DAY=86_400_000;
const at=x=>Number.isSafeInteger(x)&&x>=0&&x<=8.64e15;
const residentId=x=>typeof x==="string"&&/^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/iu.test(x);
const actorRole=p=>p?.formerCivicSchedule?.profile_key??p?.staffOriginalSchedule?.profile_key??p?.citySchedule?.profile_key;
const civicRoles=new Set(["city-mayor","city-deputy-mayor","city-police-officer","city-prosecutor","city-judge","city-journalist"]);
const adult=p=>residentId(p?.id)&&Number(p.age)>=18&&Number(p.age)<=120&&
 typeof p.name==="string"&&p.name.trim().length>0&&p.name.trim().length<=80;
const clean=p=>({id:p.id,name:p.name.trim()});
const pause=world=>world?.city_clock?.paused===true||world?.city_clock?.manualPause===true;
function election(bank,worldId,cityMs){
 const r=bank?.result;
 return bank?.worldId===worldId&&at(bank.rolloutAt)&&at(bank.electionAt)&&bank.electionAt>bank.rolloutAt&&
  r?.at===bank.electionAt&&r.at<=cityMs&&[bank.incumbent?.id,bank.challenger?.id].includes(r.winnerId)&&
  Number.isSafeInteger(r.tally?.ballots)&&r.tally.ballots>0?r:null;
}
function stage(bank,worldId,cityMs,r){
 const c=bank.inquiry;
 if(c==null)return null;
 if(c.worldId!==worldId||c.version!==1||!at(c.openedAt)||c.openedAt<r.at+DAY||
   !["filed","corroborated","public"].includes(c.phase))return false;
 if(c.phase==="filed")return c;
 if(!at(c.matchedAt)||c.matchedAt<c.openedAt+2*DAY)return false;
 if(c.phase==="corroborated")return c;
 if(!at(c.publishedAt)||c.publishedAt<c.matchedAt+3*DAY||!residentId(c.finding?.id)||
   [bank.incumbent?.id,bank.challenger?.id,bank.deputy?.id].includes(c.finding.id)||
   typeof c.finding.name!=="string"||!c.finding.name.trim()||c.finding.name.length>80)return false;
 return c;
}
export function municipalInquiryDue({world,worldId,cityMs}){
 if(pause(world)||!at(cityMs))return false;
 const bank=world?.city_municipal_bank,r=election(bank,worldId,cityMs);
 if(!r)return false;
 const c=stage(bank,worldId,cityMs,r);
 if(c===false)return false;
 if(c===null)return cityMs>=r.at+DAY;
 if(c.phase==="filed")return cityMs>=c.openedAt+2*DAY;
 return c.phase==="corroborated"&&cityMs>=c.matchedAt+3*DAY;
}
export function advanceMunicipalInquiry(scope){
 const {world,worldId,cityMs,roster}=scope;
 if(!municipalInquiryDue(scope)||!Array.isArray(roster))return world;
 const bank=world.city_municipal_bank,r=bank.result,c=stage(bank,worldId,cityMs,r);
 // The city election ledger and designated local investigators must exist.
 const officials=roster.filter(adult);
 if(!officials.some(p=>actorRole(p)==="city-police-officer")||
    !officials.some(p=>actorRole(p)==="city-prosecutor"))return world;
 const save=inquiry=>({...world,city_municipal_bank:{...bank,inquiry}});
 if(c===null)return save({version:1,worldId,phase:"filed",openedAt:cityMs});
 if(c.phase==="filed")return save({...c,phase:"corroborated",matchedAt:cityMs});
 // There is no suspect ID, hidden hint or character change before this
 // committed final finding. Only choose from existing, registered adult NPCs.
 const excluded=new Set([bank.incumbent?.id,bank.challenger?.id,bank.deputy?.id,world.city_owned_businesses?.ownerId]);
 const pool=[...new Map(officials.filter(p=>typeof actorRole(p)==="string"&&
  !civicRoles.has(actorRole(p))&&!excluded.has(p.id)&&!p.sofiaOwnsAgency).map(p=>[p.id,p])).values()];
 if(!pool.length)return world;
 return save({...c,phase:"public",publishedAt:cityMs,finding:clean(pool[randomInt(pool.length)])});
}
export function readMunicipalInquiryNews({world,worldId,cityMs}){
 if(!at(cityMs))return [];
 const bank=world?.city_municipal_bank,r=election(bank,worldId,cityMs);
 const c=r&&stage(bank,worldId,cityMs,r);
 if(!c||cityMs<c.openedAt)return [];
 const news=[{key:"municipal-inquiry-opened",at:c.openedAt,topic:"municipal-inquiry",
  publication:"Городская хроника",format:"Новости",
  title:"Полиция проверяет материалы о финансировании кампании",
  text:"После подведения итогов выборов полиция начала проверку финансовых материалов кампании Гранова. Официальных обвинений и имён на этом этапе нет."}];
 if(c.matchedAt<=cityMs)news.push({key:"municipal-inquiry-records",at:c.matchedAt,topic:"municipal-inquiry",
  publication:"Городская хроника",format:"Новости",
  title:"Прокуратура подтвердила связь между записями о кампании и посреднике",
  text:"Следствие сопоставило документы кампании с материалами по «Третьему причалу». Независимые записи подтвердили, что за посредником стоял один организатор. Прокуратура не стала называть его до завершения проверки."});
 if(c.phase==="public"&&c.publishedAt<=cityMs)news.push({key:"municipal-inquiry-public-finding",at:c.publishedAt,topic:"municipal-inquiry",
  publication:"Городская хроника",format:"Новости",
  title:"Следствие назвало предполагаемого главу преступной сети",
  text:"Прокуратура назвала имя: "+c.finding.name+". По версии следствия, этот человек руководил преступной сетью и действовал через «Третий причал». Имя раскрыли после того, как полиция сопоставила финансовые записи с независимыми показаниями о роли организатора. По версии прокуратуры, организатор избегал прямого противостояния с Максимом: его состояние и служба безопасности повышали риск, а редкие публичные ответы не позволяли предугадать его реакцию. Вместо этого сеть пыталась лишить Максима доверия жителей через кандидата и оплаченные публикации. Это официальное обвинение, а не приговор суда."});
 return news;
}
