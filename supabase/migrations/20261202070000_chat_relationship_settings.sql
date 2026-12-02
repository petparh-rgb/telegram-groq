create table if not exists public.chat_relationship_settings (
  chat_id text primary key,
  relationship_mode text not null default 'open',
  custom_rules text not null default '',
  updated_at timestamptz not null default now(),
  constraint chat_relationship_settings_mode_check
    check (relationship_mode in ('open', 'monogamous', 'custom')),
  constraint chat_relationship_settings_custom_rules_length_check
    check (char_length(custom_rules) <= 3000)
);

alter table public.chat_relationship_settings enable row level security;

revoke all on public.chat_relationship_settings from anon, authenticated;
grant all on public.chat_relationship_settings to service_role;
