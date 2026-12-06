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
