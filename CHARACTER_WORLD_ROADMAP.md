# Memory AI: character world roadmap

This document separates capabilities already present in the repository from the remaining work. It is a design plan; it does not apply database migrations or change production data.

## Already implemented (do not duplicate)

- Character-specific long-term memories across stories.
- A source-linked fact archive with per-character `known_by` boundaries.
- Per-story world state, off-screen events, moods, locations, goals, relationship deltas, and rate-limited incoming calls.
- Per-character relationship metrics and manual relationship rules that take precedence over automatic values.
- Individual and group scene generation, character-specific context boundaries, and player-authorship checks.
- Persistent phone calls and call transcripts, including private transcript context.

## Remaining work

### 1. One continuous world across stories and both owner accounts

Current off-screen world state and event history are keyed to a story. Character long-term memories bridge stories, but they are summaries rather than a canonical shared timeline.

Design:
- Introduce a stable `world_id` (or `universe_id`) that is shared by the user's two authorized Telegram accounts. Do not use Telegram `chat_id` as the universe identity.
- Add a world-level event ledger with timestamp, participants, source story, event type, description, and explicit `known_by` character IDs.
- Add current character state keyed by `world_id + character_id`: location, activity, mood, goals, availability, and last update.
- On story start, load the shared world state and recent relevant events; on story completion, reconcile confirmed story events into the shared ledger.
- Keep facts, plans, desires, proposals, and fantasies distinct from completed events. Never promote a suggestion or fantasy to canon without an actual in-story event.
- Preserve the existing story-local summary and transcript as the source of truth for that story.

Acceptance criteria:
- A fact established in one story remains available in a later story for the same character.
- Both authorized Telegram accounts resolve to the same world.
- A character only receives events they experienced or learned about.
- Conflicting events are reconciled by timestamp and explicit user-authored canon, not by model guesswork.

### 2. Private character-to-character messages

Design:
- Add a private-message ledger with sender, recipient, timestamp, content, optional source story, delivery/read state, and explicit disclosure events.
- Only sender and recipient receive message content in their private context.
- Other characters may know only that a message was sent if that fact was made public; they must not know its contents unless a participant explicitly shares them.
- Deliver messages as story events only when they have an in-world reason to surface. Avoid unsolicited notification spam.
- Reuse the existing phone privacy model where appropriate, but do not conflate asynchronous messages with live calls.

Acceptance criteria:
- A third character cannot quote, react to, or infer the contents of a private message without a recorded disclosure.
- A private exchange can influence only the sender's and recipient's knowledge and relationship state.
- Message delivery is idempotent and protected by the existing per-chat/world locking strategy.

### 3. Autonomous initiative and event scheduler

The current world simulator runs on a six-hour elapsed-time threshold and can generate a limited number of off-screen events and an incoming call.

Design:
- Keep the default initiative baseline at 8/10, but make actual behavior character-specific and context-sensitive.
- Add per-character cooldowns and event budgets for calls, invitations, private messages, and major relationship changes.
- Require a concrete motivation and a valid recipient before generating contact.
- Use deterministic guards to prevent duplicate events, repeated invitations, impossible travel, and contradictory locations.
- Allow characters to initiate plans and conversations; do not let the scheduler continue an interactive scene on behalf of Max.

Acceptance criteria:
- No repeated autonomous contact loops.
- Characters can act independently without every event revolving around Max.
- No character receives knowledge of a private event without an explicit knowledge path.

### 4. Character control panel in Telegram

Design:
- Add a character-management menu for personality, initiative, speech style, goals, relationship rules, and manual metric overrides.
- Show which values are user-defined and which are model-generated.
- Manual settings always override automatic updates; changing one metric must not silently rewrite relationship status, exclusivity, consent, or another metric.
- Keep the interface limited to the two authorized Telegram accounts.

Acceptance criteria:
- Every edit is confirmed and persisted before it is treated as canon.
- The user can inspect and reset an automatic value without losing unrelated manual rules.
- No new public bot access is introduced.

## Implementation order

1. Ship and validate the Sofia default-persona / initiative change in PR #146.
2. Design and implement the shared `world_id` mapping and global event ledger, with a migration and data backfill plan.
3. Add private character messages with strict knowledge boundaries.
4. Improve scheduler cooldowns, idempotency, and event motivation.
5. Add the Telegram character-control panel.

## Non-negotiable invariants

- Max is the human user, never an AI-controlled character.
- Never invent Max's words, actions, thoughts, feelings, decisions, consent, refusal, or physical reactions.
- Character desire, attraction, relationship metrics, and prior intimacy do not equal consent to a new action.
- Sofia's canonical personality must not be copied to other characters.
- A character may know only what they personally experienced or were explicitly told.
- Do not apply a migration or deploy a production change as part of drafting this plan.
