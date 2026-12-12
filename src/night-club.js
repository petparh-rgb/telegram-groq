import {readDesire} from "./character-desire.js";

export const NIGHT_CLUB_ID="nightclub";
export const NIGHT_CLUB_OPEN_HOUR=22;
export const NIGHT_CLUB_CLOSE_HOUR=6;
export const CLUB_ROOMS=Object.freeze(["nightclub","clubfoyer","clubdance","clubbar","clublounge","clubvip","clubhall","clubrestroom","clubstallone","clubstalltwo","clubstallthree","clubcloakroom"]);
export const CLUB_PRIVATE_ROOMS=Object.freeze(["clubstallone","clubstalltwo","clubstallthree"]);
const validLevel=n=>Number.isInteger(n)&&n>=0&&n<=100;
export const isClubRoom=id=>CLUB_ROOMS.includes(id);
export const isClubPrivateRoom=id=>CLUB_PRIVATE_ROOMS.includes(id);

export function isNightClubOpen(cityNow){
  const hour=cityNow instanceof Date?cityNow.getUTCHours():NaN;
  return Number.isFinite(hour)&&(hour>=NIGHT_CLUB_OPEN_HOUR||hour<NIGHT_CLUB_CLOSE_HOUR);
}

export const CITY_NEW_YEAR_ACTIVITY="Новогодняя вечеринка";

export function cityNewYearParty(cityNow){
  if(!(cityNow instanceof Date)||!Number.isFinite(cityNow.getTime()))return null;
  const month=cityNow.getUTCMonth(),day=cityNow.getUTCDate(),hour=cityNow.getUTCHours();
  if(month===11&&day===31)return hour>=22?"gathering":"upcoming";
  if(month===0&&day===1&&hour<NIGHT_CLUB_CLOSE_HOUR)return "celebrating";
  return null;
}

export const CITY_NEW_YEAR_FRIENDS = Object.freeze([
  "a68131a1-65b5-4fcc-a948-6ac7bc136c70", // София
  "5cd10d42-9b81-401b-91f1-ac6c96bdaf64", // Алина
  "0129819b-5b1b-4509-bca6-8b4fc08f99ca", // Артём
  "b8b7189f-29d0-4f06-8a43-d91912128f5f", // Роман
]);
export const CITY_NEW_YEAR_FRIENDS_ACTIVITY = "Встреча Нового года с друзьями";

export function cityNewYearFriendsWindow(cityNow){
  const phase=cityNewYearParty(cityNow);
  if(!phase)return null;
  const year=cityNow.getUTCFullYear()-(phase==="celebrating"?1:0);
  return {startsAt:Date.UTC(year,11,31,23,30),endsAt:Date.UTC(year+1,0,1,1),zoneId:"clublounge"};
}

export function cityNewYearFriendsAt(character,cityNow){
  const slot=cityNewYearFriendsWindow(cityNow),t=cityNow?.getTime();
  return slot&&eligibleNightClubVisitor(character)&&CITY_NEW_YEAR_FRIENDS.includes(String(character.id))&&
    slot.startsAt<=t&&t<slot.endsAt?slot:null;
}

export function isCityNewYearParty(cityNow){
  const phase=cityNewYearParty(cityNow);
  return phase==="gathering"||phase==="celebrating";
}

export function eligibleNightClubVisitor(character){
  const age=String(character?.age??"").trim();
  return /^\d{1,3}$/.test(age)&&Number(age)>=18&&Number(age)<=120&&
    !["макс","max"].includes(String(character?.name||"").trim().toLocaleLowerCase("ru-RU"))&&Boolean(character?.id);
}

// Fictional game state, not an estimate of real blood alcohol or recovery.
export function readClubIntoxication(raw){
  const at=raw?.cityAtMs;
  if(!validLevel(raw?.level)||!Number.isSafeInteger(at)||at<0)return null;
  return {level:raw.level,cityAtMs:at,carryEffect:raw.carryEffect===true&&raw.level>0};
}
// Fictional recovery is tied to a confirmed completed sleep event only.
// Time skips, location reads and leaving the club do not clear this state.
export function projectClubIntoxication(raw,cityNow){
  const prior=readClubIntoxication(raw),now=cityNow instanceof Date?cityNow.getTime():NaN;
  if(!prior||!Number.isFinite(now)||now<prior.cityAtMs)return null;
  return prior;
}
export function updateClubIntoxication(raw,character,{cityNow,confirmedLocationId,confirmedDrinks=0,confirmedSleep=false}={}){
  if(!eligibleNightClubVisitor(character)||!(cityNow instanceof Date)||!Number.isSafeInteger(cityNow.getTime())||cityNow.getTime()<0)return null;
  const prior=readClubIntoxication(raw);
  if(prior&&cityNow.getTime()<prior.cityAtMs)return null;
  const current=projectClubIntoxication(raw,cityNow)||{level:0,cityAtMs:cityNow.getTime(),carryEffect:false};
  if(confirmedSleep===true)return {level:0,cityAtMs:cityNow.getTime(),carryEffect:false};
  if(!Number.isInteger(confirmedDrinks)||confirmedDrinks<0||confirmedDrinks>3)return null;
  if(!confirmedDrinks)return current;
  if(!isClubRoom(confirmedLocationId)||!isNightClubOpen(cityNow))return null;
  const level=Math.min(100,current.level+confirmedDrinks*25);
  return {level,cityAtMs:cityNow.getTime(),carryEffect:current.carryEffect||level>=40};
}

// A temporary game statistic, not consent or permission for any interaction.
// Never overwrite the owner's saved value or automatic/manual mode.
export function nightClubDesire(character,base,{confirmedLocationId,cityNow,intoxication}={}){
  const saved=readDesire(base);
  const eligible=eligibleNightClubVisitor(character);
  const current=eligible?projectClubIntoxication(intoxication,cityNow):null;
  const active=eligible&&((isClubRoom(confirmedLocationId)&&isNightClubOpen(cityNow))||Boolean(current?.carryEffect));
  return {...saved,effectiveValue:active?100:saved.value,nightClubEffect:active};
}

// Indoor navigation graph. Stall occupancy and activity are not public
// visitor data. The exit remains available after closing.
export const NIGHT_CLUB_LAYOUT=Object.freeze([
  {id:"nightclub",name:"Ночной клуб",links:["center","clubfoyer"]},
  {id:"clubfoyer",name:"Фойе",links:["nightclub","clubcloakroom","clubdance","clubhall"]},
  {id:"clubcloakroom",name:"Гардероб",links:["clubfoyer"]},
  {id:"clubdance",name:"Танцпол",links:["clubfoyer","clubbar","clublounge"]},
  {id:"clubbar",name:"Бар",links:["clubdance","clublounge"]},
  {id:"clublounge",name:"Лаунж",links:["clubdance","clubbar","clubvip","clubhall"]},
  {id:"clubvip",name:"VIP-зона",links:["clublounge"]},
  {id:"clubhall",name:"Коридор",links:["clubfoyer","clublounge","clubrestroom"]},
  {id:"clubrestroom",name:"Туалет",links:["clubhall","clubstallone","clubstalltwo","clubstallthree"]},
  {id:"clubstallone",name:"Кабинка 1",links:["clubrestroom"],private:true},
  {id:"clubstalltwo",name:"Кабинка 2",links:["clubrestroom"],private:true},
  {id:"clubstallthree",name:"Кабинка 3",links:["clubrestroom"],private:true},
].map(room=>Object.freeze({...room,links:Object.freeze(room.links)})));
export function canEnterClubRoom(from,to,cityNow){
  const destination=NIGHT_CLUB_LAYOUT.find(r=>r.id===to);
  if(!destination)return false;
  if(!destination.links.includes(from))return false;
  if(isNightClubOpen(cityNow))return true;
  // Closing must never trap the player. Permit only steps toward the exit.
  if(!isClubRoom(from))return false;
  const distance=id=>{
    const queue=[[id,0]],seen=new Set([id]);
    while(queue.length){
      const [current,steps]=queue.shift();
      if(current===NIGHT_CLUB_ID)return steps;
      for(const link of NIGHT_CLUB_LAYOUT.find(r=>r.id===current)?.links||[]){
        if(isClubRoom(link)&&!seen.has(link)){seen.add(link);queue.push([link,steps+1]);}
      }
    }
    return Infinity;
  };
  return distance(to)<distance(from);
}

// Persist only explicit, validated simulation events. The structured
// operation references a normalized event; it is not inferred from a routine.
export function advanceClubIntoxication(previous,characters,operations,events,cityStart,cityEnd){
  const next={...(previous&&typeof previous==="object"?previous:{})};
  if(!Number.isSafeInteger(cityStart)||!Number.isSafeInteger(cityEnd)||cityStart>cityEnd||!Array.isArray(operations))return next;
  const roster=new Map((characters||[]).filter(eligibleNightClubVisitor).map(c=>[String(c.id),c]));
  const validated=[];
  for(const op of operations.slice(0,20)){
    if(!op||!roster.has(String(op.character_id))||!Number.isInteger(op.event_index)||op.event_index<0)continue;
    const event=events?.[op.event_index];
    if(!event?.participant_ids?.includes(String(op.character_id))||!Number.isFinite(event.hours_ago))continue;
    const cityAt=Math.round(cityEnd-event.hours_ago*3600000);
    if(cityAt<cityStart||cityAt>cityEnd)continue;
    if(op.type==="sleep"){
      if(!/(?:поспал|выспал|проснул|после сна)/iu.test(event.description||""))continue;
    }else if(op.type==="drink"){
      if(!["clubbar","clublounge","clubdance","clubvip","nightclub"].includes(op.location_id)||!isNightClubOpen(new Date(cityAt))||
        !/(?:выпил|выпила|выпили|алкогол|коктейл|пиво|вино)/iu.test(event.description||""))continue;
      if(!Number.isInteger(op.drinks)||op.drinks<1||op.drinks>3)continue;
    }else continue;
    validated.push({...op,cityAt});
  }
  const seen=new Set();
  for(const op of validated.sort((a,b)=>a.cityAt-b.cityAt)){
    const id=String(op.character_id),key=id+"|"+op.event_index;
    if(seen.has(key))continue;seen.add(key);
    const updated=updateClubIntoxication(next[id],roster.get(id),{
      cityNow:new Date(op.cityAt),confirmedLocationId:op.location_id,
      confirmedDrinks:op.type==="drink"?op.drinks:0,confirmedSleep:op.type==="sleep"
    });
    if(updated)next[id]=updated;
  }
  return next;
}

// The holiday can change mood, never consent. Even if a drink and a sleep
// are both reported in one interval, don't infer capacity or intimacy from it.
export function allowNewYearPrivateScene(scene,{prior,characters,operations,events,cityStart,cityEnd}={}){
  if(!scene||!["ongoing","finished"].includes(scene.intimacy))return true;
  if(!Number.isSafeInteger(cityStart)||!Number.isSafeInteger(cityEnd)||cityStart>cityEnd)return true;
  const from=new Date(cityStart),to=new Date(cityEnd);
  const holidayOverlap=isCityNewYearParty(from)||isCityNewYearParty(to)||
    [from.getUTCFullYear(),to.getUTCFullYear()-1,to.getUTCFullYear()]
      .some(y=>cityStart<=Date.UTC(y,11,31,22)&&Date.UTC(y,11,31,22)<=cityEnd);
  if(!holidayOverlap)return true;
  const drinksOnly=Array.isArray(operations)?operations.filter(op=>op?.type==="drink"):[];
  const drinking=advanceClubIntoxication(prior,characters,drinksOnly,events,cityStart,cityEnd);
  return !(Array.isArray(scene.participant_ids)&&scene.participant_ids.some(id=>
    (readClubIntoxication(drinking[String(id)])?.level??0)>0));
}
