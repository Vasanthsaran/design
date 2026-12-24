# Sub-service image audit

Source: `GharOne_All_76_Subservice_Images.zip` (root of the repository, untracked) with its `manifest.csv`. Images were verified visually against their filenames, by decoding every file, comparing hashes, and comparing perceptual hashes.

## Counts

| Measure | Result |
| --- | --- |
| Supplied images | 76 |
| Decoded as valid WebP | 76 (all 256 × 256) |
| Corrupted or unsupported | 0 |
| Matched to a sub-service | 71 |
| Matched to a fabrication category (tab image) | 5 |
| Unmatched | 0 |
| Missing (sub-service without an image) | 0 |
| Mismatched (subject differs from the filename) | 0 |
| Needs owner review | 2 (see below) |
| Byte-identical duplicates | 0 |
| Near-duplicates (perceptual hash, distance ≤ 10 of 64) | 0; the closest pair is at distance 12 |

The `examples/` archives contain three sets of design mockups (`GharOne_Premium_Minimal_Service_Pages.zip`, `Ghar_One_Mobile_Service_Designs.zip`, `GharOne_Admin_UI_Redesign.zip`). They show layouts and sub-service names such as "Main Doors" and "Sliding Systems" that are not in the manifest. They are used as design references only. No image was mapped from a mockup, and no mockup name was added as data.

Services without supplied images: Electrical, Plumbing, Plans & Design, and Services & Material Supply. They have no sub-services, so nothing is missing.

## Sub-services without images

Thirteen sub-services were added for Electrical, Plumbing and Plans & Design. No image for them was supplied in `examples/` or anywhere in the repository, and the examples' mockups were not used as sources. They are seeded with no image, so the public page shows a placeholder and the admin flags "No image · placeholder shown". Upload each image through the admin image picker when it is available. No guessed or reused images were assigned.

| Parent | Sub-services without an image |
| --- | --- |
| Electrical | Electrical Wiring, Lighting Works, Switches and Sockets, Fan, AC, Washing Machine & Geyser Works, TV & CCTV Applications |
| Plumbing | Borewell, Fitting and Installation, Sanitary Works, Water Pressure Works, Water Tank Cleaning |
| Plans & Design | Land Survey, AutoCAD Plans (2D & 3D), GVMC Approvals |

## Services & Material Supply (8 new images)

Source: `examples/GharOne_Services_Materials_8_Images.zip` (256 × 256 WebP, decoded, no duplicates). Each image was checked visually against its name. Files are byte-identical to the archive.

| Tab | Sub-service | Image |
| --- | --- | --- |
| Services | Room Cleaning Service | `11-services-and-material-supply/services/01-room-cleaning-service.webp` (floor polishing machine) |
| Services | Grouting for Basements & Bathrooms | `…/02-grouting-for-basement-and-bathrooms.webp` (grout on tile) |
| Services | Professional Supervisor & Worker Service | `…/03-professional-supervisor-and-worker-service.webp` (supervisor with workers) |
| Services | Load Transport Services | `…/04-load-transport-services.webp` (tipper truck) |
| Materials | Sand | `11-services-and-material-supply/materials/01-sand.webp` |
| Materials | Aggregate | `…/02-aggregate.webp` |
| Materials | Bricks | `…/03-bricks.webp` |
| Materials | Silt & Fly Ash | `…/04-silt-and-fly-ash.webp` (grey powder pile; the archive README says the silt and fly-ash images are shared, but only one file was supplied, so it is used once) |

The archive README says these are generated illustrations, not photos of completed work. No mismatches or missing images.

Totals after this change: 92 sub-services. 79 have an image and 13 are flagged as missing one.

## Items for owner review

- `04-doors-and-windows/windows/05-ms-steel-window.webp` is assigned to *MS Steel Window*. It shows a grilled window with a white frame, so the steel material is not visible. Confirm it or supply a steel window image.
- `05-fabrication/02-mild-steel-iron/02-window-grills.webp` is assigned to *Window Grills*. It is blurred and low resolution at 256 px, though it shows a grille. Replace it with a sharper image if one is available.
- The images are described in the zip as generated conceptual illustrations, not photographs of completed Ghar One work. The site labels them "Illustrative image" in their alt text.
- Similar-looking pairs were checked and kept as separate images: *Glass Office Cabins* and *Aluminium Office Cabins*; *Shower Cubicles* and *Aluminium Shower Enclosures*; *Glass Partitions* and *Aluminium Partitions*.

## Mapping

The "—" in the category column means the sub-service has no category tab. Tabs appear only on Doors and Windows, Fabrication Works and Tiles & Granites. The fabrication type images are used as the category images for the five fabrication tabs.

| Parent service | Category tab | Sub-service | Image file (under sub-service-photos/) |
|---|---|---|---|
| Construction | — | Residential | `01-construction/01-residential.webp` |
| Construction | — | Commercial | `01-construction/02-commercial.webp` |
| Construction | — | Steel Structures | `01-construction/03-steel-structures.webp` |
| Construction | — | Warehouse | `01-construction/04-warehouse.webp` |
| Construction | — | Canopy | `01-construction/05-canopy.webp` |
| Interior Design | — | False Ceiling | `02-interiors/01-false-ceiling.webp` |
| Interior Design | — | Living Hall Interior | `02-interiors/02-living-hall-interior.webp` |
| Interior Design | — | Master Bedroom Interior | `02-interiors/03-master-bedroom-interior.webp` |
| Interior Design | — | TV Unit Design | `02-interiors/04-tv-unit-design.webp` |
| Interior Design | — | Wardrobe Design | `02-interiors/05-wardrobe-design.webp` |
| Interior Design | — | Modular Kitchen | `02-interiors/06-modular-kitchen.webp` |
| Interior Design | — | Pooja Room Design | `02-interiors/07-pooja-room-design.webp` |
| Interior Design | — | Office Room Interiors | `02-interiors/08-office-room-interiors.webp` |
| Paint Works | — | Interior and Exterior Painting | `03-painting/01-interior-and-exterior-painting.webp` |
| Paint Works | — | Wall Putty | `03-painting/02-wall-putty.webp` |
| Paint Works | — | Texture Painting | `03-painting/03-texture-painting.webp` |
| Paint Works | — | Terrace Damp-Proofing | `03-painting/04-terrace-damp-proof.webp` |
| Paint Works | — | Metallic Gold-Shine Paint | `03-painting/05-metallic-paint-gold-shine.webp` |
| Doors and Windows | Doors | Flush Door | `04-doors-and-windows/doors/01-flush-door.webp` |
| Doors and Windows | Doors | Teak Wood Door | `04-doors-and-windows/doors/02-teak-wood-door.webp` |
| Doors and Windows | Doors | WPC Door | `04-doors-and-windows/doors/03-wpc-door.webp` |
| Doors and Windows | Doors | PVC Door | `04-doors-and-windows/doors/04-pvc-door.webp` |
| Doors and Windows | Doors | Moulded Panel Door | `04-doors-and-windows/doors/05-moulded-panel-door.webp` |
| Doors and Windows | Doors | Aluminium Glass Door | `04-doors-and-windows/doors/06-aluminium-glass-door.webp` |
| Doors and Windows | Windows | UPVC Sliding Window | `04-doors-and-windows/windows/01-upvc-sliding-window.webp` |
| Doors and Windows | Windows | UPVC Openable Window | `04-doors-and-windows/windows/02-upvc-openable-window.webp` |
| Doors and Windows | Windows | Aluminium Sliding Window | `04-doors-and-windows/windows/03-aluminium-sliding-window.webp` |
| Doors and Windows | Windows | Aluminium Openable Window | `04-doors-and-windows/windows/04-aluminium-openable-window.webp` |
| Doors and Windows | Windows | MS Steel Window | `04-doors-and-windows/windows/05-ms-steel-window.webp` |
| Doors and Windows | Windows | Wooden Window | `04-doors-and-windows/windows/06-wooden-window.webp` |
| Fabrication Works | Stainless Steel (category image) | — | `05-fabrication/00-fabrication-types/01-stainless-steel-fabrication.webp` |
| Fabrication Works | Stainless Steel | Staircase Railing | `05-fabrication/01-stainless-steel/01-staircase-railing.webp` |
| Fabrication Works | Stainless Steel | Balcony Railing | `05-fabrication/01-stainless-steel/02-balcony-railing.webp` |
| Fabrication Works | Stainless Steel | Stainless Steel Gates | `05-fabrication/01-stainless-steel/03-stainless-steel-gates.webp` |
| Fabrication Works | Stainless Steel | Partition Railing | `05-fabrication/01-stainless-steel/04-ss-partition-railing.webp` |
| Fabrication Works | Stainless Steel | Kitchen Racks | `05-fabrication/01-stainless-steel/05-kitchen-racks.webp` |
| Fabrication Works | Mild Steel & Iron (category image) | — | `05-fabrication/00-fabrication-types/02-mild-steel-fabrication.webp` |
| Fabrication Works | Mild Steel & Iron | Main Gates | `05-fabrication/02-mild-steel-iron/01-main-gates.webp` |
| Fabrication Works | Mild Steel & Iron | Window Grills | `05-fabrication/02-mild-steel-iron/02-window-grills.webp` |
| Fabrication Works | Mild Steel & Iron | Balcony Railing | `05-fabrication/02-mild-steel-iron/03-balcony-railing.webp` |
| Fabrication Works | Mild Steel & Iron | Staircase Railing | `05-fabrication/02-mild-steel-iron/04-staircase-railing.webp` |
| Fabrication Works | Mild Steel & Iron | Safety Doors | `05-fabrication/02-mild-steel-iron/05-safety-doors.webp` |
| Fabrication Works | Glass (category image) | — | `05-fabrication/00-fabrication-types/03-glass-fabrication.webp` |
| Fabrication Works | Glass | Toughened Glass Railing | `05-fabrication/03-glass/01-toughened-glass-railing.webp` |
| Fabrication Works | Glass | Glass Partitions | `05-fabrication/03-glass/02-glass-partitions.webp` |
| Fabrication Works | Glass | Shower Cubicles | `05-fabrication/03-glass/03-shower-cubicles.webp` |
| Fabrication Works | Glass | Glass Doors | `05-fabrication/03-glass/04-glass-doors.webp` |
| Fabrication Works | Glass | Glass Office Cabins | `05-fabrication/03-glass/05-glass-office-cabins.webp` |
| Fabrication Works | Glass | Glass Canopies | `05-fabrication/03-glass/06-glass-canopies.webp` |
| Fabrication Works | Glass | Glass Display Cabinets | `05-fabrication/03-glass/07-glass-display-cabinets.webp` |
| Fabrication Works | Glass | Glass Staircase Railings | `05-fabrication/03-glass/08-glass-staircase-railings.webp` |
| Fabrication Works | Aluminium (category image) | — | `05-fabrication/00-fabrication-types/04-aluminium-fabrication.webp` |
| Fabrication Works | Aluminium | Aluminium Sliding Windows | `05-fabrication/04-aluminium/01-aluminium-sliding-windows.webp` |
| Fabrication Works | Aluminium | Aluminium Doors | `05-fabrication/04-aluminium/02-aluminium-doors.webp` |
| Fabrication Works | Aluminium | Aluminium Partitions | `05-fabrication/04-aluminium/03-aluminium-partitions.webp` |
| Fabrication Works | Aluminium | Aluminium Office Cabins | `05-fabrication/04-aluminium/04-aluminium-office-cabins.webp` |
| Fabrication Works | Aluminium | Aluminium Ventilators | `05-fabrication/04-aluminium/05-aluminium-ventilators.webp` |
| Fabrication Works | Aluminium | Curtain Wall Frames | `05-fabrication/04-aluminium/06-aluminium-curtain-wall-frames.webp` |
| Fabrication Works | Aluminium | Aluminium Shower Enclosures | `05-fabrication/04-aluminium/07-aluminium-shower-enclosures.webp` |
| Fabrication Works | Decorative & Interior (category image) | — | `05-fabrication/00-fabrication-types/05-decorative-and-interior-fabrication.webp` |
| Fabrication Works | Decorative & Interior | Decorative Metal Partitions | `05-fabrication/05-decorative-and-interior/01-decorative-metal-partitions.webp` |
| Fabrication Works | Decorative & Interior | Designer Metal Frames | `05-fabrication/05-decorative-and-interior/02-designer-metal-frames.webp` |
| Fabrication Works | Decorative & Interior | TV Unit Metal Frames | `05-fabrication/05-decorative-and-interior/03-tv-unit-metal-frames.webp` |
| Fabrication Works | Decorative & Interior | Metal Furniture | `05-fabrication/05-decorative-and-interior/04-metal-furniture.webp` |
| Fabrication Works | Decorative & Interior | Decorative Wall Panels | `05-fabrication/05-decorative-and-interior/05-decorative-wall-panels.webp` |
| Fabrication Works | Decorative & Interior | Customised Shelves | `05-fabrication/05-decorative-and-interior/06-customised-shelves.webp` |
| Fabrication Works | Decorative & Interior | Designer Ceiling Structures | `05-fabrication/05-decorative-and-interior/07-designer-ceiling-structures.webp` |
| Tiles & Granites | Tiles | Flooring Tiles | `06-tiles/01-flooring-tiles.webp` |
| Tiles & Granites | Tiles | Bathroom Tiles | `06-tiles/02-bathroom-tiles.webp` |
| Tiles & Granites | Tiles | Kitchen Tiles | `06-tiles/03-kitchen-tiles.webp` |
| Tiles & Granites | Tiles | Balcony Tiles | `06-tiles/04-balcony-tiles.webp` |
| Tiles & Granites | Tiles | Staircase Tiles | `06-tiles/05-staircase-tiles.webp` |
| Tiles & Granites | Granite | Granite Flooring | `07-granite/01-flooring.webp` |
| Tiles & Granites | Granite | Kitchen Platform | `07-granite/02-kitchen-platform.webp` |
| Tiles & Granites | Granite | Granite Staircase | `07-granite/03-staircase.webp` |
| Tiles & Granites | Granite | Countertops | `07-granite/04-countertops.webp` |

Files are served from frontend/public/sub-service-photos/ and are byte-identical to the zip (verified by SHA-256). The catalogue is backend/prisma/sub-service-catalogue.json and is seeded by db:seed. Production has not been changed.
