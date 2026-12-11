import {projectCityPlayerInvitations} from "./city-player-invitations.js";
import {projectCreditText,readProjectFunding} from "./living-world/project-funding.js";

export const kiraProfile="max-executive-assistant";
export const kiraId="18061db0-feb5-47f2-8b84-e87becd1593b";
const clean=value=>String(value??"").replace(/[\r\n]+/gu," ").trim().slice(0,100);
const time=ms=>new Date(ms).toISOString().slice(5,16).replace("T"," в ");
export const isKira=(roster,id=kiraId)=>id===kiraId&&(roster||[]).some(c=>c.id===id&&c.citySchedule?.profile_key===kiraProfile);
export function kiraTextTopic(text){
 const t=clean(text).toLocaleLowerCase("ru-RU").replace(/ё/gu,"е");
 if(/пропущенн|кто (?:мне )?звонил|пропустил.*звон/u.test(t))return "calls";
 if(/деньг|финанс|просит|просьб|заявк|проект|вложен/u.test(t))return "projects";
 if(/календар|расписани|приглашени|встреч/u.test(t))return "calendar";
 if(/^(привет|приветик|доброе утро|добрый день|добрый вечер)[\s!.,]*$/u.test(t))return "hello";
 return null;
}
export function kiraTextReply({world,worldId,roster,cityMs,payload,assistantCalls,financeEnabled}){
 if(!isKira(roster,payload.recipient))return null;
 const names=new Map(roster.map(c=>[c.id,clean(c.name)]));
 const topic=kiraTextTopic(payload.message);
 if(topic==="hello")return {world,text:"Привет, Макс. Я на связи. Что смотрим: встречи, просьбы жителей или пропущенные?"};
 if(topic==="calendar"){
  if(/^(отмени|назначь|перенеси|подтверди)\s/iu.test(payload.message))return null;
  const upcoming=projectCityPlayerInvitations(world,roster,cityMs)
   .filter(i=>["accepted","pending"].includes(i.status)&&i.endsAt>cityMs).sort((a,b)=>a.startsAt-b.startsAt).slice(0,4);
  return {world,text:upcoming.length?"Макс, вот что в календаре:\n"+upcoming.map(i=>
   clean(i.name)+", "+clean(i.locationName)+", "+time(i.startsAt)+" · "+(i.status==="accepted"?"подтверждено":"ждёт ответа")
  ).join("\n"):"Макс, ближайших подтверждённых встреч и открытых приглашений в календаре нет."};
 }
 if(topic==="projects"){
  if(!financeEnabled)return {world,text:"Макс, сейчас список финансирования недоступен. Суммы наугад не назову."};
  const items=readProjectFunding({world,worldId,cityMs}).filter(p=>names.has(p.requesterId));
  const pending=items.filter(p=>p.status==="pending");
  const wantProgress=/итог|статус|продвига|что с|уже|выделил|оплачен/iu.test(payload.message);
  const shown=wantProgress?items.filter(p=>p.status==="funded").slice(-4):pending.slice(0,4);
  return {world,text:shown.length?(wantProgress?"В банке подтверждено финансирование:":"Макс, вот открытые просьбы:")+"\n"+shown.map(p=>
   names.get(p.requesterId)+" · "+clean(p.title)+" · "+projectCreditText(p.amount)+" игр. кр."
  ).join("\n")+(wantProgress?"\nОплата не означает, что работы уже завершены.":"\nРешение за тобой."):(wantProgress?"Подтверждённых оплат по этим заявкам в списке нет.":"Открытых просьб о финансировании сейчас нет.")};
 }
 if(topic==="calls"){
  if(!Array.isArray(assistantCalls))return {world,text:"Макс, не удалось свериться с журналом звонков. Не буду гадать."};
  const callers=assistantCalls.filter(c=>c?.status==="missed"&&c.call_type==="incoming"&&names.has(c.caller_id)).slice(0,4);
  return {world,text:callers.length?"Из недавних пропущенных, Макс: "+callers.map(c=>names.get(c.caller_id)).join(", ")+". Перезвонить можно во вкладке «Звонки».":"В доступной части журнала свежих пропущенных нет."};
 }
 return null;
}
