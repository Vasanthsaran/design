BEGIN;

ALTER TABLE "Service"
    ADD COLUMN "process" JSONB NOT NULL DEFAULT '[]',
    ADD COLUMN "faqs" JSONB NOT NULL DEFAULT '[]',
    ADD COLUMN "relatedSlugs" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[];

-- Keep the first legacy image as the cover when slot zero is empty.
WITH covers AS (
    SELECT "serviceId", MIN("position") AS "position"
    FROM "ServiceMedia"
    GROUP BY "serviceId"
    HAVING NOT BOOL_OR("position" = 0)
)
UPDATE "ServiceMedia" AS media SET "position" = 0
FROM covers
WHERE media."serviceId" = covers."serviceId" AND media."position" = covers."position";

-- Backfill editorial details. Replace base fields only where the original seed value is still present.
UPDATE "Service" SET
    "title" = CASE WHEN "title" = 'Construction Works' THEN 'Construction' ELSE "title" END,
    "summary" = CASE WHEN "summary" = 'New builds, extensions and structural work.' THEN 'Residential and commercial building construction.' ELSE "summary" END,
    "intro" = CASE WHEN "intro" = 'From foundations to finishing, we plan and carry out residential construction with attention to structure, safety and a clean handover.' THEN 'From foundations to finishing, we build residential and commercial buildings.

The scope can cover the building itself as well as masonry, plastering and flooring. Bring any drawings you already have so the discussion can focus on what needs to be built and which finishes belong in the scope.' ELSE "intro" END,
    "items" = CASE WHEN "items" = ARRAY['Residential construction', 'Extensions and additions', 'Renovation and structural repairs', 'Masonry, plastering and flooring', 'Site supervision'] THEN ARRAY['Residential construction', 'Commercial construction', 'Masonry, plastering and flooring', 'Site supervision'] ELSE "items" END,
    "process" = '[["Review the plans","Share the site location, drawings and whether the building is residential or commercial."],["Define the build","Identify the construction stages, masonry and finishes to include."],["Coordinate site work","Discuss site supervision and the order of work from foundations through finishing."]]'::jsonb,
    "faqs" = '[["Do you take on commercial construction?","Yes. Construction is available for residential and commercial buildings."],["Can finishing work be included?","Yes. Masonry, plastering and flooring are part of the construction offering."]]'::jsonb,
    "relatedSlugs" = ARRAY['plans-and-design', 'electrical', 'plumbing']
WHERE "slug" = 'construction-works';

UPDATE "Service" SET
    "title" = CASE WHEN "title" = 'Interior Designs' THEN 'Interior Design' ELSE "title" END,
    "intro" = CASE WHEN "intro" = 'Calm, practical interiors planned around your space, daylight and the way you live, from first layout to final styling.' THEN 'Calm, practical interiors planned around your space, daylight and the way you live, from first layout to final styling.

The design starts with how you use each room. Layout, storage and lighting can be planned together, with room-specific features such as a modular kitchen, a wardrobe, a TV unit or a pooja room.' ELSE "intro" END,
    "process" = '[["Review how you use the rooms","Share your floor plan, storage needs and the rooms you want to work on."],["Develop the layout","Discuss furniture placement, built-in storage, lighting and false ceilings."],["Coordinate the finishes","Review how cabinetry, lighting and the other selected features fit together in the room."]]'::jsonb,
    "faqs" = '[["Can I include a modular kitchen and wardrobes?","Yes. Both modular kitchens and wardrobes are included in the interior design offering."],["Can lighting be part of the interior design?","Yes. Lighting and false ceilings can be planned with the rest of the room."]]'::jsonb,
    "relatedSlugs" = ARRAY['plans-and-design', 'electrical', 'paint-works']
WHERE "slug" = 'interior-designs';

UPDATE "Service" SET
    "intro" = CASE WHEN "intro" = 'Doors and windows made and fitted to suit your openings, finishes and ventilation needs.' THEN 'Doors and windows made and fitted to suit your openings, finishes and ventilation needs.

Choose systems to suit the opening and how you want to use it. The service covers entry and internal doors, windows and sliding systems, along with the frames and hardware that go with them.' ELSE "intro" END,
    "process" = '[["Identify the openings","List which doors and windows are new, which are being replaced and which need repair."],["Choose the system","Review wood, aluminium or UPVC options alongside ventilation, finish and hardware needs."],["Plan the fitting","Discuss the opening measurements, frames and hardware to include in the work."]]'::jsonb,
    "faqs" = '[["Do you handle existing doors and windows?","Yes. Repair and replacement are part of the service."],["What materials are available?","Options include wood, aluminium and UPVC."]]'::jsonb,
    "relatedSlugs" = ARRAY['construction-works', 'fabrication-works', 'paint-works']
WHERE "slug" = 'doors-and-windows';

UPDATE "Service" SET
    "intro" = CASE WHEN "intro" = 'Careful surface preparation and clean application for interior and exterior walls, woodwork and metal.' THEN 'Careful surface preparation and clean application for interior and exterior walls, woodwork and metal.

The scope can include surface preparation, colour changes and decorative finishes. Existing walls, woodwork and metal can be discussed separately so each surface gets the finish you want.' ELSE "intro" END,
    "process" = '[["Review the surfaces","List the rooms or exterior areas and identify any woodwork, metal or touch-ups to include."],["Select colours and finishes","Discuss where to use a plain finish, texture, accent colour or wood polish."],["Plan preparation and painting","Agree which surfaces need putty or primer before the selected finish is applied."]]'::jsonb,
    "faqs" = '[["Do you repaint existing rooms?","Yes. The service includes repainting and touch-ups as well as new paint work."],["Can I request a textured or accent wall?","Yes. Texture and accent walls are available alongside standard painting."]]'::jsonb,
    "relatedSlugs" = ARRAY['interior-designs', 'construction-works', 'doors-and-windows']
WHERE "slug" = 'paint-works';

UPDATE "Service" SET
    "intro" = CASE WHEN "intro" = 'Custom iron and stainless steel fabrication, made to your measurements and fitted on site.' THEN 'Custom iron and stainless steel fabrication, made to your measurements and fitted on site.

Iron and stainless steel pieces can be sized for specific openings, stairs or balconies. The service covers gates, grills, railings and handrails as well as custom metal structures.' ELSE "intro" END,
    "process" = '[["Share the location and purpose","Identify where the piece will go and how it needs to be used."],["Review the design and dimensions","Discuss the measurements and whether iron or stainless steel suits the design."],["Fabricate and fit","Confirm the dimensions for fabrication and discuss access for on-site fitting."]]'::jsonb,
    "faqs" = '[["Can the metalwork be made to measure?","Yes. Custom pieces are made to your measurements and fitted on site."],["Do you make staircase and balcony railings?","Yes. Both are part of the fabrication offering, along with stainless steel handrails."]]'::jsonb,
    "relatedSlugs" = ARRAY['doors-and-windows', 'construction-works', 'paint-works']
WHERE "slug" = 'fabrication-works';

UPDATE "Service" SET
    "intro" = CASE WHEN "intro" = 'Safe, tidy electrical work for new homes and renovations, planned together with your interiors.' THEN 'Safe, tidy electrical work for new homes and renovations, planned together with your interiors.

Electrical work can be coordinated with the layout of a new home or renovation. Discuss the positions of lights, switches, fans and appliances alongside any existing wiring or fittings that need attention.' ELSE "intro" END,
    "process" = '[["List your electrical needs","Identify new fittings, appliances and any existing points or circuits that need attention."],["Review the layout","Discuss lighting, switches and appliance positions with the room and furniture plans in view."],["Confirm the work","Agree which wiring, fittings, installations or repairs fall within the scope."]]'::jsonb,
    "faqs" = '[["Can you rewire an existing home?","Yes. The service includes rewiring, fault finding and repair."],["Can I include lighting layouts and switchboards?","Yes. Lighting layouts, switchboards and fittings are all part of the offering."]]'::jsonb,
    "relatedSlugs" = ARRAY['interior-designs', 'construction-works', 'plumbing']
WHERE "slug" = 'electrical';

UPDATE "Service" SET
    "summary" = CASE WHEN "summary" = 'Water supply, drainage and fixtures.' THEN 'Borewell drilling, water supply, drainage, and plumbing fixtures.' ELSE "summary" END,
    "intro" = CASE WHEN "intro" = 'Plumbing for kitchens, bathrooms and the whole home, from new lines to repairs.' THEN 'Plumbing for kitchens, bathrooms and the whole home, from new lines to repairs.

The plumbing scope can cover individual fixtures or water supply and drainage across the home. Borewell drilling can also be discussed where the project calls for it.' ELSE "intro" END,
    "items" = CASE WHEN "items" = ARRAY['Water supply and drainage lines', 'Bathroom and sanitary fittings', 'Kitchen sinks and fixtures', 'Leakage detection and repair', 'Tank and motor connections'] THEN ARRAY['Borewell drilling', 'Water supply', 'Drainage', 'Plumbing fixtures'] ELSE "items" END,
    "process" = '[["Identify the areas involved","Share where you need water supply, drainage or fixtures and whether they are new or existing."],["Review water and drainage needs","Discuss the locations of kitchens, bathrooms and any borewell requirement."],["Confirm the scope","Agree which lines, fixtures and connections the work will cover."]]'::jsonb,
    "faqs" = '[["Is borewell drilling included in the offering?","Yes. Borewell drilling is listed alongside water supply, drainage and plumbing fixtures."],["Can I enquire about plumbing for a kitchen or bathroom?","Yes. The service covers kitchens, bathrooms and whole-home plumbing."]]'::jsonb,
    "relatedSlugs" = ARRAY['construction-works', 'tiles-and-granites', 'electrical']
WHERE "slug" = 'plumbing';

UPDATE "Service" SET
    "intro" = CASE WHEN "intro" = 'Explore tile and granite options for your floors, walls and countertops.' THEN 'Explore tile and granite options for your floors, walls and countertops.

Compare the tile options for the surfaces you need to finish and granite slabs for countertops. If you are selecting for several rooms, bring those dimensions and any cabinetry or wall finishes the materials need to sit alongside.' ELSE "intro" END,
    "process" = '[["List the surfaces","Identify the floors, walls or countertops and bring the dimensions you have."],["Compare materials","Review tile options for floors and walls and granite options for worktops."],["Confirm the selection","Discuss the chosen finish, dimensions and quantities for each area."]]'::jsonb,
    "faqs" = '[["Are tiles available for both floors and walls?","Yes. The service offers floor and wall tiles."],["Can I choose granite for a countertop?","Yes. Granite slabs are available for countertops."]]'::jsonb,
    "relatedSlugs" = ARRAY['interior-designs', 'plumbing', 'services-and-material-supply']
WHERE "slug" = 'tiles-and-granites';

UPDATE "ServiceMedia" AS media
SET "alt" = 'Finished living room with timber cabinetry and a cream sofa'
FROM "Service" AS service, "MediaAsset" AS asset
WHERE service."id" = media."serviceId" AND asset."id" = media."assetId"
  AND service."slug" = 'interior-designs' AND media."position" = 0
  AND asset."publicPath" = '/service-photos/interior-designs.webp' AND media."alt" = 'Reference image of a sunlit living room with oak joinery';

UPDATE "ServiceMedia" AS media
SET "alt" = 'Electrician fitting a wall switchboard'
FROM "Service" AS service, "MediaAsset" AS asset
WHERE service."id" = media."serviceId" AND asset."id" = media."assetId"
  AND service."slug" = 'electrical' AND media."position" = 0
  AND asset."publicPath" = '/service-photos/electrical.webp' AND media."alt" = 'Reference image of ceiling lights and wall switches in a hallway';

-- Move the two previously bundled pages into existing published catalogues.
-- Empty databases can load all ten services with the seed command.
CREATE TEMP TABLE service_page_additions ON COMMIT DROP AS
SELECT * FROM (VALUES
    ('plans-and-design', 'Plans & Design', '2D and 3D plans for your home.', 'Plan your home layout and see how the rooms fit together before construction starts.

Use the 2D floor plan to review room sizes, the relationship between spaces and the routes through the home. A 3D design helps you picture the proposed layout before building work begins.', ARRAY['2D floor plans', '3D home designs'], '[["Set out the brief","Share your site dimensions, the rooms you need and how you want to use them."],["Review the 2D plan","Check room arrangement, access and the spaces you want next to one another."],["Explore the 3D design","Use the 3D view to discuss the proposed home before construction."]]'::jsonb, '[["Can I enquire about both 2D and 3D drawings?","Yes. The service offers 2D floor plans and 3D home designs."],["When can I use the designs?","The plans and 3D views are intended to help you review the layout before construction starts."]]'::jsonb, ARRAY['construction-works', 'interior-designs', 'services-and-material-supply'], 8, 'Printed CAD floor plan on a drafting table'),
    ('services-and-material-supply', 'Services & Material Supply', 'Sourcing and supplying materials for construction and interiors.', 'We source and supply materials for building construction and interior projects.

Source materials for building work or finishes for an interior project. A material list with specifications, quantities and the stage of work gives the team a starting point for discussing supply.', ARRAY['Construction materials', 'Interior finishing materials'], '[["Share the material list","Identify the construction or finishing materials you need and include any known specifications."],["Review the options","Discuss finishes, quantities and which items still need to be selected."],["Confirm the supply scope","Agree which materials to source and when they are needed for the work."]]'::jsonb, '[["Can I enquire about interior finishing materials?","Yes. The service covers both construction materials and interior finishing materials."]]'::jsonb, ARRAY['construction-works', 'tiles-and-granites', 'interior-designs'], 9, 'Construction and interior finishing materials')
) AS pages(slug, title, summary, intro, items, process, faqs, related_slugs, position, alt)
WHERE EXISTS (
    SELECT 1 FROM "Service"
    WHERE "published" AND "slug" IN ('construction-works', 'interior-designs', 'doors-and-windows', 'paint-works', 'fabrication-works', 'electrical', 'plumbing', 'tiles-and-granites')
);

WITH added AS (
    INSERT INTO "Service" ("id", "slug", "title", "summary", "intro", "items", "process", "faqs", "relatedSlugs", "position", "published", "updatedAt")
    SELECT gen_random_uuid(), slug, title, summary, intro, items, process, faqs, related_slugs, position, TRUE, CURRENT_TIMESTAMP
    FROM service_page_additions
    ON CONFLICT ("slug") DO NOTHING
    RETURNING "id", "slug"
), assets AS (
    INSERT INTO "MediaAsset" ("id", "publicPath", "contentType")
    SELECT gen_random_uuid(), '/service-photos/' || "slug" || '.webp', 'image/webp'
    FROM added
    ON CONFLICT ("publicPath") DO UPDATE SET "publicPath" = EXCLUDED."publicPath"
    RETURNING "id", "publicPath"
)
INSERT INTO "ServiceMedia" ("serviceId", "assetId", "position", "alt")
SELECT added."id", assets."id", 0, pages.alt
FROM added
JOIN service_page_additions AS pages ON pages.slug = added."slug"
JOIN assets ON assets."publicPath" = '/service-photos/' || added."slug" || '.webp';

-- Apply slug and order constraints to future writes without rejecting pre-existing rows.
ALTER TABLE "Service"
    ADD CONSTRAINT "Service_slug_check"
        CHECK (length("slug") <= 120 AND "slug" ~ '^[a-z0-9]+(-[a-z0-9]+)*$') NOT VALID,
    ADD CONSTRAINT "Service_position_check" CHECK ("position" BETWEEN 0 AND 10000) NOT VALID,
    ADD CONSTRAINT "Service_process_check" CHECK (
        jsonb_typeof("process") = 'array' AND NOT jsonb_path_exists(
            "process", 'strict $[*] ? (@.type() != "array" || @.size() != 2 || @[0].type() != "string" || @[1].type() != "string")'
        )
    ),
    ADD CONSTRAINT "Service_faqs_check" CHECK (
        jsonb_typeof("faqs") = 'array' AND NOT jsonb_path_exists(
            "faqs", 'strict $[*] ? (@.type() != "array" || @.size() != 2 || @[0].type() != "string" || @[1].type() != "string")'
        )
    );

COMMIT;
