export const validDesire=v=>Number.isInteger(v)&&v>=0&&v<=100;
export function readDesire(raw){
 return {value:validDesire(raw?.value)?raw.value:null,manual:raw?.manual===true};
}
export function desireEdit(body){
 if(!body||typeof body.id!=="string"||!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(body.id)||
 !["manual","automatic"].includes(body.mode)||typeof body.expectedManual!=="boolean"||
 !(body.expectedValue===null||validDesire(body.expectedValue))||body.mode==="manual"&&!validDesire(body.value))return null;
 return {id:body.id,mode:body.mode,value:body.value,expectedValue:body.expectedValue,expectedManual:body.expectedManual};
}
export function applyDesireEdit(raw,edit){
 const current=readDesire(raw);
 if(current.value!==edit.expectedValue||current.manual!==edit.expectedManual)return null;
 return {value:edit.mode==="manual"?edit.value:current.value,manual:edit.mode==="manual"};
}
export function advanceDesire(previous,latest,proposals,characters,occupied=[]){
 const current=latest&&typeof latest==="object"&&!Array.isArray(latest)?latest:{},result={...current};
 const blocked=new Set(occupied.map(String));
 for(const c of characters||[]){
   const id=String(c.id),age=String(c.age??"").trim();
   if(!/^\d{1,3}$/.test(age)||Number(age)<18||Number(age)>120||String(c.name||"").trim().toLocaleLowerCase("ru-RU")==="макс"||blocked.has(id))continue;
   const before=readDesire(previous?.[id]),now=readDesire(current[id]),value=proposals?.[id];
   if(now.manual||before.value!==now.value||before.manual!==now.manual||!validDesire(value))continue;
   result[id]={value:now.value===null?value:Math.max(now.value-10,Math.min(now.value+10,value)),manual:false};
 }
 return result;
}
