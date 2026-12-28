import {readSponsorshipSignals} from "./living-world/project-funding.js";
import {maxOpinionTopic,maxOpinionStance,maxOpinionLines,maxProjectTopicLines} from "./city-max-post-opinions.js";
import {createHash} from "node:crypto";
import {socialCommentCue,residentCommentLines,residentReplyLines,familiarSofiaFriend,knowsBolderVoice} from "./city-resident-comment-copy.js";

const H=3600000, MAX=192;
const idPattern=/^[a-f0-9]{32}$/u;
const actorPattern=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/iu;
const cityTime=n=>Number.isSafeInteger(n)&&n>=0;
const digest=(...bits)=>createHash("sha256").update(JSON.stringify(bits)).digest("hex").slice(0,32);
const modes=["public","mature","news"];
const isSofia=person=>person?.name.toLocaleLowerCase("ru-RU")==="софия";
const mayorForNews=(person,mode,id)=>mode==="news"&&(
 id==="e45b1892-d41c-4fdd-a206-220d289ea1ab"||person?.profileKey==="city-mayor"||
 /^(?:мэр|mayor)(?:\s|$)/iu.test(person?.profession??""));
const lane=(r,mode,post)=>r.mode===mode&&r.postId===post.id&&(!cityTime(post.at)||r.at>=post.at);
const choose=(arr,seed)=>arr[parseInt(seed.slice(0,8),16)%arr.length];
function people(roster){
 const residents=new Map();
 for(const p of roster??[]){
   const key=String(p?.id??""),name=String(p?.name??"").replace(/\s+/gu," ").trim().slice(0,80),age=String(p?.age??"");
   if(actorPattern.test(key)&&name&&!/^макс(?:им)?(?:\s|$)/iu.test(name)&&/^\d{1,3}$/u.test(age)&&+age>=18&&+age<=120)
     residents.set(key,{name,gender:String(p?.gender??"").trim(),profession:String(p?.profession??""),profileKey:String(p?.citySchedule?.profile_key??"")});
 }
 return residents;
}
function read(world,worldId){
 const raw=world?.city_social_resident_comments;
 if(!raw)return [];
 if(raw.version!==1||raw.worldId!==worldId||!Array.isArray(raw.items)||raw.items.length>MAX||
    raw.items.some(r=>!r||!idPattern.test(r.id)||!idPattern.test(r.postId)||!actorPattern.test(r.actorId)||
      !modes.includes(r.mode)||!cityTime(r.at)||typeof r.text!=="string"||!r.text||r.text.length>160||
      (r.replyTo!==undefined&&(!idPattern.test(r.replyTo)))))return null;
 return raw.items;
}
export function residentSocialCommentDue(world,worldId,cityMs){
 const rows=read(world,worldId);
 return rows!==null&&cityTime(cityMs)&&(!rows.length||Math.max(...rows.map(r=>r.at))+20*60_000<=cityMs);
}
export function readResidentSocialComments(posts,{world,worldId,roster,mode,cityMs}){
 if(!modes.includes(mode))return posts;
 const rows=read(world,worldId);
 if(!rows?.length)return posts;
 const authors=people(roster);
 return posts.map(p=>{
   if((p.mature===true)!==(mode==="mature"))return p;
   const thread=rows.filter(r=>lane(r,mode,p)&&r.at<=cityMs&&authors.has(r.actorId)&&!mayorForNews(authors.get(r.actorId),mode,r.actorId));
   const added=[];
   for(const parent of thread.filter(r=>!r.replyTo)){
     added.push({id:parent.id,author:authors.get(parent.actorId).name,text:parent.text});
     for(const r of thread.filter(r=>r.replyTo===parent.id&&(mode==="news"?r.actorId!==parent.actorId:p.characterId===r.actorId&&isSofia(authors.get(r.actorId))))){
       added.push({id:r.id,author:authors.get(r.actorId).name,text:r.text,replyTo:parent.id});
     }
   }
   return added.length?{...p,comments:[...added,...(p.comments??[])]}:p;
 });
}
export function advanceResidentSocialComments({world,worldId,roster,publicPosts,maturePosts,newsPosts,cityMs,skipActors=[],maxRelations=[]}){
 if(!residentSocialCommentDue(world,worldId,cityMs))return null;
 const previous=read(world,worldId),authors=people(roster),excluded=new Set(skipActors);
 const rows=[...previous],chosen=new Set();
 const sponsorship=new Map();
 const relations=new Map((Array.isArray(maxRelations)?maxRelations:[]).filter(r=>authors.has(r?.character_id)).map(r=>[r.character_id,r]));
 const uniqueLines=(lines,post,mode)=>lines.filter(line=>!rows.some(r=>r.text===line&&(lane(r,mode,post)||r.at>cityMs-18*H)));
 const pickActor=(post,mode,cue,opinion,topicOnly=[])=>{
   const prior=rows.filter(r=>lane(r,mode,post)&&!r.replyTo);
   const nearbyAuthor=isSofia(authors.get(post.characterId));
   const candidates=[...authors].filter(([id,person])=>id!==post.characterId&&person.name!==post.byline&&!mayorForNews(person,mode,id)&&!excluded.has(id)&&!chosen.has(id)&&
     !prior.some(r=>r.actorId===id)&&!rows.some(r=>r.actorId===id&&r.at>cityMs-2*H))
     .map(([id,person])=>{
       const rank=digest(worldId,post.id,id,"rank");
       const bias=parseInt(digest(worldId,id,"max public disposition").slice(0,8),16)%81-40;
       if(opinion&&!topicOnly.length&&!sponsorship.has(id))sponsorship.set(id,readSponsorshipSignals({world,worldId,actorId:id,cityMs}));
       const stance=opinion&&!topicOnly.length?maxOpinionStance(relations.get(id),bias,opinion,sponsorship.get(id)):null;
       const copy=topicOnly.length?topicOnly:opinion?maxOpinionLines(opinion,stance,post):residentCommentLines(cue,person);
       const options=uniqueLines(copy.filter(line=>line.length<=160),post,mode);
       const represented=opinion?prior.filter(r=>r.maxOpinion===stance).length:0;
       const affinity=cue?.bold&&prior.length<2&&knowsBolderVoice(person)?3:nearbyAuthor&&familiarSofiaFriend(person)?2:0;
       return {id,text:choose(options,digest(post.id,id,"line")),rank,affinity,stance,represented};
     }).filter(p=>p.text);
   candidates.sort((a,b)=>a.represented-b.represented||b.affinity-a.affinity||a.rank.localeCompare(b.rank));
   return candidates[0];
 };
 for(const [mode,posts] of [["public",publicPosts],["mature",maturePosts],["news",newsPosts]]){
   const pool=(posts??[]).flatMap(post=>{
     if(!idPattern.test(post?.id)||mode==="mature"&&!isSofia(authors.get(post.characterId)))return [];
     const cue=socialCommentCue(post,mode),opinion=maxOpinionTopic(post,mode);
     if(!cue&&!opinion)return [];
     const prior=rows.filter(r=>lane(r,mode,post)&&!r.replyTo);
     const interview=mode==="news"&&(post.discussionTopic?.startsWith("interview-")||post.discussionTopic?.startsWith("municipal-bank-"));
     const opinionCount=prior.filter(r=>r.maxOpinion).length;
     const max=opinion?(mode==="news"?5:3)+Math.min(2,prior.length-opinionCount):
        cue.bold||interview?5:mode==="mature"?3:2;
     const minGap=cue?.bold?H:3*H;
     const eligible=post.at===null?mode==="news"&&!prior.length:
       cityTime(post.at)&&cityMs-post.at>=20*60_000&&cityMs-post.at<=72*H&&
       prior.length<max&&(!prior.length||cityMs-prior.at(-1).at>=minGap);
     return eligible?[{post,cue,opinion,firstOpinion:Boolean(opinion&&!opinionCount)}]:[];
   }).sort((a,b)=>Number(b.firstOpinion)-Number(a.firstOpinion)||(b.post.at??-1)-(a.post.at??-1));
   for(const {post,cue,opinion} of pool){
     const prior=opinion?rows.filter(r=>lane(r,mode,post)&&!r.replyTo):[];
     // Leave space for a question about the project itself once people have
     // expressed their opinions. Existing topical comments already count.
     const wantsTopic=opinion&&prior.length>=2&&prior.every(r=>r.maxOpinion);
     const topical=wantsTopic?maxProjectTopicLines(opinion,post):[];
     const actor=(wantsTopic&&pickActor(post,mode,cue,opinion,topical.length?topical:cue?.lines??[]))
       ||pickActor(post,mode,cue,opinion);
     if(!actor)continue;
     rows.push({id:digest(worldId,mode,post.id,actor.id),postId:post.id,mode,actorId:actor.id,text:actor.text,at:cityMs,...(actor.stance&&{maxOpinion:actor.stance})});
     chosen.add(actor.id);
     break;
   }
 }
 // Civic replies are delayed, bounded, and grounded in an existing comment.
 for(const post of newsPosts??[]){
   const bankDebate=post.discussionTopic?.startsWith("municipal-bank-");
   if(!idPattern.test(post?.id)||(!bankDebate&&!post.discussionTopic?.startsWith("interview-"))||!cityTime(post.at)||cityMs-post.at>72*H)continue;
   const thread=rows.filter(r=>lane(r,"news",post)&&!mayorForNews(authors.get(r.actorId),"news",r.actorId));
   if(thread.filter(r=>r.replyTo).length>=2)continue;
   const parent=thread.find(r=>!r.replyTo&&r.at<=cityMs-H&&!thread.some(x=>x.replyTo===r.id));
   if(!parent)continue;
   const lines=bankDebate?post.discussionTopic==="municipal-bank-plan"?
     ["Хотелось бы увидеть бюджетный отчёт и расчёт цены.","Поддерживаю вопрос об оценке. Без документов трудно судить о решении."]:
     ["Спросить мэрию — правильно. Слухи не заменят ответа по документам.","Спорить о продаже можно. Обвинение ещё не доказательство."]:
     /срок|результат|отч[её]т|документ/iu.test(parent.text)?
     ["Согласен, к этому вопросу стоит вернуться после публикации результатов.","Можно попросить редакцию уточнить, где проверять эту информацию."]:
     ["Этот вопрос стоит передать Дарье для следующего интервью.","Интересно было бы услышать ответ на этот вопрос в следующем материале."];
   const options=uniqueLines(lines,post,"news");
   if(!options.length)continue;
   const candidate=[...authors].filter(([id,p])=>id!==parent.actorId&&id!==post.characterId&&p.name!==post.byline&&!mayorForNews(p,"news",id)&&!excluded.has(id)&&!chosen.has(id)&&!thread.some(r=>r.actorId===id)&&!rows.some(r=>r.actorId===id&&r.at>cityMs-2*H))
    .sort(([a],[b])=>digest(post.id,a,parent.id).localeCompare(digest(post.id,b,parent.id)))[0];
   if(!candidate)continue;
   const [id]=candidate;
   rows.push({id:digest(worldId,"news",post.id,id,parent.id),postId:post.id,mode:"news",actorId:id,replyTo:parent.id,text:choose(options,digest(post.id,id,parent.id)),at:cityMs});
   chosen.add(id);
   break;
 }
 // The author participates at most once in a thread, with a delayed,
 // post-scoped response. A quiet profile, no interest or being away all win.
 for(const [mode,posts] of [["public",publicPosts],["mature",maturePosts]]){
   const post=(posts??[]).find(p=>isSofia(authors.get(p?.characterId))&&!excluded.has(p.characterId)&&
     !chosen.has(p.characterId)&&cityTime(p.at)&&cityMs-p.at<=72*H&&
     parseInt(digest(worldId,p.id,"sofia reply").slice(0,4),16)%(mode==="mature"?3:2)!==0&&
     !rows.some(r=>lane(r,mode,p)&&r.actorId===p.characterId)&&!rows.some(r=>r.actorId===p.characterId&&r.replyTo&&r.at>cityMs-4*H)&&
     rows.some(r=>lane(r,mode,p)&&!r.replyTo&&r.actorId!==p.characterId&&r.at<=cityMs-45*60_000&&r.at>cityMs-8*H)&&
     residentReplyLines(socialCommentCue(p,mode)).length);
   if(!post)continue;
   const parent=rows.filter(r=>lane(r,mode,post)&&!r.replyTo&&r.actorId!==post.characterId&&r.at<=cityMs-45*60_000&&r.at>cityMs-8*H).at(-1);
   const cue=socialCommentCue(post,mode);
   let replyPool=residentReplyLines(cue);
   if(cue?.genderAware){
     const parentAuthor=authors.get(parent.actorId);
     replyPool=parentAuthor&&/жен|female|f/i.test(parentAuthor.gender)?
       ["Спасибо 😘","Сама знаю 😏","Мне тоже нравится.","Решила не стесняться.","Спасибо, дорогая."]:
       ["Может и специально 😏","Смотри сколько хочешь.","Нравится?","Могу и ещё снять.","Ты слишком внимательный.","Приходи, если осмелишься."];
   }
   const text=choose(uniqueLines(replyPool,post,mode),digest(post.id,parent.id,"reply"));
   if(!text)continue;
   rows.push({id:digest(worldId,mode,post.id,post.characterId,parent.id),postId:post.id,mode,actorId:post.characterId,
     replyTo:parent.id,text,at:cityMs});
   chosen.add(post.characterId);
 }
 return chosen.size?{version:1,worldId,items:rows.slice(-MAX)}:null;
}
