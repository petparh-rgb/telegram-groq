import {projectCityPlayerInvitations} from "./city-player-invitations.js";
import {projectCreditText,readProjectFunding} from "./living-world/project-funding.js";

export const kiraProfile="max-executive-assistant";
export const kiraId="18061db0-feb5-47f2-8b84-e87becd1593b";
const clean=value=>String(value??"").replace(/[\r\n]+/gu," ").trim().slice(0,100);
const time=ms=>new Date(ms).toISOString().slice(5,16).replace("T"," в ");
export const isKira=(roster,id=kiraId)=>id===kiraId&&(roster||[]).some(c=>c.id===id&&c.citySchedule?.profile_key===kiraProfile);
export function kiraTextTopic(text){
 const t=clean(text).toLocaleLowerCase("ru-RU").replace(/ё/gu,"е");
 if(/пропущенн|звонил|звон(?:ок|ки|ков|ке|ку)|перезвон|личн.*переписк|личн.*сообщен/u.test(t))return "personal";
 if(/деньг|финанс|просит|просьб|заявк|проект|вложен/u.test(t))return "projects";
 if(/календар|расписани|приглашени|встреч/u.test(t))return "calendar";
 if(/^(привет|приветик|доброе утро|добрый день|добрый вечер)[\s!.,]*$/u.test(t))return "hello";
 return null;
}
export function kiraTextReply({world,worldId,roster,cityMs,payload,financeEnabled}){
 if(!isKira(roster,payload.recipient))return null;
 const names=new Map(roster.map(c=>[c.id,clean(c.name)]));
 const topic=kiraTextTopic(payload.message);
 if(topic==="hello")return {world,text:"Привет, Макс. Я на связи. Что смотрим: наши рабочие встречи или просьбы по проектам?"};
 if(topic==="personal")return {world,text:"Макс, твои личные переписки и звонки я не просматриваю. Могу помочь с рабочими вопросами."};
 if(topic==="calendar"){
  if(/^(отмени|назначь|перенеси|подтверди)\s/iu.test(payload.message))return null;
  const upcoming=projectCityPlayerInvitations(world,roster,cityMs)
   .filter(i=>i.characterId===kiraId&&["accepted","pending"].includes(i.status)&&i.endsAt>cityMs).sort((a,b)=>a.startsAt-b.startsAt).slice(0,4);
  return {world,text:upcoming.length?"Макс, вот что в календаре:\n"+upcoming.map(i=>
   clean(i.name)+", "+clean(i.locationName)+", "+time(i.startsAt)+" · "+(i.status==="accepted"?"подтверждено":"ждёт ответа")
  ).join("\n"):"Макс, у нас с тобой пока нет подтверждённых встреч или открытых приглашений."};
 }
 if(topic==="projects"){
  if(!financeEnabled)return {world,text:"Макс, сейчас список финансирования недоступен. Суммы наугад не назову."};
  const items=readProjectFunding({world,worldId,cityMs}).filter(p=>names.has(p.requesterId));
  const pending=items.filter(p=>p.status==="pending");
  const wantProgress=/итог|статус|продвига|что с|уже|выделил|оплачен/iu.test(payload.message);
  const shown=wantProgress?items.filter(p=>p.status==="funded"||p.institutionId&&p.status==="declined").slice(-4):pending.slice(0,4);
  const pair=!wantProgress&&shown.length===2&&shown.every(p=>p.institutionId&&p.requesterId===kiraId)?shown:null;
  return {world,...(pair?{replyRef:"project-pair:"+pair.map(p=>p.id).join(":")}:{}),text:shown.length?(wantProgress?"В банке подтверждено финансирование:":"Макс, вот открытые просьбы:")+"\n"+shown.map(p=>
   (p.institution||names.get(p.requesterId))+" · "+clean(p.title)+" · "+projectCreditText(wantProgress?(p.maxContribution??p.amount):p.amount)+" игр. кр."+(p.outcomeLabel?" · "+p.outcomeLabel+(p.outcomeText?": "+p.outcomeText:""):p.urgency?" · "+p.urgency:"")
  ).join("\n")+(wantProgress?"\nОплата не означает, что работы уже завершены.":pair?"\nЧтобы оплатить обе, напиши «одобряю обе заявки»; для одной назови учреждение.":"\nРешение за тобой."):(wantProgress?"Подтверждённых оплат по этим заявкам в списке нет.":"Открытых просьб о финансировании сейчас нет.")};
 }
 return null;
}
