-- Draft only. Do not execute against production without explicit approval.
-- Run on a test database first. These indexes cover the two missing foreign-key indexes.
CREATE INDEX IF NOT EXISTS story_invitations_character_id_idx ON public.story_invitations (character_id);
CREATE INDEX IF NOT EXISTS story_invitations_inviter_id_idx ON public.story_invitations (inviter_id);
