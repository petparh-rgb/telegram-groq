import {citySofiaId} from "./city-sofia-wardrobe.js";

const address="(?:софия|софушка|соф|милая|любимая|принцесса|родная|солнышко)";
const normalize=value=>String(value??"").normalize("NFC").toLocaleLowerCase("ru-RU").replace(/ё/gu,"е").replace(/\s+/gu," ").trim();
const adverbs="(?:(?:очень|так|сильно) ){0,2}";
const love="(?:(?:я )?"+adverbs+"люблю тебя|(?:я )?тебя "+adverbs+"люблю)";
const desire="(?:(?:очень |сильно |дико |так )?хочу(?: тебя)?|тебя (?:очень |сильно |дико |так )?хочу)";
const mixedLove=love+"(?:,)? и "+desire;
const miss="(?:(?:я )?(?:(?:очень |так )?соскучился по тебе|по тебе (?:очень |так )?соскучился|(?:очень |так )?скучаю по тебе|по тебе (?:очень |так )?скучаю))";
const dear="(?:ты мне (?:очень |так )?дорога|ты (?:очень |так )?дорога мне)";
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
 return null;
}

const replies={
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
 if(!current||current.length>800||!new RegExp(love+"|ты мне (?:очень )?дорога|соскучился по тебе|будь (?:со мной )?нежн|нежнее со мной|обними меня","u").test(current))return "";
 return "ТЕКУЩАЯ РЕПЛИКА МАКСА: если он сейчас выражает любовь, заботу или просит нежности, сначала ответь на его чувство прямо, коротко и ласково, как любимому человеку. Не оценивай послушание, не назначай задания и не продолжай прежнюю роль по инерции. Если он одновременно выражает любовь и влечение, ответь на оба, не теряя тепла, и скажи от себя о собственном желании. Учитывай остальной смысл его слов, не придумывай за него действий или чувств. Если он приводит чужую фразу или говорит с другим участником, не выдавай это за признание тебе.";
}
