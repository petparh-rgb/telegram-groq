import {randomInt} from "node:crypto";
import {citySofiaId} from "../city-sofia-wardrobe.js";
import {readBankRecovery} from "./bank-recovery.js";

export const bankBetrayalField="city_bank_betrayal_experiment";
export const bankCaseActions=Object.freeze(["start","legend","answer","talk","audit","wait","reveal","separate","bundle","split","invite","friends","meet","romance","reset"]);
const investigation=new Set(["talk","audit","wait"]), bids=new Set(["bundle","split"]);
const epoch=n=>Number.isSafeInteger(n)&&n>=0;
const paused=(world,worldId)=>world?.city_sofia_bank_handover?.worldId===worldId&&world?.city_sofia_bank_handover?.pauseBetrayal===true;
const uuid=s=>typeof s==="string"&&/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/iu.test(s);
const placeIds=new Set(["waterfront","waterpier","waterbenches","waterview","waterbeach"]);
const lera={name:"Валерия Серебрякова",age:25,profession:"Основательница архитектурного бюро",
 note:"Макс когда-то поручился за её первый большой проект, когда студия осталась без заказов. Она открыла своё бюро и выкупила долг. Появляется не из чувства долга: хочет узнать, как он на самом деле, и помочь тем, что умеет."};
const evidence={
 talk:["София сама назвала получателя и признала, что знала о фиктивном проекте.","После разговора посредник отменил встречу с Дарьей; признание ещё нужно подтвердить."],
 audit:["В выписках Дарья находит повторное распоряжение Софии после письменного отказа провести платёж.","Документы связывают её с выводом денег, но не раскрывают организатора."],
 wait:["Свидетель встречи подтверждает: София сама потребовала, чтобы ей передали весь банк.","Пока Макс ждал, Гранов добился включения банка в общий лот. Раздел займёт три игровых дня."],
};
const adult=c=>uuid(c?.id)&&Number.isInteger(Number(c.age))&&Number(c.age)>=18&&Number(c.age)<=120&&
 typeof c.name==="string"&&c.name.trim().length>0&&c.name.trim().length<=80;
function rowOf(world,worldId,cityMs){
 if(paused(world,worldId))return null;
 const r=world?.[bankBetrayalField];
 if(r?.version!==1||r.worldId!==worldId||!epoch(cityMs)||!Number.isInteger(r.step)||r.step<1||r.step>10||
  !Array.isArray(r.at)||r.at.length!==r.step||!r.at.every((t,i)=>epoch(t)&&t<=cityMs&&(!i||t>=r.at[i-1])))return null;
 if(r.step>=4&&!investigation.has(r.route)||r.step>=5&&(!uuid(r.finding?.id)||typeof r.finding?.name!=="string"||
   !r.finding.name.trim()||r.finding.name.length>80)||r.step>=7&&!bids.has(r.bid))return null;
 if(r.step>=8&&!["invite","friends"].includes(r.response)||r.step>=9&&r.response!=="invite"||
   r.step>=10&&!["friends","romance"].includes(r.relationship))return null;
 return r;
}
function startBlock({world,worldId,cityMs,characters,playerId}){
 if(!epoch(cityMs)||world?.city_municipal_bank?.sale?.buyerId!==playerId||!readBankRecovery({world,worldId,cityMs})?.invested||
   !Array.isArray(characters)||!characters.some(c=>adult(c)&&c.id===citySofiaId))return "Дело откроется после покупки и вложений в банк.";
 const trip=world.living_world_group_vacation;
 if(trip&&(trip.worldId!==worldId||trip.status!=="returned"||!epoch(trip.returnedCityAt)||trip.returnedCityAt>cityMs))
   return "Прокурор выйдет на связь после возвращения Софии. Поездка сама по себе ничего не меняет.";
 return null;
}
const button=(kind,title,note,available=true)=>({kind,title,note,available});
const act=(kind,title,note)=>[button(kind,title,note)];
const titles=["","Материалы Дарьи","Новость о разорении","Звонок Валерии","Первая улика","Они поделили банк","София сняла маску","Торги закончены","Следующий шаг","На набережной","После встречи"];
export function readBankBetrayalCase(scope){
 const {world,worldId,cityMs,confirmedLocationId}=scope;
 if(paused(world,worldId))return {title:"Закрытое дело",text:"Эта экспериментальная ветка пока на паузе. Основная история Новоленда продолжается.",choices:[]};
 const r=rowOf(world,worldId,cityMs);
 if(!r){
  const block=world?.[bankBetrayalField]?"Сохранение дела не прошло проверку.":startBlock(scope);
  if(!world?.city_municipal_bank?.sale)return null;
  return {title:"Закрытое дело",text:block??"Марина просит Макса о личном разговоре. Эксперимент можно откатить, не трогая городские счета, поездку или прежнюю историю.",
    choices:block?[]:act("start","Выслушать прокурора","Сохранить точку до первого разговора.")};
 }
 const i=r.step,e=evidence[r.route];
 let text="",choices=[];
 switch(i){
 case 1:text="Дарья передала Марине Соколовой выписки: после покупки три вложения Макса на 25 млн ушли по распоряжениям Софии. Марина, подруга Макса, предупреждает: кто-то вокруг него заранее знал каждую сумму. Это ещё не доказательство сговора.";
 choices=act("legend","Дать прессе поверить в разорение","Новость появится в «Городском взгляде». На счетах ничего не меняется.");break;
 case 2:text="У Макса звонит телефон. Валерия Серебрякова слышала про разорение и не верит, что все, кому Макс помогал, теперь вдруг заняты.";choices=act("answer","Ответить на звонок Валерии");break;
 case 3:text="«Когда у меня закрывалось бюро, ты даже не спрашивал, смогу ли я вернуть тебе долг. Если тебе сейчас нужен кто-то, кто просто приедет, я приеду. Но прежде скажи: ты сам в порядке?»";
 choices=[button("talk","Спросить Софию напрямую","Признание может стоить доступа к посреднику."),button("audit","Проверить последний платёж","Добыть документы, не предупреждая Софию."),button("wait","Дождаться встречи с Грановым","Услышать, чего она требует, но дать сопернику время утвердить лот.")];break;
 case 4:text=e.join(" ");choices=act("reveal","Сверить улику с материалами Марины","Узнать, кто подтвердил уговор на встрече.");break;
 case 5:text="Дарья нашла документы о том, кто финансировал карьеру Софии ещё до знакомства с Максом. После покупки банка София сознательно сливала вложения: за это ей обещали весь банк. Гранову обещали поддержку на выборах, сети — бизнес Макса. Марина установила того, кто лично подтвердил этот раздел.";
 choices=act("separate","Встретиться с Софией до торгов");break;
 case 6:text="«Банк должен был стать моим. Я не ошибалась, Макс. Я знала, куда уходили деньги». София открыто выбирает их сторону и съезжает до торгов. Теперь решение за Максом: сеть уже выставила 5,2 млрд за общий лот. О его резерве в триллион они не знают.";
 choices=[button("bundle","Перебить ставку: 5,3 млрд","Выкупить банк и бизнес вместе, принять восстановление банка на себя."),button("split","Разделить лот и выкупить бизнес","Выиграть отдельные торги за 4,7 млрд; банк останется под временным надзором.")];break;
 case 7:text=r.bid==="bundle"?"Бизнес и банк остались у Макса. Он снова отвечает за восстановление банка; вкладчики сохранили доступ к деньгам.":"Макс выкупил бизнес. Банк не продали; его судьбу решат отдельно "+(r.route==="wait"?"через три игровых дня.":"через игровой день.");
 choices=[button("invite","Пригласить Валерию на прогулку","Не как благодарность за услугу, а потому что хочется её снова увидеть."),button("friends","Поблагодарить как друга")];break;
 case 8:text=r.response==="invite"?"«Да. На набережной. Только, пожалуйста, сегодня без разговоров о том, кому что принадлежит».":"Валерия принимает благодарность. Между ней и Максом остаётся дружеская связь.";
 choices=r.response==="invite"?[button("meet","Встретиться на набережной","Зайди на набережную в центре города.",placeIds.has(confirmedLocationId))]:[];break;
 case 9:text="Они задерживаются у воды. Валерия берёт Макса за руку: «Я пришла поддержать тебя. Но теперь ловлю себя на том, что хочу увидеться снова. Уже не из-за твоих трудностей. А ты?»";
 choices=[button("romance","Сказать, что тоже хочет увидеться"),button("friends","Остаться друзьями")];break;
 case 10:text=r.relationship==="romance"?"Макс отвечает взаимностью. Валерия предлагает следующее свидание сама. Это начало отношений, а не новый брак.":"Они договариваются остаться друзьями. Валерия не отказывается от дружбы из-за этого.";
 }
 return {title:titles[i],text,step:i,choices:[...choices,button("reset","Вернуться к точке отката","Убрать только последствия закрытого дела, не откатывая остальной город.")],
  ...(i>=2?{support:{...lera,...(i>=10?{relationship:r.relationship}:i===8&&r.response==="friends"?{relationship:"friends"}:{})}}:{}),
  ...(i>=5?{finding:r.finding.name}:{}),...(i>=6?{sofia:"Не жена Макса · съехала"}:{})};
}
export function applyBankBetrayalCase(scope,kind){
 const {world,worldId,cityMs,characters,playerId}=scope;
 if(!bankCaseActions.includes(kind)||!readBankBetrayalCase(scope)?.choices.some(b=>b.kind===kind&&b.available))return null;
 const r=rowOf(world,worldId,cityMs);
 if(kind==="reset"){
  const {[bankBetrayalField]:old,...base}=world;
  // Do not change any other canonical state, including existing marriage data.
  return base;
 }
 if(kind==="start")return {...world,[bankBetrayalField]:{version:1,worldId,step:1,at:[cityMs]}};
 const replace={...r,step:r.step+1,at:[...r.at,cityMs]};
 if(investigation.has(kind))replace.route=kind;
 if(kind==="reveal"){
  const bank=world.city_municipal_bank;
  const excluded=new Set([playerId,citySofiaId,bank?.incumbent?.id,bank?.challenger?.id,bank?.deputy?.id]);
  const pool=[...new Map(characters.filter(c=>{
   const role=c.formerCivicSchedule?.profile_key??c.staffOriginalSchedule?.profile_key??c.citySchedule?.profile_key;
   return adult(c)&&typeof role==="string"&&!excluded.has(c.id)&&!c.sofiaOwnsAgency&&
    !/^city-(mayor|deputy-mayor|police-officer|prosecutor|judge|journalist)$/.test(role);
  }).map(c=>[c.id,c])).values()];
  if(!pool.length)return null;
  const lead=pool[randomInt(pool.length)];
  replace.finding={id:lead.id,name:lead.name.trim()};
 }
 if(bids.has(kind))replace.bid=kind;
 if(r.step===7)replace.response=kind;
 if(r.step===9)replace.relationship=kind;
 return {...world,[bankBetrayalField]:replace};
}
export function readBankBetrayalNews({world,worldId,cityMs}){
 const r=rowOf(world,worldId,cityMs);
 if(!r||r.step<2)return [];
 const news=[{key:"case-bankruptcy-legend",at:r.at[1],publication:"Городской взгляд",format:"Новости",
  title:"Источники сообщают о разорении Максима",text:"Издание сообщает о торгах: известный бизнес оценён в 10 млрд, старт — 5 млрд. Компания и суд не подтверждают официальное банкротство."}];
 if(r.step>=7)news.push({key:"case-auction-result",at:r.at[6],publication:"Городская хроника",format:"Новости",title:"Бизнес Максима остался у его группы",
  text:r.bid==="bundle"?"Компания Максима выиграла торги по общему лоту за 5,3 млрд. Банк продолжает работу.":"Компания Максима выкупила бизнес за 4,7 млрд. Банк вывели из продажи; счета вкладчиков доступны."});
 return news;
}
export function bankCaseSofiaSeparation(world,worldId,cityMs){
 const r=rowOf(world,worldId,cityMs);
 return r&&r.step>=6?{at:r.at[5],status:"separated"}:null;
}

export function formatBankCaseSofiaContext({world,worldId,actorId,cityMs}){
 if(actorId!==citySofiaId||!bankCaseSofiaSeparation(world,worldId,cityMs))return "";
 return "АКТУАЛЬНОЕ СОСТОЯНИЕ ВЕТКИ: София и Макс расстались. София открыто признала, что сознательно срывала восстановление банка, рассчитывая стать его владелицей, и съехала. Не называй себя женой Макса, не говори, что живёшь с ним. Воспоминания об их общей жизни остаются. Не добавляй неподтверждённых деталей.";
}
