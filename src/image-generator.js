import { InputFile } from "grammy";

const HORDE_URL = "https://aihorde.net/api/v2";
const getApiKey = () => process.env.AI_HORDE_API_KEY;

const lastImageCount = new Map();
const lastImageCheckCount = new Map();

const PREFERRED_MODELS = [
  "Juggernaut XL",
  "Realistic Vision",
  "RealVisXL",
  "EpicRealism"
];

async function hordeRequest(path, options = {}) {
  const response = await fetch(`${HORDE_URL}${path}`, {
    ...options,
    signal: AbortSignal.timeout(20_000),
    headers: {
      "Content-Type": "application/json",
      "Client-Agent": "MemoryAI:1.0:Telegram",
      apikey: getApiKey() || "0000000000",
      ...(options.headers || {})
    }
  });

  if (!response.ok) {
    throw new Error(`AI Horde request failed (${response.status})`);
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
    const found = models.find(model =>
      model.name?.toLowerCase().includes(preferred.toLowerCase())
    );

    if (found) return found.name;
  }

  return models[0].name;
}

function makePrompt(story, history) {
  const characters = (story.characters || [])
    .map(character => `
Character: ${character.name}
Age: ${character.age}
Appearance: ${character.appearance}
Personality: ${character.personality}
`)
    .join("\n");

  const characterNames = new Map(
    (story.characters || []).map(character => [
      character.id,
      character.name
    ])
  );

  const recentEvents = history
    .slice(-12)
    .map(message => {
      const speaker =
        characterNames.get(message.character_id) ||
        (message.role === "user" ? "User" : "Narrator");

      return `${speaker}: ${message.content}`;
    })
    .join("\n");

  return `
Create a cinematic photorealistic illustration for a fictional story.

Story: ${story.title}

Current scene:
${story.scene || "Continue the current story."}

Recent events:
${recentEvents}

Characters:
${characters}

All depicted characters are adults aged 18 or older.
Maintain consistent character appearances, facial features,
hair, body type and other visual characteristics.

Depict the latest important event from the story.
Use realistic human anatomy, detailed faces,
natural lighting, cinematic composition and photography quality.
Avoid anime, cartoon, illustration, distorted faces,
extra fingers, text, watermarks and logos.
`;
}

async function generateImage(story, history) {
  const model = await chooseModel();
  const adultMode = story.adult_mode === true;

  const request = await hordeRequest("/generate/async", {
    method: "POST",
    body: JSON.stringify({
      prompt: makePrompt(story, history),
      params: {
        width: 768,
        height: 1152,
        steps: 30,
        cfg_scale: 7,
        sampler_name: "k_euler",
        n: 1,
        post_processing: []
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

  for (let attempt = 0; attempt < 100; attempt++) {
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

      const imageResponse = await fetch(imageUrl, {
        signal: AbortSignal.timeout(60_000),
      });

      if (!imageResponse.ok) {
        throw new Error("Не удалось загрузить готовое изображение.");
      }

      const contentType =
        imageResponse.headers.get("content-type") || "";

      if (!contentType.startsWith("image/")) {
        throw new Error("Сервис вернул файл, который не является изображением.");
      }

      const buffer = Buffer.from(
        await imageResponse.arrayBuffer()
      );

      if (buffer.length > 20 * 1024 * 1024) {
        throw new Error("Изображение превышает допустимый размер.");
      }

      return buffer;
    }
  }

  throw new Error("Истекло время ожидания генерации изображения.");
}

// A city outfit uses only the public reference and a fixed, neutral prompt.
export async function generateCityOutfit(prompt, reference) {
  if (!getApiKey()) return null;
  const model = await chooseModel();
  const request = await hordeRequest("/generate/async", {
    method: "POST",
    body: JSON.stringify({
      prompt,
      params: { width: 512, height: 768, steps: 24, denoising_strength: 0.48, n: 1 },
      models: [model],
      source_image: reference.toString("base64"),
      source_processing: "img2img",
      nsfw: false,
      censor_nsfw: true,
      r2: false,
      shared: false,
      slow_workers: false,
    }),
  });
  if (typeof request.id !== "string" || !/^[a-f0-9-]{36}$/i.test(request.id)) return null;
  for (let attempt = 0; attempt < 36; attempt++) {
    await new Promise(resolve => setTimeout(resolve, 3000));
    const status = await hordeRequest("/generate/check/" + request.id);
    if (status.faulted) return null;
    if (!status.done) continue;
    const result = await hordeRequest("/generate/status/" + request.id);
    const generation = result.generations?.[0];
    if (!generation || generation.censored || !["ok", undefined].includes(generation.state) ||
        typeof generation.img !== "string" || generation.img.length > 5600000 ||
        !/^[A-Za-z0-9+/]+={0,2}$/.test(generation.img)) return null;
    return Buffer.from(generation.img, "base64");
  }
  return null;
}

async function shouldGenerate(groq, story, history) {
  const characterNames = new Map(
    (story.characters || []).map(character => [
      character.id,
      character.name
    ])
  );

  const recent = history
    .slice(-12)
    .map(message => {
      const speaker =
        characterNames.get(message.character_id) ||
        (message.role === "user" ? "User" : "Narrator");

      return `${speaker}: ${message.content}`;
    })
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

NO — если продолжается обычный разговор
или сцена практически не изменилась.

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
  if (!getApiKey()) {
    console.error("AI_HORDE_API_KEY не задан.");
    return;
  }

  const storyId = story.id;
  const currentCount = history.length;
  const previousImageCount = lastImageCount.get(storyId) ?? 0;
  const previousCheckCount = lastImageCheckCount.get(storyId) ?? 0;

  if (!force) {
    if (currentCount - previousImageCount < 8) {
      return;
    }

    if (currentCount - previousCheckCount < 4) {
      return;
    }

    lastImageCheckCount.set(storyId, currentCount);
  }

  try {
    if (!force) {
      const decision = await shouldGenerate(
        groq,
        story,
        history
      );

      if (!decision) return;
    }

    await ctx.reply("🎨 Создаю иллюстрацию текущей сцены...");

    const image = await generateImage(story, history);

    await ctx.replyWithPhoto(
      new InputFile(image, "memory-ai-scene.png"),
      {
        caption: `🎬 ${story.title}`
      }
    );

    lastImageCount.set(storyId, currentCount);
    lastImageCheckCount.set(storyId, currentCount);

  } catch (error) {
    console.error("Image generation failed");

    await ctx.reply(
      "Не удалось создать иллюстрацию. История продолжается."
    );
  }
}
export function getSofiaPortraitForMode(character, mode) {
  if (mode === "free_cuckold") {
    return character?.portrait_url || character?.portrait_18_url || "";
  }
  return character?.portrait_18_url || character?.portrait_url || "";
}
