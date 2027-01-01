# Memory AI Telegram Bot

Telegram bot for interactive stories with AI characters, persistent story history, character memories, and phone conversations.

## Requirements

- Node.js 20 (minimum supported by the project: 18.17).
- A Telegram bot token from [@BotFather](https://t.me/BotFather) when using Telegram; standalone web mode does not need one.
- A Supabase project with the tables and storage bucket used by the application.
- At least one supported AI provider API key.

## Environment variables

Set these in Railway or your local environment. Never commit real values to Git.

| Variable | Required | Purpose |
| --- | --- | --- |
| `TELEGRAM_BOT_TOKEN` | Telegram mode only | Telegram Bot API token. |
| `CITY_WEB_STANDALONE` | Optional | Set true to run the city without Telegram transport. |
| `CITY_WEB_ENABLED` | Standalone mode | Must be true for standalone web access. |
| `CITY_WEB_ORIGIN` | Standalone mode | Existing HTTPS browser origin. |
| `CITY_WEB_SESSION_SECRET` | Standalone mode | Independent 32-byte random secret encoded as Base64URL (43 characters). Do not share or commit. |
| `CITY_WEB_DIRECT_ACCESS_HASH` | Standalone mode | Existing SHA-256 digest of the private city access code, Base64URL. Keep the existing hash. |
| `SUPABASE_URL` | Yes | Supabase project URL. |
| `SUPABASE_SECRET_KEY` | Yes | Server-side Supabase secret/service-role key. Keep private; never use in a browser. |
| `GROQ_API_KEY` | One provider required | Primary AI provider. |
| `CLOUDFLARE_ACCOUNT_ID` | Optional | Cloudflare account ID; required together with its API token. |
| `CLOUDFLARE_API_TOKEN` | Optional | Cloudflare Workers AI token. |
| `ZAI_API_KEY` | Optional | Z.AI fallback provider. |
| `SENSENOVA_API_KEY` | Optional | SenseNova fallback provider. |
| `YANDEX_API_KEY` | Optional | Yandex AI Studio service-account API key. |
| `YANDEX_FOLDER_ID` | Required with `YANDEX_API_KEY` | Yandex Cloud folder ID; default model is `yandexgpt-5.1`. |
| `YANDEX_MODEL` | Optional | Overrides the Yandex model name. |
| `GIGACHAT_AUTH_KEY` | Optional | GigaChat project authorization key (Basic credentials, not the short-lived access token). |
| `GIGACHAT_MODEL` | Optional | GigaChat model; defaults to `GigaChat-3-Ultra` for personal freemium access. |
| `GIGACHAT_SCOPE` | Optional | OAuth scope; defaults to `GIGACHAT_API_PERS`. |
| `GIGACHAT_CA_CERT` | Optional | PEM certificate for GigaChat OAuth TLS, if the Railway runtime does not trust the provider certificate by default. Preserve PEM newlines or use `\\n`. |
| `AI_HORDE_API_KEY` | Required for character avatars | AI Horde image-generation API key. Separate from the optional chat key. |
| `AI_HORDE_CHAT_ENABLED` | Optional; defaults to `false` | Set explicitly to `true` to try AI Horde's volunteer-hosted open roleplay models after Groq. |
| `AI_HORDE_CHAT_API_KEY` | Optional | Dedicated AI Horde chat key. If omitted, the bot uses the shared anonymous key, which has the lowest queue priority and shared concurrency. |
| `AI_HORDE_MODELS` | Optional | Comma-separated AI Horde model IDs. Defaults to currently known NSFW-enabled roleplay models; only models with online workers are selected. |

The AI provider order is Groq, AI Horde (only when `AI_HORDE_CHAT_ENABLED=true` and not explicitly skipped for a task), SenseNova, Yandex AI Studio, Z.AI, Cloudflare, then GigaChat. AI Horde chat is deliberately disabled by default; its chat integration uses the same AI Horde API but a separate optional chat key. The adapter checks live model availability, uses only the configured NSFW-enabled roleplay model candidates, caps output at 512 tokens, and trims the input context. It does not impose a one-kudos estimate cap; the provider enforces the account allowance. Group-scene generation and verification deliberately skip AI Horde because this output budget is insufficient for a complete multi-character scene. With no chat key, anonymous requests are free but share the lowest-priority queue. AI Horde is volunteer-operated: worker operators may be able to inspect prompts, so do not enable it if story histories contain information that must remain private. Individual workers can still refuse or censor their own outputs, and queue times are not guaranteed. Configure only providers you intend to use. Yandex AI Studio requires both a service-account API key and a folder ID; usage is subject to the account billing plan and model quotas. GigaChat obtains and caches a short-lived OAuth access token automatically. GigaChat personal freemium access is limited to personal, non-commercial use; do not enable it for a public or commercial bot. GigaChat may require the provider root CA certificate to be configured in `GIGACHAT_CA_CERT`; TLS verification is never disabled by the application.

## Access control

The bot is restricted in `src/bot.js` by the `ALLOWED_USERS` set. Only Telegram user IDs listed there can interact with it. Add or remove IDs deliberately; do not replace this with a username check.

Standalone mode preserves the existing canonical player identity, Supabase rows and singleton lease. Old browser sessions must sign in again using the existing access code. Telegram Mini App authentication and notifications are disabled in this mode. To switch back, disable `CITY_WEB_STANDALONE` and retain the prior Telegram configuration. Do not start a second world worker with a different lease.

## Run locally

```bash
pnpm install --frozen-lockfile
pnpm start
```

For development with automatic restarts:

```bash
pnpm install --frozen-lockfile
pnpm dev
```

## Tests

Run the regression tests with:

```bash
pnpm test
```

GitHub Actions runs syntax checks and the test suite for pull requests and pushes to `main`.

Latest validation before this provider-resilience change: [GitHub Actions run 490](https://github.com/petparh-rgb/telegram-groq/actions/runs/47127295843) — dependency installation, JavaScript syntax checks, and all 159 regression tests passed. This is automated validation; live Telegram/Railway behavior still requires a deployment test.

## Supabase database migration

Before deploying a revision that uses distributed chat locking, apply the SQL migration in Supabase:

1. Open the Supabase project and go to **SQL Editor**.
2. Open `supabase/migrations/202612010001_bot_chat_locks.sql` in this repository.
3. Copy the complete SQL into a new SQL Editor query and run it.
4. Confirm that the `bot_chat_locks` and `bot_chat_state` tables and the four RPC functions were created.

The migration creates lease-based per-chat locks and persists the selected story ID across bot replicas. The functions are executable only by `service_role`; the application must use its server-side `SUPABASE_SECRET_KEY`.

For cross-story character memory, also apply `supabase/migrations/20261202020000_character_long_term_memories.sql` in the SQL Editor. It creates the character-specific memory table and index, enables row-level security, and grants access only to `service_role`. Confirm that `public.character_long_term_memories` exists before deploying the roleplay/memory revision. The migration is safe to run when the table already exists.

For per-story generation mode switching, apply `supabase/migrations/202612030001_story_generation_modes.sql` in the SQL Editor before deploying this revision. It creates `public.story_generation_modes`, which stores either `individual` (the default) or `group` mode per story. The table is restricted to `service_role`; existing stories continue in individual mode until changed from the story actions menu.

### Story turn idempotency

Each user message is identified by its Telegram chat ID plus message ID. Assistant replies link back to that exact source message and character. The responder set and generation mode are stored on the user message, so a retried update resumes the same turn and only generates missing replies. Delivery and processed timestamps prevent already delivered turns from being applied twice. Chat ID is part of every idempotency key because Telegram message IDs are unique only within a chat, while both owner accounts share one story.

The production migration `20261204051620_idempotent_story_turns.sql` is applied and recorded in the Supabase ledger. It adds nullable columns and indexes only; existing message rows and content remain unchanged.

### Continuous world identity

A story transcript remains story-local, but every story now belongs to a stable `world_id`. The two authorized Telegram accounts map to the same `bot_worlds` row through `bot_world_accounts`. Off-screen state is stored in `bot_world_states`; knowledge-scoped events are stored in `bot_world_events` with source story, event type, participants, and explicit `known_by` character IDs.

The production migration `supabase/migrations/20261204050543_continuous_world_id_ledger.sql` is applied and recorded in the Supabase ledger. Verification confirmed one world, two authorized accounts, all 25 stories assigned, one merged world-state row, and all 42 legacy events copied. The 14 original story-state rows and 42 original story-event rows remain intact.

Confirmed facts from `story_fact_archive` are promoted to `bot_world_events` when a story is finished. Their source story, event time, participants, importance, and exact `known_by` list are preserved; private call transcripts remain in their separate private storage.

### Migration history warning

The repository contains historical SQL files that were applied manually through the Supabase SQL Editor. The live Supabase migration ledger contains only a subset of those historical changes. Do **not** run `supabase db push` or automatically replay the entire directory against production until a complete baseline/reconciliation plan has been reviewed against the live schema.

For future changes, use a unique timestamp prefix for every migration file. Never reuse a migration version. Before applying a migration, inspect the live schema and verify the resulting objects and data.

The following production migrations have been applied and their filenames are aligned with the actual Supabase ledger versions:
- `20261204044724_foreign_key_indexes.sql` — ten foreign-key indexes.
- `20261204044727_revoke_rls_event_trigger_client_execute.sql` — removed client EXECUTE grants while preserving the enabled postgres-owned `ensure_rls` event trigger.
- `20261204044733_shared_world_account_scope.sql` — canonicalized both authorized Telegram accounts into one owner scope. The production preflight found no secondary-account rows, so no existing stories, calls, settings, or memories needed to be moved.
- `20261204045205_drop_duplicate_character_long_term_memory_index.sql` — removed one redundant index while retaining the identical index with higher observed usage.
- `20261204050543_continuous_world_id_ledger.sql` — created the stable world UUID and global state/event ledger; verified all existing stories and legacy events were preserved.
- `20261204051620_idempotent_story_turns.sql` — added account-scoped Telegram message IDs, reply links, delivery markers, and unique indexes so retries resume saved turns instead of duplicating them.
- `20261204052205_story_facts_to_world_ledger.sql` — copies archived story facts into the shared world event ledger with stable keys and preserved `known_by` boundaries; production backfill verified 23/23 facts with zero mismatches.

The historical phone-controls migration was applied manually and is not represented in the current Supabase ledger. Migration history therefore remains partially reconciled; do not treat the repository as a complete fresh-install baseline.

## Autonomous character life

Active stories have an off-screen world simulation. After at least two hours of elapsed real time, the bot advances the characters' independent activities, locations, moods, goals, meetings, and relationships. Events are stored with participant and knowledge boundaries, so a character receives only information they personally experienced or learned. On the next conversation, characters can naturally mention relevant news when Max asks or when it fits the discussion. The bot does not send routine event summaries; a motivated character may place an incoming call, limited to one autonomous call per twelve hours.

Apply both migrations before deploying this feature:

- `supabase/migrations/20261202040000_background_character_lives.sql`
- `supabase/migrations/20261202041000_incoming_call_context.sql`

The first creates persistent world state and event history. The second stores the in-world reason for an incoming call so the character can explain why they called when Max answers. No new Railway environment variables are required. The simulation runs inside the existing Railway process and uses the configured AI provider; it does not run if the bot service is stopped.

## Railway deployment

Connect the GitHub repository to a Railway service, set the environment variables above in the service, and use:

- Build/install: `pnpm install --frozen-lockfile`
- Start: `pnpm start`

Do not paste API keys or bot tokens into GitHub issues, commits, or chat messages.

## Current limitations

- Story turns and phone operations use Supabase-backed per-chat locks, so separate Railway replicas coordinate rather than relying only on process-local queues. Lock acquisition waits up to four minutes; leases are renewed while work is running and expire automatically after a process crash.
- The current Telegram integration uses long polling. A Supabase-backed singleton lease allows only one Railway replica at a time to own `getUpdates`; other replicas wait and take over after the active poller releases the lease or its 180-second lease expires. Telegram itself still permits only one active poller per bot token. The separate per-chat locks continue to coordinate story and phone operations across replicas. The singleton lease uses the existing `bot_chat_locks` table and RPC functions; no additional migration is required.
- The selected active story is persisted in Supabase and refreshed across replicas. In-progress multi-step setup flows (for example, creating a character or story) are still held in process memory and restart from the beginning if the service restarts.
- Active and ringing phone calls are restored from Supabase after a process restart. Abandoned ringing calls expire after two minutes; active calls older than 24 hours are closed during recovery.
- Completed phone calls are written into the linked story chronology. The user and called character retain the full transcript as private knowledge; other story participants know only that a call happened unless its contents are shared. During an active call, the user can invite another adult character into the current story. Characters may also propose inviting an absent character; the user confirms before that character is added to the active cast.
- Story-scene illustrations remain disabled in the Telegram action menu. Character portraits are selected or uploaded manually by the owner; the bot does not generate or replace portraits automatically.
## Adult roleplay speech

The optional Russian profanity dictionary lives in `data/profanity-dictionary-ru.json`. When creating an 18+ story, the user selects one of four profanity levels: mild, moderate, expressive, or strong. The selected level is stored on the story and injected into every character's system prompt, while each character retains their individual speech style. Apply `supabase/migrations/20261202030000_story_profanity_level.sql` before deploying this revision. The dictionary is guidance, not forced word insertion: wording should fit the character and scene. Provider content policies can still limit generated output.


## Railway health checks

The repository configures Railway to probe `/healthz` (liveness), not `/readyz`.

The bot uses a distributed singleton lease so only one Railway replica polls Telegram. During a rolling deployment, the new replica may be unable to acquire that lease until the old replica is stopped. Using `/readyz` as Railway's deployment health check would make the new replica wait for the old one while Railway waits for the new replica to become ready. That can stall the rollout.

- `/healthz` returns success once the HTTP process is alive, allowing Railway to complete the rollout and stop the old replica.
- `/readyz` remains available for diagnostics and returns success only after this replica owns the Telegram polling lease.

Do not change the Railway deployment health check to `/readyz` while the singleton polling lease is enabled.

### Библиотека примеров общения

`LEARNING_LIBRARY_ENABLED=true` включает «📚 Обучение бота» для разрешённых
пользователей в личном чате с ботом. `/learning` открывает общую библиотеку и
личную библиотеку Софии, а `/sofia_learning` сразу открывает личную. Завершите
активную сцену или звонок перед изменением библиотеки.

Пример можно вставить сообщением или прикрепить как TXT в UTF-8 (до 16 КиБ,
от восьми слов). Перед сохранением бот показывает предварительные признаки
по темпу, манере, инициативе и границам. Можно включить, выключить или удалить
отдельный пример. До 30 примеров на мир, повтор для одного получателя не
сохраняется.

Сохраняются только подтверждённые признаки и отпечаток для поиска дублей. Текст,
название файла, события и цитаты не передаются модели и не становятся памятью.
При создании ответа в личной или групповой сцене или звонке бот выбирает подсказки
из недавних включённых примеров. Личные примеры имеют приоритет над общими,
другие персонажи их не видят. Модель не переобучается; подсказки не меняют факты,
полномочия персонажей и границы действующей сцены. Миграция базы не требуется.

При загрузке локальный анализ также выделяет сексуальную тему, флирт и
распознанные этапы (сближение, инициативу, уточнение границ, реакцию после
близости). Это эвристика по фразам, а не переобучение модели; намёки могут
не распознаться. Тема и структура добавляются как подсказка только в уже
включённом режиме 18+ и не запускают сцену сами. Чтобы обновить старый пример,
повторно загрузите тот же текст и подтвердите анализ: существующая запись
обновится без дубля и сохранит свой статус «включён» или «выключен».

### «Город» на домашнем экране iPhone

1. Если браузер ещё не авторизован, в «Городе» в Telegram открой
   «Настройки → Ссылка для Safari» и перейди по одноразовой ссылке.
2. В Safari нажми «Поделиться → На экран Домой» и, если появится
   переключатель, оставь «Открывать как веб-приложение» включённым.
3. Открывай «Город» с домашнего экрана. Сохранения и симуляция общие
   с Telegram. Нужен интернет. При завершении сеанса создай новую
   ссылку в Telegram; её можно вставить прямо в окно входа приложения.

Этот режим не меняет список допущенных пользователей, срок сессии
или настройки Telegram-бота. Приложение не сохраняет приватные
диалоги и другие данные мира в офлайн-кеше.
