import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const sql = await readFile(new URL("../supabase/baseline/2026-12-04_public_schema.sql", import.meta.url), "utf8");

test("public schema baseline contains all production tables and enables RLS", () => {
  assert.equal((sql.match(/create table public\./gi) || []).length, 28);
  assert.equal((sql.match(/alter table public\..* enable row level security/gi) || []).length, 28);
});

test("public schema baseline includes constraints, indexes, functions and the RLS event trigger", () => {
  assert.equal((sql.match(/ add constraint .* foreign key /gi) || []).length, 30);
  assert.equal((sql.match(/ add constraint .* check /gi) || []).length, 21);
  assert.equal((sql.match(/ add constraint .* primary key /gi) || []).length, 28);
  assert.equal((sql.match(/ add constraint .* unique /gi) || []).length, 8);
  assert.equal((sql.match(/create (?:unique )?index if not exists/gi) || []).length, 28);
  assert.equal((sql.match(/create or replace function public\./gi) || []).length, 5);
  assert.equal((sql.match(/create event trigger "ensure_rls"/gi) || []).length, 1);
});

test("schema snapshot does not contain application rows or secret values", () => {
  assert.doesNotMatch(sql, /insert into public\.(stories|messages|characters|calls)\s/i);
  assert.doesNotMatch(sql, /TELEGRAM_BOT_TOKEN|GROQ_API_KEY|SUPABASE_SECRET_KEY/i);
});
