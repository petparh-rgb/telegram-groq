-- LW-02 DRAFT ONLY. Do not execute against production.
-- Separate schema; no migration in supabase/migrations, no grants to clients.
-- Requires explicit review of authorization and retention before integration.
BEGIN;
CREATE SCHEMA IF NOT EXISTS living_world_draft;
REVOKE ALL ON SCHEMA living_world_draft FROM PUBLIC;
CREATE TABLE living_world_draft.world_state (
 world_id text PRIMARY KEY CHECK (world_id ~ '^[A-Za-z0-9_-]{1,80}$'),
 revision bigint NOT NULL CHECK (revision >= 0),
 city_ms bigint NOT NULL CHECK (city_ms BETWEEN 0 AND 8640000000000000),
 state jsonb NOT NULL CHECK (jsonb_typeof(state) = 'object')
);
CREATE TABLE living_world_draft.action_log (
 world_id text NOT NULL REFERENCES living_world_draft.world_state(world_id),
 action_id text NOT NULL CHECK (action_id ~ '^[A-Za-z0-9_-]{1,80}$'),
 fingerprint text NOT NULL,
 revision bigint NOT NULL CHECK (revision > 0),
 event jsonb NOT NULL CHECK (jsonb_typeof(event) = 'object'),
 PRIMARY KEY(world_id, action_id),
 UNIQUE(world_id,revision)
);
ALTER TABLE living_world_draft.world_state ENABLE ROW LEVEL SECURITY;
ALTER TABLE living_world_draft.action_log ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON ALL TABLES IN SCHEMA living_world_draft FROM PUBLIC;
-- Future trusted adapter transaction: lock world row FOR UPDATE, check existing
-- (world_id, action_id), compare revision, insert event, update snapshot, commit.
-- The event and snapshot are produced by the trusted decision reducer.
-- No RPC exposed here. No deletion/retention policy until replay design reviewed.
COMMIT;
