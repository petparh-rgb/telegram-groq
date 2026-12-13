import {createHash} from "node:crypto";

const MAX=384, PER_POST=16;
const digest=(...args)=>createHash("sha256").update(JSON.stringify(args)).digest("hex").slice(0,32);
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
// Keep the existing 384-row active ledger compatible with older snapshots.
// The preceding page preserves full threads and nonce validation on rollover.
export function citySocialCommentRows(raw,worldId){
 if(raw==null)return [];
 if(raw.version!==1||raw.worldId!==worldId||!Array.isArray(raw.items)||raw.items.length>MAX||
   (raw.receipts!==undefined&&(!Array.isArray(raw.receipts)||raw.receipts.length>MAX||
     !raw.receipts.every(v=>typeof v==="string"&&/^[a-f0-9]{64}$/u.test(v))))||
   (raw.archive!==undefined&&(!Array.isArray(raw.archive)||raw.archive.length>MAX)))return null;
 return [...(raw.archive??[]),...raw.items];
}
function read(world,worldId){
 const rows=citySocialCommentRows(world?.city_social_comments,worldId);
 if(!rows||new Set(rows.map(x=>x?.id)).size!==rows.length||
    rows.some(x=>!idPattern.test(x?.id)||!parseCitySocialComment({id:x?.postId,nonce:x?.nonce,text:x?.text})||
      !["public","mature","news"].includes(x.mode)))return null;
 return rows;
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
 const id=digest(worldId,mode,parsed.id,parsed.nonce);
 const old=items.find(x=>x.id===id);
 if(old)return old.text===parsed.text?{changed:false,comment:publicRow(old)}:null;
 const receipts=[...(world?.city_social_comments?.receipts??[])];
 const prior=receipts.find(value=>value.startsWith(id));
 if(prior)return prior===id+digest(id,parsed.text)?{changed:false,comment:publicRow({id,text:parsed.text})}:null;
 if(items.filter(x=>x.postId===parsed.id&&x.mode===mode).length>=PER_POST)return null;
 const row={id,postId:parsed.id,mode,nonce:parsed.nonce,text:parsed.text};
 if(items.length===2*MAX){
  // Drop older off-screen comments first, never one from the target thread.
  const visible=new Set(posts.map(p=>p.id));
  const hidden=items.findIndex(x=>x.mode===mode&&!visible.has(x.postId));
  const index=hidden>=0?hidden:items.findIndex(x=>x.mode!==mode||x.postId!==parsed.id);
  if(index<0)return null;
  const [removed]=items.splice(index,1);
  receipts.push(removed.id+digest(removed.id,removed.text));
 }
 items.push(row);
 const archive=items.slice(0,-MAX);
 return {changed:true,comment:publicRow(row),value:{version:1,worldId,items:items.slice(-MAX),...(archive.length?{archive}:{}),
  ...(receipts.length?{receipts:receipts.slice(-MAX)}:{})}};
}
