// The reviewer is not a character. Never treat its free-form analysis as
// dialogue, and never scrape a reply out of an explanation.
export function isStoryReviewCommentary(value){
 const text=String(value??"").normalize("NFKC").toLowerCase().replace(/ё/g,"е");
 return /(?:^|\n)\s*(?:[#>*_–—-]+\s*)*(?:черновик\s+(?:этой\s+)?(?:реплики|ответа)|проверка\s+(?:черновика|реплики|ответа|авторства)|результат\s+проверки|исправленный\s+(?:ответ|текст)|draft\s+(?:reply|response)|review\s+(?:result|verdict))[^\n]{0,130}(?:соблюда|соответству|наруш|прош[её]л|:|is\s+valid|complies)/iu.test(text) ||
  /(?:^|[.!?\n])\s*(?:возвращаю|оставляю|верну)\s+(?:исходный\s+)?(?:текст|черновик|реплику|ответ)\s+без\s+изменений(?:[.!?\s]|$)/iu.test(text);
}

export function readStoryReplyReview(value,draft){
 const text=String(value??"").trim();
 if(!text||text.length>8000)return "";
 // Some providers wrap the whole JSON response in a Markdown fence. Accept
 // that presentation only; never strip prose before or after a verdict.
 const fenced=text.match(/^```(?:json)?[\t ]*\r?\n([\s\S]*?)\r?\n```$/iu);
 let obj;
 try{obj=JSON.parse(fenced?.[1]??text);}catch{return "";}
 if(!obj||typeof obj!=="object"||Array.isArray(obj))return "";
 const fields=Object.keys(obj);
 const checked=obj.status==="unchanged"&&fields.length===1?String(draft??"").trim():
  obj.status==="edited"&&fields.length===2&&typeof obj.text==="string"?obj.text.trim():"";
 return checked&&!isStoryReviewCommentary(checked)?checked:"";
}
