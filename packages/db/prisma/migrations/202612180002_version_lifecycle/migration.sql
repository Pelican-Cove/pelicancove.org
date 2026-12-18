-- Payload and provenance remain immutable; lifecycle only moves forward.
CREATE OR REPLACE FUNCTION protect_version_snapshot() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF TG_OP = 'DELETE' THEN RAISE EXCEPTION 'Content snapshots cannot be deleted'; END IF;
 IF (to_jsonb(NEW) - 'state' - 'published_at') IS DISTINCT FROM (to_jsonb(OLD) - 'state' - 'published_at') THEN
  RAISE EXCEPTION 'Content snapshot is immutable';
 END IF;
 IF NOT (
  (OLD.state = 'draft' AND NEW.state = 'published' AND OLD.published_at IS NULL AND NEW.published_at IS NOT NULL)
  OR (OLD.state = 'published' AND NEW.state = 'superseded' AND NEW.published_at IS NOT DISTINCT FROM OLD.published_at)
  OR (NEW.state = OLD.state AND NEW.published_at IS NOT DISTINCT FROM OLD.published_at)
 ) THEN RAISE EXCEPTION 'Invalid snapshot lifecycle transition'; END IF;
 RETURN NEW;
END $$;
CREATE UNIQUE INDEX one_publication_audit_per_version ON admin_audit_log(version_id) WHERE action = 'publish' AND outcome = 'ok';
