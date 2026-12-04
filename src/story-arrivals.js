import { parsePlayerTurn } from "./story-context.js";
import { resolveCharacterMentions } from "./character-mentions.js";

const ARRIVAL_VERB = /(?:^|[^\p{L}])(?:приезжает|приезжают|приехал|приехала|приехали|подъезжает|подъезжают|подъехал|подъехала|прибывает|прибывают|прибыл|прибыла|приходит|приходят|пришел|пришёл|пришла|пришли|появляется|появляются|появился|появилась|появились|заходит|заходят|зашел|зашёл|зашла|зашли|входит|входят|вошел|вошёл|вошла|вошли|возвращается|возвращаются|вернулся|вернулась|вернулись)(?=$|[^\p{L}])/iu;

export function getAuthorialArrivalSegments(content = "") {
  return parsePlayerTurn(content)
    .filter((segment) => segment.type === "action" && ARRIVAL_VERB.test(segment.text))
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
