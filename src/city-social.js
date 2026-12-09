import {createHash} from "node:crypto";

const H=3600000, DAY=24*H, DELAY=15*60000, MAX_LIKES=160;
const uuid=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/iu;
const token=/^[a-f0-9]{32}$/u;
const stamp=n=>Number.isSafeInteger(n)&&n>=0&&n<=8640000000000000;
const digest=(...value)=>createHash("sha256").update(JSON.stringify(value)).digest("hex").slice(0,32);
const clean=(value,max=80)=>String(value??"").replace(/\s+/gu," ").trim().slice(0,max);
const spotPost=Object.freeze({
 cafe:["Кофе и передышка","Небольшая пауза посреди дня. Иногда чашка кофе работает лучше длинного списка дел."],
 restaurant:["Вечер вне дома","Дела подождут. Сегодня ужин вне дома, и такие вечера хочется повторять."],
 park:["Прогулка","Немного воздуха и тишины. В какой-то момент перестаёшь спешить и начинаешь замечать город."],
 waterfront:["У воды","У воды даже шум города становится тише. Хорошее место, чтобы перевести дух."],
 gym:["Тренировка","Движение помогает проветрить голову. Уже после тренировки мысли становятся яснее."],
 mall:["Небольшой выход","Пара небольших дел вне дома. Приятно наконец вычеркнуть их из списка."],
 cityhall:["Дела города","Хорошо, когда у жителей есть возможность поговорить о том, как меняется город."],
 bank:["День в банке","Напоминание: игровой баланс и историю операций можно посмотреть в телефоне Макса."],
});
const aliases=Object.freeze({
 cafecounter:"cafe",cafehall:"cafe",cafewindow:"cafe",cafepatio:"cafe",
 resthall:"restaurant",restterrace:"restaurant",
 parkmain:"park",parkalley:"park",parksport:"park",parkpond:"park",
 gymweights:"gym",gymcardio:"gym",reception:"gym",
 mallshops:"mall",mallfood:"mall",mallcinema:"mall"
});
const creator=Object.freeze({
 public:[
  ["Детали кадра","Свет, ткань и настроение. Иногда такой набор говорит обо мне лучше десяти подписей.","wardrobe-signature-black"],
  ["Образ дня","Сегодня голосую за простой силуэт и одну заметную деталь. А ты бы выбрал чёрный или вишнёвый?","wardrobe-ruby-asymmetric"],
  ["Город после заката","Вечерний город мне нравится за контрасты. Мягкий свет, тёмное окно и никаких лишних слов.","wardrobe-emerald-dinner"]
 ],
 mature:[
  ["Ночная редакция","Вишнёвый оттенок, приглушённый свет и подпись, которую лучше читать после заката.","wardrobe-oxblood-leather"],
  ["Между кадрами","Самый дерзкий образ не всегда самый открытый. Иногда всё решает взгляд.","wardrobe-plum-club"],
  ["После полуночи","В этом выпуске немного флирта, глубокий чёрный и много уверенности.","wardrobe-velvet-black"]
 ],
});
export function parseCitySocialLike(raw){
 if(!raw||typeof raw!=="object"||Array.isArray(raw)||Object.keys(raw).length!==2||
    typeof raw.id!=="string"||!token.test(raw.id)||typeof raw.liked!=="boolean")return null;
 return {id:raw.id,liked:raw.liked};
}
function likesOf(world){
 const value=world?.city_social_likes;
 return value?.version===1&&Array.isArray(value.ids)&&value.ids.length<=MAX_LIKES&&value.ids.every(id=>typeof id==="string"&&token.test(id))
  ? [...new Set(value.ids)] : [];
}
export function readCitySocial({world,worldId,roster,realMs,cityMs,mature=false}){
 const blank={posts:[],authors:[],creatorId:null,mature:false};
 if(typeof worldId!=="string"||!worldId||!Array.isArray(roster)||roster.length>100||!stamp(realMs)||!stamp(cityMs))return blank;
 const authors=new Map();
 for(const c of roster){
  const id=String(c?.id||""),name=clean(c?.name);
  if(!uuid.test(id)||!name||name.toLocaleLowerCase("ru-RU")==="макс"||
      !/^\d{1,3}$/u.test(String(c.age??"").trim())||Number(c.age)<18||Number(c.age)>120)continue;
  const isSofia=name.toLocaleLowerCase("ru-RU")==="софия";
  authors.set(id,{id,name,role:isSofia?"Автор • Стиль и город":clean(c.profession,70),creator:isSofia});
 }
 const sofias=[...authors.values()].filter(a=>a.creator);
 const sofia=sofias.length===1?sofias[0]:null;
 const liked=new Set(likesOf(world));
 const posts=[];
 const push=(id,characterId,at,title,text,isMature=false,look=null)=>posts.push({id,characterId,at,title,text,mature:isMature,liked:liked.has(id),...(look?{look}:{})});
 if(sofia){
  const day=Math.floor(cityMs/DAY);
  for(let ago=0;ago<3;ago++){
   const d=day-ago;
   if(d<0)break;
   for(const kind of mature===true?["mature"]:["public"]){
    const t=d*DAY+(kind==="mature"?22:10)*H;
    if(t>cityMs)continue;
    const entries=creator[kind], [title,text,look]=entries[d%entries.length];
    push(digest(worldId,sofia.id,kind,d),sofia.id,t,title,text,kind==="mature",look);
   }
  }
 }
 if(mature!==true){
  const known=new Set(), recent=new Map();
  const journal=world?.living_world_execution?.journal;
  const arrivals=(Array.isArray(journal)?journal.slice(-128):[]).filter(row=>{
   if(!row||row.type!=="arrive"||row.worldId!==worldId||typeof row.id!=="string"||!/^lw-\d+$/u.test(row.id)||
       !authors.has(row.actorId)||!stamp(row.cityMs)||row.cityMs>cityMs)return false;
   const recorded=Date.parse(row.recordedAt||"");
   return Number.isFinite(recorded)&&recorded<=realMs-DELAY&&realMs-recorded<=7*DAY;
  }).sort((a,b)=>b.cityMs-a.cityMs);
  for(const row of arrivals){
   const topic=Object.hasOwn(aliases,row.locationId)?aliases[row.locationId]:row.locationId;
   if(!Object.hasOwn(spotPost,topic)||known.has(row.id))continue;
   // The resident's post contains no original journal text, private route,
   // exact arrival location, companion names, or live coordinates.
   const last=recent.get(row.actorId);
   if(last!==undefined&&last-row.cityMs<6*H)continue;
   known.add(row.id);recent.set(row.actorId,row.cityMs);
   const [title,text]=spotPost[topic];
   const author=authors.get(row.actorId);
   // Moving game time forward does not erase the feed. Keep original
   // dates and label older material instead of announcing a fresh arrival.
   const displayTitle=cityMs-row.cityMs>7*DAY?"Из архива: "+title:title;
   push(digest(worldId,row.id,row.actorId),row.actorId,row.cityMs,displayTitle,
    author.creator&&topic==="cafe"?"Маленькая передышка в городе. Иногда для хорошего кадра хватает чашки кофе и света из окна.":text);
   if(known.size>=24)break;
  }
 }
 return {
  creatorId:sofia?.id??null,mature:mature===true,
  authors:[...authors.values()].filter(a=>a.id===sofia?.id||posts.some(p=>p.characterId===a.id))
    .sort((a,b)=>Number(b.id===sofia?.id)-Number(a.id===sofia?.id)||a.name.localeCompare(b.name,"ru")),
  posts:posts.sort((a,b)=>b.at-a.at||a.id.localeCompare(b.id)).slice(0,28)
 };
}
export function changeCitySocialLike(params,action){
 const parsed=parseCitySocialLike(action);
 if(!parsed||!readCitySocial(params).posts.some(post=>post.id===parsed.id))return null;
 const old=likesOf(params.world),has=old.includes(parsed.id);
 if(has===parsed.liked)return {changed:false,liked:has};
 return {changed:true,liked:parsed.liked,value:{version:1,ids:parsed.liked?[...old,parsed.id].slice(-MAX_LIKES):old.filter(id=>id!==parsed.id)}};
}
