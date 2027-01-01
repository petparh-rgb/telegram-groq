import {readBackgroundEngagement} from "./city-background-engagement.js";
import {citySofiaId} from "./city-sofia-wardrobe.js";
import {projectSofiaInterviewSocial} from "./living-world/sofia-interview-reaction.js";
import {sofiaPublishedPhotoId} from "./city-sofia-social-influence.js";
import {readSofiaPhotoPosts,sofiaPhotoCopy,sofiaPhotoFeedScene} from "./city-sofia-photo-posts.js";
import {readCityVenueIncidentWitnessPosts} from "./city-venue-life.js";
import {readResidentSocialComments} from "./city-resident-comments.js";
import {addCitySocialComments,changeCitySocialComment} from "./city-social-comments.js";
import {readCityNews} from "./city-news.js";
import {createHash} from "node:crypto";
import {residentSocialCopy,sofiaSocialCopy,extraSofiaSocialCopy,extraSofiaSocialKeys} from "./city-social-copy.js";

import {giftSocialCopy,giftSocialMedia,readGiftSocialPosts} from "./city-social-gifts.js";
import {readAssetRegistry} from "./living-world/property-assets.js";
const H=3600000, DAY=24*H, DELAY=15*60000, MAX_LIKES=160;
const uuid=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/iu;
const token=/^[a-f0-9]{32}$/u;
const stamp=n=>Number.isSafeInteger(n)&&n>=0&&n<=8640000000000000;
const digest=(...value)=>createHash("sha256").update(JSON.stringify(value)).digest("hex").slice(0,32);
const clean=(value,max=80)=>String(value??"").replace(/\s+/gu," ").trim().slice(0,max);
const aliases=Object.freeze({
 cafecounter:"cafe",cafehall:"cafe",cafewindow:"cafe",cafepatio:"cafe",
 resthall:"restaurant",restterrace:"restaurant",restlobby:"restaurant",restbar:"restaurant",
 parkmain:"park",parkalley:"park",parksport:"park",parkpond:"park",parkfountain:"park",parklake:"park",parkbenches:"park",parkgarden:"park",
 gymweights:"gym",gymcardio:"gym",gymstudio:"gym",reception:"gym",
 mallshops:"mall",mallfood:"mall",mallcinema:"mall",mallatrium:"mall",
 waterwalk:"waterfront",waterpier:"waterfront",waterview:"waterfront",waterbenches:"waterfront",waterbeach:"waterfront",
 officelobby:"office",officework:"office",officebreak:"office",
 centersquare:"center",centerstreet:"center",centerstop:"center",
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
const MAX_RETAINED_POSTS=64;
function retainedResidentPosts(world,worldId){
 const raw=world?.city_social_retained_posts;
 if(raw?.version!==1||raw.worldId!==worldId||!Array.isArray(raw.items)||raw.items.length>MAX_RETAINED_POSTS)return [];
 return raw.items.filter(p=>token.test(p?.id)&&uuid.test(p.characterId)&&stamp(p.at)&&
   typeof p.title==="string"&&p.title.length<=120&&typeof p.text==="string"&&p.text.length<=800&&
   (p.discussionTopic==null||/^[a-z-]{1,32}$/u.test(p.discussionTopic)));
}
function engagedPublicIds(world,worldId){
 const ids=new Set(likesOf(world));
 for(const field of ["city_social_comments","city_social_resident_comments"]){
  const ledger=world?.[field];
  if(ledger?.version!==1||ledger.worldId!==worldId||!Array.isArray(ledger.items)||ledger.items.length>384)continue;
  for(const row of ledger.items)if(row?.mode==="public"&&token.test(row.postId))ids.add(row.postId);
 }
 return ids;
}

// Copy only the already visible public projection of an engaged post before
// its movement evidence rolls out. Comments remain in the original ledgers.
export function retainEngagedResidentPosts({world,worldId,roster,realMs,cityMs,evicted=[]}={}){
 const engaged=engagedPublicIds(world,worldId);
 const source=new Set(evicted.filter(e=>e?.type==="arrive"&&e.worldId===worldId&&uuid.test(e.actorId)&&
   /^lw-\d+$/u.test(e.id)).map(e=>digest(worldId,e.id,e.actorId)).filter(id=>engaged.has(id)));
 if(!source.size)return world;
 const previous=retainedResidentPosts(world,worldId);
 const saved=new Set(previous.map(p=>p.id));
 const fresh=readCitySocial({world,worldId,roster,realMs,cityMs,includeDiscussionTopics:true}).posts.filter(p=>
   source.has(p.id)&&!saved.has(p.id)&&!p.scene&&!p.giftArt).map(p=>({
     id:p.id,characterId:p.characterId,at:p.at,title:p.title.replace(/^Из архива: /u,""),text:p.text,
     ...(p.discussionTopic?{discussionTopic:p.discussionTopic}:{}),
   }));
 if(!fresh.length)return world;
 const items=[...previous,...fresh].sort((a,b)=>a.at-b.at||a.id.localeCompare(b.id)).slice(-MAX_RETAINED_POSTS);
 return {...world,city_social_retained_posts:{version:1,worldId,items}};
}
// Public editorial copy uses the full given name, not the private nickname.
const publicMaxName=Object.freeze({Макс:"Максим",Макса:"Максима",Максу:"Максиму",Максом:"Максимом",Максе:"Максиме"});
const newsroomName=value=>typeof value==="string"?value.replace(/(?<![\p{L}\p{N}_])Макс(?:ом|а|у|е)?(?![\p{L}\p{N}_])/gu,name=>publicMaxName[name]??name):value;
export function readCitySocial({world,worldId,roster,realMs,cityMs,mature=false,news=false,extraPublications=[],availableGiftScenes,includeDiscussionTopics=false,includeBackgroundEngagement=false}){
 const blank={posts:[],authors:[],creatorId:null,mature:false};
 if(typeof worldId!=="string"||!worldId||!Array.isArray(roster)||roster.length>100||!stamp(realMs)||!stamp(cityMs))return blank;
 const liked=new Set(likesOf(world)),mode=news?"news":mature===true?"mature":"public";
 const editorial=!mature||news?projectSofiaInterviewSocial({world,worldId,roster,cityMs}):[];
 const collect=posts=>{
  const result=readResidentSocialComments(addCitySocialComments(posts,world,worldId,mode),{world,worldId,roster,mode,cityMs});
  if(includeDiscussionTopics)return result;
  return result.map(({discussionTopic,...post})=>{
   const background=includeBackgroundEngagement?readBackgroundEngagement({...post,discussionTopic},{worldId,mode,cityMs}):null;
   return background?{...post,background}:post;
  });
 };
 if(news){
  const feed=readCityNews({world,worldId,roster,cityMs,id:digest,liked});
  return {...feed,posts:collect(feed.posts).map(raw=>{
   const p={...raw,title:newsroomName(raw.title),text:newsroomName(raw.text)};
   const reply=editorial.find(r=>r.mode==="comment"&&r.postId===p.id);
   return reply?{...p,comments:[{id:reply.id,author:"София",text:reply.text},...(p.comments??[])]}:p;
  })};
 }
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
 const posts=[];
 const photoArrivals=new Set();
 const push=(id,characterId,at,title,text,isMature=false,scene=null,giftArt=null,discussionTopic=null)=>posts.push({id,characterId,at,title,text,mature:isMature,liked:liked.has(id),...(discussionTopic?{discussionTopic}:{}),...(scene?{scene}:{}),...(giftArt?{giftArt}:{})});
 if(sofia){
  const kind=mature===true?"mature":"public";
  const publicationHour=10*H; // mature unrestricted
  const newPhotos=readSofiaPhotoPosts(world,worldId,cityMs,mature===true);
  const day=Math.floor((Math.min(cityMs,newPhotos.startedAt??cityMs)-publicationHour)/DAY);
  for(let ago=0;ago<3;ago++){
   const d=day-ago;
   if(d<0)break;
   const t=d*DAY+publicationHour;
   const entries=sofiaSocialCopy[kind], [title,text,,scene]=entries[d%entries.length];
   push(digest(worldId,sofia.id,kind,d),sofia.id,t,title,text,kind==="mature",scene,null,({"cafe-window":"cafe","restaurant-evening":"restaurant","home-window":"home"})[scene]);
  }
  const seenSpecials=new Set();
  for(const entry of newPhotos.posts){
   const copy=sofiaPhotoCopy(entry.scene);
   if(copy.draft)seenSpecials.add(entry.scene);
   if(entry.arrivalId)photoArrivals.add(entry.arrivalId);
   const id=sofiaPublishedPhotoId({worldId,entry,copy,actorId:sofia.id});
   push(id,sofia.id,entry.at,copy.title,copy.text,copy.mature,sofiaPhotoFeedScene(entry.scene),null,copy.topic);
  }
  for(const entry of Array.isArray(extraPublications)?extraPublications.slice(0,extraSofiaSocialKeys.length):[]){
   const copy=extraSofiaSocialCopy(entry?.scene);
   if(!copy||copy.mature!==(mature===true)||!stamp(entry.at)||entry.at>cityMs||seenSpecials.has(entry.scene))continue;
   seenSpecials.add(entry.scene);
   push(digest(worldId,sofia.id,"special",entry.scene),sofia.id,entry.at,copy.title,copy.text,copy.mature,entry.scene,null,({"bookshop":"book","park-bench":"park"})[entry.scene]);
  }
 }
 const occasionPosts=new Set();
 if(mature!==true){
  if(sofia?.id===citySofiaId){
   const year=new Date(cityMs).getUTCFullYear();
   // Approved launch edition; do not relabel the same photographs as a new
   // shoot every year. Preserve the post and its engagement across skips.
   const at=Date.UTC(2027,0,1,12);
   if(year>=2027&&at<=cityMs){
    const id=digest(worldId,sofia.id,"holiday-editorial","2027");
    push(id,sofia.id,at,"Новый год в красном","Из моей праздничной съёмки. Кажется, под гирляндами красное платье выглядит совсем иначе, чем у ёлки. Какой кадр оставить первым?",false,null,null,"holiday");
    posts.at(-1).gallery=["club-arrival","club-tree","club-bar","club-before","club-karaoke","club-water"];
    posts.at(-1).editorial=true;
    occasionPosts.add(id);
   }
  }
  if(sofia)for(const r of editorial)if(r.mode==="repost"){
   push(r.id,sofia.id,r.at,"София поделилась интервью Макса",r.text,false,null,null,"interview-max");
   posts.at(-1).relatedNewsId=r.postId;
  }
  for(const p of readCityVenueIncidentWitnessPosts({world,worldId,cityMs,realMs}))if(authors.has(p.actorId))
   push(p.id,p.actorId,p.at,p.title,p.text,false,null,null,p.discussionTopic);
  for(const p of readGiftSocialPosts({world,worldId,realMs,cityMs})){
   const author=authors.get(p.authorId);
   if(!author)continue;
   const media=giftSocialMedia(p.sku,author===sofia?author:{},availableGiftScenes);
   if(!media)continue;
   const [title,text]=giftSocialCopy(p.sku,author);
   push(p.id,p.authorId,p.at,title,p.creditMax?(p.sku==="gift_coast_voucher"?"Эту поездку мне подарил Макс. ":"Смотрите, что мне Макс подарил. ")+text:text,false,media.scene,media.giftArt,"gift");
  }
  const known=new Set(), recent=new Map();
  const journal=world?.living_world_execution?.journal;
  const arrivals=(Array.isArray(journal)?journal.slice(-128):[]).filter(row=>{
   if(!row||row.type!=="arrive"||row.worldId!==worldId||typeof row.id!=="string"||!/^lw-\d+$/u.test(row.id)||
       !authors.has(row.actorId)||!stamp(row.cityMs)||row.cityMs>cityMs)return false;
   const recorded=Date.parse(row.recordedAt||"");
   return Number.isFinite(recorded)&&recorded<=realMs-DELAY&&realMs-recorded<=7*DAY;
  }).sort((a,b)=>b.cityMs-a.cityMs);
  const drives=readAssetRegistry(world?.living_world_city_inventory,worldId,cityMs,realMs)?.trips??[];
  for(const row of arrivals){
   const confirmedDrive=row.mode==="owned_car"&&drives.some(t=>t.ownerId===row.actorId&&t.source==="worldlife:"+worldId+":own-drive:"+row.tripId&&t.toId===row.locationId&&t.arriveCityAt===row.cityMs&&t.realAt===Date.parse(row.recordedAt));
   if(confirmedDrive){
    const last=recent.get(row.actorId);
    if(last!==undefined&&last-row.cityMs<6*H)continue;
    known.add(row.id);recent.set(row.actorId,row.cityMs);
    push(digest(worldId,row.id,row.actorId),row.actorId,row.cityMs,cityMs-row.cityMs>7*DAY?"Из архива: Поездка по городу":"Поездка по городу","Сегодня за рулём своей машины. Хорошо было прокатиться.",false,null,null,"drive");
    if(known.size>=24)break;
    continue;
   }
   const topic=Object.hasOwn(aliases,row.locationId)?aliases[row.locationId]:row.locationId;
   if(known.has(row.id)||row.actorId===sofia?.id&&photoArrivals.has(row.id))continue;
   const copy=residentSocialCopy(topic,authors.get(row.actorId),row.id);
   if(!copy)continue;
   // The resident's post contains no original journal text, private route,
   // exact arrival location, companion names, or live coordinates.
   const last=recent.get(row.actorId);
   if(last!==undefined&&last-row.cityMs<6*H)continue;
   known.add(row.id);recent.set(row.actorId,row.cityMs);
   const [title,text]=copy;
   // Moving game time forward does not erase the feed. Keep original
   // dates and label older material instead of announcing a fresh arrival.
   const displayTitle=cityMs-row.cityMs>7*DAY?"Из архива: "+title:title;
   push(digest(worldId,row.id,row.actorId),row.actorId,row.cityMs,displayTitle,text,false,null,null,topic);
   if(known.size>=24)break;
  }
 }
 const restored=new Set();
 if(mature!==true){
  const liveIds=new Set(posts.map(p=>p.id));
  const engaged=engagedPublicIds(world,worldId);
  for(const p of retainedResidentPosts(world,worldId).filter(p=>
    p.at<=cityMs&&authors.has(p.characterId)&&engaged.has(p.id)&&!liveIds.has(p.id)).slice(-8)){
   if(restored.has(p.id))continue;
   restored.add(p.id);
   push(p.id,p.characterId,p.at,cityMs-p.at>7*DAY?"Из архива: "+p.title:p.title,p.text,false,null,null,p.discussionTopic);
  }
 }
 const sorted=posts.sort((a,b)=>b.at-a.at||a.id.localeCompare(b.id));
 const featured=new Set(sorted.filter(p=>p.characterId===sofia?.id).slice(0,8).map(p=>p.id));
 const pinned=new Set([...featured,...restored,...occasionPosts]);
 const publicWindow=new Set([...pinned,...sorted.filter(p=>!pinned.has(p.id)).slice(0,32-pinned.size).map(p=>p.id)]);
 return {
  creatorId:sofia?.id??null,mature:mature===true,
  authors:[...authors.values()].filter(a=>a.id===sofia?.id||posts.some(p=>p.characterId===a.id))
    .sort((a,b)=>Number(b.id===sofia?.id)-Number(a.id===sofia?.id)||a.name.localeCompare(b.name,"ru")),
  posts:collect(sorted.filter(p=>publicWindow.has(p.id)))
 };
}
export function changeCitySocialLike(params,action){
 const parsed=parseCitySocialLike(action);
 if(!parsed||!readCitySocial(params).posts.some(post=>post.id===parsed.id))return null;
 const old=likesOf(params.world),has=old.includes(parsed.id);
 if(has===parsed.liked)return {changed:false,liked:has};
 return {changed:true,liked:parsed.liked,value:{version:1,ids:parsed.liked?[...old,parsed.id].slice(-MAX_LIKES):old.filter(id=>id!==parsed.id)}};
}


export function submitCitySocialComment(params,action){
 const {world,worldId,news,mature}=params;
 return changeCitySocialComment({world,worldId,mode:news?"news":mature===true?"mature":"public",
  posts:readCitySocial(params).posts},action);
}
