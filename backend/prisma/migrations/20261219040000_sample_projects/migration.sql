-- Editable concept projects use bundled images, so they work without an object storage upload.
INSERT INTO "MediaAsset" ("id", "publicPath", "contentType")
VALUES
    (gen_random_uuid(), '/service-photos/premium-interior-designs.webp', 'image/webp'),
    (gen_random_uuid(), '/service-photos/premium-construction-works.webp', 'image/webp'),
    (gen_random_uuid(), '/service-photos/premium-doors-and-windows.webp', 'image/webp')
ON CONFLICT ("publicPath") DO NOTHING;

WITH samples (slug, title, category, position, path, alt) AS (
    VALUES
        ('sample-contemporary-living-room', 'Sample concept — Contemporary living room', 'Interiors', 9997,
         '/service-photos/premium-interior-designs.webp', 'Warm contemporary living room with timber cabinetry'),
        ('sample-residential-construction', 'Sample concept — Residential construction', 'Construction', 9998,
         '/service-photos/premium-construction-works.webp', 'Modern concrete and brick building under construction'),
        ('sample-doors-and-windows', 'Sample concept — Doors and windows', 'Construction', 9999,
         '/service-photos/premium-doors-and-windows.webp', 'Architectural doors and windows concept')
),
created AS (
    INSERT INTO "Project" ("id", "slug", "title", "category", "description", "published", "position", "updatedAt")
    SELECT gen_random_uuid(), slug, title, category,
           'Illustrative design concept for the project gallery.', true, position, CURRENT_TIMESTAMP
    FROM samples
    ON CONFLICT ("slug") DO NOTHING
    RETURNING id, slug
)
INSERT INTO "ProjectMedia" ("projectId", "assetId", "position", "alt")
SELECT created.id, asset.id, 0, samples.alt
FROM created
JOIN samples ON samples.slug = created.slug
JOIN "MediaAsset" asset ON asset."publicPath" = samples.path;
