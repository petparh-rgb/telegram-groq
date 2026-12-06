# Stability audit follow-up — 2026-12-07

Based on main at 73a93b78fcd5183838fc939f28463b8d36671c37. Branch only: no deployment, merge or database execution.

- Await post-turn fact archiving under the existing chat lease. The reply is sent before archiving; a due archive batch may delay the next turn.
- Close the local lease guard on exit, and settle an in-flight renewal before releasing the token. This prevents guarded detached writes after release and avoids late renewal races.
- Add regression tests for both lease cases and the post-turn await.
- Prepare, but do not execute, the two missing invitation foreign-key indexes in sql/audit-invitation-indexes-draft.sql.

Validation required before merge: complete Node test matrix, staging test with a separate bot token and test DB, check reply latency at archive boundaries, confirm rollback. Other audit items (provider deadlines, runtime scene evidence, resident simulation scaling and open PR reconciliation) remain separate follow-ups. No secrets or live data belong in the test branch.

## Provider transport budget

A single model completion now shares a 120-second monotonic transport budget. Each network request uses the smaller of its existing timeout and the remaining budget. A provider whose attempt cannot start is marked skipped, rather than unconfigured. GigaChat uses an absolute abort signal in addition to its socket idle timeout, and response-abort/errors reject the promise. A repeatedly truncated response is classified as an upstream error. The cap applies to each completion call, not the entire user turn; several model calls may still be necessary. No provider order, prompt, or content policy changes are part of this patch. No production requests or config changes are required to test the deadline helper.

## Reply delivery integrity

Detect exact substantial repetitions inside one reply and between replies in the same turn; normalize Unicode, punctuation and case. Run checks after model verification and before persistence, including group and mandatory fallback paths. Recognize foreign speaker headings without treating ordinary mentions as speaker labels. A rejected reply is not stored as that character's dialogue. Short greetings remain allowed. The phone repetition detector also uses the exact-match guard. This is not a semantic repetition detector, and no prompt, character personality, provider safety policy or relationship setting was changed. Verify in staging before merge.

## Personal memory boundaries

Archive recall now requires a cited assistant message with both the requested character ID and the original fact's story ID. Only evidence from retained facts enters the prompt, with the evidence budget assigned to proven facts first. Active-story archive queries also include the authorized chat scope when supplied. Rows missing story provenance are ignored; no legacy data is deleted. Phone history now filters by participant before the 100-call cap and loads the newest raw messages, then restores chronological order. Incoming private relationship scores and histories are no longer injected into a character's own story context; outgoing relationship records remain. Long-term memory updates additionally constrain the owner ID. Test fixtures now include story provenance; production data and schemas unchanged. These changes do not prove semantic truth of generated summaries; staging verification is required.

## Phone-to-story continuity

Handoff now checks the originally selected call ID and confirms the exact active database row, target story and marker before changing local state. A changed active story is rejected rather than silently mixed with a different story. Transfer fetches the latest 500 messages then restores chronological order, and retains the latest six messages even when fewer are pending. A truncated, filtered, oversized, empty or NONE summary and a short raw batch cannot clear pending history. Pending-count writes are checked for matching rows; durable atomic cursor/counter and full crash recovery remain separate work. This patch does not change call participant settings, production data or schema.

## Background resident fairness and compact schedules

The full simulation roster stays authoritative for validating interactions, plans and coupled state. A six-person oldest-first priority hint excludes occupied story participants. A per-resident timestamp advances only for a substantive returned state update, and is exposed separately from the global checkpoint. Forecasts are compressed into contiguous hourly intervals without changing the existing 24-hour window. This is a soft prompt priority, not hard batching or proof of attendance; guaranteed resident coverage requires integration tests and a future atomic scheduling design. No database or live configuration changes.

## City presence synchronization

A shared presence resolver now prefers fresh observed public positions over routine forecasts for Telegram, Mini App and meeting revalidation. A confirmed subarea is approachable only in that exact subarea, with parent aggregation retained on the overview map. Private or recently nonpublic states, occupied residents, pending time skips and closed observed club positions do not become public predictions. Forecast-only meetings retain existing scheduled behavior and are not confirmed attendance. Background invitation candidates no longer duplicate each resident across building and room. Real-world timestamp freshness and city clock remain separate. No migration or live deployment. A full browser and meeting integration test is still needed.

## Dynamic public group illustrations

Stable cache identity includes world, room, lighting, viewpoint, city clock revision, backdrop ID/checksum and sorted distinct portrait references. No group frame is produced with missing/duplicate portraits or a wrong-light backdrop; neutral art remains available. Public group eligibility suppresses outdated morning-home and closed-club observations consistently with map presence. Serving a group frame revalidates the current authorized state. Group images are explicitly illustrative, not witnessed events, and exact scenes retain priority. The generation prompt requests ordinary fully clothed full-length figures where framing allows. No new art generated, no API key enabled or tested, no private-scene producer implemented, no production deployment. Full image integration and visual inspection remain required.

## Performance and bounded resources

Fresh character membership reads now batch profiles by ID (50 per request), preserving membership ordering, missing-row behavior and no persistent profile cache. Mini App initiative calculation reuses the already loaded relationship and world snapshot, while meeting acceptance still performs fresh revalidation. Generated frame cache is bounded by both 12 entries and 32 MiB of image bytes, with LRU and expiration; transient image reads/generation can use additional memory. No change to production settings, provider quality, or database schema. Query-count improvements are structural, not measured production latency. Full CI and load tests remain outstanding.

## Comprehensive test gate (2026-12-07)

Audit head before the test-gate commit: 526d325135d89372a22c530b211e5696075b4f2c. Main at inspection: e754bd2c0d297e96b0fdd4d235b628ac004ca3c1. The audit is 9 commits ahead and 2 behind, 34 changed files. Three overlapping files, with overlapping diff context in src/bot.js near the Mini App state projection. No merge attempted. Enable the existing read-only CI test workflows on this audit branch only in addition to their previous triggers; syntax checks cover all JS source and tests. The SQL workflows use isolated localhost PostgreSQL fixtures, not production. Full CI outcome and an integration review against current main are required before any release. A direct local clone is blocked by DNS resolution in the execution environment.

First CI run on 628c261 passed 691/696 Node 22 tests; syntax checks passed. Five regressions were old test assumptions: two handoff fixtures omitted the now-required call ID or mocked transcript ordering incorrectly, two dialogue fixtures reused identical generated text despite the new duplicate guard, and one Mini App test expected the old caption. Correct the test harness to use distinct responses where the scenario is not testing repetition, enforce stale call ID rejection, keep production checks unchanged, and disable matrix fail-fast so every Node version reports independently.

## Integration with post-audit main

Merged latest inspected main 2dbf1a1800e1567754089797b1eecfd52e63ef36 into tested audit a533cbc91b1aecb44349bdebd9e8cdb7daee5bfe, preserving both histories. All five overlapping files were reconstructed from their common base and both original patches checked byte-for-byte before combination. The archive call retains the existing main options while being awaited inside the chat lease. The new archive fixture carries its source story ID. All non-overlapping main changes are retained by their original blobs. Full CI is required on the merged commit before production deployment.
