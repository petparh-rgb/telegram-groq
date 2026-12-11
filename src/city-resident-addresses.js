import {createHash} from "node:crypto";
import {getCityLocation,cityPlaceIdentity} from "./city-navigation.js";
import {citySofiaId} from "./city-sofia-wardrobe.js";

// This is the address register, not a position ledger or permission to enter
// an apartment. Apartment and desk IDs are stable across renames and resets
// of the story; the world and character identities are the assignment keys.
const key=v=>typeof v==="string"&&/^[a-zA-Z0-9_-]{1,80}$/u.test(v);
const hash=(...args)=>createHash("sha256").update(JSON.stringify(args)).digest("hex").slice(0,12);
const shiftProfiles=Object.freeze({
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
const housing=(worldId,id,shared)=>{
 if(shared)return {unitId:"home",buildingId:"home",locationId:"home",label:"Дом Макса и Софии",
  roomIds:["homehall","homeliving","homekitchen","homebedroom","homebathroom","homebalcony"]};
 const unitId="flat-"+hash(worldId,id),block=Number.parseInt(hash(worldId,id,"block").slice(0,2),16)%4+1;
 return {unitId,buildingId:"housing-block-"+block,locationId:"residential",label:"Жилой район · дом "+block,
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
 const configured=mapped||declared?.slice(1)||(registeredJob&&getCityLocation(slot)&&!getCityLocation(slot).private?[slot,getCityLocation(slot).name]:null)||["officework","Рабочее место в деловом квартале"];
 const max=id==="max",loc=max?"officework":configured[0],place=cityPlaceIdentity(loc);
 if(!place||getCityLocation(loc)?.private)return null;
 return {characterId:id,home:housing(worldId,id,max||id===citySofiaId),
  work:{id:"work-"+hash(worldId,id),buildingId:place.buildingId,roomId:place.roomId||"workroom-"+hash(loc,configured[1]),locationId:loc,
    label:max?"Офис Макса":configured[1],scheduled:registeredJob&&Boolean(getCityLocation(slot))}};
}
