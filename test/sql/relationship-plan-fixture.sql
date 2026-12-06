CREATE ROLE anon NOLOGIN;
CREATE ROLE authenticated NOLOGIN;
CREATE ROLE service_role NOLOGIN BYPASSRLS;
CREATE TABLE public.messages(id bigint PRIMARY KEY,story_id uuid NOT NULL,role text NOT NULL);
CREATE TABLE public.story_characters(story_id uuid,character_id uuid,PRIMARY KEY(story_id,character_id));
CREATE TABLE public.character_relationships(
 character_id uuid,target_character_id uuid,trust integer DEFAULT 50,affection integer DEFAULT 0,tension integer DEFAULT 0,sexual_attraction integer NOT NULL DEFAULT 0,history text,updated_at timestamptz DEFAULT now(),
 trust_manual boolean NOT NULL DEFAULT false,affection_manual boolean NOT NULL DEFAULT false,tension_manual boolean NOT NULL DEFAULT false,sexual_attraction_manual boolean NOT NULL DEFAULT false,
 PRIMARY KEY(character_id,target_character_id));
CREATE TABLE public.character_user_relationships(
 character_id uuid,telegram_user_id bigint,trust integer NOT NULL DEFAULT 50,affection integer NOT NULL DEFAULT 0,tension integer NOT NULL DEFAULT 0,sexual_attraction integer NOT NULL DEFAULT 0,history text,relationship text,updated_at timestamptz DEFAULT now(),
 trust_manual boolean NOT NULL DEFAULT false,affection_manual boolean NOT NULL DEFAULT false,tension_manual boolean NOT NULL DEFAULT false,sexual_attraction_manual boolean NOT NULL DEFAULT false,
 PRIMARY KEY(character_id,telegram_user_id));
GRANT SELECT,INSERT,UPDATE ON ALL TABLES IN SCHEMA public TO service_role;
