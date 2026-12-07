ALTER TABLE pharmacie ADD COLUMN IF NOT EXISTS owner_id BIGINT;
CREATE INDEX IF NOT EXISTS idx_pharmacie_owner_id ON pharmacie (owner_id);
