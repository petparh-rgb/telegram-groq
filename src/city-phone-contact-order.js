// Self-contained: also embedded into the browser bundle.
export function rankCityPhoneContacts(people,threads,calls,pinned=[],selected=""){
 const stats=new Map();
 const touch=(id,count,at)=>{
  if(typeof id!=="string"||!id)return;
  const previous=stats.get(id)||{count:0,last:0};
  stats.set(id,{count:previous.count+count,last:Math.max(previous.last,Number.isFinite(at)?at:0)});
 };
 for(const t of Array.isArray(threads)?threads:[]){
  const messages=Array.isArray(t?.messages)?t.messages:[];
  if(messages.length)touch(t.id,messages.filter(m=>m.mine===true).length,Number(messages.at(-1)?.at));
 }
 const seen=new Set();
 for(const c of Array.isArray(calls)?calls:[]){
  if(c?.id&&seen.has(c.id))continue;
  if(c?.id)seen.add(c.id);
  touch(c?.characterId,["active","completed","held"].includes(c?.status)?2:0,Date.parse(c?.startedAt||""));
 }
 const pins=new Set(pinned);
 return (Array.isArray(people)?people:[]).filter(p=>p?.id&&(p.id===selected||pins.has(p.id)||stats.has(p.id))).sort((a,b)=>{
  const left=stats.get(a.id)||{count:0,last:0},right=stats.get(b.id)||{count:0,last:0};
  return Number(b.id===selected)-Number(a.id===selected)||right.count-left.count||right.last-left.last||
   Number(pins.has(b.id))-Number(pins.has(a.id))||String(a.name).localeCompare(String(b.name),"ru")||a.id.localeCompare(b.id);
 });
}
