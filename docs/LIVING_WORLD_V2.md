# Memory AI 2.0 — Living World

## LW-01: decision sandbox

Separate model suggestions from authoritative state changes. The first implementation is a pure reducer for ordinary public movement and waiting, with stable actor/world IDs, optimistic revision, virtual time and explicit departure/arrival events. Unknown positions stay unknown. The player and occupied story participants cannot be controlled by background actions. Uses the existing city graph and club opening hours.

Five virtual minutes per graph edge is an initial sandbox assumption, not a measured travel time. The 512-event history is an in-memory bound, not durable idempotency. All inputs must come from trusted server adapters when integrated. No model or production database is connected. No production code is imported into the bot from this module; the sandbox only imports the existing navigation helpers.

## Next gates

- LW-02: durable action IDs, atomic version-checked storage and clock adapter (draft schema only, no migration applied).
- LW-03: individual goals, routines, fair priority, scheduling and conflict resolution.
- LW-04: public social invitations and explicit acceptance, no invented encounters.
- LW-05: event-sourced personal memories with provenance and visibility.
- LW-06: editor for pinned canon, memory sources and checkpoints.
- LW-07: unified phone and city event interface.
- LW-08: dry-run comparisons with current simulation, load and restart tests; opt-in activation only after approval.

No existing runtime file or production setting is modified by LW-01.

## LW-02: durable execution contract

Trusted storage interface: read, lookup and compare-and-commit. Stable action IDs are checked before revision, survive the bounded visible history, and reject a changed payload. In-memory test adapter models atomic commits and serialized restarts; it is not durable production storage. SQL draft is deliberately outside migrations and does not expose RPCs. Future storage adapter must enforce authorization, transactionality, snapshot invariants and retention in PostgreSQL. No production changes.


## LW-03: individual public-world planning

A deterministic planner uses trusted profiles, existing routine forecasts, explicitly configured goals with expiration, and three bounded fictional need signals (hunger, rest, recreation). Active mandatory routines take priority. Private routine targets do not become public positions. Existing journeys finish before a new goal is pursued. Route estimates use the LW-01 provisional five-minute edge and validate opening rules on departure and arrival. Plans propose one action only; they never mark attendance or satisfaction of a need. Fair selection offers up to six ready residents per cycle using confirmed execution timestamps, not attempted plans. No AI, persistent profile changes or automatic execution wired in. The need rates, threshold 65 and priority rules are initial sandbox defaults requiring balancing; complete activity execution and recovery of unknown positions remain future work.

## LW-04: voluntary public social plans

Ordinary public meetings use an explicit invitation/acceptance/decline/cancel/expire lifecycle in the shared decision reducer and storage fingerprint. Only the guest can accept; both participants can cancel accepted plans. Overlapping commitments, duplicate pending invitations, unsupported activities, unknown/occupied residents and player control are rejected. Meeting confirmation requires both residents in the same exact location during the agreed window, without a journey in progress. This records co-presence, not a conversation or completed activity. Invitation inbox is participant-scoped. The 256-meeting snapshot limit is a conservative sandbox guard; durable retention, routine conflict checking, automatic invitation selection and planner integration are future gates. No production wiring, database or API changes.

## LW-05: provenance-linked personal memory

Rebuild personal episodic memory, latest confirmed facts and a modest experience summary from the complete committed action-log prefix at a consistent revision. Invitations and attendance are separate; only confirmed co-presence contributes to the count of meetings, never inferred emotions, beliefs, conversation or other activity. Own movement and explicit participant knowledge boundaries prevent unrelated residents from receiving a memory. Query ranks typed fields, not private free-form text. Missing or foreign history fails closed. Visible episodes and facts are bounded to 200 each; historical reconstruction uses the full test log including events evicted from the rolling state. This is a deterministic prototype, not a vector index, psychological model or persistent production memory store. Long-term beliefs and reflections are not yet generated. Production authorization, efficient incremental projection and durable storage remain future work.

## LW-06: editorial overlays and independent checkpoint forks

Trusted editor commands pin/unpin or hide/restore existing visible source IDs with explicit world, actor and optimistic editorial revision. No invented facts or destructive log edits. Pinned episodes survive the normal recall window. Hidden source events are excluded from recall and derived experience, and hiding the latest fact does not restore an outdated one. Edits are per resident. Checkpoints capture a consistent state and complete committed log prefix, validate the revision sequence, clock, rolling history and action fingerprints, and add an integrity checksum. A fork produces an independent test-storage seed, remapping world-scoped events and action fingerprints while retaining original lineage and the inherited history. A checksum is not an authentication mechanism. The editor overlay is a separate caller-managed snapshot; it is not yet persisted or included in world checkpoints. Checkpoints cover sandbox state/log only, not current live stories, profiles, calls or production data. No admin UI, authorization service, live rollback or migration is introduced. Production storage integration remains a future gate.

## LW-07: unified sandbox communication journal

Typed NPC-to-NPC notices and call lifecycle use the same world revision, trusted clock, action IDs and atomic storage contract as movement and invitations. Notice topics are greetings, check-ins and updates referencing an existing shared meeting; notices never accept or create meetings implicitly. Calls require explicit receiver acceptance, block competing calls and movement while active, and distinguish decline, cancel, missed, timed out and completion. Five virtual minutes ringing and sixty active are provisional sandbox limits. Private metadata is projected only to the two participants, through personal memory and checkpoint forks. The existing player is not controlled by background actions. No free-form transcripts, delivery, audio, actual phone UI, Telegram or production integration; eventual adapters must authorize participants and reconcile expiration, occupied actors and bounded historical snapshots. No production changes.

## LW-08: integrated sandbox verification

Added a deterministic 24-virtual-hour run with 50 synthetic residents, six four-hour destination blocks, 300 completed destination changes, 1,200 committed departure/arrival actions, and a serialized restart at the midpoint. Exercises the planner, fair queue, decision reducer, storage, full log, memory and checkpoint integrity. A second scenario exercises meetings, notices, calls, editorial hiding, participant-scoped knowledge and isolated forks; a third checks planner call exclusion. Fixed planner proposals for active call participants and prevented outsiders from observing a meeting participant's call status via rejection reasons. CI runs all Living World tests on Node 18.17, 22 and 26 and the existing full Node 22 regression suite. This is synthetic functional testing, not production throughput benchmarking or a comparison with live model-generated behavior. Remaining release gates: transactional PostgreSQL adapter and authorization, actual UI/phone wiring, bounded durable retention, occupancy/clock reconciliation, shadow-mode comparison and explicitly approved integration. No production rollout or migrations.

## First live integration: observation only

The existing authenticated city API calculates a bounded aggregate preview from already-loaded resident profiles and confirmed public observations, using the new planner and reducer without persistence or execution. No new database queries, calls to AI, messages or world writes. Displayed in city simulation status. Disable via LIVING_WORLD_SHADOW_ENABLED=false. Paused/uncertain or missing-world reads do not plan. The old engine stays authoritative. This is not a production replacement or migration. Because two previous Railpack releases failed before runtime without a build log, provide an explicit Dockerfile with Node 22 and frozen pnpm dependencies, and test the image in CI before release. This is an alternative build path, not a confirmed root-cause diagnosis.

## Operational public planning phase

The existing background simulator is the sole authority. At its successful checkpoint, Living World now derives and persists a versioned public route planning report in bot_world_states.world_state.living_world_plan. It consumes the registered roster, current clock, fresh public observations and occupied actor IDs already available in the simulation. No additional queries, private descriptions, memory contents, relationship changes, messages, AI calls, position changes or fabricated events. Route proposals pass the reducer; the authenticated Mini App shows aggregate results only if the stored report matches the latest checkpoint and clock revision, is fresh and the city is not paused. The original memory, phone, calendar and event tables remain authoritative; they are not duplicated into the sandbox log. A stale report is never treated as evidence. Disable with LIVING_WORLD_SHADOW_ENABLED=false. This activates background planning, not automatic live movement or wholesale import of existing narrative history. A later integration needs a single authoritative executor and transactional event storage before any action execution can be activated.

## First live execution: ordinary public movement

The existing background tick, under the existing chat/world leases, may execute bounded routine-based movement between ordinary public city locations (center, residential streets, park, waterfront, cafe, office, mall, restaurant). It commits departure with unknown public position, then a later tick confirms arrival after minimum virtual travel time; pending journeys and a bounded actor-scoped 128-event journal are saved atomically with the positions in the existing world-state JSON. No new timer, AI call, migration or second world writer. Only fresh observations seed journeys. Active story, player call, setup/car occupancy, clock skip and pending incoming call block execution. A legacy checkpoint or clock change cancels an outstanding journey rather than inventing arrival; a confirmed authoritative replacement position is never overwritten by cancellation. Max six residents per batch. A due legacy simulation is allowed to run after the batch finishes; existing memory, phone and narrative systems remain authoritative. Default enabled, disable via LIVING_WORLD_EXECUTION_ENABLED=false (pending trips then require reconciliation by legacy simulation). The journal is a bounded movement ledger, not the complete LW-02 durable event store or a migrated narrative memory. No automatic social/phone execution or private movement. Verify real committed departure/arrival counts separately from deployment health.

City presence and meeting eligibility suppress schedule forecasts while a matching live journey is active; a stale journey record alone does not override an authoritative observed position. The Mini App shows aggregate execution counts and the resident's in-transit activity.

## Live public activity bridge

The existing locked movement tick records observed public co-presence for an already registered public group plan only if all participants have the same fresh authoritative observation timestamp and location, inside the planned interval. No claim of conversation, agreement, completed activity or automatic invitation. Both the bounded movement journal and these observations appear in the existing city journal, alongside terminal call metadata scoped to the authorized account and verified world stories. No call text is copied, no extra calls are made. The character context receives only its own sourced public activity, never another resident's private memory. Existing plans and call records remain authoritative. The existing JSON checkpoint stores observations atomically; history remains bounded and the full independent LW checkpoint editor is not activated. Old movement history stays available if the optional bridge fails.

## Public operational checkpoints

Capture at a successful movement/activity write or a successful idle-world legacy checkpoint; preserve the bounded collection across legacy updates. Store at most eight snapshots of ordinary public locations, explicit unknown/in-transit status, clock/source timestamps and execution revision in the existing world-state JSON. Canonical checksum survives JSONB key ordering; snapshots with invalid checksums are ignored. No private prose, call transcripts, relationship settings, story contents or copied memories. Mini App shows aggregate count and last snapshot coverage. An isolated navigation seed can be built in tests, starting a new event ledger at revision zero; it is not a full story fork or production restore. No restore endpoint or write-back from snapshots. Disable future captures with LIVING_WORLD_CHECKPOINTS_ENABLED=false. No database schema changes.
