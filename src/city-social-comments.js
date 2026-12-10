import {createHash} from "node:crypto";

const MAX=384, PER_POST=16;
const idPattern=/^[a-f0-9]{32}$/u;
const noncePattern=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/iu;
const normalize=text=>typeof text==="string"?text.replace(/\s+/gu," ").trim().normalize("NFC"):"";
export function parseCitySocialComment(raw){
 if(!raw||typeof raw!=="object"||Array.isArray(raw)||Object.keys(raw).length!==3||
   typeof raw.id!=="string"||!idPattern.test(raw.id)||typeof raw.nonce!=="string"||
   !noncePattern.test(raw.nonce)||typeof raw.text!=="string"||raw.text.length>400||
   /[\p{Cc}\p{Cf}]/u.test(raw.text.replace(/[\n\r\t]/gu,"")))return null;
 const text=normalize(raw.text);
 return text?{id:raw.id,nonce:raw.nonce.toLowerCase(),text}:null;
}
function read(world,worldId){
 const raw=world?.city_social_comments;
 if(raw==null)return [];
 if(raw.version!==1||raw.worldId!==worldId||!Array.isArray(raw.items)||raw.items.length>MAX||
    new Set(raw.items.map(x=>x?.id)).size!==raw.items.length||
    raw.items.some(x=>!idPattern.test(x?.id)||!parseCitySocialComment({id:x?.postId,nonce:x?.nonce,text:x?.text})||
      !["public","mature","news"].includes(x.mode)))return null;
 return raw.items;
}
const publicRow=({id,text})=>({id,author:"Макс",text});
export function addCitySocialComments(posts,world,worldId,mode){
 const comments=read(world,worldId);
 return posts.map(p=>{
  const rows=(comments??[]).filter(x=>x.postId===p.id&&x.mode===mode).map(publicRow);
  return rows.length?{...p,comments:rows}:p;
 });
}
export function changeCitySocialComment({world,worldId,mode,posts},raw){
 const parsed=parseCitySocialComment(raw),items=read(world,worldId);
 if(!parsed||!items||!posts.some(p=>p.id===parsed.id))return null;
 const id=createHash("sha256").update(JSON.stringify([worldId,mode,parsed.id,parsed.nonce])).digest("hex").slice(0,32);
 const old=items.find(x=>x.id===id);
 if(old)return old.text===parsed.text?{changed:false,comment:publicRow(old)}:null;
 if(items.length>=MAX||items.filter(x=>x.postId===parsed.id&&x.mode===mode).length>=PER_POST)return null;
 const row={id,postId:parsed.id,mode,nonce:parsed.nonce,text:parsed.text};
 return {changed:true,comment:publicRow(row),value:{version:1,worldId,items:[...items,row]}};
}
