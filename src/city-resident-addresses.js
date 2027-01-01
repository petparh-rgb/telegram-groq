import {createHash} from "node:crypto";
import {isVictoriaHouseholdMember} from "./city-victoria-household.js";
import {getCityLocation,cityPlaceIdentity} from "./city-navigation.js";
import {citySofiaId} from "./city-sofia-wardrobe.js";

// This is the address register, not a position ledger or permission to enter
// an apartment. Apartment and desk IDs are stable across renames and resets
// of the story; the world and character identities are the assignment keys.
const key=v=>typeof v==="string"&&/^[a-zA-Z0-9_-]{1,80}$/u.test(v);
const hash=(...args)=>createHash("sha256").update(JSON.stringify(args)).digest("hex").slice(0,12);
const shiftProfiles=Object.freeze({
 "max-executive-assistant":["officework","Приёмная Макса"],
 "max-personal-security":["residential","Пост охраны в престижном квартале"],
 "sofia-personal-driver":["residential","Место ожидания водителя у жилого квартала"],
 "city-police-officer":["cityhall","Приёмная по вопросам общественной безопасности"],
 "city-prosecutor":["officework","Кабинет городской прокуратуры"],
 "city-judge":["officework","Кабинет городского суда"],
 "city-journalist":["officework","Редакция городских новостей"],
 "city-mayor":["cityhall","Кабинет мэра"],"city-deputy-mayor":["cityhall","Кабинет вице-мэра"],
 "city-banker":["bank","Кабинет управляющего"],"city-bank-teller":["bank","Касса"],
 "city-bank-adviser":["bank","Консультационная зона"],
 "stripclub-manager":["stripclub","Стойка администратора"],"stripclub-bartender":["stripclub","Бар клуба"],
 "stripclub-dancer-nika":["stripclub","Сцена клуба"],"stripclub-dancer-maya":["stripclub","Сцена клуба"],
 "denis_bartender":["clubbar","Барная стойка"],"nikita_dj":["clubdance","Диджейская стойка"],
 "elena_reception":["reception","Ресепшен"],"maria_barista":["cafecounter","Кофейная стойка"],
 "pavel_waiter":["resthall","Основной зал"],"kristina_shop":["mallshops","Магазин одежды"],
 "sergey_coach":["gymweights","Тренерский пост"],"mark_photographer":["officework","Фотостудия"],
 "andrey_neighbor":["officework","Архитектурное бюро"],"olga_neighbor":["officework","Студия дизайна"],
 "night-park-lika":["officework","Студия ночного радио"],"night-park-timur":["resthall","Площадка для джаза"],
});
const professions=[
 [/психолог/iu,"officework","Кабинет психолога"],[/юрист/iu,"officework","Юридический офис"],
 [/врач/iu,"officework","Медицинский кабинет"],[/программист/iu,"officework","Рабочее место разработчика"],
 [/предпринимател/iu,"officework","Офис бизнеса"],[/фотограф/iu,"officework","Фотостудия"],
 [/блогер|модель/iu,"officework","Контент-студия"],[/тренер/iu,"gymweights","Тренерский пост"],
];
const prestigeRoles=new Set(["city-mayor","city-deputy-mayor","city-banker"]);
const prestigeDistrictId="district-prestige",prestigeLabel="Престижный квартал";
const housing=(worldId,id,shared,prestige)=>{
 const districtId=prestige?prestigeDistrictId:"district-residential";
 const districtLabel=prestige?prestigeLabel:"Жилой район";
 if(shared)return {unitId:"home",buildingId:"home",locationId:"home",districtId,districtLabel,
  label:districtLabel+" · Дом Макса и Софии",
  roomIds:["homehall","homeliving","homekitchen","homebedroom","homebathroom","homebalcony"]};
 const unitId="flat-"+hash(worldId,id),block=Number.parseInt(hash(worldId,id,"block").slice(0,2),16)%4+1;
 return {unitId,buildingId:prestige?"prestige-residence":"housing-block-"+block,locationId:"residential",
  districtId,districtLabel,label:districtLabel+(prestige?" · Резиденция":" · дом "+block),
  roomIds:["hall","living","kitchen","bedroom","bathroom"].map(room=>unitId+"-"+room)};
};

export function cityResidentAddresses(worldId,person){
 const id=String(person?.id??"");
 if(!key(worldId)||!key(id)||["__proto__","constructor","prototype","__player__"].includes(id))return null;
 const profile=person?.citySchedule?.profile_key;
 const mapped=Object.hasOwn(shiftProfiles,profile)?shiftProfiles[profile]:null;
 const declared=professions.find(([rx])=>rx.test(String(person?.profession||"")));
 const schedule=person?.citySchedule,slot=schedule?.schedule_location;
 const registeredJob=/работа|работает|приём|принимает|обслуживает|ведёт|консультирует|выступает|тренировки/iu.test(String(schedule?.schedule_activity||""));
 const configured=person?.sofiaManagesBank&&id===citySofiaId?["bank","Городской банк"]:person?.sofiaOwnsAgency&&id===citySofiaId?["modelagencystudio","Модельное агентство «Линия»"]:mapped||declared?.slice(1)||(registeredJob&&getCityLocation(slot)&&!getCityLocation(slot).private?[slot,getCityLocation(slot).name]:null)||["officework","Рабочее место в деловом квартале"];
 const max=id==="max",loc=max?"businesscenteroffice":configured[0],place=cityPlaceIdentity(loc);
 if(!place||getCityLocation(loc)?.private)return null;
 const shared=max||id===citySofiaId||isVictoriaHouseholdMember(worldId,person);
 return {characterId:id,home:housing(worldId,id,shared,shared||prestigeRoles.has(person?.staffOriginalSchedule?.profile_key??person?.formerCivicSchedule?.profile_key??profile)),
  work:{id:"work-"+hash(worldId,id),buildingId:place.buildingId,roomId:place.roomId||"workroom-"+hash(loc,configured[1]),locationId:loc,
    label:max?"Кабинет Макса · Бизнес-центр":configured[1],scheduled:(person?.sofiaManagesBank===true&&id===citySofiaId)||(registeredJob&&Boolean(getCityLocation(slot)))}};
}


// Same district means neighbors, not cohabitation, consent, or a visit.
export function formatCityNeighborhood(worldId,actorId,roster){
 if(!Array.isArray(roster))return "";
 const actor=roster.find(c=>String(c?.id)===actorId);
 const home=actor&&cityResidentAddresses(worldId,actor)?.home;
 if(!home||home.districtId!==prestigeDistrictId)return "";
 const names=roster.filter(c=>String(c?.id)!==actorId&&cityResidentAddresses(worldId,c)?.home.districtId===home.districtId)
  .map(c=>String(c.name||"").replace(/[\r\n]+/gu," ").trim().slice(0,55)).filter(Boolean);
 const listed=[...new Set(names)].slice(0,8);
 return "Твой домашний район — «"+home.districtLabel+"». "+(listed.length?"Там также живут: "+listed.join(", ")+". ":"")+
  "Это только факт о соседстве: не считай его встречей, знакомством или правом войти к кому-либо домой.";
}
