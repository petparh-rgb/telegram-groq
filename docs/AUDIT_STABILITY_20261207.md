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
