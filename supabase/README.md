# Supabase schema bootstrap

## Public schema snapshot

`baseline/2026-12-04_public_schema.sql` is a schema-only snapshot of the production `public` schema captured on 2026-12-04.

It contains:
- 28 public tables and their columns, defaults, identity settings and nullability;
- 87 primary-key, unique, check and foreign-key constraints;
- 28 non-constraint indexes;
- 5 application SQL functions and their service-role grants;
- the `ensure_rls` event trigger;
- RLS enablement and explicit denial of table access to `anon` and `authenticated`.

It contains no application rows, Telegram IDs, secrets, storage objects or environment variables.

## Important: new-project bootstrap only

This snapshot is a reference for building a **new Supabase project**. It is not a migration to replay against the existing production database. The historical migration ledger predates the repository's complete schema history and is not yet a clean, linear baseline. Do not run `supabase db push` or replay every file in `supabase/migrations` over an existing production database.

For a new project:
1. Create a Supabase project and ensure the standard Supabase roles and platform schemas exist.
2. Review and apply `baseline/2026-12-04_public_schema.sql` with a database owner role.
3. Configure the Storage bucket below.
4. Configure application environment variables separately.
5. Verify the schema, grants, event trigger and health checks before deploying the bot.

The baseline intentionally excludes Supabase-managed schemas and objects such as `auth`, `storage`, `realtime`, `graphql`, `vault`, `pg_net`, `pg_cron`, PostgREST event triggers and platform-owned extension functions. Those are provisioned by Supabase itself.

## Storage bucket

The application uses a public-read Storage bucket named `character-portraits` for character portraits. Production configuration checked on 2026-12-04:
- public read: enabled;
- maximum object size: 20 MiB;
- allowed MIME types: `image/png`, `image/jpeg`, `image/webp`.

Create/configure this bucket separately in Supabase Storage when bootstrapping a new project. Do not put Storage object data or credentials in the SQL snapshot.

## Migration policy

The files under `migrations/` are incremental production changes. Their filenames are aligned with the applied production ledger where that reconciliation has been completed. Earlier historical schema changes are not all represented as replayable migrations. Keep using targeted, reviewed migrations for the existing project until a full historical baseline and migration ledger are reconciled.
