import { InputFile } from "grammy";

const HORDE_URL = "https://aihorde.net/api/v2";
const API_KEY = process.env.AI_HORDE_API_KEY;

const lastImageCount = new Map();

const PREFERRED_MODELS = [
  "Juggernaut XL",
  "Realistic Vision",
  "RealVisXL",
  "EpicRealism"
];

async function hordeRequest(path, options = {}) {
  const response = await fetch(`${HORDE_URL}${path}`, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      "Client-Agent": "MemoryAI:1.0:Telegram",
      apikey: API_KEY || "0000000000",
      ...(options.headers || {})
    }
  });

  if (!response.ok) {
    throw new Error(
      `AI Horde ${response.status}: ${await response.text()}`
    );
  }

  return response.json();
}

async function chooseModel() {
  const models = await hordeRequest(
    "/status/models?type=image&min_count=1"
  );

  if (!Array.isArray(models) || !models.length) {
    throw new Error("Сейчас нет доступных моделей генерации изображений.");
  }

  for (const preferred of PREFERRED_MODELS) {
    const found = models.find(
      model => model.name?.toLowerCase().includes(preferred.toLowerCase())
    );

    if (found) return found.name;
  }

  return models[0].name;
}

function makePrompt(story) {
  const characters = (story.characters || [])
    .map(character => `
Character: ${character.name}
Age: ${character.age}
Appearance: ${character.appearance}
Clothing and personality: ${character.personality}
`)
    .join("\n");

  return `
Create a cinematic photorealistic illustration for a fictional story.

Story: ${story.title}
Current scene: ${story.scene}

Characters:
${characters}

All depicted characters are adults aged 18 or older.
Maintain consistent character appearances.
Realistic human anatomy, detailed faces, natural lighting,
cinematic composition, high quality photography.
The image must depict the current story scene.
`;
}

async function generateImage(story) {
  const model = await chooseModel();
  const adultMode = story.adult_mode === true;

  const request = await hordeRequest("/generate/async", {
    method: "POST",
    body: JSON.stringify({
      prompt: makePrompt(story),
      params: {
        width: 768,
        height: 1024,
        steps: 25,
        cfg_scale: 7,
        sampler_name: "k_euler",
        n: 1
      },
      models: [model],
      nsfw: adultMode,
      censor_nsfw: !adultMode,
      r2: true,
      shared: false,
      slow_workers: true
    })
  });

  if (!request.id) {
    throw new Error("AI Horde не вернул ID генерации.");
  }

  for (let attempt = 0; attempt < 40; attempt++) {
    await new Promise(resolve => setTimeout(resolve, 3000));

    const check = await hordeRequest(
      `/generate/check/${request.id}`
    );

    if (check.faulted) {
      throw new Error("Генерация изображения завершилась ошибкой.");
    }

    if (check.done) {
      const result = await hordeRequest(
        `/generate/status/${request.id}`
      );

      const imageUrl = result.generations?.[0]?.img;

      if (!imageUrl || !imageUrl.startsWith("http")) {
        throw new Error("AI Horde не вернул ссылку на изображение.");
      }

      const imageResponse = await fetch(imageUrl);

      if (!imageResponse.ok) {
        throw new Error("Не удалось загрузить готовое изображение.");
      }

      const contentType = imageResponse.headers.get("content-type") || "";

      if (!contentType.startsWith("image/")) {
        throw new Error("Сервис вернул файл, который не является изображением.");
      }

      const buffer = Buffer.from(await imageResponse.arrayBuffer());

      if (buffer.length > 20 * 1024 * 1024) {
        throw new Error("Изображение превышает допустимый размер.");
      }

      return buffer;
    }
  }

  throw new Error("Истекло время ожидания генерации изображения.");
}

async function shouldGenerate(groq, story, history) {
  const recent = history
    .slice(-12)
    .map(message => `${message.role}: ${message.content}`)
    .join("\n");

  const result = await groq.chat.completions.create({
    model: "openai/gpt-oss-120b",
    messages: [
      {
        role: "system",
        content: `
Ты решаешь, нужна ли сейчас новая иллюстрация для визуальной истории.

Верни только YES или NO.

YES — если произошло важное визуальное изменение:
новая локация, появление персонажа, значимое событие,
смена одежды или внешности, эмоциональная кульминация,
важная сцена или действие.

NO — если продолжается обычный разговор или сцена почти не изменилась.
Не создавай изображения слишком часто.
`
      },
      {
        role: "user",
        content: `
История: ${story.title}

Последние события:
${recent}
`
      }
    ],
    temperature: 0,
    max_tokens: 5
  });

  return result.choices[0]?.message?.content
    ?.trim()
    .toUpperCase()
    .startsWith("YES");
}

export async function maybeGenerateStoryImage(
  ctx,
  story,
  groq,
  history,
  force = false
) {
  if (!API_KEY) {
    console.error("AI_HORDE_API_KEY не задан.");
    return;
  }

  const storyId = story.id;
  const currentCount = history.length;
  const previousCount = lastImageCount.get(storyId) ?? 0;

  if (!force && currentCount - previousCount < 8) {
    return;
  }

  try {
    if (!force) {
      const decision = await shouldGenerate(groq, story, history);

      if (!decision) {
        return;
      }
    }

    await ctx.reply("🎨 Создаю иллюстрацию текущей сцены...");

    const image = await generateImage(story);

    await ctx.replyWithPhoto(
      new InputFile(image, "memory-ai-scene.png"),
      {
        caption: `🎬 ${story.title}`
      }
    );

    lastImageCount.set(storyId, currentCount);
  } catch (error) {
    console.error("Image generation error:", error);
    await ctx.reply(
      "Не удалось создать иллюстрацию. История продолжается."
    );
  }
}
