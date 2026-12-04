# Memory AI: character world roadmap

This document distinguishes shipped behavior from work still required. Production schema changes are recorded in `supabase/migrations/`; this roadmap itself does not change application data.

## Shipped capabilities

- Character-specific long-term memories across stories, plus source-linked story fact archives with per-character `known_by` boundaries.
- One stable `world_id` shared by both authorized Telegram accounts. Story transcripts and summaries remain story-local.
- Shared world state, off-screen events, character moods, locations, goals, relationship deltas and incoming calls.
- Archived confirmed facts are promoted to the shared world ledger when a story is finished, preserving participants and knowledge boundaries.
- World simulation event writes use deterministic keys; relationship deltas carry retry markers to avoid being applied twice after a retry.
- Private character-to-character messages are stored in a separate ledger. Only the sender and recipient receive message content in their character context. Private message text is kept out of the shared event ledger and shared summaries, with an exact-text leak guard.
- Owner-only `/character_controls` panel for personal goals, initiative (1–10), behavior rules, speech style and directional relationship metrics (trust, affection, tension, attraction). Each metric can be set manually or returned independently to automatic mode.
- Manual relationship metric overrides are isolated: changing one metric does not overwrite the others.
- Individual/group scenes, player-authorship checks, persistent phone calls and private call transcripts.
- Owner-only `/fullbody` command for generating and saving full-body portraits.
- Persistent shared Sofia draft storage in Supabase; the draft remains disconnected from live generation until explicitly promoted.

## Remaining work

### 1. Canon and knowledge resolution

- Add deterministic conflict resolution for competing canon and explicit user-authored overrides.
- Preserve the distinction between completed events, plans, desires, proposals and fantasies.
- Add an explicit disclosure record when a character voluntarily shares a private message with another character. Until then, only the sender and recipient have message content in their context.
- Add delivery/read state for private messages if the interaction model needs it; the current v1 ledger records sent messages and participant visibility, not read receipts.

Acceptance criteria:
- Both authorized accounts resolve to the same stable world UUID.
- Off-screen events and per-character state persist across separate stories.
- A character receives only events they experienced or were explicitly told about.
- Existing story transcripts, summaries, facts and private call records remain intact.
- A third character cannot access private message content without a recorded disclosure path.

### 2. Autonomous initiative and event scheduler

The world simulator currently runs after an elapsed-time threshold and can generate off-screen events, private messages and an incoming call. Character goals and initiative are now configurable, and writes are idempotent.

Remaining:
- Add event budgets for invitations and major relationship changes.
- Require a concrete motivation and a valid recipient before generating contact.
- Add deterministic guards for repeated invitations, impossible travel, contradictory locations and repetitive contact patterns.
- Per-character autonomous-call cooldowns (24 hours), global call cooldown (12 hours), and pairwise private-message cooldowns (6 hours) are now enforced in shared world state.
- Allow characters to initiate plans and conversations; never let the scheduler continue an interactive scene on behalf of Max.

Acceptance criteria:
- No repeated autonomous contact loops.
- Characters can act independently without every event revolving around Max.
- Manual goals, initiative and behavior rules are respected.
- No character receives knowledge of a private event without an explicit knowledge path.

### 3. Character management

The Telegram `/character_controls` panel currently edits goals, initiative, behavior rules and speech style.

Remaining:
- Consolidate personality, relationship rules and manual relationship-metric overrides into the same management flow.
- Show which values are user-defined and which are model-generated.
- Add safe inspect/reset controls for automatic values.
- Ensure changing one metric never silently rewrites relationship status, exclusivity, consent or another metric.
- Keep every management action restricted to the two authorized owner accounts.

Acceptance criteria:
- Every edit is validated and persisted before it is treated as canon.
- The user can inspect and reset an automatic value without losing unrelated manual rules.
- No new public bot access is introduced.

### 4. Operations and memory recovery

- Run the owner-triggered `/memory_backfill` for inactive legacy stories with incomplete summaries. The latest database audit found 19 inactive stories with summary backlog (99 messages total); active stories are excluded.
- Validate full-body avatar generation against the existing character set and confirm each generated image visually before treating it as final.
- Keep the Supabase public-schema bootstrap snapshot current as new tables and constraints are added.
- Verify Railway deployment health and Telegram polling takeover after the health-check change.

## Non-negotiable invariants

- Max is the human user, never an AI-controlled character.
- Never invent Max's words, actions, thoughts, feelings, decisions, consent, refusal or physical reactions.
- Character desire, attraction, relationship metrics and prior intimacy do not equal consent to a new action.
- Sofia's canonical personality must not be copied to other characters.
- A character may know only what they personally experienced or were explicitly told.
- Private message content is not shared through the public world ledger.
