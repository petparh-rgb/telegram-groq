import { buildRelationshipMetricPatch } from "./relationship-controls.js";
// Presentation for the authorized world owner, not character knowledge.
// Never expose histories, notes, private conversations or unknown metrics.
const metric=v=>v!==null&&v!==undefined&&v!==""&&Number.isFinite(Number(v))&&Number(v)>=0&&Number(v)<=100?Number(v):null;
export function projectCityRelationshipEdges(rows,characters){
 const ids=new Set((characters||[]).map(c=>String(c.characterId||"")).filter(Boolean));
 const result=[],seen=new Set();
 for(const row of Array.isArray(rows)?rows:[]){
   const fromId=String(row.character_id||row.fromId||""),toId=String(row.target_character_id||row.toId||"");
   if(fromId===toId||!ids.has(fromId)||!ids.has(toId))continue;
   const key=fromId+"|"+toId;
   if(seen.has(key))continue;
   const trust=metric(row.trust),affection=metric(row.affection),tension=metric(row.tension);
   if(trust===null&&affection===null&&tension===null)continue;
   const manual={};
   for(const field of ["trust","affection","tension"]){
     const flag=row[field+"_manual"]??row.manual?.[field];
     if(typeof flag==="boolean")manual[field]=flag;
   }
   seen.add(key);result.push({fromId,toId,trust,affection,tension,...(Object.keys(manual).length?{manual}:{})});
   if(result.length>=1000)break;
 }
 return result;
}

const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export function validateCityRelationshipEdit(body){
 if(!body||!uuid.test(String(body.fromId||""))||!uuid.test(String(body.toId||""))||body.fromId===body.toId||
    !["trust","affection","tension"].includes(body.field)||
    typeof body.expectedManual!=="boolean"||
    !(body.expectedValue===null||Number.isInteger(body.expectedValue)&&body.expectedValue>=0&&body.expectedValue<=100))return null;
 const parsed=body.mode==="automatic"?{mode:"automatic"}:body.mode==="manual"?{mode:"manual",value:body.value}:null;
 const patch=buildRelationshipMetricPatch(body.field,parsed);
 return patch?{fromId:body.fromId,toId:body.toId,field:body.field,expectedManual:body.expectedManual,expectedValue:body.expectedValue,patch}:null;
}
export async function saveCityRelationshipEdit(db,edit){
 const rows=await db("character_relationships",{character_id:"eq."+edit.fromId,target_character_id:"eq."+edit.toId,
   select:"id,character_id,target_character_id,trust,affection,tension,trust_manual,affection_manual,tension_manual",limit:"1"});
 const row=rows?.[0];
 if(!row||String(row.character_id)!==edit.fromId||String(row.target_character_id)!==edit.toId)return null;
 if(metric(row[edit.field])!==edit.expectedValue||row[edit.field+"_manual"]!==edit.expectedManual)return null;
 const updated=await db("character_relationships",{id:"eq."+String(row.id)},"PATCH",{...edit.patch,updated_at:new Date().toISOString()});
 const edge=projectCityRelationshipEdges(updated,[{characterId:edit.fromId},{characterId:edit.toId}])[0];
 if(!edge||edge.fromId!==edit.fromId||edge.toId!==edit.toId||Object.entries(edit.patch).some(([key,value])=>key.endsWith("_manual")?edge.manual?.[key.slice(0,-7)]!==value:edge[key]!==value))throw new Error("Relationship write not confirmed");
 return edge;
}
