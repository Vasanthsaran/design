-- Business identity: public name is "Ghar One" and no physical address is published.
-- Only the known legacy values are changed; any other owner-entered data is left alone.
UPDATE "BusinessSettings" SET "businessName" = 'Ghar One' WHERE "businessName" = 'GharDone';
UPDATE "BusinessSettings" SET "address" = NULL WHERE "address" ILIKE '%Ahmedabad%' OR "address" ILIKE '%Shreeji%';
