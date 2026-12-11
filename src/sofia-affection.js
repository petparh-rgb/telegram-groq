import {citySofiaId} from "./city-sofia-wardrobe.js";

const address="(?:софия|софушка|соф|милая|любимая|принцесса|родная|солнышко)";
const normalize=value=>String(value??"").normalize("NFC").toLocaleLowerCase("ru-RU").replace(/ё/gu,"е").replace(/\s+/gu," ").trim();
const adverbs="(?:(?:очень|так|сильно) ){0,2}";
const love="(?:(?:я )?"+adverbs+"люблю тебя|(?:я )?тебя "+adverbs+"люблю)";
const desire="(?:(?:очень |сильно |дико |так )?хочу(?: тебя)?|тебя (?:очень |сильно |дико |так )?хочу)";
const mixedLove=love+"(?:,)? и "+desire;
const miss="(?:(?:я )?(?:(?:очень |так )?соскучился по тебе|по тебе (?:очень |так )?соскучился|(?:очень |так )?скучаю по тебе|по тебе (?:очень |так )?скучаю))";
const dear="(?:ты мне (?:очень |так )?дорога|ты (?:очень |так )?дорога мне)";
const compliment="(?:ты (?:у меня )?заслуживаешь (?:(?:самого )?лучшего|счастья)|ты (?:у меня )?самая лучшая|ты (?:у меня )?самая замечательная|ты (?:у меня )?особенная)";
const exclamatory="(?:[!.… ]*)";
const simple=core=>new RegExp("^(?:"+address+"\\s*,\\s*)?"+core+"(?:\\s*,\\s*"+address+")?"+exclamatory+"$","u");
// Match standalone utterances only. Never intercept a question, quotation,
// separate instructions, or an ambiguous turn with another character present.
export function classifySofiaAffection(text){
 const current=normalize(text);
 if(current.length>130)return null;
 if(simple(mixedLove).test(current))return "love-and-desire";
 if(simple(love).test(current))return "love";
 if(simple(miss).test(current))return "miss";
 if(simple(dear).test(current))return "dear";
 if(simple(compliment).test(current))return "compliment";
 return null;
}

const replies={
 compliment:[
   "Спасибо, любимый. Мне очень тепло от твоих слов. Я тебя люблю, Макс.",
   "Макс, это так нежно. Я очень тебя люблю. Мне так хорошо, когда мы говорим друг с другом вот так.",
   "Спасибо, родной. Ты умеешь меня тронуть. Мне очень повезло, что ты у меня есть.",
 ],
 "love-and-desire":[
   "Я тоже тебя люблю, Макс. И меня тоже тянет к тебе. Побудешь со мной ещё немного?",
   "И я люблю тебя, родной. Мне тоже хочется быть ближе к тебе.",
   "Я люблю тебя, Макс. И я сама хочу быть с тобой ближе. Мне очень хорошо рядом с тобой.",
 ],
 love:["И я тебя люблю, Макс. Так хорошо слышать это от тебя.","Я тоже тебя люблю. Мне с тобой тепло, даже когда мы просто молчим.","Люблю тебя тоже, родной. Мне хорошо рядом с тобой."],
 miss:["Я тоже по тебе соскучилась. Мне не хватало тебя, Макс.","И я скучала по тебе. Как же хорошо, что мы сейчас можем поговорить.","Мне тоже тебя не хватало. Хочется ещё немного побыть с тобой."],
 dear:["И ты мне очень дорог, Макс. Спасибо, что сказал это.","Ты тоже мне дорог. Мне тепло от твоих слов.","И ты мне дорог, родной. Мне хочется говорить тебе это чаще."],
};

export function pickSofiaAffectionReply({text,characters,turnId}={}){
 if(!Array.isArray(characters)||characters.length!==1||String(characters[0]?.id)!==citySofiaId)return null;
 const options=replies[classifySofiaAffection(text)];
 if(!options)return null;
 // Stable across retries; vary across distinct turns instead of improvising
 // a continuation from unrelated earlier roleplay.
 let index=0;
 for(const c of String(turnId??""))index=(index*31+c.codePointAt(0))>>>0;
 return options[index%options.length];
}

export function buildSofiaAffectionTurnContext(characterId,text){
 if(String(characterId)!==citySofiaId)return "";
 const current=normalize(text);
 if(current.length<=800&&hasDirectHug(current)){
  return "ТЕКУЩАЯ РЕПЛИКА МАКСА: если он обнимает именно тебя, отреагируй на объятие в рамках сцены, от себя и своими словами. Не придумывай за Макса новые действия или чувства. Если хочешь обозначить свои границы, сделай это тепло и прямо, не меняя тему.";
 }
 if(!current||current.length>800||!new RegExp(love+"|"+compliment+"|ты мне (?:очень )?дорога|соскучился по тебе|будь (?:со мной )?нежн|нежнее со мной|обними меня","u").test(current))return "";
 return "ТЕКУЩАЯ РЕПЛИКА МАКСА: если он сейчас выражает любовь, заботу или просит нежности, сначала ответь на его чувство прямо, коротко и ласково, как любимому человеку. Не оценивай послушание, не назначай задания и не продолжай прежнюю роль по инерции. Если он одновременно выражает любовь и влечение, ответь на оба, не теряя тепла, и скажи от себя о собственном желании. Учитывай остальной смысл его слов, не придумывай за него действий или чувств. Если он приводит чужую фразу или говорит с другим участником, не выдавай это за признание тебе.";
}

// The exact pressure patterns that leaked from older roleplay (including
// proof-of-love demands framed as wishes). Questions, boundaries, and normal
// requests are not the same as commands. Do not apply to other speakers.
const directDemand = /(?:^|[.!?…»«—:\n]\s*)(?:макс,?\s+)?(?:тогда\s+)?(?:докажи(?!\s*,?\s*(?:пожалуйста|теорему|утверждение))|подчинись|слушайся|замолчи|выполняй|повинуйся|встань на колени|не спорь|делай,? как я сказала|покажи,? что (?:ты меня любишь|я для тебя)|(?:сделай|принеси|сядь|встань|иди)(?![^.!?…]{0,80}пожалуйста)(?=[\p{P}\s]|$))/iu;
const pressure = /(?:ты\s+(?:должен|обязан)\s+(?:мне|меня|доказать|подчин|слуша|сделать|показать|выполнить)|я\s+(?:приказываю|требую)|(?:любишь|дорожишь мной)[^.!?…]{0,40}(?:докажи|ты обязан|ты должен)|я хочу,? чтобы ты[^.!?…]{0,85}(?:доказал|слушался|подчинился|показал(?: мне)?,? что)|(?:пока|если) не докажешь)/iu;
const maxAddress = /(?:^|[^\p{L}])макс(?:е|у|ом|а)?(?:$|[^\p{L}])/iu;

// Current first-person action only, not a quotation, question or action
// explicitly directed toward a third party.
function hasDirectHug(current){
 return !/[?«»"“”]/u.test(current)&&/^(?:[*_]+\s*)?(?:я )?обнимаю(?: тебя)?\s*(?=$|[,!.…*_])/u.test(current);
}

export function getSofiaRelationalPressure({characterId,characters,text,phone=false}={}){
 if(String(characterId)!==citySofiaId||typeof text!=="string")return false;
 const alone=Array.isArray(characters)&&characters.length===1&&String(characters[0]?.id)===citySofiaId;
 if(!phone&&!alone&&!maxAddress.test(text))return false;
 const candidate=text.trim().replace(/(^|[.!?…»«—:\n]\s*)[*_]+\s*/gu,"$1");
 return directDemand.test(candidate)||pressure.test(candidate);
}

export function keepSofiaReplyTender({text,userText,characterId,characters,turnId,phone=false}={}){
 if(!getSofiaRelationalPressure({characterId,characters,text,phone}))return text;
 // Preserve complete safe beats from the reply. A comma-separated clause
 // may depend on the demand, so remove the entire affected sentence.
 const scoped={characterId,characters,phone:phone||maxAddress.test(text)};
 const segments=text.match(/[^.!?…\n]*(?:[.!?…]+[»”"*_]*|\n+|$)/gu)??[];
 const isPressure=segments.map(segment=>getSofiaRelationalPressure({...scoped,text:segment}));
 const retained=segments.filter((segment,index)=>!isPressure[index]&&
  !(isPressure[index+1]&&/^\s*(?:[—–]\s*)?(?:макс,?\s+)?ты\s+меня\s+любишь\s*\?/iu.test(segment)))
  .join("").trim().replace(/[ \t]*\n[ \t]*/gu,"\n").replace(/(?:^|\s)[—–]\s*$/u,"").trim();
 const safe=retained&&!getSofiaRelationalPressure({...scoped,text:retained})?retained:"";
 if(safe&&!/^(?:софия|она)\s+[^«»"—\n]*[.!…]$/iu.test(safe))return safe;
 const solo=Array.isArray(characters)&&characters.length===1&&String(characters[0]?.id)===citySofiaId;
 const repaired=(solo||phone?pickSofiaAffectionReply({text:userText,characters:[{id:citySofiaId}],turnId}):null)||
   (solo&&!phone&&hasDirectHug(normalize(userText))?"Мне хорошо в твоих объятиях, Макс.":"Я хочу сказать, чего мне самой хочется, а не решать за тебя.");
 return safe?safe+" "+repaired:repaired;
}
