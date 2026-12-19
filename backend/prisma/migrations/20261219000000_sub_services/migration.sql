CREATE TYPE "SubServicePriceType" AS ENUM ('FIXED', 'FROM', 'REQUEST');

CREATE TABLE "SubService" (
    "id" UUID PRIMARY KEY,
    "serviceId" UUID NOT NULL REFERENCES "Service"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    "assetId" UUID NOT NULL REFERENCES "MediaAsset"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    "title" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "alt" TEXT NOT NULL,
    "priceType" "SubServicePriceType" NOT NULL,
    "pricePaise" INTEGER,
    "priceUnit" TEXT,
    "position" INTEGER NOT NULL
);

CREATE INDEX "SubService_serviceId_position_idx" ON "SubService"("serviceId", "position");
CREATE INDEX "SubService_assetId_idx" ON "SubService"("assetId");
ALTER TABLE "Enquiry" ADD COLUMN "subService" JSONB;
CREATE TRIGGER invalidate_cache AFTER INSERT OR UPDATE OR DELETE OR TRUNCATE ON "SubService"
    FOR EACH STATEMENT EXECUTE FUNCTION invalidate_cache_version('public');
