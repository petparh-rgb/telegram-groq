# Living World Control — release candidate
     
## Scope
Single release branch includes #402–#406; #401 is the visual prototype, not a second production implementation. Do not separately merge the stacked drafts after merging the consolidated release. Base at preparation: main 4f1941647e11aedcd3d3bb1cf992f90798e6911f. Baseline #406: seven successful workflows; Node 22 821/821 tests; Node 18.17, 20, 26 successful. New release changes require fresh CI and review.

## Activation (explicit owner approval required)

All new runtime features default to OFF. No migration or additional database table is required. Existing world state receives a bounded operator telemetry property only when collection is enabled.

| Variable | Initial rollout | Meaning |
| --- | --- | --- |
| LIVING_WORLD_OPERATOR_ENABLED | false | Enable authenticated operator API and Settings entry |
| LIVING_WORLD_OPERATOR_ADMINS | unset | Explicit comma-separated Telegram numeric IDs, subset of existing allowed accounts; malformed input denies all |
| LIVING_WORLD_OPERATOR_TELEMETRY_ENABLED | false | Collect structured events in existing world commits |

Do not publish account IDs, initData, bot token or DB keys in logs, tickets, or screenshots. Do not change unrelated feature flags or enable other services. An environment update may restart Railway; coordinate rollout accordingly.

## Release gates

- [ ] Review complete cumulative diff against latest main; reconcile concurrent changes.
- [ ] All seven workflows green for exact release commit, including Node matrix.
- [ ] Independent Codex/maintainer review of world scope, authorization, write paths and telemetry privacy.
- [ ] Owner approves code deployment and separately approves activation of named admin accounts.
- [ ] Record currently deployed revision and known-good rollback method; verify backup availability without attempting restore over live world.
- [ ] Deploy with both flags OFF; verify /healthz and /readyz 200 when service ready, normal Telegram/Mini App flows, no operator entry for users, operator route 404.
- [ ] Enable operator API for approved accounts only; leave telemetry OFF initially.
- [ ] From actual Telegram Mini App verify Settings → Living World, six tabs, search confined to dialog, timestamps, scrolling, closing and reopening; 401 missing/invalid signature, 403 allowed non-admin, 405 invalid method, 429 rapid repeat, 503 unavailable and 504 read deadline. Never paste signed initData into external services.
- [ ] Verify ordinary city navigation, calls, stories, clock, relationships and images unaffected. Opening and refreshing diagnostics must not cause world writes or generation.
- [ ] Enable collection only after read-only acceptance; observe existing ordinary simulation cycles. Verify confirmed decisions, movement events, checkpoints and safe failure codes as they occur. Do not manufacture failures or change world state just to populate logs.
- [ ] Compare actual authorized single-request latency and resource usage to baseline. No burst load against production without separate approval. Synthetic 100-request/50-resident test is not a production benchmark.
- [ ] Monitor current revision and health, review unexpected changes; if rollout fails, disable both flags and remove admin configuration. Revert to known-good code if needed. Do not delete world state or telemetry automatically.

## Known limitations

- Read snapshot is assembled from multiple GET requests, not a transaction; current positions may be suppressed while activity is ambiguous. Plans are not executed actions.
- Historical movement and public co-presence are bounded to 128 records each. Operator telemetry is bounded to 256 records and seven days; old entries are filtered on reads and pruned during valid appends, not by a scheduled cleanup. Errors share capacity with decisions. Missing entries do not prove absence of errors.
- Existing cancellation records omit trip IDs, so no inferred pairing. Co-presence is not a confirmed conversation or completed encounter. No private locations, messages, personal memory or raw error text in the operator response.
- Error capture currently covers generation failure on the world simulator path. Other modules are unknown without evidence; HTTP and scoped DB read evidence do not certify Railway or Supabase platform health.
- Health signals age out of freshness after 15 minutes; this may be normal for infrequently executed modules. Throttle is per process and per approved account. The 15-second operator HTTP deadline does not cancel the underlying DB fetches; concurrency guard stays until settlement. Existing DB requests have their own timeout.
- Real Telegram browser acceptance, live load measurement and independent review remain open until actually performed. A green CI is not production verification.
