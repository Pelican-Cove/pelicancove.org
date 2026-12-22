ALTER TABLE ai_usage
 ADD COLUMN reservation_key text UNIQUE,
 ADD COLUMN estimated_micro_usd bigint NOT NULL DEFAULT 0,
 ADD COLUMN reported_provider_micro_usd bigint,
 ADD COLUMN cache_write_tokens integer NOT NULL DEFAULT 0,
 ADD COLUMN cache_read_tokens integer NOT NULL DEFAULT 0,
 ADD COLUMN created_at timestamptz NOT NULL DEFAULT now();
-- Existing cents remain readable on rollback. Legacy token split is unknown;
-- conservatively classify cached tokens as writes, and preserve original cost.
UPDATE ai_usage SET estimated_micro_usd = estimated_cost_minor::bigint * 10000,
 reported_provider_micro_usd = reported_provider_cost_minor::bigint * 10000,
 cache_write_tokens = cached_tokens;
CREATE TABLE ai_reservations (
 key text PRIMARY KEY,
 conversation_id uuid NOT NULL REFERENCES admin_conversations(id),
 model text NOT NULL,
 pricing_version text NOT NULL,
 maximum_micro_usd bigint NOT NULL CHECK (maximum_micro_usd > 0),
 charge_micro_usd bigint NOT NULL CHECK (charge_micro_usd >= 0),
 state text NOT NULL DEFAULT 'reserved' CHECK (state IN ('reserved','settled','released','uncertain')),
 created_at timestamptz NOT NULL DEFAULT now(),
 expires_at timestamptz NOT NULL
);
CREATE INDEX ai_reservations_created_at_idx ON ai_reservations(created_at);
CREATE INDEX ai_usage_created_at_idx ON ai_usage(created_at);
-- Old binaries may keep writing cents. Convert their rows for budget reads.
CREATE FUNCTION ai_usage_legacy_cost() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF NEW.estimated_micro_usd = 0 AND NEW.estimated_cost_minor > 0 THEN
  NEW.estimated_micro_usd := NEW.estimated_cost_minor::bigint * 10000;
 END IF;
 RETURN NEW;
END;
$$;
CREATE TRIGGER ai_usage_legacy_cost BEFORE INSERT ON ai_usage FOR EACH ROW EXECUTE FUNCTION ai_usage_legacy_cost();
