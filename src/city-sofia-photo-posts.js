import {citySofiaId} from "./city-sofia-wardrobe.js";
import {cityClockPending,readCityClock} from "./city-clock.js";
import {readSofiaPhotoInterest,sofiaPublishedPhotoId} from "./city-sofia-social-influence.js";

const H=3600000, MIN=60000, DAY=24*H, MAX=32;
const canStamp=n=>Number.isSafeInteger(n)&&n>=0&&n<=8640000000000000;
const draft=(mature,topic,title,text)=>Object.freeze({mature,topic,title,text,draft:true});
const outfit=(mature,topic,title,text,look,locations)=>Object.freeze({mature,topic,title,text,look:"wardrobe-"+look,locations:Object.freeze(locations)});
const photos=Object.freeze({
 "bookshop":draft(false,"book","Из черновиков: книжный","У этого кадра почти слышно, как шелестят страницы. Долго держала его в черновиках. Что у вас сейчас на тумбочке?"),
 "park-bench":draft(false,"park","Из черновиков: парк","Нашла кадр с лавочкой. Мне нравится, что тут всё как есть: влажный парк, растрёпанные волосы и никакой спешки."),
 "late-piano":draft(true,"fashion-night","Из черновиков: у пианино","Почему-то этот тихий кадр кажется мне смелее всех постановочных. Решила оставить его здесь."),
 "back-home":draft(true,"fashion-night","Из черновиков: после вечера","Этот кадр нравится больше тех, где я стою по стойке смирно и делаю вид, что никуда не тороплюсь."),
 "sofia-photo-cardigan":outfit(false,"cafe","Вариант к кофе","Мысль после кафе: кардиган, который можно накинуть не глядя, спасает половину гардероба. Вот мой вариант.", "v2-everyday-milk-cardigan",["cafe","cafehall","cafewindow","cafecounter","cafepatio"]),
 "sofia-photo-terrace":outfit(false,"cafe","Серый, который не скучный","После кафе захотелось собрать что-то простое. Здесь весь фокус в мягком сером, без заметных украшений.", "v2-everyday-grey-terrace",["cafe","cafehall","cafewindow","cafepatio"]),
 "sofia-photo-linen":outfit(false,"waterfront","Ветер и лён","После набережной снова думаю про лён. Красиво, даже когда воротник решает жить отдельно от тебя.", "v2-summer-linen",["waterfront"]),
 "sofia-photo-workout":outfit(false,"gym","На зал без раздумий","После захода в зал снова оценила комплекты, про которые не надо думать. Чёрный верх, чёрные легинсы, и можно собираться.", "v2-sport-black",["gym","gymweights","gymcardio"]),
 "sofia-photo-denim":outfit(false,"park","На длинный круг","После парка пришла мысль: зачем усложнять, если джинсовые шорты и простой топ уже сочетаются. Сохранила себе такую идею.", "v2-everyday-denim",["park","parkmain","parkalley","parkpond"]),
 "sofia-photo-floral":outfit(false,"park","Одно платье и всё","После парка потянуло на цветы, но не в вазу. У платья с таким рисунком хорошо то, что больше можно ничего не подбирать.", "v2-summer-floral",["park","parkmain","parkalley","parkpond"]),
 "sofia-photo-plum":outfit(true,"fashion-night","Сливовый вечер","После ресторана поймала себя на мысли: если платье сливовое, губы можно оставить спокойными. Мне так даже больше нравится.", "v2-evening-plum",["restaurant","resthall","restterrace"]),
 "sofia-photo-red":outfit(true,"fashion-night","Алый и без извинений","Из идей после ресторана: раз уж красный, то настоящий красный. Захотелось оставить кадр без фильтра, всё и так видно.", "v2-evening-red-mini",["restaurant","resthall","restterrace"]),
 "sofia-photo-cobalt":outfit(true,"fashion-night","Кобальт","После ресторана захотелось достать это фото из черновиков. У кобальта весь цвет сразу, а у платья самая интересная деталь сзади.", "v2-evening-cobalt",["restaurant","resthall","restterrace"]),
});
export const isSofiaPhotoWardrobeScene=scene=>Object.hasOwn(photos,scene)&&Boolean(photos[scene].look);
export const sofiaPhotoLook=scene=>isSofiaPhotoWardrobeScene(scene)?photos[scene].look:null;
export const sofiaPhotoCopy=scene=>Object.hasOwn(photos,scene)?photos[scene]:null;
const draftKeys=Object.keys(photos).filter(key=>photos[key].draft);
const looks=Object.values(photos).filter(p=>p.look).map(p=>p.look);
export async function rosterSofiaPhotoAssets(db,worldId){
 const [rows,wardrobe]=await Promise.all([
  db("city_social_art",{world_id:"eq."+worldId,scene_key:"in.("+draftKeys.join(",")+")",
   select:"world_id,scene_key,published_at_city",limit:String(draftKeys.length+1)}),
  db("city_sofia_wardrobe",{world_id:"eq."+worldId,look:"in.("+looks.join(",")+")",select:"world_id,look",limit:String(looks.length+1)}),
 ]);
 const assets=new Map();
 if(Array.isArray(rows)&&rows.length<=draftKeys.length)
  for(const row of rows)if(row?.world_id===worldId&&draftKeys.includes(row.scene_key)){
   const scheduledAt=Date.parse(row.published_at_city||"");assets.set(row.scene_key,canStamp(scheduledAt)?scheduledAt:null);
  }
 if(Array.isArray(wardrobe)&&wardrobe.length<=looks.length){
  const approved=new Set(wardrobe.filter(row=>row?.world_id===worldId&&looks.includes(row.look)).map(row=>row.look));
  for(const [scene,copy] of Object.entries(photos))if(approved.has(copy.look))assets.set(scene,null);
 }
 return assets;
}
function readLedger(world,worldId){
 const s=world?.city_sofia_photo_posts;
 if(s==null)return null;
 if(s.version!==1||s.worldId!==worldId||!canStamp(s.startedAt)||!canStamp(s.checkedAt)||!Array.isArray(s.posts)||s.posts.length>MAX||
    new Set(s.posts.map(p=>p?.scene)).size!==s.posts.length||
    !s.posts.every(p=>Boolean(sofiaPhotoCopy(p?.scene))&&canStamp(p.at)&&canStamp(p.realAt)&&
      (photos[p.scene].draft?p.arrivalId==null:/^lw-\d+$/u.test(p.arrivalId||""))))return null;
 return s;
}
export function readSofiaPhotoPosts(world,worldId,cityMs,mature){
 const s=readLedger(world,worldId);
 return {startedAt:s?.startedAt??null,posts:(s?.posts||[]).filter(p=>p.at<=cityMs&&photos[p.scene].mature===mature)};
}
export function readSofiaPublicPhotoTopics(world,worldId,cityMs){
 return readSofiaPhotoPosts(world,worldId,cityMs,false).posts.map(entry=>{
   const copy=photos[entry.scene];
   return {id:sofiaPublishedPhotoId({worldId,entry,copy}),topic:copy.topic,at:entry.at};
 });
}
export function sofiaPhotoWorkDue(world,worldId,realMs){
 if(!canStamp(realMs)||cityClockPending(world)||readCityClock(world?.city_clock)?.paused)return false;
 const s=readLedger(world,worldId);
 if(world?.city_sofia_photo_posts!=null&&!s)return false;
 return !s||realMs-s.checkedAt>=15*MIN;
}
export const hasSofiaPhotoAuthor=roster=>Array.isArray(roster)&&roster.some(c=>
 String(c?.id)===citySofiaId&&String(c.name||"").trim().toLowerCase()==="софия"&&
 /^\d{1,3}$/u.test(String(c.age))&&Number(c.age)>=18&&Number(c.age)<=120);
export function advanceSofiaPhotoPosts({world,worldId,roster,assets,realMs,cityMs}={}){
 if(typeof worldId!=="string"||!worldId||!Array.isArray(roster)||!(assets instanceof Map)||!assets.size||
    !canStamp(cityMs)||!sofiaPhotoWorkDue(world,worldId,realMs))return world;
 if(!hasSofiaPhotoAuthor(roster)||world.per_character?.[citySofiaId]?.living_world_vacation_id)return world;
 const previous=readLedger(world,worldId);
 const old=previous?.posts||[];
 const startedAt=previous?.startedAt??cityMs;
 const updated=[...old],used=new Set(old.map(p=>p.scene)),usedArrivals=new Set(old.map(p=>p.arrivalId).filter(Boolean));
 const journal=world?.living_world_execution?.journal;
 const arrivals=(Array.isArray(journal)?journal.slice(-128):[]).filter(r=>{
   const recorded=Date.parse(r?.recordedAt||"");
   return r?.type==="arrive"&&r.worldId===worldId&&r.actorId===citySofiaId&&/^lw-\d+$/u.test(r.id||"")&&
      canStamp(r.cityMs)&&r.cityMs<=cityMs&&cityMs-r.cityMs<=30*H&&Number.isFinite(recorded)&&
      realMs-recorded>=15*MIN&&realMs-recorded<=3*DAY&&!usedArrivals.has(r.id);
 }).sort((a,b)=>b.cityMs-a.cityMs);
 // A post is editorial, not proof she wore this outfit. The caption refers
 // only to a verified public arrival or explicitly to a saved draft.
 const hour=Math.floor(cityMs/H)%24;
 for(const mature of [false,true]){
   if(mature&&hour<20&&hour>=2)continue;
   const last=old.filter(p=>photos[p.scene].mature===mature).at(-1);
   if(last&&(cityMs-last.at<(mature?22:14)*H||realMs-last.realAt<30*MIN))continue;
   const edition=Object.keys(photos).filter(scene=>photos[scene].mature===mature&&assets.has(scene)&&!used.has(scene)&&
     (!photos[scene].draft||assets.get(scene)==null||assets.get(scene)>startedAt));
   let pick=null,arrival=null;
   if(last||edition.every(scene=>!photos[scene].draft)){
    const interest=mature?null:readSofiaPhotoInterest({world,worldId,cityMs,photos:readSofiaPublicPhotoTopics(world,worldId,cityMs)})[0];
    const candidates=arrivals.filter(row=>!usedArrivals.has(row.id)&&(!last||row.cityMs>last.at)).flatMap(row=>
     edition.filter(scene=>photos[scene].locations?.includes(row.locationId)).map(scene=>({scene,row})));
    const lead=(interest&&candidates.find(c=>photos[c.scene].topic===interest.topic))||candidates[0];
    if(lead){pick=lead.scene;arrival=lead.row.id;}
   }
   if(!pick)pick=edition.find(scene=>photos[scene].draft);
   if(!pick)continue;
   updated.push({scene:pick,at:cityMs,realAt:realMs,arrivalId:arrival});
   if(arrival)usedArrivals.add(arrival);
   // No initial dump when opening a city that already contains old drafts.
   break;
 }
 if(!previous&&!updated.length)return world;
 return {...world,city_sofia_photo_posts:{version:1,worldId,startedAt,checkedAt:realMs,posts:updated.slice(-MAX)}};
}
