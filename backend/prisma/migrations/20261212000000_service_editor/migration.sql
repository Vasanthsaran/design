ALTER TABLE "Service"
    ADD COLUMN "draft" JSONB,
    ADD COLUMN "archivedAt" TIMESTAMP(3),
    ADD COLUMN "revision" INTEGER NOT NULL DEFAULT 0,
    ADD CONSTRAINT "Service_archived_unpublished" CHECK ("archivedAt" IS NULL OR NOT "published");
