-- Additive authentication foundation. Existing editor and confirmation rows retained.
ALTER TABLE admin_audit_log DROP CONSTRAINT admin_audit_log_actor_type_check;
ALTER TABLE admin_audit_log ADD CONSTRAINT admin_audit_log_actor_type_check CHECK (actor_type IN ('human','model','system','operator'));
ALTER TABLE admin_audit_log ADD COLUMN target_id uuid;
ALTER TABLE editor_users ADD COLUMN invited_at timestamptz;
-- NOT VALID preserves legacy rows; PostgreSQL enforces new inserts and updates.
ALTER TABLE editor_users ADD CONSTRAINT editor_email_normalized CHECK (email=lower(btrim(email))) NOT VALID;
ALTER TABLE admin_confirmations ADD COLUMN created_at timestamptz NOT NULL DEFAULT now();
CREATE INDEX admin_confirmations_expires_at_idx ON admin_confirmations(expires_at);
CREATE TABLE admin_sessions (
 token_hash char(64) PRIMARY KEY CHECK (token_hash ~ '^[a-f0-9]{64}$'),
 editor_id uuid NOT NULL REFERENCES editor_users(id), csrf_hash char(64) NOT NULL,
 created_at timestamptz NOT NULL DEFAULT now(), idle_expires_at timestamptz NOT NULL,
 expires_at timestamptz NOT NULL, revoked_at timestamptz
);
CREATE INDEX admin_sessions_editor_id_idx ON admin_sessions(editor_id);
CREATE INDEX admin_sessions_expires_at_idx ON admin_sessions(expires_at);
CREATE TABLE admin_logins (
 state_hash char(64) PRIMARY KEY, browser_hash char(64) NOT NULL,
 nonce text NOT NULL, verifier text NOT NULL, return_path text NOT NULL CHECK (return_path = '/admin'),
 expires_at timestamptz NOT NULL, consumed_at timestamptz
);
CREATE INDEX admin_logins_expires_at_idx ON admin_logins(expires_at);
CREATE TABLE admin_rate_limits (key char(64) PRIMARY KEY, count integer NOT NULL CHECK (count > 0), expires_at timestamptz NOT NULL);
CREATE INDEX admin_rate_limits_expires_at_idx ON admin_rate_limits(expires_at);
