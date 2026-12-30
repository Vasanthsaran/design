# Local verification

Use Node.js 24 LTS, npm, and PostgreSQL. The CI job uses PostgreSQL 17. Run commands from the repository root.

## Start the public site for development

1. Run `npm ci --prefix backend` and `npm ci --prefix frontend`.
2. Create a dedicated local development database. Copy `backend/.env.example` to `backend/.env` if it does not exist and set `DATABASE_URL` to that database.
3. Run `npm --prefix backend run build`, `npm --prefix backend run db:migrate`, and `npm --prefix backend run db:seed`.
4. Run `npm --prefix backend run dev`. In a second terminal run `npm --prefix frontend run dev` and open the Vite URL. Check `http://127.0.0.1:4000/api/health` for database readiness.
5. For an interactive owner session, use the local verification harness below. The workspace entry is served by the Pages function and returns 404 through ordinary Vite or Express routes.

## Run the merge check locally

Install the packages as above, then install Playwright Chromium using `npm exec --prefix frontend -- playwright install chromium`. On Linux, use `install --with-deps chromium` if Chromium system dependencies are missing. To use an installed Chromium or Chrome binary, set `VERIFY_BROWSER_EXECUTABLE` to its path. CI uses Playwright's Chromium.

Create a fresh database on a loopback-only PostgreSQL instance for each full run. Give the local test role permission to migrate that database. For example, with a local PostgreSQL role and server already configured:

```sh
createdb -h 127.0.0.1 -p 5432 -U verification ghardone_verify_first
VERIFY_DATABASE_URL=postgres://verification@127.0.0.1:5432/ghardone_verify_first node scripts/verify.mjs
```

Test processes and the test browser refuse connections to any other machine (`frontend/test/e2e/local-only.js` and the browser flag in `frontend/playwright.config.js`), so a test cannot reach the live site. This also applies to the interactive harness below, so image uploads to external storage do not work there. Use the credentials for that local test server where required. The command checks the loopback host, test database name and empty schema before migration. It builds frontend and backend, applies migrations and seeds, provisions a synthetic owner, runs the existing cache, Pages and backend suites, then runs desktop and mobile Chromium journeys. Keep port 4173 free. Fixture databases remain available for investigation. Use a new suffix for the next full run.

For interactive owner verification, build and seed a dedicated development database using the steps above, then create its owner with the README's bootstrap command. Stop anything listening on port 4173 and launch the local workspace harness:

```sh
DATABASE_URL=postgres://verification@127.0.0.1:5432/ghardone_dev APP_ORIGIN=http://127.0.0.1:4173 node frontend/test/e2e/serve.mjs
```

Open `http://127.0.0.1:4173/workspace/0123456789abcdef0123456789abcdef/` and sign in with that development account.

The Playwright HTML report is at `frontend/playwright-report/index.html`. `frontend/test-results/` contains JUnit results, milestone screenshots, failure screenshots and failure traces. The CLI prints build, migration and Node test results. Screenshots and traces must contain disposable fixture data only.

## Verify a change

- Before editing, identify the role, navigation path, expected result and relevant gaps in [the feature map](FEATURE_MAP.md). Record acceptance checks at the interface the user will use.
- For a bug fix, reproduce it with a regression test first. Save the failure and confirm it matches the reported symptom. Run the same test after the fix and record the pass. For UI changes, exercise the affected desktop and mobile paths.
- Run the merge check. Record the command, counts and outcome, screenshots for UI paths, changed files, and skipped or unverified behavior in the task handoff and PR. Record screenshots as inapplicable for nonvisual work.
- Update the feature map when observed behavior or coverage changes. A skipped or failing acceptance check leaves the affected behavior unverified and the task open.
- Ask a reviewer other than the author to review every PR, reproduce the affected user journey using fixtures, and check that the evidence matches the latest revision. For bug fixes, the reviewer checks the same regression test failed before the fix and passed after it.

## Search pages

The merge check runs `scripts/test-seo.mjs` with the Pages suites. These tests use the built shells and a mocked API, and cover metadata, markup, prices, 404 and 503 responses, sitemap contents and robots rules.

To check every published service and project against a running backend, start the backend on a disposable database (see the local setup above), then run:

```sh
RENDER_API_ORIGIN=http://127.0.0.1:4000 PAGES_PROXY_SECRET=<64 lowercase hex characters> node scripts/verify-seo-pages.mjs
```

The script reads the built `frontend/dist` shells and exits with a non-zero status when a page or the sitemap fails a check. It issues only read requests.

Before a release, also run Wrangler against the built output, because Pages routing precedence is not covered by these tests:

```sh
npm --prefix frontend run build
npx wrangler pages dev frontend/dist --ip 127.0.0.1 --port 8788 --compatibility-date 2026-12-01
```

Then confirm `/services/plumbing`, a project page, `/sitemap.xml` and `/api/health` respond as described in [SEO setup](SEO_SETUP.md). Also confirm `/te/services/plumbing` and `/hi/services/plumbing` return 404 while those locales are pending review, and that `/te/contact` returns 404 in any state. Record the results with the screenshots or response headers.

The browser check of rendered service pages was run with a temporary harness that is not committed. A Playwright spec should be added in a follow-up.

## Localization, SEO administration and migration checks

Run these with the full merge check. They use isolated databases only.

- Backend, including the locale gate, the locality API and the admin SEO flows: `node --env-file-if-exists=.env --test --test-concurrency=1 test/seo-localization.test.ts test/admin-seo.test.ts`. The admin flow test needs `ADMIN_TEST_EMAIL` and `ADMIN_TEST_PASSWORD`; `verify.mjs` provisions them. Without them the flow test is skipped and reported as such.
- Pages: `node --test scripts/test-seo.mjs`. Covers pending-review 404s, approved localized pages, hreflang and sitemap alternates, the www redirect and the locale Function wiring.
- Migrations: `prisma migrate deploy` on an empty database applies all migrations in order. The seed then runs; running it a second time must not change existing rows.
- Public API smoke test: start the backend against the verified database and check `/api/localities` (32 entries), `/api/settings` (no address), `/api/services/<slug>?locale=te` (404 while the translation is a draft) and `?locale=fr` (400).

Browser checks of the Telugu and Hindi pages are not part of the merge check yet. Run them before a locale is approved in `shared/i18n.js`, following `docs/SEO_SETUP.md` section 5.

## GitHub merge requirements

The workflow runs on pull requests, merge queue groups and pushes. A failed command fails the `verify` job. A repository administrator must configure the protected target branch or ruleset to require pull requests, select the status check emitted by the `Verification` workflow's `verify` job, require at least one approval from someone other than the author, and dismiss stale approvals when the diff changes. Require branches to be up to date before merging, or use a merge queue. Confirm the rule is active before relying on it to prevent merges.

The default suite uses local bundled media and reports the optional storage integration test as skipped. Cloudflare hosting, external apps, real devices and live object storage require separate evidence when a change affects those paths.
