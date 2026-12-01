export function formatStoryTranscript(messages, characters = [], playerName = "ПОЛЬЗОВАТЕЛЬ") {
  const roster = new Map(
    characters.map((character) => [String(character.id), character])
  );

  return messages.map((message) => {
    if (message.role === "user") {
      return `${playerName} [ПОЛЬЗОВАТЕЛЬ]: ${message.content}`;
    }

    const character = roster.get(String(message.character_id));
    if (character) {
      return `${character.name} [ID: ${character.id}]: ${message.content}`;
    }

    return `НЕОПОЗНАННЫЙ УЧАСТНИК [character_id: ${message.character_id ?? "нет"}]: ${message.content}`;
  }).join("\n");
}
