ALTER TABLE "Service" ADD COLUMN "category" TEXT NOT NULL DEFAULT 'Uncategorized';

UPDATE "Service" SET "category" = CASE
    WHEN "slug" IN ('construction-works', 'doors-and-windows', 'fabrication-works', 'tiles-and-granites') THEN 'Construction'
    WHEN "slug" = 'interior-designs' THEN 'Interiors'
    WHEN "slug" IN ('paint-works', 'electrical', 'plumbing') THEN 'Maintenance'
    WHEN "slug" = 'plans-and-design' THEN 'Design'
    WHEN "slug" = 'services-and-material-supply' THEN 'Supply'
    ELSE "category"
END;
