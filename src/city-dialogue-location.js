import {cityPlaceDisplayName,cityPlaceIdentity,getCityLocation,isStripClubArea} from "./city-navigation.js";
import {isPublicMovementLocation} from "./city-world-location.js";

const phrases={
  park:"в парке",cafe:"в кафе",restaurant:"в ресторане",waterfront:"на набережной",gym:"в зале",
  hotel:"в гостинице",bank:"в банке",cityhall:"в мэрии",mall:"в торговом центре",office:"в деловом квартале",
  residential:"в жилом квартале",center:"в центре",nightclub:"в ночном клубе",
  restlobby:"в ресторане у входа",resthall:"в основном зале ресторана",
  restterrace:"на террасе ресторана",restbar:"в баре ресторана",
  cafehall:"в основном зале кафе",cafecounter:"у стойки в кафе",
  cafewindow:"в кафе у окна",cafepatio:"на террасе кафе",
};

export function currentPlacePhrase(place) {
  if (place?.kind==="home") return "дома";
  if (place?.kind==="transit") return "в дороге";
  if (place?.kind!=="public" || !isPublicMovementLocation(place.id) || isStripClubArea(place.id)) return "";
  const location=getCityLocation(place.id);
  return phrases[place.id] || phrases[location.parent] || "в «"+cityPlaceDisplayName(place.id)+"»";
}

export function currentPlaceInstruction(place) {
  const phrase=currentPlacePhrase(place);
  if (!phrase) return "Твоё текущее место не подтверждено. Не придумывай, где ты сейчас. Расписание, адрес и прежние разговоры этого не подтверждают.";
  const where=place.kind==="public"?cityPlaceDisplayName(place.id):phrase;
  return "ТВОЁ МЕСТО СЕЙЧАС: "+where+". Если это уместно, говори от первого лица «Я сейчас "+phrase+"». "+
    "Это важнее прежних реплик, расписания и воспоминаний. Место Макса из этого неизвестно. Не упоминай место без повода и не переноси его в прошлое.";
}

// Accept only an explicit first-person, present-tense assertion. Preserve
// plans, questions addressed to Max, past memories, denials and quotations.
const claims=new Map([
  ...Object.entries(phrases).map(([id,phrase])=>[phrase,id]),
  ["дома","home"],["у себя дома","home"],["у нас дома","home"],["у меня дома","home"],["в квартире","home"],
  ["в спортзале","gym"],["в тренажерном зале","gym"],["в отеле","hotel"],
  ["в дороге","transit"],["в пути","transit"],
]);
const placeWords=[...claims.keys()].sort((a,b)=>b.length-a.length).join("|");
const verb="сижу|лежу|нахожусь|отдыхаю|остаюсь|ужинаю|завтракаю|обедаю|жду тебя|работаю";
const now="пока|сейчас|снова|опять|теперь|тут|уже|просто|как раз|все еще";
const assertion=new RegExp(
  "(?:^|[,;:!?.…]\\s*|(?:^|\\s)(?:а|но|и)\\s+)"+
  "(?:(?:ну|вот|да|"+now+")\\s+){0,3}"+
  "(?:я|"+verb+")\\s+(?:(?:я|"+verb+"|"+now+"|же|сегодня)\\s+){0,4}"+
  "("+placeWords+")(?=$|[\\s,;:.!?…])","gu");
const inverted=new RegExp(
  "(?:^|[,;:!?.…]\\s*)(?:я )?("+placeWords+") (?:я )?(?:(?:"+now+") )?(?:"+verb+")(?=$|[\\s,;:.!?…])","gu");
const shortReply=new RegExp("^(?:сейчас|пока|уже|теперь) ("+placeWords+")[.!…]*$","u");
// In Russian the verb can come after the place ("я дома была утром").
const otherTime=/^(?:\s+у [а-яё-]+)?(?:\s+(?:только|уже|еще|тогда|утром|вечером|позже|сегодня)){0,2}\s+(?:был[аио]?|буду|бываю|бывает|обычно|раньше|вчера|завтра|иногда|потом|часто|по вечерам|тогда|когда|сидел[аи]?|осталась|остался|побуду|останусь|посижу|живу|сплю)(?![а-яё])/u;
const withoutQuotes=text=>text.replace(/«[^»]*»|"[^"]*"|“[^”]*”|„[^“]*“/gu,quote=>"~".repeat(quote.length));

function* sentencesWithClaims(text) {
  // Mask quotes without changing offsets so quoted punctuation doesn't
  // split the speaker's own sentence or turn past dialogue into a claim.
  for(const piece of withoutQuotes(text).matchAll(/[^.!?…]*[.!?…]+|[^.!?…]+$/gu)) {
    const sentence=text.slice(piece.index,piece.index+piece[0].length).trim();
    const normalized=piece[0].toLowerCase().replace(/ё/gu,"е").replace(/\s+/gu," ").trim();
    const matches=[...normalized.matchAll(assertion),...normalized.matchAll(inverted)];
    const short=normalized.match(shortReply);
    if (short) matches.push(short);
    const places=matches.filter(hit=>{
      const tail=normalized.slice(hit.index+hit[0].length);
      return !otherTime.test(tail) && !(hit[1]==="в центре" && /^ (?:внимания|событий|зала|стола|комнаты)/u.test(tail));
    }).map(hit=>claims.get(hit[1]));
    yield {sentence,places};
  }
}

export function mentionsOwnPlace(text) {
  for (const {places} of sentencesWithClaims(String(text||""))) if(places.length) return true;
  return false;
}

function agrees(place,claim) {
  if (!currentPlacePhrase(place)) return false;
  if (place.kind!=="public") return place.kind===claim;
  const identity=cityPlaceIdentity(place.id);
  return [place.id,identity?.parentLocationId,identity?.buildingId].includes(claim);
}

// Last check runs on the actual deliverable, including a verifier rewrite.
// Replace a contradictory sentence rather than transplanting its invented
// surroundings into a different place. Leave unrelated sentences intact.
export function groundCurrentPlace(text,place) {
  if (!text) return text;
  const phrase=currentPlacePhrase(place);
  let fixed=false;
  const sentences=[];
  for(const {sentence,places} of sentencesWithClaims(text)) {
    if (!places.some(claim=>!agrees(place,claim))) {
      sentences.push(sentence);
      continue;
    }
    if (!fixed) sentences.push(phrase?"Я сейчас "+phrase+".":"Сейчас не могу точно сказать, где я.");
    fixed=true;
    const question=sentence.match(/[,;]\s*((?:а\s+)?(?:ты|тебе|у тебя|где ты|как у тебя)(?:\s+[^?]*)?\?)$/iu)?.[1];
    if (question) sentences.push(question[0].toUpperCase()+question.slice(1));
  }
  return fixed?sentences.join(" "):text;
}
