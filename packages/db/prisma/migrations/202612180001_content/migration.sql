-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "public";

-- CreateEnum
CREATE TYPE "ContentKind" AS ENUM ('page', 'post', 'event', 'team', 'board', 'workshop', 'partner', 'site_settings');

-- CreateEnum
CREATE TYPE "Locale" AS ENUM ('en', 'es', 'zh');

-- CreateEnum
CREATE TYPE "VersionState" AS ENUM ('draft', 'published', 'superseded');

-- CreateTable
CREATE TABLE "content_entities" (
    "id" UUID NOT NULL,
    "kind" "ContentKind" NOT NULL,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "archived_at" TIMESTAMPTZ,

    CONSTRAINT "content_entities_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "content_locales" (
    "entity_id" UUID NOT NULL,
    "locale" "Locale" NOT NULL,
    "revision" INTEGER NOT NULL DEFAULT 0,
    "slug" TEXT,
    "published_version_id" UUID,

    CONSTRAINT "content_locales_pkey" PRIMARY KEY ("entity_id","locale")
);

-- CreateTable
CREATE TABLE "content_routes" (
    "locale" "Locale" NOT NULL,
    "path" TEXT NOT NULL,
    "entity_id" UUID NOT NULL,

    CONSTRAINT "content_routes_pkey" PRIMARY KEY ("locale","path")
);

-- CreateTable
CREATE TABLE "content_versions" (
    "id" UUID NOT NULL,
    "entity_id" UUID NOT NULL,
    "locale" "Locale" NOT NULL,
    "base_revision" INTEGER NOT NULL,
    "schema_version" INTEGER NOT NULL DEFAULT 1,
    "payload_json" JSONB NOT NULL,
    "state" "VersionState" NOT NULL DEFAULT 'draft',
    "proposed_by_editor_id" UUID NOT NULL,
    "conversation_id" UUID,
    "rationale" TEXT NOT NULL,
    "operation_key" TEXT,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "published_at" TIMESTAMPTZ,
    "supersedes_version_id" UUID,

    CONSTRAINT "content_versions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "pages" (
    "entity_id" UUID NOT NULL,
    "kind" "ContentKind" NOT NULL DEFAULT 'page',
    "page_key" TEXT NOT NULL,

    CONSTRAINT "pages_pkey" PRIMARY KEY ("entity_id")
);

-- CreateTable
CREATE TABLE "posts" (
    "entity_id" UUID NOT NULL,
    "kind" "ContentKind" NOT NULL DEFAULT 'post',
    "subtype" TEXT NOT NULL,
    "original_published_at" TIMESTAMPTZ,
    "author_id" UUID,

    CONSTRAINT "posts_pkey" PRIMARY KEY ("entity_id")
);

-- CreateTable
CREATE TABLE "events" (
    "entity_id" UUID NOT NULL,
    "kind" "ContentKind" NOT NULL DEFAULT 'event',

    CONSTRAINT "events_pkey" PRIMARY KEY ("entity_id")
);

-- CreateTable
CREATE TABLE "team" (
    "entity_id" UUID NOT NULL,
    "kind" "ContentKind" NOT NULL DEFAULT 'team',
    "display_order" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "team_pkey" PRIMARY KEY ("entity_id")
);

-- CreateTable
CREATE TABLE "board" (
    "entity_id" UUID NOT NULL,
    "kind" "ContentKind" NOT NULL DEFAULT 'board',
    "display_order" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "board_pkey" PRIMARY KEY ("entity_id")
);

-- CreateTable
CREATE TABLE "workshops" (
    "entity_id" UUID NOT NULL,
    "kind" "ContentKind" NOT NULL DEFAULT 'workshop',

    CONSTRAINT "workshops_pkey" PRIMARY KEY ("entity_id")
);

-- CreateTable
CREATE TABLE "partners" (
    "entity_id" UUID NOT NULL,
    "kind" "ContentKind" NOT NULL DEFAULT 'partner',

    CONSTRAINT "partners_pkey" PRIMARY KEY ("entity_id")
);

-- CreateTable
CREATE TABLE "site_settings" (
    "entity_id" UUID NOT NULL,
    "kind" "ContentKind" NOT NULL DEFAULT 'site_settings',
    "singleton" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "site_settings_pkey" PRIMARY KEY ("entity_id")
);

-- CreateTable
CREATE TABLE "media_assets" (
    "id" UUID NOT NULL,
    "local_path" TEXT NOT NULL,
    "mime" TEXT NOT NULL,
    "bytes" BIGINT NOT NULL,
    "sha256" CHAR(64) NOT NULL,
    "source_url" TEXT,
    "rights_note" TEXT,

    CONSTRAINT "media_assets_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "redirects" (
    "id" UUID NOT NULL,
    "source_path" TEXT NOT NULL,
    "target_path" TEXT,
    "status" INTEGER NOT NULL,
    "reason" TEXT NOT NULL,
    "source_inventory_ref" TEXT NOT NULL,

    CONSTRAINT "redirects_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "editor_users" (
    "id" UUID NOT NULL,
    "auth_subject" TEXT NOT NULL,
    "display_name" TEXT NOT NULL,
    "role" TEXT NOT NULL,
    "enabled" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "editor_users_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "admin_conversations" (
    "id" UUID NOT NULL,
    "editor_id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL,
    "redacted_messages" JSONB NOT NULL DEFAULT '[]',
    "metadata" JSONB NOT NULL DEFAULT '{}',

    CONSTRAINT "admin_conversations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "admin_confirmations" (
    "id" UUID NOT NULL,
    "token_hash" TEXT NOT NULL,
    "editor_id" UUID NOT NULL,
    "session_binding_hash" TEXT NOT NULL,
    "draft_id" UUID NOT NULL,
    "preview_digest" TEXT NOT NULL,
    "base_revision" INTEGER NOT NULL,
    "expires_at" TIMESTAMPTZ NOT NULL,
    "consumed_at" TIMESTAMPTZ,

    CONSTRAINT "admin_confirmations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "admin_audit_log" (
    "id" UUID NOT NULL,
    "actor_id" UUID,
    "actor_type" TEXT NOT NULL,
    "action" TEXT NOT NULL,
    "entity_id" UUID,
    "version_id" UUID,
    "request_id" TEXT NOT NULL,
    "timestamp" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "outcome" TEXT NOT NULL,
    "redacted_reason" TEXT,

    CONSTRAINT "admin_audit_log_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ai_usage" (
    "id" UUID NOT NULL,
    "conversation_id" UUID NOT NULL,
    "request_id" TEXT NOT NULL,
    "provider" TEXT NOT NULL,
    "model" TEXT NOT NULL,
    "input_tokens" INTEGER NOT NULL,
    "output_tokens" INTEGER NOT NULL,
    "cached_tokens" INTEGER NOT NULL,
    "duration_ms" INTEGER NOT NULL,
    "estimated_cost_minor" INTEGER NOT NULL,
    "currency" CHAR(3) NOT NULL,
    "pricing_version" TEXT NOT NULL,
    "reported_provider_cost_minor" INTEGER,

    CONSTRAINT "ai_usage_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "outbox" (
    "id" UUID NOT NULL,
    "kind" TEXT NOT NULL,
    "record_id" UUID NOT NULL,
    "dedupe_key" TEXT NOT NULL,
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "next_attempt_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "lease_until" TIMESTAMPTZ,
    "status" TEXT NOT NULL DEFAULT 'pending',
    "redacted_error_code" TEXT,

    CONSTRAINT "outbox_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "content_entities_id_kind_key" ON "content_entities"("id", "kind");

-- CreateIndex
CREATE UNIQUE INDEX "content_routes_entity_id_locale_key" ON "content_routes"("entity_id", "locale");

-- CreateIndex
CREATE UNIQUE INDEX "content_versions_operation_key_key" ON "content_versions"("operation_key");

-- CreateIndex
CREATE UNIQUE INDEX "content_versions_id_entity_id_locale_key" ON "content_versions"("id", "entity_id", "locale");

-- CreateIndex
CREATE UNIQUE INDEX "pages_page_key_key" ON "pages"("page_key");

-- CreateIndex
CREATE UNIQUE INDEX "pages_entity_id_kind_key" ON "pages"("entity_id", "kind");

-- CreateIndex
CREATE UNIQUE INDEX "posts_entity_id_kind_key" ON "posts"("entity_id", "kind");

-- CreateIndex
CREATE UNIQUE INDEX "events_entity_id_kind_key" ON "events"("entity_id", "kind");

-- CreateIndex
CREATE UNIQUE INDEX "team_entity_id_kind_key" ON "team"("entity_id", "kind");

-- CreateIndex
CREATE UNIQUE INDEX "board_entity_id_kind_key" ON "board"("entity_id", "kind");

-- CreateIndex
CREATE UNIQUE INDEX "workshops_entity_id_kind_key" ON "workshops"("entity_id", "kind");

-- CreateIndex
CREATE UNIQUE INDEX "partners_entity_id_kind_key" ON "partners"("entity_id", "kind");

-- CreateIndex
CREATE UNIQUE INDEX "site_settings_singleton_key" ON "site_settings"("singleton");

-- CreateIndex
CREATE UNIQUE INDEX "site_settings_entity_id_kind_key" ON "site_settings"("entity_id", "kind");

-- CreateIndex
CREATE UNIQUE INDEX "media_assets_local_path_key" ON "media_assets"("local_path");

-- CreateIndex
CREATE UNIQUE INDEX "redirects_source_path_key" ON "redirects"("source_path");

-- CreateIndex
CREATE UNIQUE INDEX "editor_users_auth_subject_key" ON "editor_users"("auth_subject");

-- CreateIndex
CREATE UNIQUE INDEX "admin_confirmations_token_hash_key" ON "admin_confirmations"("token_hash");

-- CreateIndex
CREATE UNIQUE INDEX "ai_usage_request_id_key" ON "ai_usage"("request_id");

-- CreateIndex
CREATE UNIQUE INDEX "outbox_dedupe_key_key" ON "outbox"("dedupe_key");

-- AddForeignKey
ALTER TABLE "content_locales" ADD CONSTRAINT "content_locales_entity_id_fkey" FOREIGN KEY ("entity_id") REFERENCES "content_entities"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "content_locales" ADD CONSTRAINT "content_locales_published_version_id_entity_id_locale_fkey" FOREIGN KEY ("published_version_id", "entity_id", "locale") REFERENCES "content_versions"("id", "entity_id", "locale") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "content_routes" ADD CONSTRAINT "content_routes_entity_id_fkey" FOREIGN KEY ("entity_id") REFERENCES "content_entities"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "content_versions" ADD CONSTRAINT "content_versions_entity_id_fkey" FOREIGN KEY ("entity_id") REFERENCES "content_entities"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "content_versions" ADD CONSTRAINT "content_versions_proposed_by_editor_id_fkey" FOREIGN KEY ("proposed_by_editor_id") REFERENCES "editor_users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "content_versions" ADD CONSTRAINT "content_versions_conversation_id_fkey" FOREIGN KEY ("conversation_id") REFERENCES "admin_conversations"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "content_versions" ADD CONSTRAINT "content_versions_supersedes_version_id_entity_id_locale_fkey" FOREIGN KEY ("supersedes_version_id", "entity_id", "locale") REFERENCES "content_versions"("id", "entity_id", "locale") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "pages" ADD CONSTRAINT "pages_entity_id_kind_fkey" FOREIGN KEY ("entity_id", "kind") REFERENCES "content_entities"("id", "kind") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "posts" ADD CONSTRAINT "posts_entity_id_kind_fkey" FOREIGN KEY ("entity_id", "kind") REFERENCES "content_entities"("id", "kind") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "posts" ADD CONSTRAINT "posts_author_id_fkey" FOREIGN KEY ("author_id") REFERENCES "team"("entity_id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "events" ADD CONSTRAINT "events_entity_id_kind_fkey" FOREIGN KEY ("entity_id", "kind") REFERENCES "content_entities"("id", "kind") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "team" ADD CONSTRAINT "team_entity_id_kind_fkey" FOREIGN KEY ("entity_id", "kind") REFERENCES "content_entities"("id", "kind") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "board" ADD CONSTRAINT "board_entity_id_kind_fkey" FOREIGN KEY ("entity_id", "kind") REFERENCES "content_entities"("id", "kind") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "workshops" ADD CONSTRAINT "workshops_entity_id_kind_fkey" FOREIGN KEY ("entity_id", "kind") REFERENCES "content_entities"("id", "kind") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "partners" ADD CONSTRAINT "partners_entity_id_kind_fkey" FOREIGN KEY ("entity_id", "kind") REFERENCES "content_entities"("id", "kind") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "site_settings" ADD CONSTRAINT "site_settings_entity_id_kind_fkey" FOREIGN KEY ("entity_id", "kind") REFERENCES "content_entities"("id", "kind") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "admin_conversations" ADD CONSTRAINT "admin_conversations_editor_id_fkey" FOREIGN KEY ("editor_id") REFERENCES "editor_users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "admin_confirmations" ADD CONSTRAINT "admin_confirmations_editor_id_fkey" FOREIGN KEY ("editor_id") REFERENCES "editor_users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "admin_confirmations" ADD CONSTRAINT "admin_confirmations_draft_id_fkey" FOREIGN KEY ("draft_id") REFERENCES "content_versions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "admin_audit_log" ADD CONSTRAINT "admin_audit_log_actor_id_fkey" FOREIGN KEY ("actor_id") REFERENCES "editor_users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "admin_audit_log" ADD CONSTRAINT "admin_audit_log_version_id_fkey" FOREIGN KEY ("version_id") REFERENCES "content_versions"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ai_usage" ADD CONSTRAINT "ai_usage_conversation_id_fkey" FOREIGN KEY ("conversation_id") REFERENCES "admin_conversations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
-- Checked PostgreSQL invariants not expressible in Prisma schema.
ALTER TABLE content_locales ADD CHECK (revision >= 0), ADD CHECK ((published_version_id IS NULL AND revision = 0) OR (published_version_id IS NOT NULL AND revision > 0));
ALTER TABLE content_versions ADD CHECK (base_revision >= 0), ADD CHECK (schema_version > 0);
ALTER TABLE redirects ADD CHECK (source_path LIKE '/%' AND source_path NOT LIKE '//%'), ADD CHECK ((status = 301 AND target_path IS NOT NULL AND target_path LIKE '/%' AND target_path NOT LIKE '//%') OR (status = 410 AND target_path IS NULL));
ALTER TABLE content_routes ADD CHECK (path LIKE '/%' AND path NOT LIKE '//%');
ALTER TABLE posts ADD CHECK (subtype IN ('article','news','newsletter'));
ALTER TABLE site_settings ADD CHECK (singleton = true);
ALTER TABLE media_assets ADD CHECK (bytes >= 0);
ALTER TABLE editor_users ADD CHECK (role IN ('editor','administrator'));
ALTER TABLE admin_audit_log ADD CHECK (actor_type IN ('human','model','system'));
ALTER TABLE ai_usage ADD CHECK (input_tokens >= 0 AND output_tokens >= 0 AND cached_tokens >= 0 AND duration_ms >= 0 AND estimated_cost_minor >= 0);
ALTER TABLE outbox ADD CHECK (attempts >= 0), ADD CHECK (status IN ('pending','processing','sent','failed'));
ALTER TABLE admin_audit_log ADD CONSTRAINT audit_entity_fk FOREIGN KEY (entity_id) REFERENCES content_entities(id);
CREATE FUNCTION protect_version_snapshot() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF TG_OP = 'DELETE' THEN RAISE EXCEPTION 'Content snapshots cannot be deleted'; END IF;
 IF (to_jsonb(NEW) - 'state' - 'published_at') IS DISTINCT FROM (to_jsonb(OLD) - 'state' - 'published_at') THEN
  RAISE EXCEPTION 'Content snapshot is immutable';
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER immutable_snapshot BEFORE UPDATE OR DELETE ON content_versions FOR EACH ROW EXECUTE FUNCTION protect_version_snapshot();
CREATE FUNCTION protect_audit_log() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN RAISE EXCEPTION 'Audit log is append-only'; END $$;
CREATE TRIGGER append_only_audit BEFORE UPDATE OR DELETE ON admin_audit_log FOR EACH ROW EXECUTE FUNCTION protect_audit_log();
ALTER TABLE pages ADD CHECK (kind = 'page');
ALTER TABLE posts ADD CHECK (kind = 'post');
ALTER TABLE events ADD CHECK (kind = 'event');
ALTER TABLE team ADD CHECK (kind = 'team');
ALTER TABLE board ADD CHECK (kind = 'board');
ALTER TABLE workshops ADD CHECK (kind = 'workshop');
ALTER TABLE partners ADD CHECK (kind = 'partner');
ALTER TABLE site_settings ADD CHECK (kind = 'site_settings');
CREATE TYPE "EditorStatus" AS ENUM ('invited','active','disabled');
ALTER TABLE editor_users ADD COLUMN email TEXT NOT NULL, ADD COLUMN status "EditorStatus" NOT NULL DEFAULT 'invited', ALTER COLUMN auth_subject DROP NOT NULL;
CREATE UNIQUE INDEX editor_users_email_key ON editor_users(email);