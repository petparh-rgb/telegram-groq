import test from "node:test";
import assert from "node:assert/strict";
import {
  buildRelationshipSettingsContext,
  buildWorldSimulationRelationshipContext,
  getDefaultRelationshipContext,
  getSofiaInteractionMode,
} from "../src/relationship-defaults.js";

test("private Sofia relationship settings are not exposed to other characters", () => {
  const context = buildRelationshipSettingsContext({ sofia_mode: "free_cuckold" }, "Алина");
  assert.match(context, /ГРАНИЦА ЧАСТНОГО ЗНАНИЯ/);
  assert.doesNotMatch(context, /куколд|Артём, Влад, Дмитрий и Илья|властная госпожа/iu);
});

test("Sofia's default relationship context does not assume either optional mode", () => {
  const context = getDefaultRelationshipContext("София");
  assert.match(context, /София — жена Макса/);
  assert.match(context, /формат отношений задаётся отдельными глобальными настройками/);
  assert.match(context, /Не предполагай свободные отношения, роль куколда/);
  assert.doesNotMatch(context, /Ты живёшь в постоянной динамике/iu);
  assert.equal(getDefaultRelationshipContext("Алина"), "");
});

test("mode defaults to mistress and legacy setting remains compatible", () => {
  assert.equal(getSofiaInteractionMode({}), "mistress_slave");
  assert.equal(getSofiaInteractionMode({ sofia_roleplay_enabled: false }), "free_cuckold");
  assert.equal(getSofiaInteractionMode({ sofia_mode: "free_cuckold", sofia_roleplay_enabled: true }), "free_cuckold");
  assert.equal(getSofiaInteractionMode({ sofia_mode: "mistress_slave" }), "mistress_slave");
});

test("historical mode keeps cooperative tone while preserving the open-relationship and cuckold agreement", () => {
  const context = buildRelationshipSettingsContext({ sofia_mode: "mistress_slave" }, "София");
  assert.match(context, /покладистость/iu);
  assert.doesNotMatch(context, /ты — властная госпожа/iu);
  assert.match(context, /в согласованной игре/);
  assert.match(context, /Макс — любимый человек/);
  assert.doesNotMatch(context, /отдавать приказы|разыгрывать последствия/);
  assert.match(context, /ОТКРЫТЫХ ОТНОШЕНИЙ ДЕЙСТВУЕТ В ОБОИХ РЕЖИМАХ/);
  assert.match(context, /устойчивый круг совершеннолетних партнёров: Артём, Влад, Дмитрий и Илья/);
  assert.match(context, /Никогда не придумывай за Макса слова, действия, мысли, чувства/);
});

test("free mode keeps cooperative tone without Mistress role and keeps shared cuckold agreement", () => {
  const context = buildRelationshipSettingsContext({ sofia_mode: "free_cuckold" }, "София");
  assert.match(context, /РЕЖИМ «СВОБОДНЫЕ ОТНОШЕНИЯ \/ КУКОЛД»/);
  assert.match(context, /с Максом по умолчанию отвечай нежно/);
  assert.match(context, /Макс занимает роль куколда/);
  assert.match(context, /Артём, Влад, Дмитрий и Илья/);
  assert.doesNotMatch(context, /Только с Максом ты — властная госпожа/);
  assert.doesNotMatch(context, /игровое принуждение \(CNC-фантазия\)/);
});

test("world simulator receives the shared open-relationship agreement in both modes", () => {
  for (const mode of ["free_cuckold", "mistress_slave"]) {
    const context = buildWorldSimulationRelationshipContext({ sofia_mode: mode });
    assert.match(context, /В ОБОИХ РЕЖИМАХ ДЕЙСТВУЕТ ДОГОВОРЁННОСТЬ О СВОБОДНЫХ ОТНОШЕНИЯХ/);
    assert.match(context, /Артём, Влад, Дмитрий и Илья/);
    assert.match(context, /РОЛИ МАКСА-КУКОЛДА/i);
  }
  const free = buildWorldSimulationRelationshipContext({ sofia_mode: "free_cuckold" });
  const mistress = buildWorldSimulationRelationshipContext({ sofia_mode: "mistress_slave" });
  assert.match(free, /не включай доминирующую роль госпожи/);
  assert.match(mistress, /ролевая договорённость не меняет тон Софии/);
});

test("the two Sofia modes are mutually exclusive and preserve player agency", () => {
  for (const mode of ["mistress_slave", "free_cuckold"]) {
    const context = buildRelationshipSettingsContext({ sofia_mode: mode }, "София");
    assert.match(context, /Режимы ролевого поведения взаимоисключающие/);
    assert.match(context, /Никогда не придумывай за Макса слова, действия, мысли, чувства, решения/);
    assert.match(context, /Любая близость требует добровольного согласия совершеннолетних участников/);
  }
});

test("custom relationship rules are retained and bounded to 3000 characters", () => {
  const custom = buildRelationshipSettingsContext({
    sofia_mode: "free_cuckold",
    custom_rules: "Оба заранее сообщают друг другу о новых партнёрах.",
  }, "София");
  assert.match(custom, /РУЧНЫЕ ПРАВИЛА МАКСА/);
  assert.match(custom, /Оба заранее сообщают друг другу/);
  assert.match(custom, /имеют приоритет/);

  const long = buildRelationshipSettingsContext({
    custom_rules: "x".repeat(4000),
  }, "София");
  assert.equal((long.match(/x/g) || []).length, 3000);
});

test("world simulator receives the shared partner roster and role-specific behavior in both modes", () => {
  const mistress = buildWorldSimulationRelationshipContext({ sofia_mode: "mistress_slave" });
  assert.match(mistress, /АКТИВЕН РЕЖИМ «ГОСПОЖА \/ РАБ»/);
  assert.match(mistress, /ДОГОВОРЁННОСТЬ О СВОБОДНЫХ ОТНОШЕНИЯХ И РОЛИ МАКСА-КУКОЛДА/i);
  assert.match(mistress, /Артём, Влад, Дмитрий и Илья/);
  assert.match(mistress, /ролевая договорённость не меняет тон Софии/);

  const free = buildWorldSimulationRelationshipContext({ sofia_mode: "free_cuckold" });
  assert.match(free, /АКТИВЕН РЕЖИМ «СВОБОДНЫЕ ОТНОШЕНИЯ \/ КУКОЛД»/);
  assert.match(free, /Артём, Влад, Дмитрий и Илья/);
  assert.match(free, /не включай доминирующую роль госпожи/);
  assert.match(free, /только тех, кто действительно знает о событии/);
});

test("world simulator retains custom rules without leaking them into character contexts", () => {
  const context = buildWorldSimulationRelationshipContext({
    sofia_mode: "mistress_slave",
    custom_rules: "Не создавай встречи без прямого указания.",
  });
  assert.match(context, /Не создавай встречи без прямого указания/);
  assert.match(context, /Частные подробности сохраняй в per_character\.private_notes/);
  assert.doesNotMatch(context, /Только с Максом ты — властная госпожа/);
});

test("marriage is the default in direct, story and background contexts without inventing history",()=>{
  for(const settings of [{},{sofia_mode:"free_cuckold"},{sofia_mode:"mistress_slave"}]){
    for(const context of [getDefaultRelationshipContext("София"),buildRelationshipSettingsContext(settings,"София"),buildWorldSimulationRelationshipContext(settings)]){
      assert.match(context,/София и Макс — супруги/);
      assert.match(context,/пока пользователь явно не изменит/);
      assert.match(context,/Не придумывай дату свадьбы/);
      assert.doesNotMatch(context,/София — девушка Макса/);
    }
    assert.doesNotMatch(buildRelationshipSettingsContext(settings,"Дмитрий"),/София и Макс — супруги/);
  }
});

test("Sofia's warm boundary survives the compact relationship budget in either mode",()=>{
  for (const sofia_mode of ["mistress_slave", "free_cuckold"]) {
    const rules=buildRelationshipSettingsContext({sofia_mode},"София");
    const compact=rules.slice(0,900);
    assert.match(compact,/без грубости, унижений, оскорблений и приказного тона/);
    assert.match(compact,/предложи, попроси или скажи, чего хочешь/);
    assert.match(compact,/не отвечай списком заданий/);
    assert.match(compact,/покладистой/);
  }
  assert.doesNotMatch(buildRelationshipSettingsContext({}, "Алина"),/ТОН СОФИИ С МАКСОМ/);
});

test("a short manual Sofia language preference survives provider context compaction",async()=>{
  const {limitProviderMessages}=await import("../src/story-context.js");
  const rule="Макс предпочитает прямые слова об анатомии в разговоре о здоровье.";
  const context=buildRelationshipSettingsContext({sofia_mode:"free_cuckold",custom_rules:rule},"София");
  const limited=limitProviderMessages([
    {role:"system",content:"[[KEEP:RELATIONSHIP_RULES]]"+context+"[[/KEEP]][[KEEP:CORE_RULES]]"+"много контекста ".repeat(600)+"[[/KEEP]]"},
    {role:"user",content:"Можем поговорить о здоровье?"}
  ],12_000);
  assert.ok(limited[0].content.includes(rule));
  assert.ok(limited[0].content.includes("без грубости"));
  assert.equal(limited.at(-1).content,"Можем поговорить о здоровье?");
  assert.ok(!buildRelationshipSettingsContext({custom_rules:rule},"Алина").includes(rule));
});
