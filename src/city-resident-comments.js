import {createHash} from "node:crypto";

const H=3600000, MAX=192;
const voices=new Map([
 ["алина",0],["анна",0],["дарья",0],["вера ланская",0],
 ["софия",1],["виктория",1],["лика ветрова",1],
 ["артём",2],["влад",2],["роман",2],["константин мельников",2],
]);
const copy=Object.freeze({
 cafe:["А у окна столики ещё свободны? Мне там уютнее всего.","У окна и с кружкой в руках. Всё, у меня появился план на вечер.","Если там тихо, уже хороший повод зайти."],
 restaurant:["Меня всегда интересует одно: что там на десерт?","Поддерживаю чтение меню с последней страницы.","Хороший повод отложить телефон до конца ужина."],
 park:["К пруду или по аллеям? Хочется немного пройтись.","Сухая лавочка в парке заслуживает отдельной отметки на карте.","Для короткой прогулки и правда удобное место."],
 waterfront:["Хочется так же пройтись у воды. Главное прихватить шарф.","На набережную без заколки я больше не рискую.","Туда лучше взять куртку, даже если в центре тепло."],
 gym:["Напомни, когда в зале обычно посвободнее?","Прийти в зал уже половина тренировки. Вторую пока не считаем.","Убрать телефон в шкафчик до разминки. Рабочий план."],
 mall:["Кстати, где в ТЦ лучше посмотреть открытки?","Зайти в ТЦ за одной вещью и выйти с одной. Хочу научиться.","Я бы начал со списка. И с нужного входа."],
 cityhall:["Хорошо бы ещё указать, в какой кабинет идти с вопросами.","Номер кабинета, пожалуйста. С дверями я уже однажды запуталась.","А часы приёма где посмотреть?"],
 bank:["Записать вопросы заранее правда хорошая идея.","Главное не забыть бумажку с вопросами дома.","Если что-то неясно, лучше переспросить у стойки."],
 home:["Красивый момент. Иногда и правда достаточно просто постоять у окна.","Задёрнуть штору и зависнуть у окна. Знакомый план на вечер.","Вечером у окна всегда тише, чем днём."],
 book:["А что на открытке? Теперь и мне интересно.","Открытка в книжке интереснее любого спойлера.","Я бы поискал подпись на обороте."],
 gift:["Здорово, когда подарок действительно в радость.","Теперь самое приятное: придумать, как его первым делом использовать.","Вот это сюрприз. Пусть пригодится."],
 drive:["В следующий раз можно выбрать маршрут вдоль воды.","Первую поездку всегда хочется чуть-чуть продлить.","Пусть дальше будут хорошие дороги."],
 shopping:["Что-нибудь интересное нашли? Любопытно.","Поход за покупками без списка тоже считается прогулкой.","Неплохой повод выбраться в центр."],
});
const idPattern=/^[a-f0-9]{32}$/u;
const actorPattern=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/iu;
const cityTime=n=>Number.isSafeInteger(n)&&n>=0;
const digest=(...bits)=>createHash("sha256").update(JSON.stringify(bits)).digest("hex").slice(0,32);
function people(roster){
 const residents=new Map();
 for(const p of roster??[]){
   const key=String(p?.id??""),name=String(p?.name??"").replace(/\s+/gu," ").trim().slice(0,80),age=String(p?.age??"");
   if(actorPattern.test(key)&&name&&name.toLowerCase()!=="макс"&&/^\d{1,3}$/u.test(age)&&+age>=18&&+age<=120)residents.set(key,name);
 }
 return residents;
}
function read(world,worldId){
 const raw=world?.city_social_resident_comments;
 if(!raw)return [];
 if(raw.version!==1||raw.worldId!==worldId||!Array.isArray(raw.items)||raw.items.length>MAX||
    raw.items.some(r=>!r||!idPattern.test(r.id)||!idPattern.test(r.postId)||!actorPattern.test(r.actorId)||
      !["public","news"].includes(r.mode)||!cityTime(r.at)||typeof r.text!=="string"||!r.text||r.text.length>160))return null;
 return raw.items;
}
export function residentSocialCommentDue(world,worldId,cityMs){
 const rows=read(world,worldId);
 return rows!==null&&cityTime(cityMs)&&(!rows.length||Math.max(...rows.map(r=>r.at))+45*60_000<=cityMs);
}
export function readResidentSocialComments(posts,{world,worldId,roster,mode,cityMs}){
 if(mode!=="public"&&mode!=="news")return posts;
 const rows=read(world,worldId);
 if(!rows?.length)return posts;
 const authors=people(roster);
 return posts.map(p=>{
   const added=rows.filter(r=>r.mode===mode&&r.postId===p.id&&r.at<=cityMs&&authors.has(r.actorId))
     .map(r=>({id:r.id,author:authors.get(r.actorId),text:r.text}));
   return added.length?{...p,comments:[...added,...(p.comments??[])]}:p;
 });
}
export function advanceResidentSocialComments({world,worldId,roster,publicPosts,newsPosts,cityMs,skipActors=[]}){
 if(!residentSocialCommentDue(world,worldId,cityMs))return null;
 const previous=read(world,worldId),authors=people(roster),excluded=new Set(skipActors);
 const rows=[...previous],chosen=new Set();
 const pickActor=(post,mode)=>{
   const prior=rows.filter(r=>r.mode===mode&&r.postId===post.id);
   const nearbyAuthor=authors.get(post.characterId)?.toLowerCase()==="софия";
   const candidates=[...authors].filter(([id])=>id!==post.characterId&&!excluded.has(id)&&!chosen.has(id)&&
     !prior.some(r=>r.actorId===id)&&!rows.some(r=>r.actorId===id&&r.at>cityMs-3*H))
     .map(([id,name])=>{
       const base=voices.get(name.toLowerCase())??(parseInt(digest(id).slice(0,6),16)%3);
       const options=copy[post.discussionTopic];
       const ordered=[options[base],...options.filter((_,i)=>i!==base)];
       const text=ordered.find(line=>!prior.some(r=>r.text===line)&&!rows.some(r=>r.text===line&&r.at>cityMs-8*H));
       return {id,name,text,score:digest(worldId,post.id,id)};
     }).filter(p=>p.text);
   candidates.sort((a,b)=>Number(nearbyAuthor&&["алина","виктория"].includes(b.name.toLowerCase()))-
     Number(nearbyAuthor&&["алина","виктория"].includes(a.name.toLowerCase()))||a.score.localeCompare(b.score));
   return candidates[0];
 };
 for(const [mode,posts] of [["public",publicPosts],["news",newsPosts]]){
   const pool=(posts??[]).filter(p=>{
     if(!idPattern.test(p?.id)||p.mature===true||!Object.hasOwn(copy,p.discussionTopic))return false;
     const prior=rows.filter(r=>r.mode===mode&&r.postId===p.id);
     if(p.at===null)return mode==="news"&&!prior.length;
     return cityTime(p.at)&&cityMs-p.at>=20*60_000&&cityMs-p.at<=72*H&&
       prior.length<2&&(!prior.length||cityMs-prior.at(-1).at>=3*H);
   }).sort((a,b)=>(b.at??-1)-(a.at??-1));
   for(const post of pool){
     const actor=pickActor(post,mode);
     if(!actor)continue;
     rows.push({id:digest(worldId,mode,post.id,actor.id),postId:post.id,mode,actorId:actor.id,text:actor.text,at:cityMs});
     chosen.add(actor.id);
     break;
   }
 }
 return chosen.size?{version:1,worldId,items:rows.slice(-MAX)}:null;
}
