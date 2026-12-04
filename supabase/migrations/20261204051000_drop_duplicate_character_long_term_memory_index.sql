-- These two indexes have identical definitions. Keep the more heavily used
-- character_long_term_memories_character_idx and remove the redundant duplicate.
drop index if exists public.idx_character_long_term_memories_character;
