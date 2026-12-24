-- Sub-service categories group options into tabs (for example Doors and Windows). Existing sub-services stay uncategorised.
CREATE TABLE "SubServiceCategory" (
    "id" UUID PRIMARY KEY,
    "serviceId" UUID NOT NULL REFERENCES "Service"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    "assetId" UUID REFERENCES "MediaAsset"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    "name" TEXT NOT NULL,
    "position" INTEGER NOT NULL
);

CREATE UNIQUE INDEX "SubServiceCategory_serviceId_name_key" ON "SubServiceCategory"("serviceId", "name");
CREATE INDEX "SubServiceCategory_serviceId_position_idx" ON "SubServiceCategory"("serviceId", "position");
CREATE INDEX "SubServiceCategory_assetId_idx" ON "SubServiceCategory"("assetId");

-- A sub-service may have no image yet, which the public page shows as a placeholder and the admin flags.
ALTER TABLE "SubService" ALTER COLUMN "assetId" DROP NOT NULL;
ALTER TABLE "SubService" ADD COLUMN "categoryId" UUID REFERENCES "SubServiceCategory"("id") ON DELETE SET NULL ON UPDATE CASCADE;
CREATE INDEX "SubService_categoryId_idx" ON "SubService"("categoryId");

CREATE TRIGGER invalidate_cache AFTER INSERT OR UPDATE OR DELETE OR TRUNCATE ON "SubServiceCategory"
    FOR EACH STATEMENT EXECUTE FUNCTION invalidate_cache_version('public');
