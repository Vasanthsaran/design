# SEO and localization migration plan

This plan covers the two database migrations and the seed run for the SEO and localization work. **Nothing here has been run against production.** Each production step needs the owner's approval first.

## What changes in the database

| Migration | Change | Risk |
| --- | --- | --- |
| `20261224074319_seo_localization` | Adds `seoTitle`, `seoDescription`, `seoIndexable` and `targetPhrases` to `Service` (all nullable or defaulted). Creates the `TranslationStatus` enum, the `ServiceTranslation` and `Locality` tables, and the `invalidate_cache` triggers on the two new tables. | Additive. Existing rows are unchanged. Old backend code ignores the new columns and tables. |
| `20261224080000_business_identity` | Sets `BusinessSettings.businessName` to `Ghar One` where it is `GharDone`. Sets `address` to NULL where it contains `Ahmedabad` or `Shreeji`. | Changes existing data, on the single settings row. Other values are not touched. |

The seed (`backend/src/database/seed-service-catalogue.ts`) is idempotent. It creates missing services, localities and draft translations, and it never updates an existing row (`update: {}`). Running it again does not overwrite owner edits.

## Before anything runs in production

1. **Owner approval** for each of: the migrations, the seed run, and the business identity change. The identity change publishes the name "Ghar One" and removes the stored address. Confirm with the owner that Ghar One is the registered public name and that no address should be published.
2. **Backup.** Take a logical backup of the production database and record where it is stored. Do not commit it or copy it into the repository.

   ```sh
   pg_dump --format=custom --no-owner --file=<backup-path>.dump "$PRODUCTION_DATABASE_URL"
   ```

3. **Confirm the current state.** Check that `_prisma_migrations` has no failed rows, and record the current `BusinessSettings` row and `CacheVersion` row.
4. **Rehearse on a copy.** Restore the backup into a disposable database and run every step below there first. Confirm that `migrate deploy` completes, the seed runs, the public pages behave as described in section 4, and the business identity rows are correct.

## Order of steps (after approval)

Run in this order. The migrations are additive, so the old backend keeps working between steps 1 and 2.

1. **Run the migrations** against production, from the Render backend environment with the production `DATABASE_URL`:

   ```sh
   cd backend && node node_modules/prisma/build/index.js migrate deploy
   ```

2. **Deploy the backend** (Render) from the reviewed commit. The new code reads the new columns and tables.
3. **Run the seed** once, from the same environment:

   ```sh
   cd backend && node src/database/seed-service-catalogue.ts
   ```

   This creates the 32 localities and the 20 draft translations (Telugu and Hindi for the 10 services). The translations stay `DRAFT`, so nothing new is public.

4. **Deploy the Pages frontend and Functions** from the reviewed commit. Check `docs/SEO_SETUP.md` section 1 for the live checks.

Do not change `frontend/` deployment settings or `PUBLIC_SITE_ORIGIN` in the same step as the database changes. Change one thing at a time so a fault can be traced.

## Verification after each step

| After step | Check |
| --- | --- |
| 1 | `migrate deploy` reports the two new migrations applied. `SELECT count(*) FROM "Locality"` is 0 before the seed. |
| 2 | `GET /api/health` returns 200. `GET /api/services` returns the same published services as before, with `seo` and `locales` fields. `GET /api/settings` returns `address: null` and the business name. |
| 3 | `GET /api/localities` returns 32 entries. `GET /api/services/plumbing?locale=te` returns 404 (draft, not published). `SELECT status, count(*) FROM "ServiceTranslation" GROUP BY 1` shows only `DRAFT` rows. |
| 4 | `https://gharone.in/services/plumbing` returns 200 with the English title and no Telugu or Hindi alternates. `https://gharone.in/te/services/plumbing` returns 404. `https://gharone.in/sitemap.xml` lists the same English services as before, and no localized URLs. `https://www.gharone.in/` returns 301 to the apex. |

## Rollback

- **Code**: redeploy the previous backend and frontend commits. The additive schema does not need to be reverted for the old code to run.
- **Schema**: only if the owner asks for it. Run the statements below in one transaction, after taking a fresh backup.

  ```sql
  BEGIN;
  DROP TRIGGER IF EXISTS invalidate_cache ON "ServiceTranslation";
  DROP TRIGGER IF EXISTS invalidate_cache ON "Locality";
  DROP TABLE IF EXISTS "ServiceTranslation";
  DROP TABLE IF EXISTS "Locality";
  DROP TYPE IF EXISTS "TranslationStatus";
  ALTER TABLE "Service" DROP COLUMN IF EXISTS "seoTitle", DROP COLUMN IF EXISTS "seoDescription",
    DROP COLUMN IF EXISTS "seoIndexable", DROP COLUMN IF EXISTS "targetPhrases";
  DELETE FROM "_prisma_migrations" WHERE migration_name IN ('20261224080000_business_identity', '20261224074319_seo_localization');
  COMMIT;
  ```

- **Business identity**: the data change is not reversed automatically. The previous values were `businessName = 'GharDone'` and the Ahmedabad address (`B17 & B18, 1st Floor, Shreeji Square, Nr. Shristi Chowk, Satellite, Ahmedabad - 380015`). Restore them from the backup, or from this record, only if the owner asks for it.
- **Localized pages**: they are switched off by setting `UI_REVIEW` back to `pending-review` in `shared/i18n.js`. No database change is needed.

## Approval checklist

- [ ] Owner approves the migrations and the seed run.
- [ ] Owner confirms "Ghar One" as the public name and that no address is published.
- [ ] Backup taken and its location recorded.
- [ ] Rehearsal on a restored copy passed all checks in section "Verification after each step".
- [ ] Cloudflare Redirect Rule for `www.gharone.in` configured (see `docs/SEO_SETUP.md`).
- [ ] Owner has confirmed the locality order and Telugu and Hindi names (they are estimates).
- [ ] Native speaker has reviewed the strings and translations before any locale is approved.
