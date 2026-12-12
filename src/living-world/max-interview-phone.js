const marker=/^(?:\[phone_callback\]\s*)?\[city_desk:([a-f0-9]{32}):([01]):([01])(?::([01]))?\](?:\s|$)/u;
export const readInterviewCall = context => {
 const m=marker.exec(String(context??""));
 return m?{interviewId:m[1],winter:m[2]==="1",previousDecline:m[3]==="1",verifiedJob:m[4]==="1"}:null;
};
const yes=/^(?:да|согласен|давай|готов|конечно|слушаю)[.!\s]*$/iu;
const no=/^(?:нет|не согласен|не сейчас|не хочу|давай позже|без интервью)[.!\s]*$/iu;
const stop=/^(?:стоп|закончи интервью|отменяю интервью|не публикуй|не надо публиковать)[.!\s]*$/iu;
const finished="Спасибо, Макс. После звонка пришлю точный текст на согласование. Без твоего «да» он не выйдет.";
const aborted="Поняла, останавливаю интервью. Публикации не будет.";
const clean=s=>String(s??"").replace(/[\x00-\x1f\x7f]+/gu," ").replace(/\s+/gu," ").trim();
export const interviewOpening = context => {
 const topic=readInterviewCall(context);
 if(!topic)return null;
 return topic.winter?"Макс, это Дарья Лебедева. Готовлю итоги года для городских новостей. У тебя есть несколько минут на интервью?":"Макс, это Дарья Лебедева, городские новости. Можно взять короткое интервью о твоих городских проектах?";
};
function question(topic,pairs){
 if(!pairs.length && topic.previousDecline)return "Ты раньше отказывался от интервью. Что изменилось сейчас?";
 const funded=topic.winter?"Какие проекты, которым ты помог, дали заметный результат к концу года?":"Как ты выбираешь, каким городским проектам помочь?";
 if(!pairs.length||pairs.length===1&&topic.previousDecline)return funded;
 const fundingAnswer=pairs.find(p=>p.question===funded)?.answer||"";
 if(pairs.length===(topic.previousDecline?2:1)){
  if(/не (?:знаю|следил|проверял)|нет результата|без комментариев/iu.test(fundingAnswer))return "Как жителям отличить объявленное финансирование от реального результата, если пока нет подтверждения?";
  if(topic.verifiedJob)return "София работает танцовщицей в стрип-клубе. Как ты относишься к её работе и к тому, что её обсуждают публично?";
  if(!topic.previousDecline)return "Вашу семью много обсуждают. Что ты считаешь справедливым обсуждать публично о работе Софии, а что должно остаться только между вами?";
  return "Как вы с Софией договариваетесь о границе между вашей публичной работой и личной жизнью?";
 }
 if(/работе Софии|танцовщицей в стрип-клубе/iu.test(pairs.at(-1)?.question??"")){
  const last=pairs.at(-1).answer;
  if(/не обсужда|личное|не хочу|без комментариев|не знаю/iu.test(last))return "Поняла, оставим личное. Какие результаты своей помощи ты готов показать жителям и к какому сроку?";
  if(/довер|поддерж|горж|свобод/iu.test(last))return "Ты говоришь о поддержке. Как отвечаешь тем, кто пытается судить о твоих городских решениях по личной жизни вашей семьи?";
  return "Что из того, что обсуждают о вашей семье, ты можешь подтвердить сам, а что считаешь домыслами?";
 }
 return "По какому конкретному признаку жители смогут проверить, что помощь дала результат?";
}
// Replay only the deterministic question/reply sequence from persisted call_messages.
// A user utterance is never interpreted as an answer to a question that wasn't saved.
function interpret(context, rows){
 const topic=readInterviewCall(context);
 if(!topic||rows?.[0]?.speaker_type!=="character"||rows[0].content!==interviewOpening(context))return null;
 const pairs=[];
 let open=false,quiet=false,complete=false,pending=null;
 const turn=text=>{
  if(quiet)return aborted;
  if(stop.test(text)||!open&&no.test(text)){quiet=true;return aborted;}
  if(complete)return finished;
  if(!open){
   if(!yes.test(text))return "Прежде чем начнём: ты согласен на интервью?";
   open=true;pending=question(topic,pairs);return pending;
  }
  if(!text||text.length>190)return "Можно до 190 знаков? Хочу сохранить цитату точно, без обрезки.";
  pairs.push({question:pending,answer:text});
  if(pairs.length===3){complete=true;return finished;}
  pending=question(topic,pairs);return pending;
 };
 for(let i=1;i<rows.length;i+=2){
  if(rows[i]?.speaker_type!=="user"||rows[i+1]?.speaker_type!=="character"||
    rows[i+1].content!==turn(clean(rows[i].content)))return null;
 }
 return {turn,pairs,quiet,complete,topic};
}
export function replyToInterviewCall(context,rows,message){
 if(!readInterviewCall(context))return null;
 return interpret(context,rows)?.turn(clean(message))??"Не могу восстановить точную последовательность вопросов. Этот разговор не будет опубликован.";
}
export function readInterviewCallDraft(context,rows){
 const flow=interpret(context,rows);
 return flow?.complete&&!flow.quiet?{interviewId:flow.topic.interviewId,pairs:flow.pairs}:null;
}
