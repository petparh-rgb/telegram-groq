import { parsePlayerTurn, playerSpeechOnly } from "./story-context.js";
import { resolveCharacterMentions } from "./character-mentions.js";

const ARRIVAL_VERB = /(?:^|[^\p{L}])(?:приезжает|приезжают|приехал|приехала|приехали|подъезжает|подъезжают|подъехал|подъехала|прибывает|прибывают|прибыл|прибыла|приходит|приходят|пришел|пришёл|пришла|пришли|приходи|приходите|появляется|появляются|появился|появилась|появились|заходит|заходят|зашел|зашёл|зашла|зашли|заходи|заходите|входи|входите|входит|входят|вошел|вошёл|вошла|вошли|возвращается|возвращаются|вернулся|вернулась|вернулись)(?=$|[^\p{L}])/iu;

export function getAuthorialArrivalSegments(content = "") {
  return parsePlayerTurn(content)
    .filter((segment) => segment.type === "direction" && ARRIVAL_VERB.test(segment.text) && !/(?:^|\s)(?:не|пусть|пускай|чтобы|если|когда|пока|потом|позже|затем|должен|должна|должны)(?=$|[^\p{L}])/iu.test(segment.text) && !segment.text.includes("?"))
    .map((segment) => segment.text);
}

export function resolveAuthorialArrivals(content = "", characters = []) {
  const segments = getAuthorialArrivalSegments(content);
  const byId = new Map();
  const ambiguous = new Map();

  for (const segment of segments) {
    const resolution = resolveCharacterMentions(segment, characters);
    for (const character of resolution.mentions) {
      byId.set(String(character.id), { ...character, arrivalText: segment });
    }
    for (const item of resolution.ambiguous) {
      const key = item.matchedText.toLocaleLowerCase("ru-RU");
      ambiguous.set(key, item.matches);
    }
  }

  return {
    segments,
    characters: [...byId.values()],
    ambiguous: [...ambiguous.entries()].map(([matchedText, matches]) => ({ matchedText, matches })),
  };
}


// Invitation intent is distinct from an arrival: it registers the named
// character before generation, even when the player writes "пора позвать X".
export function hasExplicitCharacterInvitationIntent(content = "") {
  return /(?:^|[^\p{L}])(?:позвать|позови|позовите|позовем|позовём|позовём-ка|пригласить|пригласи|пригласите|пригласим|пригласим-ка|добавить|добавь|добавьте)(?=$|[^\p{L}])/iu.test(playerSpeechOnly(content));
}
