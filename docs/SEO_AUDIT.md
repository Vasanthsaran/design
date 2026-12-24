# Ghar One SEO audit and implementation report

Scope: the public site at `https://gharone.in/`, its Cloudflare Pages frontend, the Render API and the PostgreSQL catalogue.

This report separates **verified implementation** (run in this repository, with evidence) from **search results** (not observable here; nothing has been indexed or ranked by this work yet). Nothing has been deployed, committed or pushed, and no production database or setting was changed.

## 1. Audit of the state before the first pass

| Area | Finding | Evidence |
| --- | --- | --- |
| Rendering | Every public page was a client-rendered React app. Service and project content loaded from `/api` after JavaScript ran. | `frontend/*.html`, `frontend/src/site/**` |
| Service pages | `/services/:slug` was a 200 rewrite to one shell with the title `Services | Ghar One`, no description, canonical or structured data, and no visible words without JavaScript. | Section 4 |
| Missing or draft services | The shell returned 200 for unknown or unpublished slugs (soft 404). | `frontend/public/_redirects` |
| Sitemap and robots | Neither existed. | repository search |
| Duplicate URLs | `/ghardone-architectural-studio-interior-design.html` served the home page without a canonical. | `frontend/public/_redirects` |
| Local targeting | No page mentioned Visakhapatnam, Andhra University or a locality. | `frontend/*.html`, `frontend/src/site/**` |
| Brand data | The database value `GharDone` was mapped to `Ghar One` in code. The seed defaults held an Ahmedabad address unrelated to the service area. | `backend/src/controllers/workspace-controller.ts`, `backend/prisma/business-defaults.json` |
| Multilingual | No Telugu or Hindi content, URLs or hreflang. | repository search |

## 2. Implementation

Architecture: keep the Vite single-page app. The crawlable HTML for service, project, localized and sitemap responses is produced by Pages Functions from the live catalogue, with a five-minute cache. Build-time pre-rendering was rejected because it would need database access during the Cloudflare build and would go stale between builds.

### 2.1 Service and project pages (first pass, unchanged)

- **Published service**: 200, a unique title, a description that always includes the Visakhapatnam and Andhra University area sentence, a canonical URL, Open Graph and Twitter tags, one `h1`, real headings for inclusions, process, options, FAQs and service area, links to related services, an estimate link, and Service and BreadcrumbList JSON-LD.
- **Unpublished, archived or unknown service**: 404 with `noindex`.
- **Sub-services** have no URLs of their own. Each is an option, with its name and price text, inside the parent page, so searches for them land on the parent.
- **Prices**: only fixed prices are published as `Offer.price`. "From" prices and prices on request are described in text only.
- **Upstream failure**: 503 with `Retry-After: 300`, `no-store` and `noindex`. Visitors still receive the app shell. The sitemap is never replaced with an empty file.
- **Preview hosts** (any host other than the canonical one) are `noindex, nofollow`.

### 2.2 Second pass (this change)

| Request | What was built | Where |
| --- | --- | --- |
| Canonical apex, www redirect | Canonical is `https://gharone.in`. Pages middleware returns 301 from `www.gharone.in` to the apex, keeping path and query. The Cloudflare redirect rule is the primary control (manual step; see `docs/SEO_SETUP.md`). | `functions/_middleware.js` |
| Ghar One as the public name; no physical address | Business defaults now say `Ghar One` with no address. The public settings endpoint returns the stored name and always returns `address: null`. The `GharDone` mapping was removed. A migration renames stored `GharDone` rows and clears the known Ahmedabad placeholder address. Saving a legal name requires only a contact email, not an address. | `backend/prisma/business-defaults.json`, `backend/src/controllers/workspace-controller.ts`, migration `20261224080000_business_identity` |
| Service-area business, about 15 km priority | 32 localities are stored in the database with a priority, nearest Andhra University first, and Telugu and Hindi names. The priorities are an editorial estimate for the owner to confirm. Localities appear only in the service-area paragraph and the `areaServed` array. No locality-by-service pages were created. | `backend/prisma/localities.json`, `Locality` table, `GET /api/localities`, `shared/seo.js` |
| Accurate Organization and Service data with service area | Organization has name, URL and the city only; there is no PostalAddress and no LocalBusiness type. Service nodes carry `areaServed` from the database localities. | `shared/seo.js`, `frontend/index.html` |
| Service metadata, manual overrides, target phrases | `Service` has `seoTitle`, `seoDescription`, `seoIndexable` and `targetPhrases`. Overrides replace the generated title and description. A non-indexable service is `noindex` and leaves the sitemap. Target phrases are stored for editorial use and are never printed as keywords. | migration `20261224074319_seo_localization`, `backend/src/controllers/admin-seo-controller.ts` |
| Locality management | Admin API to create and update localities (slug, names, priority, active). Inactive localities are removed from pages and structured data. | `admin-seo-controller.ts`, `admin-routes.ts` |
| Automatic sitemap updates | The sitemap is built from the live catalogue on each request (five-minute cache). Publishing, unpublishing, editing overrides, publishing translations and changing localities all change it. Table triggers invalidate the public cache. | `shared/seo-pages.js`, migration triggers |
| Three languages | English keeps its URLs. Telugu is under `/te/` and Hindi under `/hi/`. Localized pages cover the home, the services directory and each service. Projects and policy pages are not localized. | `functions/te/[[path]].js`, `functions/hi/[[path]].js`, `shared/i18n.js`, `shared/seo-pages.js` |
| Reviewed translations only | Translations are stored as drafts. Publishing requires every sub-service, step and question to be translated, and records the English revision. A translation that does not match the current English revision is hidden. A locale is live only after its interface strings are approved in code (`UI_REVIEW` in `shared/i18n.js`). Seeded Telugu and Hindi content is `DRAFT` and `pending-review`. | `backend/prisma/service-translations.json`, `admin-seo-controller.ts`, `shared/i18n.js` |
| hreflang only for published pages | Added to a service page only for locales with a live, current translation. Home and directory alternates appear in the sitemap only, because the English home and directory pages are static files. | `shared/seo.js` (`serviceAlternates`), `shared/seo-pages.js` |
| Optimise every service and its sub-services | Each active service is rendered from the database. Sub-service titles and descriptions are included in the parent description and in the options list. Translated sub-services are published with their parent. | `shared/seo.js`, `backend/src/services/service-catalogue.ts` |

Sub-service cache invalidation was already in place: `invalidate_cache` triggers exist on `SubService` (created in migration `20261219000000_sub_services`). An earlier note in this report said otherwise; that was wrong.

## 3. Verification

Run on a scratch PostgreSQL 18.7 cluster separate from other databases on the machine. The merge check ran on a fresh, empty database.

| Check | Command or method | Result |
| --- | --- | --- |
| Migrations | `prisma migrate deploy` on an empty database | Pass. All 16 migrations apply, including `seo_localization` and `business_identity`. |
| Full merge check | `VERIFY_DATABASE_URL=… VERIFY_BROWSER_EXECUTABLE=… node scripts/verify.mjs` | **Exit 0** (final run, fresh database). Pages and SEO unit tests: 47 of 47. Backend: 40 tests, 39 pass, 1 skipped (the optional storage integration test). Browser: 10 of 10 pass (desktop and mobile). |
| Pages and SEO unit tests | `node --test scripts/test-seo.mjs` | 28 of 28 pass. Covers English metadata, overrides and noindex, pending-review 404s for localized URLs, approved localized pages (hreflang, no English app scripts, Telugu localities only), stale and missing translations, unsupported paths, the locality outage, sitemap alternates and hidden services, the www redirect, and the locale Function wiring. |
| Localization and locality API | `backend/test/seo-localization.test.ts` | 5 of 5 pass. Covers draft translations never served, a current published translation served, a stale one hidden, locale validation, 32 localities ordered by priority, and no published address. |
| Admin SEO flows | `backend/test/admin-seo.test.ts` against a provisioned test admin | 2 of 2 pass. Covers login-only access, duplicate phrase rejection, the override saved and recorded in the audit trail, the incomplete translation publish rejection, the draft staying private, locality slug validation, creation and archiving. |
| Settings | `backend/test/admin.test.ts` (updated) | Passes. An approved legal name is published; an approved address is still not. |
| Live API smoke test | Backend on a scratch port against the verified database | `/api/localities` returns 32 entries with Telugu names; `/api/settings` returns `address: null` and `businessName: Ghar One`; `/api/services/plumbing?locale=te` returns 404 while the translation is a draft; `locale=fr` returns 400; `/api/catalogue` includes `seo` and `locales` on every service. |
| Cache trigger check | Trigger list on `SubService`, `Locality` and `ServiceTranslation` | All three have the `invalidate_cache` trigger. |

Not verified:

- **Cloudflare Pages routing.** Wrangler was not available, so the precedence of `_routes.json`, `_redirects` and the new `te` and `hi` Functions was not exercised. The unit tests call the handlers directly.
- **Localized pages in a browser.** The Telugu and Hindi pages are not yet checked in Chromium, with JavaScript on or off, on desktop and mobile. They should be checked after the interface strings are reviewed and before they are approved.
- **Admin screens.** There is no admin SEO screen. Overrides, translation review and localities are available through the admin API only.
- **Search results.** Nothing is indexed yet.

## 4. Before and after (first pass, English pages)

Measured with `shared/seo-pages.js` against the live backend on the seeded scratch database. Times exclude network latency to Render and are not production figures. These were not re-measured in the second pass.

| Page | HTML bytes | Title | Description characters | Canonical | JSON-LD blocks | `h1` | Visible words without JavaScript |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Before: `/services/plumbing` (shell) | 409 | `Services | Ghar One` (same for every service) | 0 | 0 | 0 | 0 |
| After: `/services/plumbing` | 8,598 | `Plumbing in Visakhapatnam | Ghar One` | 107 | 2 | 1 | 200 |
| After: `/services/construction-works` | 7,810 | `Construction in Visakhapatnam | Ghar One` | 126 | 2 | 1 | 163 |

Server render time (warm, n=15, in process): median 3.5 ms, maximum 5.4 ms. Core Web Vitals and Lighthouse were not measured.

## 5. Changed files

**New**

- `shared/i18n.js`: locale strings, the review gate (`UI_REVIEW`), and `fill`.
- `functions/te/[[path]].js`, `functions/hi/[[path]].js`: Telugu and Hindi Functions.
- `backend/src/controllers/admin-seo-controller.ts`: SEO overrides, translations, localities.
- `backend/prisma/migrations/20261224074319_seo_localization/`: schema and cache triggers.
- `backend/prisma/migrations/20261224080000_business_identity/`: data migration (see `docs/SEO_MIGRATION.md`).
- `backend/prisma/localities.json`, `backend/prisma/service-translations.json`: seed data (translations are drafts).
- `backend/test/seo-localization.test.ts`, `backend/test/admin-seo.test.ts`.
- `docs/SEO_MIGRATION.md`.

**Changed**

- `shared/seo.js`, `shared/seo-pages.js`: localities from the database, overrides, localized rendering, hreflang and sitemap alternates. `SERVICE_AREAS` and the hard-coded near-university list were removed.
- `functions/_middleware.js`: www to apex redirect.
- `frontend/public/_routes.json`: `/te`, `/te/*`, `/hi`, `/hi/*` routed to Functions.
- `scripts/test-seo.mjs`: 28 tests (was 18).
- `backend/prisma/schema.prisma`, `backend/prisma/business-defaults.json`.
- `backend/src/controllers/service-catalogue-controller.ts`, `backend/src/services/service-catalogue.ts`: `seo`, `locales`, localized detail, localities.
- `backend/src/controllers/workspace-controller.ts`: no GharDone mapping; address always null; legal name needs only an email.
- `backend/src/database/seed-service-catalogue.ts`: seeds localities and draft translations without overwriting existing rows.
- `backend/src/routes/public-routes.ts`, `backend/src/routes/admin-routes.ts`.
- `backend/test/api.test.ts`: catalogue shape includes `seo` and `locales`. `backend/test/admin.test.ts`: an approved address is not published.
- `backend/package.json`: test scripts run files serially (`--test-concurrency=1`), because the new tests write to tables that change the public cache version.
- `docs/FEATURE_MAP.md`, `docs/SEO_AUDIT.md`, `docs/SEO_SETUP.md`, `docs/VERIFICATION.md`, `docs/cloudflare-pages.md`.

**Not changed (reference only)**

- `legacy-static/ghardone-architectural-studio-interior-design.html` still shows the Ahmedabad address and the old name. It is excluded from deployment and is not served. It was left as it is; delete it or update it if the repository should have no trace of the old address.

## 6. Remaining issues

Ordered by impact.

1. **Cloudflare Pages routing and the www rule are unverified.** Run `wrangler pages dev` with `RENDER_API_ORIGIN`, `PAGES_PROXY_SECRET` and `PUBLIC_SITE_ORIGIN` set, and check `/services/plumbing`, `/te/services/plumbing` (expect 404 until approved), `/sitemap.xml`, `/api/localities`, and the www redirect. Then configure the Cloudflare Redirect Rule for `www.gharone.in`.
2. **Localized pages are pending review.** The Telugu and Hindi strings and translations are drafts for review. A native speaker must review them, the locale is then approved in `shared/i18n.js`, and the translations are published through the admin API. Browser checks are needed for the approved pages.
3. **No admin screen for SEO.** Overrides, target phrases, translation review and localities are API only. An admin panel is separate work; the API it would call is in place.
4. **Locality priorities are an estimate.** The 32 localities are ordered by an editorial estimate of distance from Andhra University. The owner should confirm the order and the Telugu and Hindi names.
5. **Home and directory pages have no hreflang on the page itself.** They are static files, so their alternates are in the sitemap only. Adding them to the page would need a Function on `/`.
6. **Directory pages are client-rendered in English.** `/services` and `/projects` have no crawlable list in the English app. The localized directory is crawlable. The English home page has no crawlable service links.
7. **Combined Express mode is not covered.** When the Render service serves the website itself (`DEPLOYMENT_MODE=combined`), `/services/*` returns the unmodified shell.
8. **Nothing is indexed yet.** Search Console and Bing must be set up and the sitemap submitted. See `docs/SEO_SETUP.md`.
9. **Structured address.** Ghar One is treated as a service-area business, so LocalBusiness markup is not used. Publishing an address would need a verifiable operating address and an owner decision.
10. **Core Web Vitals and image sizes** were not measured. Crawlable images have no explicit width and height.
11. **Pre-hydration view is unstyled** for the English detail pages until the app loads, as before. The content matches the rendered page.
12. **FAQ rich results are not marked up.** FAQPage markup is not used, because Google limits its rich results. The FAQ text is in the crawlable HTML.
13. **Production migration is not run.** `docs/SEO_MIGRATION.md` lists the steps and the approval needed.
