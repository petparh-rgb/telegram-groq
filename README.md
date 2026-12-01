# Memory AI Telegram Bot

Telegram bot for interactive stories with AI characters, persistent story history, character memories, and phone conversations.

## Requirements

- Node.js 20 (minimum supported by the project: 18.17).
- A Telegram bot token from [@BotFather](https://t.me/BotFather).
- A Supabase project with the tables and storage bucket used by the application.
- At least one supported AI provider API key.

## Environment variables

Set these in Railway or your local environment. Never commit real values to Git.

| Variable | Required | Purpose |
| --- | --- | --- |
| `TELEGRAM_BOT_TOKEN` | Yes | Telegram Bot API token. |
| `SUPABASE_URL` | Yes | Supabase project URL. |
| `SUPABASE_SECRET_KEY` | Yes | Server-side Supabase secret/service-role key. Keep private; never use in a browser. |
| `GROQ_API_KEY` | One provider required | Primary AI provider. |
| `CLOUDFLARE_ACCOUNT_ID` | Optional | Cloudflare account ID; required together with its API token. |
| `CLOUDFLARE_API_TOKEN` | Optional | Cloudflare Workers AI token. |
| `ZAI_API_KEY` | Optional | Z.AI fallback provider. |
| `SENSENOVA_API_KEY` | Optional | SenseNova fallback provider. |
| `GEMINI_API_KEY` | Optional | Google Gemini API key; uses `gemini-2.5-flash` by default. |
| `GEMINI_MODEL` | Optional | Overrides the Gemini model. |
| `NVIDIA_API_KEY` | Optional | NVIDIA NIM API key for hosted endpoints. |
| `NVIDIA_MODEL` | Optional | Overrides the NVIDIA model; default is `nvidia/nemotron-3.5-lightning-30b-a3b`. |
| `AI_HORDE_API_KEY` | Required for character avatars | AI Horde image-generation API key. |

The AI provider order is Groq, Cloudflare, Z.AI, SenseNova, Gemini, then NVIDIA NIM. Configure only providers you intend to use. Provider quotas, model availability, and eligibility are controlled by those services. Gemini free-tier limits vary by model and account; on the free tier, Google may use submitted content to improve its products. NVIDIA hosted free endpoints are intended for prototyping, development, and testing, not production use. Check the provider terms before enabling them for real users.

## Access control

The bot is restricted in `src/bot.js` by the `ALLOWED_USERS` set. Only Telegram user IDs listed there can interact with it. Add or remove IDs deliberately; do not replace this with a username check.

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

Latest PR validation: [GitHub Actions run 73](https://github.com/petparh-rgb/telegram-groq/actions/runs/46634705550) — dependency installation, JavaScript syntax checks, and all 25 regression tests passed. This is automated validation; live Telegram/Railway behavior still requires a deployment test.

## Supabase database migration

Before deploying a revision that uses distributed chat locking, apply the SQL migration in Supabase:

1. Open the Supabase project and go to **SQL Editor**.
2. Open `supabase/migrations/202612010001_bot_chat_locks.sql` in this repository.
3. Copy the complete SQL into a new SQL Editor query and run it.
4. Confirm that the `bot_chat_locks` and `bot_chat_state` tables and the four RPC functions were created.

The migration creates lease-based per-chat locks and persists the selected story ID across bot replicas. The functions are executable only by `service_role`; the application must use its server-side `SUPABASE_SECRET_KEY`. Do not deploy the application revision before the migration succeeds.

## Railway deployment

Connect the GitHub repository to a Railway service, set the environment variables above in the service, and use:

- Build/install: `pnpm install --frozen-lockfile`
- Start: `pnpm start`

Do not paste API keys or bot tokens into GitHub issues, commits, or chat messages.

## Current limitations

- Story turns and phone operations use Supabase-backed per-chat locks, so separate Railway replicas coordinate rather than relying only on process-local queues. Lock acquisition waits up to four minutes; leases are renewed while work is running and expire automatically after a process crash.
- The current Telegram integration uses long polling. Run only one active Railway replica per bot token; Telegram long polling does not support multiple concurrent pollers. The database lock protects state during restarts/failover and is ready for a future webhook-based multi-replica deployment.
- The selected active story is persisted in Supabase and refreshed across replicas. In-progress multi-step setup flows (for example, creating a character or story) are still held in process memory and restart from the beginning if the service restarts.
- Active and ringing phone calls are restored from Supabase after a process restart. Abandoned ringing calls expire after two minutes; active calls older than 24 hours are closed during recovery.
- Completed phone calls are written into the linked story chronology. The user and called character retain the full transcript as private knowledge; other story participants know only that a call happened unless its contents are shared. During an active call, the user can invite another adult character into the current story. Characters may also propose inviting an absent character; the user confirms before that character is added to the active cast.
- Story-scene illustrations remain disabled in the Telegram action menu. Full-length character avatars are generated when a character is selected and saved to the public Supabase `character-portraits` storage bucket. Configure `AI_HORDE_API_KEY` and create that public storage bucket to enable avatar generation.
