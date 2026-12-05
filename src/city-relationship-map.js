// Read-only presentation for the authorized world owner, not character knowledge.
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
   seen.add(key);result.push({fromId,toId,trust,affection,tension});
   if(result.length>=1000)break;
 }
 return result;
}
