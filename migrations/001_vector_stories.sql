
-- Enable pgvector
CREATE EXTENSION IF NOT EXISTS vector;

-- Table for story embeddings
CREATE TABLE IF NOT EXISTS story_embeddings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  world_id TEXT NOT NULL,
  story_text TEXT NOT NULL,
  embedding vector(384),
  created_at TIMESTAMPTZ DEFAULT now()
);

-- Index for similarity search
CREATE INDEX IF NOT EXISTS story_embeddings_idx 
ON story_embeddings USING ivfflat (embedding vector_cosine_ops)
WITH (lists = 100);

-- Function to search similar stories
CREATE OR REPLACE FUNCTION search_similar_stories(
  query_embedding vector(384),
  match_count INT DEFAULT 3
)
RETURNS TABLE (story_text TEXT, similarity FLOAT)
LANGUAGE plpgsql AS $$
BEGIN
  RETURN QUERY
  SELECT se.story_text, 1 - (se.embedding <=> query_embedding) AS similarity
  FROM story_embeddings se
  ORDER BY se.embedding <=> query_embedding
  LIMIT match_count;
END;
$$;
