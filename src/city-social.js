import {citySofiaId} from "./city-sofia-wardrobe.js";
import {projectSofiaInterviewSocial} from "./living-world/sofia-interview-reaction.js";
import {sofiaPublishedPhotoId} from "./city-sofia-social-influence.js";
import {readSofiaPhotoPosts,sofiaPhotoCopy,sofiaPhotoFeedScene} from "./city-sofia-photo-posts.js";
import {readCityVenueIncidentWitnessPosts} from "./city-venue-life.js";
import {readResidentSocialComments} from "./city-resident-comments.js";
import {addCitySocialComments,changeCitySocialComment,citySocialCommentRows} from "./city-social-comments.js";
import {readCityNews} from "./city-news.js";
import {createHash} from "node:crypto";
import {residentSocialCopy,sofiaSocialCopy,extraSofiaSocialCopy} from "./city-social-copy.js";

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
 resthall:"restaurant",restterrace:"restaurant",
 parkmain:"park",parkalley:"park",parksport:"park",parkpond:"park",
 gymweights:"gym",gymcardio:"gym",reception:"gym",
 mallshops:"mall",mallfood:"mall",mallcinema:"mall"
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
 const ledger=world?.city_social_resident_comments;
 const resident=ledger?.version===1&&ledger.worldId===worldId&&Array.isArray(ledger.items)&&ledger.items.length<=192?ledger.items:[];
 const player=citySocialCommentRows(world?.city_social_comments,worldId)??[];
 for(const row of [...resident,...player])if(row?.mode==="public"&&token.test(row.postId))ids.add(row.postId);
 return ids;
}

function socialAuthors(roster){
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
 return {authors,sofia};
}

// Projection precedes the feed's cooldown and page limit. Both the live feed
// and journal eviction use this same safe, public-only representation.
function publicArrivalPosts({world,worldId,authors,sofia,realMs,cityMs,photoArrivals,engaged}){
 const journal=world?.living_world_execution?.journal;
 const arrivals=(Array.isArray(journal)?journal.slice(-128):[]).filter(row=>{
  if(!row||row.type!=="arrive"||row.worldId!==worldId||typeof row.id!=="string"||!/^lw-\d+$/u.test(row.id)||
       !authors.has(row.actorId)||!stamp(row.cityMs)||row.cityMs>cityMs)return false;
  const recorded=Date.parse(row.recordedAt||"");
  return Number.isFinite(recorded)&&recorded<=realMs-DELAY&&(realMs-recorded<=7*DAY||engaged.has(digest(worldId,row.id,row.actorId)));
 }).sort((a,b)=>b.cityMs-a.cityMs);
 const drives=readAssetRegistry(world?.living_world_city_inventory,worldId,cityMs,realMs)?.trips??[];
 const known=new Set(),posts=[];
 for(const row of arrivals){
  if(known.has(row.id)||row.actorId===sofia?.id&&photoArrivals.has(row.id))continue;
  const confirmedDrive=row.mode==="owned_car"&&drives.some(t=>t.ownerId===row.actorId&&t.source==="worldlife:"+worldId+":own-drive:"+row.tripId&&t.toId===row.locationId&&t.arriveCityAt===row.cityMs&&t.realAt===Date.parse(row.recordedAt));
  const topic=confirmedDrive?"drive":Object.hasOwn(aliases,row.locationId)?aliases[row.locationId]:row.locationId;
  const copy=confirmedDrive?["Поездка по городу","Сегодня за рулём своей машины. Хорошо было прокатиться."]:
   residentSocialCopy(topic,authors.get(row.actorId),row.id);
  if(!copy)continue;
  known.add(row.id);
  // Never copy raw movement text, private paths, live coordinates or names.
  posts.push({id:digest(worldId,row.id,row.actorId),characterId:row.actorId,at:row.cityMs,
   title:copy[0],text:copy[1],discussionTopic:topic});
 }
 return posts;
}

export function retainEngagedResidentPosts({world,worldId,roster,realMs,cityMs,evicted=[]}={}){
 if(typeof worldId!=="string"||!worldId||!Array.isArray(roster)||roster.length>100||!stamp(realMs)||!stamp(cityMs))return world;
 const engaged=engagedPublicIds(world,worldId);
 const source=new Set(evicted.filter(e=>e?.type==="arrive"&&e.worldId===worldId&&uuid.test(e.actorId)&&
   /^lw-\d+$/u.test(e.id)).map(e=>digest(worldId,e.id,e.actorId)).filter(id=>engaged.has(id)));
 if(!source.size)return world;
 const previous=retainedResidentPosts(world,worldId);
 const saved=new Set(previous.map(p=>p.id));
 const photoArrivals=new Set(readSofiaPhotoPosts(world,worldId,cityMs,false).posts.map(p=>p.arrivalId));
 const fresh=publicArrivalPosts({world,worldId,...socialAuthors(roster),realMs,cityMs,photoArrivals,engaged})
  .filter(p=>source.has(p.id)&&!saved.has(p.id));
 if(!fresh.length)return world;
 const items=[...previous,...fresh].sort((a,b)=>a.at-b.at||a.id.localeCompare(b.id)).slice(-MAX_RETAINED_POSTS);
 return {...world,city_social_retained_posts:{version:1,worldId,items}};
}
export function readCitySocial({world,worldId,roster,realMs,cityMs,mature=false,news=false,extraPublications=[],availableGiftScenes,includeDiscussionTopics=false}){
 const blank={posts:[],authors:[],creatorId:null,mature:false};
 if(typeof worldId!=="string"||!worldId||!Array.isArray(roster)||roster.length>100||!stamp(realMs)||!stamp(cityMs))return blank;
 const liked=new Set(likesOf(world)),mode=news?"news":mature===true?"mature":"public";
 const editorial=!mature||news?projectSofiaInterviewSocial({world,worldId,roster,cityMs}):[];
 const collect=posts=>{
  const result=readResidentSocialComments(addCitySocialComments(posts,world,worldId,mode),{world,worldId,roster,mode,cityMs});
  return includeDiscussionTopics?result:result.map(({discussionTopic,...post})=>post);
 };
 if(news){
  const feed=readCityNews({world,worldId,roster,cityMs,id:digest,liked});
  return {...feed,posts:collect(feed.posts).map(p=>{
   const reply=editorial.find(r=>r.mode==="comment"&&r.postId===p.id);
   return reply?{...p,comments:[{id:reply.id,author:"София",text:reply.text},...(p.comments??[])]}:p;
  })};
 }
 const {authors,sofia}=socialAuthors(roster);
 const posts=[];
 const photoArrivals=new Set();
 const push=(id,characterId,at,title,text,isMature=false,scene=null,giftArt=null,discussionTopic=null)=>posts.push({id,characterId,at,title,text,mature:isMature,liked:liked.has(id),...(discussionTopic?{discussionTopic}:{}),...(scene?{scene}:{}),...(giftArt?{giftArt}:{})});
 if(sofia){
  const kind=mature===true?"mature":"public";
  const publicationHour=(kind==="mature"?22:10)*H;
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
  for(const entry of Array.isArray(extraPublications)?extraPublications.slice(0,4):[]){
   const copy=extraSofiaSocialCopy(entry?.scene);
   if(!copy||copy.mature!==(mature===true)||!stamp(entry.at)||entry.at>cityMs||seenSpecials.has(entry.scene))continue;
   seenSpecials.add(entry.scene);
   push(digest(worldId,sofia.id,"special",entry.scene),sofia.id,entry.at,copy.title,copy.text,copy.mature,entry.scene,null,({"bookshop":"book","park-bench":"park"})[entry.scene]);
  }
 }
 const engaged=mature===true?new Set():engagedPublicIds(world,worldId);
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
  const recent=new Map(),restorable=new Map(retainedResidentPosts(world,worldId).map(p=>[p.id,p]));
  const arrivals=publicArrivalPosts({world,worldId,authors,sofia,realMs,cityMs,photoArrivals,engaged});
  const publish=p=>push(p.id,p.characterId,p.at,cityMs-p.at>7*DAY?"Из архива: "+p.title:p.title,p.text,false,null,null,p.discussionTopic);
  let count=0;
  for(const p of arrivals){
   const last=recent.get(p.characterId);
   if(count>=24||last!==undefined&&last-p.at<6*H){
    if(engaged.has(p.id))restorable.set(p.id,p);
    continue;
   }
   recent.set(p.characterId,p.at);
   publish(p);count++;
  }
  const liveIds=new Set(posts.map(p=>p.id));
  const history=[...restorable.values()].filter(p=>
    p.at<=cityMs&&authors.has(p.characterId)&&engaged.has(p.id)&&!liveIds.has(p.id));
  for(const p of history.sort((a,b)=>b.at-a.at||a.id.localeCompare(b.id)).slice(0,8)){
   publish(p);
  }
 }
 const sorted=posts.sort((a,b)=>b.at-a.at||a.id.localeCompare(b.id));
 const featured=new Set(sorted.filter(p=>p.characterId===sofia?.id).slice(0,8).map(p=>p.id));
 // The final page also contains photos, gifts and editorial posts. Pin
 // discussions here even when the arrival survived its own 24-post cap.
 const discussed=sorted.filter(p=>!featured.has(p.id)&&engaged.has(p.id)).slice(0,8).map(p=>p.id);
 const pinned=new Set([...featured,...discussed,...occasionPosts]);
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
