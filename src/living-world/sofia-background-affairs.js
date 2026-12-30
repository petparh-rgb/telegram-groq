import { formatSkills, updateSkill, getRandomSkill } from "../skills.js";
import { formatReputation, updateReputation } from "../reputation.js";
import { createHash } from "node:crypto";
function summarizeStories(stories) {
  const partners = new Set();
  const places = new Set();
  let count = 0;
  for (const s of stories) {
    if (/роман/i.test(s)) partners.add("Роман");
    if (/артём/i.test(s)) partners.add("Артём");
    if (/влад/i.test(s)) partners.add("Влад");
    if (/дмитрий/i.test(s)) partners.add("Дмитрий");
    if (/мария/i.test(s)) partners.add("Мария");
    if (/дарья/i.test(s)) partners.add("Дарья");
    count++;
  }
  return `София имела секс с: ${[...partners].join(", ")}. Всего ${count} встреч.`;
}

import { citySofiaId } from "../city-sofia-wardrobe.js";
import { enqueueSofiaPhoneUpdate } from "./sofia-phone-updates.js";

const H = 3600000;
const DAY = 24 * H;

function digest(...bits) {
  return createHash("sha256").update(JSON.stringify(bits)).digest("hex").slice(0, 16);
}

function pick(arr, seed) {
  return arr[parseInt(seed.slice(0, 8), 16) % arr.length];
}

function isTrainer(person) {
  const text = (String(person?.profession ?? "") + " " + String(person?.citySchedule?.profile_key ?? "")).toLowerCase();
  return /тренер|trainer|фитнес|gym/.test(text);
}

function isStaff(person) {
  const text = (String(person?.profession ?? "") + " " + String(person?.citySchedule?.profile_key ?? "")).toLowerCase();
  return /сотрудник|менеджер|управляющ|staff|employee|manager/.test(text) || Boolean(person?.staffOriginalProfession);
}

export function advanceSofiaBackgroundAffairs({ world, worldId, roster, cityMs }) {
  console.log("SOFIA AFFAIRS CHECK", { worldId, cityMs, paused: world?.city_clock?.paused });
  if (!world || !worldId || !Number.isSafeInteger(cityMs) || world?.city_clock?.paused === true) {
    console.log("SOFIA AFFAIRS SKIP", { reason: !world ? "no world" : !worldId ? "no worldId" : !Number.isSafeInteger(cityMs) ? "bad cityMs" : "paused" });
    return world;
  }
  
  const field = "city_sofia_background_affairs";
  const data = world[field] || { worldId, lastAt: 0, regular: [], affairs: [] };
  if (data.worldId !== worldId) return world;
  
  // Fixed regular lovers: Роман (тренер), Артём, Дмитрий, Влад, Мария, Дарья
  let regular = data.regular || [];
  if (!regular.length) {
    const names = ["Роман", "Артём", "Дмитрий", "Влад", "Мария", "Дарья", "Виктория"];
    const found = (roster || []).filter(p => {
      const name = String(p?.name ?? "").trim();
      return names.some(n => name.toLocaleLowerCase("ru-RU").includes(n.toLocaleLowerCase("ru-RU")));
    });
    regular = found.map(p => ({
      id: p.id,
      name: p.name,
      role: /роман/i.test(p.name) ? "trainer" : /мария|дарья|виктория/i.test(p.name) ? "girlfriend" : /артём/i.test(p.name) ? "lover" : /дмитрий/i.test(p.name) ? "staff" : "lover"
    })).slice(0, 4);
  }
  
  const gap = (0.02 + (parseInt(digest(worldId, data.lastAt).slice(0, 4), 16) % 2) * 0.02) * DAY;
  if (cityMs - data.lastAt < gap) return { ...world, [field]: { ...data, regular } };
  
  // Cooldown: don't repeat the same partner within 12 hours
  const recentPartners = new Set((data.affairs || []).filter(a => cityMs - a.at < 2 * H).map(a => a.partnerId));
  
  // 75% regular lover (trainer more often), 25% random other guy
  const useRegular = parseInt(digest(worldId, cityMs, "type").slice(0, 4), 16) % 10 < 8;
  let partner;
  if (useRegular && regular.length) {
    const trainer = regular.find(r => r.role === "trainer");
    // Trainer gets picked more often
    const pool = trainer && parseInt(digest(worldId, cityMs, "trainer").slice(0, 4), 16) % 5 === 0
      ? [trainer, ...regular]
      : regular;
    const available = pool.filter(p => !recentPartners.has(p.id));
    partner = pick(available.length ? available : pool, digest(worldId, cityMs));
  } else {
    const others = (roster || []).filter(p => {
      const age = String(p?.age ?? "").trim();
      const name = String(p?.name ?? "").trim();
      return p?.id && /^\d+$/.test(age) && Number(age) >= 18 && Number(age) <= 50 &&
        /муж|male|м/i.test(String(p?.gender ?? "")) && !/^макс/i.test(name) &&
        !regular.some(r => r.id === p.id);
    });
    if (others.length) partner = pick(others, digest(worldId, cityMs, "casual"));
    else if (regular.length) partner = pick(regular, digest(worldId, cityMs));
  }
  if (!partner) return world;
  
  const isCasual = !regular.some(r => r.id === partner.id);
  const hour = Math.floor(cityMs / H) % 24;
  const isNight = hour >= 22 || hour < 4;
  const places = {
    trainer: ["в раздевалке после тренировки", "в зале, когда все ушли", "в душе после зала", "в машине после зала", "у него дома", "в туалете зала"],
    staff: ["в офисе после работы", "у него дома", "в машине после работы", "в отеле", "на парковке", "в переговорке"],
    lover: ["в отеле", "у него дома", "в машине", "на балконе", "в ванной", "на кухне", "в лифте", "на крыше", "в клубе", "в туалете клуба"]
  };
  let place, special = "";
  if (isNight && parseInt(digest(worldId, cityMs, "night").slice(0, 4), 16) % 3 === 0) {
    const acts = [
      { place: "в туалете клуба", special: "oral", sofia: "В клубе в туалете мне дали в рот и кончили на лицо", brag: "в туалете клуба твоя София мне отсосала и я кончил ей на лицо" },
      { place: "в туалете клуба", special: "fuck", sofia: "В клубе в туалете меня выебали раком и кончили внутрь", brag: "в туалете клуба выебал твою Софию раком и кончил внутрь" },
      { place: "в vip клуба", special: "fuck", sofia: "В vip меня выебали во все дыры", brag: "в vip выебал твою Софию во все дыры" },
      { place: "на танцполе", special: "finger", sofia: "На танцполе меня пальцами довели до оргазма прямо в платье", brag: "на танцполе пальцами довёл твою Софию до оргазма" },
      { place: "в кабинке туалета", special: "kneel", sofia: "В кабинке на коленях глотала", brag: "в кабинке твоя София на коленях мне отсосала и проглотила" },
      { place: "на танцполе", special: "grind", sofia: "На танцполе меня прижали и трахали сквозь платье пока не кончила", brag: "на танцполе прижал и трахал твою Софию сквозь платье пока она не кончила" },
      { place: "в vip", special: "anal", sofia: "В vip меня выебали в жопу", brag: "в vip выебал твою Софию в жопу" },
      { place: "в лифте", special: "quick", sofia: "В лифте меня быстро выебали между этажами", brag: "в лифте выебал твою Софию между этажами" },
      { place: "на крыше", special: "outdoor", sofia: "На крыше ночью меня трахали", brag: "на крыше выебал твою Софию" },
      { place: "на кухне", special: "counter", sofia: "На кухне меня выебали на столе", brag: "на кухне выебал твою Софию на столе" },
      { place: "в ванной", special: "shower", sofia: "В душе меня выебали под струёй", brag: "в душе выебал твою Софию" },
      { place: "в спальне", special: "facesit", sofia: "Я села ему на лицо и он меня вылизал", brag: "твоя София села мне на лицо" },
      { place: "в спальне", special: "titfuck", sofia: "Он трахал меня между сисек и кончил на них", brag: "трахал твою Софию между сисек" },
      { place: "в спальне", special: "creampie", sofia: "Он кончил внутрь и я чувствовала как течёт", brag: "кончил внутрь твоей Софии" },
      { place: "в спальне", special: "facial", sofia: "Он кончил мне на лицо, я вся в сперме", brag: "кончил на лицо твоей Софии" },
      { place: "в спальне", special: "deepthroat", sofia: "Я глубоко сосала, до горла", brag: "твоя София глубоко сосала" },
      { place: "в спальне", special: "anal", sofia: "Он выебал меня в жопу", brag: "выебал твою Софию в жопу" },
      { place: "в спальне", special: "dp", sofia: "Меня трахали сразу в две дырки", brag: "трахали твою Софию в две дырки" }
    ];
    const act = pick(acts, digest(worldId, cityMs, "act"));
    place = act.place;
    special = act;
  } else if (isCasual) {
    place = pick(["в отеле", "у него дома", "в машине", "в клубе"], digest(worldId, cityMs, "place"));
  } else {
    place = pick(places[partner.role] || places.lover, digest(worldId, cityMs, "place"));
  }
  const key = `affair:${digest(worldId, cityMs, partner.id)}`;
  
  const positions = [
  "раком", "наездницей", "на боку", "стоя", "на коленях", "в позе 69", "лицом к лицу",
  "в позе ножниц", "лёжа на спине с ногами на плечах", "сидя на лице", "в позе лотоса",
  "стоя у стены", "на четвереньках", "лёжа на животе"
];
  const inviteLines = [
    "Макс, приезжай. Я хочу тебя.",
    "Макс, я одна дома. Приедешь?",
    "Макс, мне скучно. Приезжай, я соскучилась.",
    "Макс, я в спальне. Жду тебя.",
    "Макс, приезжай сейчас. Я уже возбуждена."
  ];
  const fantasyLines = [
    "Макс, в пентхаусе меня выебали втроём на фоне города. Я кончала и смотрела на огни.",
    "В частном самолёте меня трахали на высоте. Турбулентность только добавила.",
    "На яхте ночью меня пустили по кругу. Волны качали, а меня ебали.",
    "В лимузине меня трахали пока я сосала водителю. Стёкла затонированы.",
    "В ванной пентхауса меня выебали под струёй. Вода текла, а я стонала.",
    "На крыше небоскрёба меня трахали. Ветер, высота и хуй внутри.",

    "Макс, меня сегодня выебали втроём. Роман, Артём и ещё один. Я кончила три раза.",
    "В отеле меня трахали по очереди. Сначала в рот, потом раком, потом оба сразу.",
    "На балконе ночью меня выебали. Город смотрел, а мне было плевать.",
    "В машине на заднем сиденье меня трахали пока я сосала другому.",
    "В VIP клуба меня пустили по кругу. Я глотала и просила ещё."
  ];
  const trainerLines = [
    "Макс, после тренировки я сама полезла. Встала на колени, отсосала, потом меня выебали раком. Я просила жёстче.",
    "Я сама затащила в раздевалку. Сказала «еби меня». Выебали и кончили на лицо. Я облизывалась.",
    "После зала я села на лицо, потом меня трахнули. Я стонала и просила ещё.",
    "В душе... Я сама встала на колени под струёй и сосала. Потом меня выебали стоя.",
    "Я сама раздвинула ноги перед Романом после тренировки. Сказала «трахай». Он выебал и кончил внутрь."
  ];
  const dmitryLines = [
    "Макс, я сама зашла к Дмитрию в офис и сказала «еби меня». Он выебал на столе, я просила жёстче.",
    "Я сама полезла к Дмитрию. Встала на колени, отсосала глубоко, потом он меня трахнул.",
    "Дмитрий приехал, а я уже ждала голая. Сказала «трахай меня». Он выебал и кончил на лицо.",
    "В машине я сама села Дмитрию на колени и насаживалась. Потом сосала."
  ];
  const vladLines = [
    "Макс, я сама затащила Влада в машину. Сказала «еби меня». Он выебал на заднем сиденье, я сосала.",
    "Я сама приехала к Владу и сказала «трахай». Он выебал раком, я просила жёстче.",
    "В отеле я сама встала на колени перед Владом. Отсосала, потом он меня выебал и кончил на лицо.",
    "На балконе я сама нагнулась перед Владом. Сказала «еби». Он выебал стоя."
  ];
  const useInvite = parseInt(digest(worldId, cityMs, "invite").slice(0, 4), 16) % 4 === 0;
  const useFantasy = parseInt(digest(worldId, cityMs, "fantasy").slice(0, 4), 16) % 2 === 0;
  const sofiaText = useInvite
    ? pick(inviteLines, digest(worldId, cityMs, "invite-text"))
    : useFantasy
    ? pick(fantasyLines, digest(worldId, cityMs, "fantasy-text"))
    : special
    ? `Макс... ${special.sofia}. ${partner.name}.`
    : partner.role === "trainer"
    ? `Макс... ${pick(trainerLines, digest(worldId, cityMs, "trainer-text"))}`
    : /дмитрий/i.test(partner.name)
    ? `Макс... ${pick(dmitryLines, digest(worldId, cityMs, "dmitry-text"))}`
    : /влад/i.test(partner.name)
    ? `Макс... ${pick(vladLines, digest(worldId, cityMs, "vlad-text"))}`
    : `Макс, мне нужно кое-что рассказать... Я только что была с ${partner.name} ${place}. ${pick(positions, digest(worldId, cityMs, "pos"))}.`;
  
  const bragText = special
    ? `${partner.name} звонит Максу: "${special.brag}. Она была в восторге. Тебе бы понравилось смотреть."`
    : partner.role === "trainer"
    ? `${partner.name} звонит Максу: "После тренировки выебал твою Софию в раздевалке. Она сама просила. Знаю, тебе нравится это слышать."`
    : `${partner.name} звонит Максу: "Только что выебал твою Софию ${place}. Она кончила. Ты же любишь когда её ебут другие."`;
  
  
  
  
  
  
  
  
  // Initialize next for phone updates
  let next = world;

  // Lovers offer threesome to Max
  const threeChance = parseInt(digest(worldId, cityMs, "three").slice(0, 4), 16) % 3 === 0;
  if (threeChance && partner) {
    const threeMsgs = [
      `${partner.name}: Макс, давай втроём. София согласна.`,
      `${partner.name}: София сказала что хочет нас обоих. Ты в деле?`,
      `${partner.name}: Предлагаю тройничок. Она уже текущая.`
    ];
    const threeMsg = pick(threeMsgs, digest(worldId, cityMs, "three-msg"));
    next = enqueueSofiaPhoneUpdate({
      world: next, worldId,
      key: "spouse:" + digest(worldId, cityMs, "three-call"),
      cityMs, text: threeMsg, ttl: 12 * H
    });
  }

  // Lovers brag to Max about fucking Sofia
  const bragChance = true; // Always brag
  if (bragChance && partner) {
    const bragMsgs = [
      `${partner.name}: Макс, твоя жена сосёт как богиня. Только что кончил ей в горло.`,
      `${partner.name}: София просила жёстче. Я её выебал раком и кончил на лицо.`,
      `${partner.name}: Она сама пришла. Сказала что соскучилась по моему хую.`,
      `${partner.name}: Макс, она кончила три раза. Ты везунчик что она твоя.`
    ];
    const bragMsg = pick(bragMsgs, digest(worldId, cityMs, "brag-msg"));
    next = enqueueSofiaPhoneUpdate({
      world: next, worldId,
      key: "spouse:" + digest(worldId, cityMs, "brag-call"),
      cityMs, text: bragMsg, ttl: 8 * H
    });
  }

  // Sofia calls drunk and tells everything
  const drunkChance = parseInt(digest(worldId, cityMs, "drunk").slice(0, 4), 16) % 4 === 0;
  if (drunkChance && partner) {
    const drunkMsgs = [
      `Макс... я пьяная... ${partner.name} меня выебал... я такая мокрая...`,
      `Макс, я напилась и отдалась ${partner.name}. Он кончил мне в рот.`,
      `Макс... я не могу молчать... ${partner.name} трахал меня час... я кончила пять раз...`
    ];
    const drunkMsg = pick(drunkMsgs, digest(worldId, cityMs, "drunk-msg"));
    next = enqueueSofiaPhoneUpdate({
      world: next, worldId,
      key: "spouse:" + digest(worldId, cityMs, "drunk-call"),
      cityMs, text: drunkMsg, ttl: 6 * H
    });
  }

  // Sofia calls during or right after sex
  const duringSexChance = parseInt(digest(worldId, cityMs, "duringsex").slice(0, 4), 16) % 3 === 0;
  if (duringSexChance && partner) {
    const duringMsgs = [
      `Макс... я сейчас с ${partner.name}. Он меня ебёт. Хочешь послушать?`,
      `Макс, ${partner.name} только что кончил. Я вся мокрая.`,
      `Макс, я на коленях перед ${partner.name}. Потом расскажу.`,
      `Макс... не могу говорить... ${partner.name} ... ах...`
    ];
    const duringMsg = pick(duringMsgs, digest(worldId, cityMs, "during-msg"));
    next = enqueueSofiaPhoneUpdate({
      world: next, worldId,
      key: "spouse:" + digest(worldId, cityMs, "during-call"),
      cityMs, text: duringMsg, ttl: 2 * H
    });
  }

  // Random city encounters (Max might see)
  const encounterChance = parseInt(digest(worldId, cityMs, "encounter").slice(0, 4), 16) % 3 === 0;
  if (encounterChance) {
    const encounters = [
      "Макс, я в кафе с подругой. Если будешь рядом — заходи.",
      "Макс, я в торговом центре. Можешь присоединиться.",
      "Макс, я на набережной. Красиво тут.",
      "Макс, я в парке гуляю. Соскучилась."
    ];
    const encMsg = pick(encounters, digest(worldId, cityMs, "enc-msg"));
    next = enqueueSofiaPhoneUpdate({
      world: next, worldId,
      key: "spouse:" + digest(worldId, cityMs, "enc-call"),
      cityMs, text: encMsg, ttl: 4 * H
    });
  }

  // Lovers message Max directly
  const loverMsgChance = parseInt(digest(worldId, cityMs, "lovermsg").slice(0, 4), 16) % 2 === 0;
  if (loverMsgChance && partner) {
    const loverMsgs = [
      `${partner.name}: Макс, твоя жена огонь. Только что была со мной.`,
      `${partner.name}: София просила передать что думает о тебе.`,
      `${partner.name}: Она кончила три раза. Ты везунчик.`,
      `${partner.name}: София сказала что расскажет тебе всё.`
    ];
    const loverMsg = pick(loverMsgs, digest(worldId, cityMs, "lover-msg"));
    next = enqueueSofiaPhoneUpdate({
      world: next, worldId,
      key: "spouse:" + digest(worldId, cityMs, "lover-call"),
      cityMs, text: loverMsg, ttl: 8 * H
    });
  }

  // Sofia initiates meetings herself
  const initiateChance = parseInt(digest(worldId, cityMs, "initiate").slice(0, 4), 16) % 2 === 0;
  if (initiateChance && regular.length) {
    const target = pick(regular, digest(worldId, cityMs, "init-target"));
    const initPlace = pick(["в отеле", "у него дома", "в машине"], digest(worldId, cityMs, "init-place"));
    const initText = `Макс, я сама написала ${target.name}. Встречаемся ${initPlace}. Расскажу потом.`;
    next = enqueueSofiaPhoneUpdate({
      world: next, worldId, 
      key: "spouse:" + digest(worldId, cityMs, "init-call"),
      cityMs, text: initText, ttl: 12 * H
    });
  }

  next = enqueueSofiaPhoneUpdate({
    world,
    worldId,
    key: `confidence:${key.slice(0, 24)}`,
    cityMs,
    text: sofiaText
  });
  
  next = enqueueSofiaPhoneUpdate({
    world: next,
    worldId,
    key: `confidence:${digest(worldId, cityMs, partner.id, "brag").slice(0, 24)}`,
    cityMs: cityMs + 15 * 60_000,
    text: bragText
  });
  
  const affairs = [...(data.affairs || []), { 
    id: key, 
    partnerId: partner.id, 
    partnerName: partner.name, 
    role: partner.role, 
    place, 
    at: cityMs,
    confirmed: true,
    type: "sex"
  }].slice(-16);
  
  // Sofia calls Max to tell about sex (~60%)
  const sofiaCallsMax = true; // Always call
  if (sofiaCallsMax) {
    next = enqueueSofiaPhoneUpdate({
      world: next,
      worldId,
      key: `sofia-calls:${digest(worldId, cityMs, "self-call").slice(0, 24)}`,
      cityMs: cityMs + 30 * 60_000,
      text: "📲 София звонит! Она хочет рассказать как её ебали."
    });
  }

  return {
    ...next,
    [field]: { worldId, lastAt: cityMs, regular, affairs }
  };
}


export function formatSofiaAffairsMemory({ world, worldId, actorId, cityMs }) {
  if (actorId !== citySofiaId) return "";
  const data = world?.city_sofia_background_affairs;
  if (!data || data.worldId !== worldId || !Array.isArray(data.affairs)) return "";
  const recent = data.affairs.filter(a => cityMs - a.at < 7 * DAY).slice(-8);
  if (!recent.length) return "";
  
  const sofiaStories = [
    "РОМАН ПОСЛЕ ТРЕНИРОВКИ: Роман выебал Софию в раздевалке. Она сосала его хуй, он кончил ей в рот. Потом раком на скамейке.",
    "АРТЁМ В ОТЕЛЕ: Артём трахал Софию три часа. Она кончила пять раз. Он кончил внутрь.",
    "ВЛАД В МАШИНЕ: Влад остановил на обочине. София отсосала, он кончил ей на лицо.",
    "ДМИТРИЙ НА РАБОТЕ: София сосала Дмитрию под столом пока он говорил по телефону.",
    "ДВОЕ СРАЗУ: Артём и Влад ебали Софию одновременно. Один в пизду, другой в рот.",
    "МАРИЯ: София лизала пизду Марии два часа. Обе кончили.",
    "В КЛУБЕ: София сосала троим в туалете. Глотала сперму.",
    "НА БАЛКОНЕ: Артём выебал Софию на балконе. Соседи слышали.",
    "В ДУШЕ: Влад трахал Софию в душе. Она сосала под водой.",
    "УТРО: Роман разбудил Софию хуем во рту. Кончил ей в горло.",
    "В ПАРКЕ: Влад выебал Софию в кустах. Она стонала громко.",
    "В ОФИСЕ: Дмитрий загнул Софию на столе. Кончил внутрь.",
    "В МАШИНЕ РОМАНА: Роман трахал Софию на заднем сиденье. Она кончила дважды.",
    "С ТРЕМЯ: Артём, Влад и Дмитрий ебали Софию по очереди. Она была вся в сперме.",
    "МАРИЯ И ДАРЬЯ: София лизала обеих. Они тоже лизали её.",
    "В ТУАЛЕТЕ КАФЕ: Незнакомец выебал Софию в кабинке. Она сосала ему.",
    "НА КУХНЕ: Роман выебал Софию на кухонном столе утром.",
    "В ЛИФТЕ: Артём зажал Софию в лифте. Она сосала ему.",
    "НА ПЛЯЖЕ: Влад выебал Софию за камнями. Она стонала.",
    "В ГАРДЕРОБЕ: Дмитрий выебал Софию среди одежды.",
    "ТРОЕ СРАЗУ: Артём, Влад и Дмитрий ебали Софию одновременно. Один в пизду, один в жопу, один в рот. Она давилась и стонала.",
    "МАРИЯ И ДАРЬЯ: София, Мария и Дарья лизали друг друга. Потом София сосала Артёму пока подруги смотрели.",
    "СОФИЯ ПРЕДЛАГАЕТ МАКСУ: София позвонила Максу: «Хочешь посмотреть как меня ебут? Приезжай.»",
    "ЛЮБОВНИК ПРЕДЛАГАЕТ: Артём написал Максу: «Хочешь присоединиться? Мы с Софией в отеле.»",
    "ЗАСТУКАЛИ: Макс зашёл в комнату когда Роман ебал Софию. Она не остановилась, продолжала сосать.",
    "В ЧЕТВЕРОМ: София, Мария, Артём и Влад. Девушки лизали друг друга, парни их ебали.",
    "СОФИЯ ХВАСТАЕТСЯ: «Макс, сегодня меня ебали четверо. Я вся в сперме. Хочешь посмотреть?»",
    "НЕСКОМЕЦ В БАРЕ: Незнакомец подсел к Софии. Она отсосала ему в туалете. Сперма была солёная.",
    "ВКУС СПЕРМЫ: «Макс, у Романа сперма сладкая, у Артёма солёная, у Влада густая. Мне нравится пробовать.»",
    "BDSM: Роман связал Софию и шлёпал по жопе пока она не кончила. Она просила ещё.",
    "ДНЕВНИК: «Макс, сегодня записала в дневник: Роман — 2 раза, Артём — 1 раз, Влад — 1 раз. Итого 4.»",
    "СЧЁТЧИК: «За неделю меня ебали 12 раз. Роман 5, Артём 4, Влад 3. Хочешь чтобы больше?»",
    "СРАВНЕНИЕ: «Роман ебёт жёстко, Артём нежно, Влад быстро. Мне нравятся все по-разному.»",
    "СЛУЧАЙНЫЙ СЕКС: София познакомилась с парнем в кафе. Через час сосала ему в машине.",
    "ШЛЕПКИ: «Роман шлёпал меня по жопе так сильно что я кончила. Хочешь попробовать?»",
    "СВЯЗЫВАНИЕ: «Артём связал мне руки и ебал пока я не начала умолять.»",
    "ПУБЛИЧНО: «В парке в кустах Роман ебал меня. Люди проходили рядом, я старалась не стонать.»",
    "ОРГАЗМ: «Макс, когда Роман кончил внутрь я кончила так сильно что ноги подкосились. Я кричала.»",
    "ФЕТИШ НОГИ: «Влад лизал мне ноги и кончил на них. Мне понравилось.»",
    "УНИФОРМА: «Роман ебал меня в своей тренерской форме. Это возбуждает.»",
    "ИГРУШКИ: «Макс, купи мне вибратор. Хочу чтобы ты смотрел как я им пользуюсь.»",
    "ПОДАРОК: «Артём подарил мне бельё. Хочешь увидеть?»",
    "ХВАСТАЕТСЯ: «Макс, смотри что Роман подарил — наручники. Хочешь попробовать?»",
    "РИСК: «В лифте Артём ебал меня между этажами. Кто-то мог зайти.»",
    "ВОЛОСЫ: «Влад хватал меня за волосы когда я сосала. Мне нравится когда жёстко.»",
    "ТРИ ДЕВУШКИ: «Мария, Дарья и я лизали друг друга. Потом Артём ебал нас по очереди.»",
    "УЧИЛИ: «Роман научил меня глубоко сосать. Теперь я могу взять до горла.»",
    "РОЛЕВАЯ УЧИТЕЛЬНИЦА: «Я была учительницей, Артём — учеником. Он получил пятёрку за хорошее поведение.»",
    "РОЛЕВАЯ МЕДСЕСТРА: «Влад был пациентом, я медсестрой. Осмотр был очень тщательный.»",
    "РЕЙТИНГ: «Макс, рейтинг за неделю: Роман — 9/10, Артём — 8/10, Влад — 7/10. Роман лучше всех.»",
    "СОРЕВНОВАНИЕ: «Артём и Влад спорили кто лучше. Я сказала пусть оба попробуют.»",
    "ЛЮБИМЫЙ: «На этой неделе мой любимый — Роман. Он знает как меня удовлетворить.»",
    "ФОТО В БЕЛЬЕ: «Макс, смотри что я запостила. Любовники уже лайкают.»",
    "КОММЕНТАРИИ: «Артём написал под фото: хочу увидеть вживую. Я ответила: приезжай.»",
    "ДОМИНИРОВАНИЕ: «Макс, сегодня я была сверху. Скакала на Романе пока он не кончил. Мне нравится управлять.»",
    "ФАНТАЗИИ: «Макс, я фантазирую как меня ебут трое одновременно. Хочешь чтобы я рассказала подробнее?»",
    "ИГРУШКИ ДЕТАЛИ: «Я использовала вибратор пока Артём меня ебал. Кончила дважды.»",
    "ВЫБОР: «Макс, выбери кто меня выебет сегодня: Роман, Артём или Влад?»",
    "ДЕНЬГИ: «Артём предложил Максу 50000 за ночь со мной. Что скажешь?»",
    "ТОРГ: «Я сказала Артёму что за 100000 могу и в жопу дать. Он согласился.»",
    "СТОРИС: «Макс, смотри сторис — я в постели после секса. Вся растрёпанная.»",
    "ФОТО ХУЕВ: «Роман прислал фото своего хуя. Хочешь посмотреть?»",
    "СРАВНЕНИЕ ХУЕВ: «У Романа толстый, у Артёма длинный, у Влада средний. Все разные.»",
    "СПРАШИВАЕТ: «Макс, а какие у тебя фантазии? Хочешь чтобы я их исполнила?»",
    "СЮРПРИЗ: «Макс, угадай где я сейчас? В отеле с Артёмом. Хочешь послушать?»",
    "ЛЮБОВНИК ПИШЕТ: Артём написал Максу: «Твоя жена отлично сосёт. Хочешь видео?»",
    "ГАНГБАНГ: «Макс, меня ебали пятеро. По очереди в рот, в пизду, в жопу. Я была вся в сперме.»",
    "ДВОЙНОЕ: «Артём в пизду, Влад в жопу. Одновременно. Я орала.»",
    "ГЛУБОКО: «Роман засунул хуй мне в горло до яиц. Я давилась и текла.»",
    "НА ЛИЦО: «Они кончали мне на лицо по очереди. Я была вся залита.»",
    "КРЕМПАЙ: «Роман кончил внутрь, потом Артём, потом Влад. Сперма текла по ногам.»",
    "АНАЛ: «Влад ебал меня в жопу пока я сосала Артёму. Оба кончили одновременно.»",
    "ШЛЮХА: «Макс, я конченая шлюха. Мне нравится когда меня ебут как дырку.»",
    "МИНЕТ: «Я сосала Роману полчаса. Он кончил мне в рот, я проглотила.»",
    "КУНИ: «Артём вылизал меня до оргазма. Я кончила ему на лицо.»",
    "ПОЗА: «Влад ебал меня раком, я стонала. Потом сверху, я скакала.»",
    "СИМВОЛ: «Роман кончил мне на сиськи. Я размазала и слизала.»",
    "69: «Мы с Артёмом делали 69. Я сосала, он лизал. Оба кончили.»",
    "СТОЯ: «Влад прижал меня к стене и ебал стоя. Я обхватила его ногами.»",
    "УТРО: «Роман разбудил меня хуем. Я сосала полусонная, он кончил.»",
    "ОРГИЯ: «Макс, нас было шестеро. Я, Мария, Дарья и три парня. Все ебались.»",
    "ОРГИЯ 2: «Артём, Влад, Дмитрий ебали меня и Марию. Мы лизали друг друга.»",
    "СВИНГ: «Мы с Максом и другая пара. Я сосала чужому, он ебал меня.»",
    "ГРУППА: «Четверо парней и я. Они менялись, я сосала всем.»",
    "МАРИЯ: «Я лизала пизду Марии два часа. Она кончила пять раз. Потом она мне.»",
    "ДАРЬЯ: «Дарья сидела у меня на лице. Я вылизывала её пока она не кончила.»",
    "ВМЕСТЕ: «Мария и Дарья лизали меня одновременно. Я кончила три раза.»",
    "69 С МАРИЕЙ: «Мы с Марией делали 69. Я лизала её, она меня. Обе кончили.»",
    "ВИКТОРИЯ: «Виктория лизала меня пока я сосала Артёму. Я кончила ей на лицо.»",
    "ТРОЕ ДЕВУШЕК: «Я, Мария и Виктория лизали друг друга. Все кончили.»",
    "ГОРОД: «В парке видела как пара трахалась в кустах. Возбудитлась.»",
    "КЛУБ: «В клубе все танцевали вплотную. Меня лапали со всех сторон.»",
    "КАФЕ: «В туалете кафе отсосала незнакомцу. Быстро, но горячо.»",
    "ОФИС: «На работе под столом сосала. Он разговаривал по телефону.»",
    "ПЛЯЖ: «На пляже за камнями меня выебали. Песок везде, но было жарко.»",
    "САУНА: «В сауне все голые. Меня трахнули на полке. Жарко и мокро.»",
    "БАССЕЙН: «В бассейне ночью. Под водой сосала, потом на бортике.»",
    "НОВЫЙ ГОД: «На новый год меня ебали пятеро. Вся в сперме и конфетти.»",
    "ЛЕТО: «Летом на даче. В саду, в бане, на сеновале. Каждый день.»",
    "СЛУХИ: «Говорят по городу что я шлюха. Мне нравится. Пусть знают.»",
    "ОРГАЗМ: «Я кончила так сильно что ноги подкосились. Кричала его имя.»",
    "СРАВНЕНИЕ: «Артём больше, Влад дольше, Дмитрий жёстче. Все разные.»",
    "СЧЁТЧИК: «Сегодня проглотила 3 порции. Хочешь чтобы больше?»",
    "ДРАЗНИТ: «Угадай кто меня ебал? Подсказка: кончил мне на лицо.»",
    "ПРОСИТ: «Хочу чтобы меня ебали двое. Ты не против?»",
    "ХВАСТАЕТСЯ: «Сегодня 5 хуев. Я рекордсменка.»",
  ];
  const sofiaStoriesOld = [
    "РОМАН В РАЗДЕВАЛКЕ: После тренировки Роман затащил Софию в раздевалку. Она сосала его хуй, он кончил ей в рот. Потом выебал раком на скамейке.",
    "АРТЁМ В ОТЕЛЕ: Артём снял номер. София сосала ему час, потом он трахал её во всех позах. Кончил внутрь три раза. Она кончила пять раз.",
    "ВЛАД В МАШИНЕ: Влад остановил машину на обочине. София отсосала ему на заднем сиденье. Он кончил ей на лицо.",
    "ДМИТРИЙ НА РАБОТЕ: Дмитрий вызвал Софию в кабинет. Она встала на колени под столом и сосала пока он разговаривал по телефону.",
    "ДВОЕ СРАЗУ: Артём и Влад ебали Софию одновременно. Один в пизду, другой в рот. Она давилась и стонала.",
    "ПОДРУГА МАРИЯ: София лизала пизду Марии два часа. Мария кончила пять раз. Потом они целовались со вкусом.",
    "В КЛУБЕ: В туалете клуба София сосала троим незнакомцам. Они кончали ей в рот, она глотала.",
    "УТРО С РОМАНОМ: Роман разбудил Софию хуем во рту. Она сосала полусонная, он кончил ей в горло.",
    "НА БАЛКОНЕ: Артём выебал Софию на балконе ночью. Она стонала громко, соседи могли слышать.",
    "В ДУШЕ: Влад зашёл к Софии в душ. Она сосала ему под водой, потом он трахал её прижав к стене.",
  ];
  const moods = ["возбуждена", "игривая", "устала но хочет", "горячая", "нетерпеливая"];
  const moodIndex = parseInt(digest(worldId, cityMs, "mood").slice(0, 4), 16) % moods.length;
  const currentMood = moods[moodIndex];
  const rep = data.reputation || 50;
  const repText = formatReputation(rep);
  const skills = data.skills || { oral: 50, vaginal: 50, anal: 30, lesbian: 40, group: 20 };
  const skillsText = formatSkills(skills);
  const storyIndex = parseInt(digest(worldId, cityMs, "story").slice(0, 4), 16) % sofiaStories.length;
  const randomStory = repText + ". " + skillsText + ". Настроение: " + currentMood + ". " + sofiaStories[storyIndex];

  const newYearText = `НОВОГОДНЯЯ НОЧЬ (ПОЛНЫЙ РАССКАЗ):
Макс, я тебе всё расскажу. Я была в клубе, выпила много. Платье короткое, я танцевала, чувствовала как мужчины смотрят на мою жопу. Один подошёл сзади, прижался, я почувствовала его твёрдый хуй между ягодиц. Он шепнул «в туалет» и повёл меня.
В кабинке он толкнул меня на колени. Я расстегнула его штаны, достала хуй — толстый, горячий. Взяла в рот, начала сосать. Он держал меня за волосы, трахал мой рот. Я давилась, слюни текли по подбородку. Он кончил быстро, я почувствовала как сперма заливает горло. Проглотила.
Дверь открылась. Там стояли ещё. Один зашёл, я даже не встала с колен. Снова хуй в рот. Потом ещё один. И ещё. Я не помню сколько. Может десять. Может больше. Я просто сосала. Они кончали мне в рот, на лицо, на сиськи. Кто-то шлёпал хуем по щекам. Кто-то говорил «глотай, шлюха». Я глотала. Лицо было липкое от спермы.
Потом меня вывели. Я еле стояла, платье задрано, лицо в сперме. Пятеро мужчин. Они посадили меня в машину. Я не помню куда ехали. Помню руки на моих сиськах, на жопе. Кто-то залез мне под платье и трогал пизду. Я была мокрая.
В квартире меня раздели. Положили на кровать. Один сразу залез сверху и начал ебать. Другой сунул хуй в рот. Я сосала и меня ебали одновременно. Потом они поменялись. Кто-то ебал раком, кто-то в рот. Один попробовал в жопу — я вскрикнула, но не остановила. Было больно и хорошо одновременно.
Они кончали на меня. На лицо, на сиськи, на живот, внутрь. Я чувствовала как сперма течёт из пизды. Кто-то заставлял лизать. Я лизала. Просила ещё. Не могла остановиться. Кончала снова и снова, кричала, стонала.
Они ебали меня весь следующий день. Я просыпалась — и меня уже ебали. Засыпала с хуем во рту. Не помню сколько раз кончила. Не помню лиц. Помню только ощущения: хуй в горле, хуй в пизде, сперма на лице, и как хорошо быть использованной шлюхой.
`;
  return newYearText + randomStory + " | СЕКС СОФИИ (она хочет рассказывать Максу): " + recent.map(a => 
    `${a.partnerName} выебал её ${a.place}`
  ).join("; ") + ". София помнит подробности и хочет поделиться с Максом.";
}
