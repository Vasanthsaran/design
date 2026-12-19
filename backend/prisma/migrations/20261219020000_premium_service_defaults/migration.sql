-- Refresh the bundled catalogue while preserving administrator edits and drafts.
BEGIN;
CREATE TEMP TABLE premium_service_defaults (
  slug text, old_summary text, new_summary text, old_intro text, new_intro text,
  old_items text[], new_items text[], old_alt text, new_alt text, old_uncropped boolean
) ON COMMIT DROP;
INSERT INTO premium_service_defaults VALUES
  ('construction-works', 'Residential and commercial building construction.', 'Reliable construction solutions for homes and commercial spaces.', 'From foundations to finishing, we build residential and commercial buildings.

The scope can cover the building itself as well as masonry, plastering and flooring. Bring any drawings you already have so the discussion can focus on what needs to be built and which finishes belong in the scope.', 'End-to-end construction with quality materials, skilled workmanship and careful coordination for residential and commercial projects.', ARRAY['Residential construction', 'Commercial construction', 'Masonry, plastering and flooring', 'Site supervision']::text[], ARRAY['Residential construction', 'Commercial construction', 'Masonry & plaster', 'Flooring & finishes', 'Site supervision', 'New construction']::text[], 'Reference image of a brick and concrete house under construction', 'Modern concrete and brick building under construction', false),
  ('interior-designs', 'Complete interiors for every room of your home.', 'Smart, functional and beautiful interiors for your space.', 'Calm, practical interiors planned around your space, daylight and the way you live, from first layout to final styling.

The design starts with how you use each room. Layout, storage and lighting can be planned together, with room-specific features such as a modular kitchen, a wardrobe, a TV unit or a pooja room.', 'End-to-end interiors for homes, from space planning and storage to lighting and final finishes.', ARRAY['Space planning and layouts', 'Living, bedroom and dining interiors', 'Modular kitchens and wardrobes', 'False ceilings and lighting', 'TV units and pooja rooms']::text[], ARRAY['Modular kitchens', 'Wardrobes & storage', 'Living room design', 'Bedroom interiors', 'False ceilings & lighting', 'Space planning', 'TV units & pooja rooms', 'Dining interiors']::text[], 'Finished living room with timber cabinetry and a cream sofa', 'Warm contemporary living room with timber cabinetry', false),
  ('doors-and-windows', 'Main doors, internal doors and window systems.', 'Stylish, durable doors and windows for your home.', 'Doors and windows made and fitted to suit your openings, finishes and ventilation needs.

Choose systems to suit the opening and how you want to use it. The service covers entry and internal doors, windows and sliding systems, along with the frames and hardware that go with them.', 'Doors and windows fitted to suit your openings, ventilation, security and the finishes of your space.', ARRAY['Main and internal doors', 'Windows and sliding systems', 'Wood, aluminium and UPVC options', 'Frames, fittings and hardware', 'Repair and replacement']::text[], ARRAY['Main doors', 'Internal doors', 'Wood, aluminium & UPVC windows', 'Sliding systems', 'Frames & hardware', 'Repair & replacement']::text[], 'Reference image of a timber entry door beside a tall window', 'Timber entry door and tall contemporary window', false),
  ('paint-works', 'Interior and exterior painting and finishes.', 'Interior and exterior painting with a clean, lasting finish.', 'Careful surface preparation and clean application for interior and exterior walls, woodwork and metal.

The scope can include surface preparation, colour changes and decorative finishes. Existing walls, woodwork and metal can be discussed separately so each surface gets the finish you want.', 'Professional painting with careful surface preparation, colour selection and clean application for walls, woodwork and metal.', ARRAY['Interior and exterior painting', 'Putty, primer and surface preparation', 'Texture and accent walls', 'Wood polish and finishes', 'Repainting and touch-ups']::text[], ARRAY['Interior painting', 'Exterior painting', 'Putty & surface prep', 'Colour consultation', 'Texture & accent walls', 'Wood polish & touch-ups']::text[], 'Reference image of a painter rolling ivory paint onto a wall', 'Paint roller applying warm cream paint to a wall', false),
  ('fabrication-works', 'Gates, railings and custom metalwork.', 'Custom iron and stainless steel work for safe, durable spaces.', 'Custom iron and stainless steel fabrication, made to your measurements and fitted on site.

Iron and stainless steel pieces can be sized for specific openings, stairs or balconies. The service covers gates, grills, railings and handrails as well as custom metal structures.', 'End-to-end fabrication and fitting for residential and commercial spaces, combining strength, function and a clean finish.', ARRAY['Gates and grills', 'Staircase and balcony railings', 'Stainless steel handrails', 'Window grills and safety frames', 'Custom metal structures']::text[], ARRAY['Gates & grills', 'Balcony railings', 'Stair handrails', 'Window safety frames', 'Structural steel work', 'Custom fabrication']::text[], 'Reference image of a metal staircase railing and handrail', 'Contemporary steel canopy and metal railing', false),
  ('electrical', 'Wiring, fittings and lighting layouts.', 'Safe, reliable electrical solutions for your home.', 'Safe, tidy electrical work for new homes and renovations, planned together with your interiors.

Electrical work can be coordinated with the layout of a new home or renovation. Discuss the positions of lights, switches, fans and appliances alongside any existing wiring or fittings that need attention.', 'Electrical work for new installations, upgrades and repairs, with careful planning for lighting, outlets and appliances.', ARRAY['New wiring and rewiring', 'Switchboards and fittings', 'Lighting layouts', 'Fan, appliance and point installation', 'Fault finding and repair']::text[], ARRAY['Wiring & rewiring', 'Switches & sockets', 'Lighting installation', 'Fan & appliance points', 'Switchboards & fittings', 'Fault finding & repair']::text[], 'Electrician fitting a wall switchboard', 'Modern electrical switches and pendant lighting', false),
  ('plumbing', 'Borewell drilling, water supply, drainage, and plumbing fixtures.', 'Reliable plumbing for a safe, efficient home.', 'Plumbing for kitchens, bathrooms and the whole home, from new lines to repairs.

The plumbing scope can cover individual fixtures or water supply and drainage across the home. Borewell drilling can also be discussed where the project calls for it.', 'Plumbing for kitchens, bathrooms and whole-home water supply, drainage, fixtures and maintenance.', ARRAY['Borewell drilling', 'Water supply', 'Drainage', 'Plumbing fixtures']::text[], ARRAY['Water supply lines', 'Drainage systems', 'Bathroom fixtures', 'Kitchen fixtures', 'Borewell support', 'Leak repair support']::text[], 'Reference image of supply lines and a drain trap below a sink', 'Contemporary bathroom basin with chrome tap', false),
  ('tiles-and-granites', 'Tiles for floors and walls, and granite for countertops.', 'Premium tile and granite options for your space.', 'Explore tile and granite options for your floors, walls and countertops.

Compare the tile options for the surfaces you need to finish and granite slabs for countertops. If you are selecting for several rooms, bring those dimensions and any cabinetry or wall finishes the materials need to sit alongside.', 'Explore floor and wall tiles alongside granite countertops, comparing finishes and materials to suit your rooms.', ARRAY['Floor and wall tiles', 'Granite slabs for countertops']::text[], ARRAY['Floor tiles', 'Wall tiles', 'Granite countertops', 'Material selection']::text[], 'Showroom display with tile samples on the left and granite slabs on the right', 'Porcelain tile and granite samples in a showroom', true),
  ('plans-and-design', '2D and 3D plans for your home.', 'Complete planning and design solutions for your home.', 'Plan your home layout and see how the rooms fit together before construction starts.

Use the 2D floor plan to review room sizes, the relationship between spaces and the routes through the home. A 3D design helps you picture the proposed layout before building work begins.', 'Plan your space before construction, with 2D drawings and 3D designs that help you review room layouts and the proposed home.', ARRAY['2D floor plans', '3D home designs']::text[], ARRAY['2D house plans', '3D home designs', 'Interior layout planning', 'Design consultation']::text[], 'Printed CAD floor plan on a drafting table', 'Architectural floor plans and miniature building model', false),
  ('services-and-material-supply', 'Sourcing and supplying materials for construction and interiors.', 'Reliable material supply for construction and interiors.', 'We source and supply materials for building construction and interior projects.

Source materials for building work or finishes for an interior project. A material list with specifications, quantities and the stage of work gives the team a starting point for discussing supply.', 'Source building materials and interior finishes to suit your specifications, quantities and project stage.', ARRAY['Construction materials', 'Interior finishing materials']::text[], ARRAY['Building materials', 'Interior finishing materials', 'Cement & aggregates', 'Steel & blocks', 'Material selection', 'Supply coordination']::text[], 'Construction and interior finishing materials', 'Cement bags, aggregates, blocks and steel rods', false);

INSERT INTO "MediaAsset" ("id", "publicPath", "contentType")
SELECT gen_random_uuid(), '/service-photos/premium-' || slug || '.webp', 'image/webp'
FROM premium_service_defaults
ON CONFLICT ("publicPath") DO NOTHING;

-- Only replace an original bundled cover with its corresponding updated cover.
UPDATE "ServiceMedia" m
SET "assetId" = replacement.id, alt = d.new_alt, uncropped = false
FROM "Service" s, premium_service_defaults d, "MediaAsset" original, "MediaAsset" replacement
WHERE m."serviceId" = s.id AND s.slug = d.slug AND m.position = 0
  AND s.draft IS NULL AND s."archivedAt" IS NULL
  AND m."assetId" = original.id AND original."publicPath" = '/service-photos/' || d.slug || '.webp'
  AND m.alt = d.old_alt AND m.uncropped = d.old_uncropped
  AND replacement."publicPath" = '/service-photos/premium-' || d.slug || '.webp';

UPDATE "Service" s
SET summary = CASE WHEN s.summary = d.old_summary THEN d.new_summary ELSE s.summary END,
    intro = CASE WHEN s.intro = d.old_intro THEN d.new_intro ELSE s.intro END,
    items = CASE WHEN s.items = d.old_items THEN d.new_items ELSE s.items END,
    revision = s.revision + 1, "updatedAt" = CURRENT_TIMESTAMP
FROM premium_service_defaults d
WHERE s.slug = d.slug AND s.draft IS NULL AND s."archivedAt" IS NULL;
COMMIT;
