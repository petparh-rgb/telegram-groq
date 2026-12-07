// Participation intervals are message-ID bounds, not guessed clock times.
// An explicitly absent interval never grants firsthand knowledge.
const idPattern=/^[0-9]{1,19}$/;
function boundary(value){
 if(typeof value!=="string"||!idPattern.test(value)||BigInt(value)<1n||BigInt(value)>9223372036854775807n)throw Error("Invalid participation boundary");
 return BigInt(value);
}
export function normalizeParticipationIntervals(rows){
 if(!Array.isArray(rows)||!rows.length||rows.length>1000)throw Error("Participation history unavailable");
 const intervals=rows.map(row=>{
  if(!row||!["initial","invited","returned"].includes(row.source))throw Error("Unknown participation source");
  const joined=row.joinedMessageId===null?null:boundary(row.joinedMessageId);
  const left=row.leftMessageId===null?null:boundary(row.leftMessageId);
  if((row.source==="initial")!==(joined===null)||left!==null&&joined!==null&&left<=joined)throw Error("Invalid participation interval");
  return {joined,left,source:row.source};
 }).sort((a,b)=>a.joined===null?-1:b.joined===null?1:a.joined<b.joined?-1:a.joined>b.joined?1:0);
 for(let i=0;i<intervals.length;i++){
  const p=intervals[i-1],v=intervals[i];
  if(i&&(!p||p.left===null||v.joined===null||v.joined<=p.left||v.source!=="returned"))throw Error("Overlapping participation intervals");
  if(!i&&v.source==="returned")throw Error("Missing first participation interval");
 }
 return intervals;
}
export function messageInParticipation(messageId,intervals){
 const id=boundary(messageId);
 return intervals.some(v=>(v.joined===null||id>=v.joined)&&(v.left===null||id<=v.left));
}
export function participationAllowsSources(sourceIds,intervals){
 if(!Array.isArray(sourceIds)||!sourceIds.length)return false;
 try{return sourceIds.every(id=>messageInParticipation(id,intervals));}catch{return false;}
}
export function projectParticipationContext({story,history,intervalRows,sceneState="",storySummary="",groupPlan=""}){
 const intervals=normalizeParticipationIntervals(intervalRows);
 const latest=intervals.at(-1);
 if(latest.left!==null)throw Error("Participant is not active");
 if(intervals.length===1&&latest.joined===null)return {story,history,sceneState,storySummary,groupPlan};
 const visible=(Array.isArray(history)?history:[]).filter(m=>{
  try{return messageInParticipation(String(m.id??""),intervals);}catch{return false;}
 });
 return {story:{...story,scene:"",summary:"",title:"Текущая встреча"},history:visible,sceneState:"",storySummary:"",
 groupPlan:"Учитывай только доступные реплики из периодов своего участия и личные воспоминания. Не считай события отсутствия известными, пока о них не рассказали."};
}
