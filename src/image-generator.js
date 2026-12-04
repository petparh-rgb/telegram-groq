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
export function buildCharacterPortraitPrompt(character, style = "mistress_slave") {
  const gender = String(character.gender || "").trim();
  const genderDescription = gender
    ? `Gender: ${gender}. Depict the character consistently with this gender.`
    : "Gender: not specified. Depict a natural adult person without guessing additional identity details.";
  const normalizedName = String(character.name || "").trim().toLocaleLowerCase("ru-RU").replace(/ё/g, "е");
  const isSofia = String(character.id || "") === "a68131a1-65b5-4fcc-a948-6ac7bc136c70"
    || normalizedName === "софия";
  const freeRelationshipStyle = `
SOFIA'S FREE-RELATIONSHIP VISUAL IDENTITY — CONFIDENT GLAMOUR EDITORIAL:
She is a clearly adult 27-year-old woman with long, thick, straight black hair,
olive-toned skin, expressive dark eyes, defined cheekbones and full lips.
Give her a self-assured, sensual but relaxed presence: natural confident posture,
direct gaze and a subtle knowing smile. Dress her in a fashionable fitted evening outfit
such as a sleek black dress with a tasteful neckline, elegant
heels and understated jewellery. Luxury modern apartment or upscale lounge,
warm cinematic light and sophisticated fashion-editorial photography.
This is a free-spirited glamorous adult woman, NOT a dominatrix; use refined
contemporary evening fashion with no roleplay costume or restrictive accessories.
Keep the outfit fully covering and non-explicit.
`;
  const mistressStyle = `
SOFIA'S DISTINCTIVE BDSM MISTRESS VISUAL IDENTITY — LUXURY FASHION EDITORIAL:
She is a clearly adult 27-year-old woman with long, thick, straight black hair,
olive-toned skin, expressive dark eyes, defined cheekbones and full lips.
Give her a composed, commanding presence: upright posture, steady direct gaze,
subtle confident expression and deliberate elegant body language.
Dress her in a sophisticated black BDSM-inspired fashion look: structured
black leather or matte latex corset over an opaque fully covering bodysuit,
elegant leather gloves, high-heeled thigh-high boots and a refined black collar.
A tasteful harness may be worn over the opaque outfit as a fashion detail.
Use premium materials, precise tailoring and a luxurious dark private lounge.
The look must read clearly as an adult mistress aesthetic, not officewear,
not a cheap costume and not explicit nudity. Keep all intimate areas covered.
`;
  const characterStyle = isSofia
    ? (style === "free_cuckold" ? freeRelationshipStyle : mistressStyle)
    : `
Clothing should suit the character's profession, appearance and personality,
remain tasteful and fully covering, with a non-sexual presentation.
Use a simple uncluttered background and soft natural lighting.
`;

  return `
Create a photorealistic FULL-BODY, head-to-toe character portrait for a fictional adult character.
The character is exactly ${character.age} years old and must look clearly adult.
COMPOSITION IS THE HIGHEST PRIORITY: use a vertical 2:3 portrait frame. Show one complete person standing, with the entire head, hair, neck, shoulders, torso, both arms, both hands, both legs, both knees and both feet with shoes fully visible at the same time. The person must occupy no more than 78 percent of the image height, leaving generous empty space above the head and below the feet. Camera is far enough away to show the entire body. This is a distant full-length fashion photograph, NOT a close-up.

Character: ${character.name}
${genderDescription}
Profession: ${character.profession || ""}
Appearance: ${character.appearance || ""}
Personality: ${character.personality || ""}

${characterStyle}

Show the entire person from the top of the head to the soles of both feet.
The person must be relatively small within the vertical frame (about 70–78% of frame height), with substantial clear background around the silhouette. Both shoes and the ground beneath them must be visible. Use a full-length camera shot from several metres away.
ABSOLUTELY NO close-up, medium shot, cowboy shot, thigh-up, knee-up, waist-up, chest-up, cropped legs, cropped feet or portrait framing. Do not enlarge the face at the expense of showing the full body.
One person only, standing in a natural confident pose, facing the camera at a slight angle.

Realistic human anatomy and proportions, natural hands and feet,
recognizable detailed face, realistic skin texture, cinematic full-body
fashion photography. Keep the character's facial features, hair, body type
and defining appearance consistent with the supplied description.

No children, no youthful appearance, no nudity, no explicit sexual content,
no text, no watermark, no logos, no anime or cartoon style.
`;
}

export function detectPortraitImageMime(buffer) {
  if (!Buffer.isBuffer(buffer) || buffer.length < 12) return null;
  if (buffer.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return "image/png";
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) return "image/jpeg";
  if (buffer.toString("ascii", 0, 4) === "RIFF" && buffer.toString("ascii", 8, 12) === "WEBP") return "image/webp";
  return null;
}

function portraitExtension(mimeType) {
  return mimeType === "image/png" ? "png"
    : mimeType === "image/jpeg" ? "jpg"
      : mimeType === "image/webp" ? "webp"
        : null;
}

async function generateCharacterPortrait(character, style = "mistress_slave") {
  const model = await chooseModel();

  const request = await hordeRequest("/generate/async", {
    method: "POST",
    body: JSON.stringify({
      prompt: buildCharacterPortraitPrompt(character, style),
      params: {
        width: 768,
        height: 1152,
        steps: 25,
        cfg_scale: 7,
        sampler_name: "k_euler",
        n: 1
      },
      models: [model],
      nsfw: false,
      censor_nsfw: true,
      r2: true,
      shared: false,
      slow_workers: true
    })
  });

  if (!request.id) throw new Error("Не получен ID генерации.");

  for (let i = 0; i < 60; i++) {
    await new Promise(resolve => setTimeout(resolve, 3000));

    const check = await hordeRequest(`/generate/check/${request.id}`);

    if (check.faulted) throw new Error("Ошибка генерации портрета.");

    if (check.done) {
      const result = await hordeRequest(`/generate/status/${request.id}`);
      const url = result.generations?.[0]?.img;

      if (!url) throw new Error("Изображение не найдено.");

      const response = await fetch(url, {
        signal: AbortSignal.timeout(60_000),
      });
      if (!response.ok) throw new Error("Не удалось скачать изображение.");
      const contentType = (response.headers.get("content-type") || "").split(";")[0].trim().toLowerCase();
      const buffer = Buffer.from(await response.arrayBuffer());
      if (!buffer.length || buffer.length > 20 * 1024 * 1024) {
        throw new Error("Размер изображения пустой или превышает 20 МБ.");
      }
      const detectedMime = detectPortraitImageMime(buffer);
      if (!detectedMime || (contentType.startsWith("image/") && contentType !== detectedMime)) {
        throw new Error("Сервис вернул неподдерживаемый или некорректный файл изображения.");
      }
      return { buffer, mimeType: detectedMime };
    }
  }

  throw new Error("Время ожидания генерации истекло.");
}

export function getSofiaPortraitForMode(character, mode) {
  if (mode === "free_cuckold") {
    return character?.portrait_url || character?.portrait_18_url || "";
  }
  return character?.portrait_18_url || character?.portrait_url || "";
}

const PORTRAIT_VERSION = "fullbody-v6";
const portraitJobs = new Map();
let portraitQueue = Promise.resolve();

const SOFIA_FREE_PORTRAIT_VERSION = "sofia-free-v1";
const SOFIA_MISTRESS_PORTRAIT_VERSION = "sofia-mistress-v1";

function isSofiaCharacter(character) {
  const name = String(character?.name || "").trim().toLocaleLowerCase("ru-RU").replace(/ё/g, "е");
  return name === "софия" || String(character?.id || "") === "a68131a1-65b5-4fcc-a948-6ac7bc136c70";
}

function isPortraitVersion(url, version) {
  return typeof url === "string"
    && ["png", "jpg", "jpeg", "webp"].some((extension) => url.includes(`-${version}.${extension}`));
}

async function uploadPortraitAsset(character, style, version, supabaseUrl, key) {
  const generated = await generateCharacterPortrait(character, style);
  const extension = portraitExtension(generated.mimeType);
  if (!extension) throw new Error("Не удалось определить формат портрета.");
  const path = `${character.id}-${version}.${extension}`;
  const upload = await fetch(
    `${supabaseUrl}/storage/v1/object/character-portraits/${path}`,
    {
      method: "POST",
      signal: AbortSignal.timeout(60_000),
      headers: {
        apikey: key,
        Authorization: `Bearer ${key}`,
        "Content-Type": generated.mimeType,
        "x-upsert": "true"
      },
      body: generated.buffer
    }
  );
  if (!upload.ok) throw new Error(`Portrait upload failed (${upload.status})`);
  return {
    url: `${supabaseUrl}/storage/v1/object/public/character-portraits/${path}`,
    buffer: generated.buffer,
  };
}

async function ensureSofiaPortraitsNow(character, supabaseUrl, key) {
  const freeCurrent = isPortraitVersion(character.portrait_url, SOFIA_FREE_PORTRAIT_VERSION);
  const mistressCurrent = isPortraitVersion(character.portrait_18_url, SOFIA_MISTRESS_PORTRAIT_VERSION);
  if (freeCurrent && mistressCurrent) {
    return {
      url: character.portrait_18_url,
      buffer: null,
      generated: false,
      portrait_url: character.portrait_url,
      portrait_18_url: character.portrait_18_url,
      freeBuffer: null,
      mistressBuffer: null,
    };
  }

  // Generate both assets before changing the character row. If either generation
  // fails, the previously stored portraits remain intact.
  const freeAsset = freeCurrent
    ? { url: character.portrait_url, buffer: null }
    : await uploadPortraitAsset(character, "free_cuckold", SOFIA_FREE_PORTRAIT_VERSION, supabaseUrl, key);
  const mistressAsset = mistressCurrent
    ? { url: character.portrait_18_url, buffer: null }
    : await uploadPortraitAsset(character, "mistress_slave", SOFIA_MISTRESS_PORTRAIT_VERSION, supabaseUrl, key);

  const update = await fetch(
    `${supabaseUrl}/rest/v1/characters?id=eq.${encodeURIComponent(character.id)}`,
    {
      method: "PATCH",
      signal: AbortSignal.timeout(20_000),
      headers: {
        apikey: key,
        Authorization: `Bearer ${key}`,
        "Content-Type": "application/json",
        Prefer: "return=minimal"
      },
      body: JSON.stringify({
        portrait_url: freeAsset.url,
        portrait_18_url: mistressAsset.url,
      })
    }
  );
  if (!update.ok) throw new Error("Не удалось сохранить отдельные портреты двух режимов Софии.");
  return {
    url: mistressAsset.url,
    buffer: mistressAsset.buffer || freeAsset.buffer,
    generated: Boolean(freeAsset.buffer || mistressAsset.buffer),
    portrait_url: freeAsset.url,
    portrait_18_url: mistressAsset.url,
    freeBuffer: freeAsset.buffer,
    mistressBuffer: mistressAsset.buffer,
  };
}


function isCurrentFullBodyPortrait(url) {
  return typeof url === "string"
    && ["png", "jpg", "jpeg", "webp"].some((extension) =>
      url.includes(`-${PORTRAIT_VERSION}.${extension}`)
    );
}

export function getCharacterPortraitUpdate(character, url) {
  const update = { portrait_url: url };
  if (!character?.portrait_18_url || !isCurrentFullBodyPortrait(character.portrait_18_url)) {
    update.portrait_18_url = url;
  }
  return update;
}

async function ensureCharacterPortraitNow(character) {
  const supabaseUrl = process.env.SUPABASE_URL?.replace(/\/$/, "");
  const key = process.env.SUPABASE_SECRET_KEY;
  if (!getApiKey()) throw new Error("AI_HORDE_API_KEY не задан.");
  if (!supabaseUrl || !key) throw new Error("Нет настроек Supabase.");

  if (isSofiaCharacter(character)) {
    return ensureSofiaPortraitsNow(character, supabaseUrl, key);
  }

  if (isCurrentFullBodyPortrait(character.portrait_url)) {
    const updateFields = getCharacterPortraitUpdate(character, character.portrait_url);
    if (updateFields.portrait_18_url) {
      const update = await fetch(
        `${supabaseUrl}/rest/v1/characters?id=eq.${encodeURIComponent(character.id)}`,
        {
          method: "PATCH",
          signal: AbortSignal.timeout(20_000),
          headers: {
            apikey: key,
            Authorization: `Bearer ${key}`,
            "Content-Type": "application/json",
            Prefer: "return=minimal"
          },
          body: JSON.stringify({ portrait_18_url: updateFields.portrait_18_url })
        }
      );
      if (!update.ok) throw new Error("Не удалось обновить ссылку на 18+ портрет.");
    }
    return { url: character.portrait_url, buffer: null, generated: false };
  }

  const generated = await generateCharacterPortrait(character);
  const { buffer, mimeType } = generated;
  const extension = portraitExtension(mimeType);
  if (!extension) throw new Error("Не удалось определить формат портрета.");
  const path = `${character.id}-${PORTRAIT_VERSION}.${extension}`;

  const upload = await fetch(
    `${supabaseUrl}/storage/v1/object/character-portraits/${path}`,
    {
      method: "POST",
      signal: AbortSignal.timeout(60_000),
      headers: {
        apikey: key,
        Authorization: `Bearer ${key}`,
        "Content-Type": mimeType,
        "x-upsert": "true"
      },
      body: buffer
    }
  );
  if (!upload.ok) throw new Error(`Portrait upload failed (${upload.status})`);

  const publicUrl = `${supabaseUrl}/storage/v1/object/public/character-portraits/${path}`;
  const updateFields = getCharacterPortraitUpdate(character, publicUrl);
  const update = await fetch(
    `${supabaseUrl}/rest/v1/characters?id=eq.${encodeURIComponent(character.id)}`,
    {
      method: "PATCH",
      signal: AbortSignal.timeout(20_000),
      headers: {
        apikey: key,
        Authorization: `Bearer ${key}`,
        "Content-Type": "application/json",
        Prefer: "return=minimal"
      },
      body: JSON.stringify(updateFields)
    }
  );
  if (!update.ok) throw new Error("Не удалось сохранить ссылки на полноростовой портрет.");

  return { url: publicUrl, buffer, generated: true };
}

export async function ensureCharacterPortrait(character) {
  const characterId = String(character?.id || "");
  if (!characterId) throw new Error("Не указан ID персонажа.");
  const existing = portraitJobs.get(characterId);
  if (existing) return existing;

  const job = portraitQueue.catch(() => {}).then(() => ensureCharacterPortraitNow(character));
  portraitJobs.set(characterId, job);
  portraitQueue = job.catch(() => {});
  try {
    return await job;
  } finally {
    if (portraitJobs.get(characterId) === job) portraitJobs.delete(characterId);
  }
}
