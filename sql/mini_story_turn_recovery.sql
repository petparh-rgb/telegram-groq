BEGIN;
ALTER TABLE public.messages ADD COLUMN mini_story_turn boolean NOT NULL DEFAULT false,
  ADD COLUMN mini_reply_to_turn_id bigint REFERENCES public.messages(id) ON DELETE CASCADE;
ALTER TABLE public.messages ADD CONSTRAINT mini_story_turn_role CHECK (NOT mini_story_turn OR (role='user' AND mini_reply_to_turn_id IS NULL)),
  ADD CONSTRAINT mini_story_reply_role CHECK (mini_reply_to_turn_id IS NULL OR (role='assistant' AND character_id IS NOT NULL AND NOT mini_story_turn));
CREATE UNIQUE INDEX messages_mini_story_reply_unique ON public.messages(mini_reply_to_turn_id,character_id) WHERE mini_reply_to_turn_id IS NOT NULL;
CREATE UNIQUE INDEX messages_mini_story_pending_unique ON public.messages(story_id) WHERE mini_story_turn AND processed_at IS NULL;
COMMIT;
