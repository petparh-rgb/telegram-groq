import {createHash} from "node:crypto";
// General-purpose literary statistics only. No raw text, excerpts,
// inferred intimate preferences, instructions, or plot events are retained.
export const MAX_LITERARY_BYTES=1024*1024;
const MAX_REPORTS=40;
const safeId=v=>typeof v==="string"&&/^[a-zA-Z0-9_-]{1,128}$/.test(v);
export function analyzeLiteraryText(bytes){
 if(!(bytes instanceof Uint8Array)||!bytes.length||bytes.length>MAX_LITERARY_BYTES)throw Error("Invalid text size");
 const text=new TextDecoder("utf-8",{fatal:true}).decode(bytes).replace(/\r\n?/g,"\n");
 if(/\p{Cc}/u.test(text.replace(/[\n\t]/g,"")))throw Error("Invalid text encoding");
 const words=text.match(/[\p{L}\p{N}]+(?:[-’'][\p{L}\p{N}]+)*/gu)||[];
 if(words.length<30)throw Error("Text too short");
 const sentences=text.split(/[.!?…]+(?:\s|$)/u).filter(s=>/[\p{L}\p{N}]/u.test(s));
 const paragraphs=text.split(/\n\s*\n/u).filter(p=>/[\p{L}\p{N}]/u.test(p));
 const lines=text.split("\n").filter(l=>l.trim());
 const rounded=n=>Math.round(n*10)/10;
 return {id:createHash("sha256").update(text).digest("hex"),words:words.length,sentences:sentences.length,paragraphs:paragraphs.length,
   averageWordsPerSentence:rounded(words.length/Math.max(1,sentences.length)),
   dialogueLinePercent:rounded(100*lines.filter(l=>/^\s*[—–-]\s*\S/u.test(l)).length/lines.length),
   questionCount:(text.match(/\?/g)||[]).length,exclamationCount:(text.match(/!/g)||[]).length};
}
const fields=["words","sentences","paragraphs","averageWordsPerSentence","dialogueLinePercent","questionCount","exclamationCount"];
function validReport(r){
 return r&&/^[a-f0-9]{64}$/.test(r.id)&&fields.every(k=>typeof r[k]==="number"&&Number.isFinite(r[k])&&r[k]>=0&&r[k]<=MAX_LITERARY_BYTES)&&r.words>=30&&r.dialogueLinePercent<=100;
}
export function readLiteraryLibrary(raw,worldId,characterId){
 if(!safeId(worldId)||!safeId(characterId))throw Error("Invalid literary library scope");
 if(raw==null)return {version:1,worldId,characterId,reports:[]};
 if(raw.version!==1||raw.worldId!==worldId||raw.characterId!==characterId||!Array.isArray(raw.reports)||raw.reports.length>MAX_REPORTS||!raw.reports.every(validReport))throw Error("Invalid literary library");
 return {version:1,worldId,characterId,reports:raw.reports.map(r=>Object.fromEntries(["id",...fields].map(k=>[k,r[k]])))};
}
export function addLiteraryReport(raw,worldId,characterId,report){
 const library=readLiteraryLibrary(raw,worldId,characterId);
 if(!validReport(report))throw Error("Invalid literary report");
 if(library.reports.some(r=>r.id===report.id))return {library,duplicate:true};
 if(library.reports.length>=MAX_REPORTS)throw Error("Library is full");
 library.reports.push(Object.fromEntries(["id",...fields].map(k=>[k,report[k]])));
 return {library,duplicate:false};
}
export function summarizeLiteraryLibrary(library){
 const reports=library.reports;
 if(!reports.length)return "Библиотека пуста.";
 const words=reports.reduce((n,r)=>n+r.words,0),sentences=reports.reduce((n,r)=>n+r.sentences,0);
 const dialogue=reports.reduce((n,r)=>n+r.dialogueLinePercent,0)/reports.length;
 return ["Документов: "+reports.length,"Слов: "+words,"Средняя длина предложения: "+(words/Math.max(1,sentences)).toFixed(1),"Средняя доля строк диалога: "+dialogue.toFixed(1)+"%"].join("\n");
}
