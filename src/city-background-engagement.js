import {createHash} from "node:crypto";
import {cityBankClients,cityPopulation} from "./city-background-population.js";

const H=3600000,MIN=60000;
const seed=(...bits)=>parseInt(createHash("sha256").update(JSON.stringify(bits)).digest("hex").slice(0,8),16);
const bounded=(n,a,b)=>Math.max(a,Math.min(b,n));
const copy={
 banking:[
 ["Вкладчик","Главное, чтобы условия по действующим вкладам не пересмотрели. Где можно прочитать, что именно продаётся?"],
 ["Клиент банка","У меня зарплата на их карте. Хотелось бы заранее знать, будут ли менять приложение и тарифы."],
 ["Житель окраины","Меня больше всего волнует отделение рядом с домом. Надеюсь, новый владелец не решит его закрыть."],
 ["Предприниматель","Я бы попросил мэрию объяснить, что получит бюджет и откуда взялась цена банка."],
 ["Горожанка","Для меня дружба мэра с Максом не доказательство сговора. Но почему бы не показать условия сделки?"],
 ["Клиентка банка","Хочется одного понятного ответа: нужно ли клиентам что-то делать прямо сейчас?"],
 ["Местный житель","Если покупатель не получает деньги вкладчиков, почему об этом не сказали сразу?"],
 ],
 election:[
 ["Избирательница","Я буду смотреть, кто предложит внятный план для городского бюджета, а не только обвинения."],
 ["Избиратель","В этой истории важно услышать и мэрию, и тех, кто пользуется банком каждый день."],
 ["Житель центра","Хочу видеть, что случится с обещанными проектами, а не только спор в эфире."],
 ["Горожанка","Сравню, что каждый кандидат предлагает по транспорту и городским услугам."],
 ["Горожанин","Не считаю себя сторонником ни одной команды. Сначала хочу услышать ответы по бюджету."],
 ],
 news:[
 ["Горожанка","Хотелось бы увидеть продолжение, когда появятся новые подробности."],
 ["Житель центра","Хорошо, что об этом написали. Теперь интересно, что будет дальше."],
 ["Местный житель","Здесь полезно отделить планы от того, что уже успели сделать."],
 ["Горожанин","Я бы почитал ещё, если появится отчёт с конкретными цифрами."],
 ],
 photo:[
 ["Горожанка","На первом кадре свет особенно хороший."],
 ["Житель центра","Нравится, что город здесь узнаваемый, а не просто декорация."],
 ["Горожанин","Такие кадры хочется сохранить, чтобы потом сравнить с тем же местом в другое время года."],
 ],
 public:[
 ["Горожанка","Люблю такие небольшие заметки из города. Сразу настроение другое."],
 ["Местный житель","Вот из таких мелочей и складывается жизнь города."],
 ["Жительница района","Не всегда комментирую, но такие посты читаю с удовольствием."],
 ["Горожанин","Интересно, как это место выглядит в другой день."],
 ],
};
// Anonymous cohorts contribute bounded activity, not residents, profiles or
// movement. Each post has a stable audience and responses as the game clock advances.
export function readBackgroundEngagement(post,{worldId,mode,cityMs}){
 if(mode==="mature"||!Number.isSafeInteger(post?.at)||!Number.isSafeInteger(cityMs)||cityMs-post.at<10*MIN||
   !/^[a-f0-9]{32}$/u.test(post.id))return null;
 const topic=post.discussionTopic??"";
 const banking=topic==="municipal-bank-clients"||/^municipal-bank-(?:plan|sale|debate)$/u.test(topic);
 const election=topic==="municipal-bank-election";
 const photo=mode!=="news"&&Boolean(post.scene||post.gallery||post.giftArt);
 const channel=banking?"banking":election?"election":mode==="news"?"news":photo?"photo":"public";
 const reach=seed(worldId,post.id,channel,"reach")%101;
 const audience=banking?cityBankClients:cityPopulation;
 const hours=Math.floor((cityMs-post.at)/MIN)/60;
 const growth=Math.min(1,Math.sqrt(Math.max(0,(hours-0.15)/(banking?38:29))));
 const basis=banking?240+reach*2:election?150+reach*2:mode==="news"?36+reach:photo?50+reach*2:8+Math.floor(reach/2);
 const likes=Math.max(0,Math.floor(audience*basis*growth/10000));
 const commentTarget=banking?12+reach%25:election?8+reach%19:photo?8+reach%15:3+reach%10;
 const commentCount=Math.min(likes,Math.floor(commentTarget*growth));
 const chosen=copy[channel].map(([author,text],i)=>({id:"background-"+post.id+"-"+i,author,text,
  order:seed(worldId,post.id,channel,i),age:(i+1)*H})).sort((a,b)=>a.order-b.order);
 const samples=chosen.filter(x=>cityMs-post.at>=x.age).slice(0,Math.min(commentCount,banking?5:3))
  .map(({order,age,...comment})=>comment);
 return {likes,commentCount,samples};
}
export function cityElectionParticipation({support,pressure,sale,seed:uncertainty,eligible,clients,population}){
 if(![support,pressure,uncertainty,eligible,clients,population].every(Number.isSafeInteger)||
    eligible<2||eligible>population||clients<1||clients>=population)return null;
 const clientEligible=bounded(Math.round(eligible*clients/population),1,eligible-1);
 const otherEligible=eligible-clientEligible, jitter=(uncertainty%15)-7;
 const clientTurnout=bounded(52+Math.round(pressure/3)+(sale?10:4)+(uncertainty%5),52,82);
 const otherTurnout=bounded(49+Math.round(pressure/4)+(uncertainty%4),49,75);
 const clientBallots=Math.round(clientEligible*clientTurnout/100),otherBallots=Math.round(otherEligible*otherTurnout/100);
 const ballots=clientBallots+otherBallots;
 let incumbentVotes=Math.round(clientBallots*bounded(support+jitter-(sale?1:0),1,99)/100)
  +Math.round(otherBallots*bounded(support+jitter+(sale?2:0),1,99)/100);
 if(incumbentVotes===ballots-incumbentVotes)incumbentVotes++;
 return {eligible,ballots,clientEligible,clientBallots,incumbentVotes,challengerVotes:ballots-incumbentVotes,
  turnout:Math.round(ballots*1000/eligible)/10};
}
