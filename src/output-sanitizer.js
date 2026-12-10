export function stripInternalPlannerText(value) {
  const lines = String(value || "").split(/\r?\n/);
  const output = [];
  for (let index = 0; index < lines.length; index += 1) {
    const heading = lines[index].trim().replace(/\*/g, "").trim().toLocaleUpperCase("ru-RU");
    if (heading === "ПЛАН ПЕРСОНАЖЕЙ:") {
      while (index + 1 < lines.length && lines[index + 1].trim() !== "") index += 1;
      continue;
    }
    output.push(lines[index]);
  }
  return output.join("\n")
    .replace(/[ \t]*\[(?:id|character_id)\s*:\s*[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}\]/giu,"")
    .replace(/\n{3,}/g, "\n\n").trim();
}
