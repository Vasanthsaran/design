# Ghar One

Ghar One serves the React home page at `/`, service and project directories at `/services.html` and `/projects.html`, and individual pages at `/services/:slug` and `/projects/:slug`. The pages read published content from PostgreSQL through the API. The repository-root Vercel build serves these same React pages.

## Repository layout

- `frontend/` contains React pages, the admin workspace, and public website assets.
- `backend/` contains Express routes, application logic, and the Prisma schema and migrations.
- `scripts/` contains the repository-wide build script used by Render.
- `legacy-static/` contains reference HTML, CSS, and featured work photos. It shares the service photos in `frontend/public`. Render and Vercel serve the React build.

## Local development

See the [verification guide](docs/VERIFICATION.md) for the merge check, fixture database and local owner workspace. The [feature map](docs/FEATURE_MAP.md) tracks coverage by user journey.

Use Node.js 24 LTS and a running PostgreSQL server. Create a dedicated development database and a role that can create tables in its schema.

Run these commands from the repository root.

```sh
npm --prefix frontend ci
npm --prefix backend ci
cp backend/.env.example backend/.env
```

Set `DATABASE_URL` in `backend/.env` to the connection URI for your development database. Keep any credentials in that ignored file or your shell environment. The API defaults to `127.0.0.1:4000`.

Run these commands from the repository root.

```sh
npm --prefix backend run build
npm --prefix backend run db:migrate
npm --prefix backend run db:seed
npm --prefix backend run dev
```

In another terminal, run `npm --prefix frontend run dev` from the repository root and open the URL printed by Vite. Vite forwards `/api` to the local API in dev and preview. If you change the API address, copy `.env.example` to `.env` in `frontend/` and set `API_PROXY_TARGET`. You can check the database connection through `/api/health`.

## API and database

| Endpoint | Response data |
| --- | --- |
| `GET /api/health` | Database readiness. Returns HTTP 503 if PostgreSQL is unavailable. |
| `GET /api/catalogue?include=services,projects` | Published lists keyed by name. Request `services`, `projects`, or both. The existing list endpoints remain available. |
| `GET /api/services` | Published services ordered by position and slug. |
| `GET /api/services/:slug` | One published service. Invalid slugs return HTTP 400 and missing services return HTTP 404. |
| `GET /api/projects` | Published completed projects ordered by position and slug. Projects without a cover can appear in the directory; Recent Work requires a cover. |
| `GET /api/projects/:slug` | One published completed project, including its description and published related services. Invalid slugs return HTTP 400 and missing projects return HTTP 404. |
| `PUT /api/admin/projects/:id` | Update a project. Send only `{ "status": "draft" }` to unpublish it without editing its other fields. |
| `DELETE /api/admin/projects/:id` | Delete a project and its service links while retaining its media library assets. |
| `POST /api/services/:slug/enquiries` | Creates a receipt for a published service. Retrying the same submission UUID and details is safe. |
| `GET /api/admin/services` | All services, cover references, pending drafts and archive status. |
| `POST /api/admin/services` | Create a service. Set `published` to control visibility. |
| `PUT /api/admin/services/:id` | Save or publish a service by UUID. Set `saveDraft: true` to keep any published page live while saving edits. For a status change, send only `action` (`unpublish`, `archive` or `restore`) and the current `revision`. |
| `PUT /api/admin/services/order` | Reorder the catalogue. Send the previous and new lists of service UUIDs as `previousIds` and `ids`. |
| `GET /api/admin/session` | Admin identity and the current admin cache version in the `X-Cache-Version` header. |

Successful JSON responses use `{ "success": true, "data": ... }`. Errors use `{ "success": false, "error": { "code": "...", "message": "...", "requestId": "..." } }`. The response also carries `X-Request-Id` for correlation with JSON logs. The API logs request metadata without request bodies or headers.

The public responses include `slug` and the database UUID as `serviceId`. The legacy `id` field still contains the slug. Details include ordered `process` and `faqs` arrays of two-string pairs and published related services. Admin writes accept `process`, `faqs`, and `relatedSlugs`. Omitted fields keep their current values on updates. Send an empty array to clear a field.

Service JSON and uploaded public images use browser revalidation. Public settings and service data are cached in the browser by PostgreSQL cache version. Service pages can display previously published content from the local cache immediately while the server version is checked in the background. The admin workspace caches read-only API data in memory for the signed-in session. Both check for changes on navigation, focus and every minute while visible. Database triggers advance the relevant versions transactionally, so API query caches and browser entries become obsolete after a committed edit or enquiry. Successful browser writes also notify other tabs immediately. The API checks current publication and media visibility before returning a conditional `304`. Preserve this cache policy at the proxy. Authenticated responses, enquiry submissions and API errors use `no-store`. Express caches only fingerprinted build assets as immutable. The service HTML shell renders a missing state when its detail API returns `404`, including after a direct navigation or refresh.

Deploy the cache-version migration before the backend. Deploy the backend and admin frontend together when changing these routes. The public `/api/cache-version` and authenticated `/api/admin/session` endpoints always return the current version. Run the browser cache tests with `node --test frontend/test/resource-cache.test.mjs`.

The backend separates routing, controllers, services, middleware, configuration, and database access under `backend/src`. The Prisma schema and SQL migrations in `backend/prisma` cover admins, projects, services, their ordered media, enquiries, business settings, and media assets. Run `db:seed` on a fresh database to add the ten catalogue services and their image references. For an existing database, deploy the migrations. The service page migration backfills detail content for the original slugs, updates copy only where it still matches the original seed, and adds the two previously bundled services to existing published catalogues. Conflicting slugs keep their existing records and publication status.

Run `APP_ORIGIN=https://site.example FRONTEND_ORIGIN=https://frontend.example npm --prefix backend test` against a freshly migrated and seeded development database. The integration checks cover canonical page redirects, admin origin checks, readiness, catalogue order and content, validation, 404 responses, and CORS.

## Media storage

The server-side storage service supports putting, reading, and deleting objects via the AWS SDK. In `backend/.env`, set `S3_BUCKET` and `S3_REGION` to configure an existing bucket. For S3-compatible providers, set `S3_ENDPOINT` and enable `S3_FORCE_PATH_STYLE=true` if the provider requires path-style addressing. Use a private bucket and credentials from the AWS SDK credential chain, such as a workload role or the `AWS_*` settings in the example. Scope access to the bucket and the object operations needed.

The seeded catalogue references WebP files under `frontend/public/service-photos`. When S3 storage is configured, the admin workspace accepts JPEG, PNG and WebP uploads up to 8 MB and 32 megapixels. New uploads store a static WebP up to 2560 pixels on either side and strip embedded metadata. Public cards and galleries request smaller variants. Image processing has a bounded queue per server process. Private media uses the authenticated admin endpoint and objects stay in the private bucket.

Run `npm --prefix backend run media:convert-webp` with the deployment's database and S3 settings to convert existing JPEG and PNG uploads. The command preserves media IDs and image URLs, keeps the original S3 objects as backups, and skips images already converted. It can be rerun after a failure.

## Deployment

### Cloudflare Pages frontend

See [Cloudflare Pages setup and cutover checks](docs/cloudflare-pages.md) for the static build, same-origin API proxy to Render, preview configuration, and backend migration blockers.

### Render

Create a Node Web Service with the following settings. Express serves the built React pages and the API on the same HTTPS origin.

| Setting | Value |
| --- | --- |
| Root Directory | Leave blank (repository root) |
| Build Command | `bash scripts/build.sh` |
| Pre-Deploy Command | `npm --prefix backend run db:migrate` |
| Start Command | `npm --prefix backend start` |
| Health Check Path | `/api/health` |

If you already have a Render service, update its settings to match the table. Keep your existing database URL and credentials.

Set `DATABASE_URL` to the existing database connection URL. For Render Postgres in the same region, use its internal URL. Set `HOST=0.0.0.0`, `NODE_ENV=production`, `NODE_VERSION=24.x`, and `APP_ORIGIN` to the intended public HTTPS origin, such as `https://www.example.com`. Render supplies `PORT`. For a combined Render deployment, leave `FRONTEND_ORIGIN` and `PAGES_PROXY_SECRET` unset. Store the database URI and storage credentials in the backend service's secret environment. Frontend `VITE_*` values are public build inputs.

Add and verify the domain in Render before pointing `APP_ORIGIN` at it. Use the exact hostname registered as the custom domain, since Render can redirect between the apex and `www` hostnames. Express redirects page requests from alternate hosts to `APP_ORIGIN` and preserves the path and query. API routes and the health check remain available at their requested endpoint. If you run your own reverse proxy, preserve the browser's `Host` header. [Render custom domains](https://render.com/docs/custom-domains).

On Render Free, append `&& npm --prefix backend run db:migrate` to the build command. Seed once only if starting with an empty database and you want the starter services. Use the same HTTPS origin for the site and the owner workspace.

### Separate frontend and API hosts

Build the React app and serve `frontend/dist`. Configure the host to internally rewrite `/services/:slug` to `/service-detail.html` and `/projects/:slug` to `/project-detail.html` while keeping the requested URL in the browser. Vite dev and preview, Cloudflare Pages, and the repository-root Vercel configuration include these rewrites. Proxy `/api` to Express from the frontend origin. The Cloudflare Pages Function in this repository provides that proxy for Pages.

Build the backend with dev dependencies available for Prisma generation and TypeScript compilation. Apply migrations as a separate release step, then start the compiled server with `npm --prefix backend start`. Seed an empty deployment database once if it should start with the existing catalogue. The compiled server accepts runtime environment variables, supports `HOST=0.0.0.0` for a container, and handles termination signals. Use `/api/health` for container readiness.

### Release and rollback

1. Take a PostgreSQL snapshot or `pg_dump -Fc` backup and confirm it restores into a separate database. Confirm bucket access and object backup or versioning. Rehearse the release on a staging copy using a private staging bucket.
2. Build with `bash scripts/build.sh`, apply `npm --prefix backend run db:migrate`, and check migration status with `(cd backend && npx prisma migrate status)`. The service media and enquiry migrations add nullable fields, relations, and indexes. They preserve existing rows and can lock affected tables during the pre-deploy step, so measure that step on the staging copy before choosing the release window.
3. Smoke-test `/api/health`, `/services.html`, and a published service link over HTTPS. Verify direct navigation and refresh. In staging, upload an image and confirm it survives an app restart, publish a service and check that its image loads, submit an enquiry and confirm it reaches the admin queue, then archive the test service and confirm public detail and media are unavailable. A healthy database check alone does not establish bucket access.
4. On an application regression, roll back the application and retain the additive schema. The previous release can still read the original catalogue after these migrations. Pause admin edits to service drafts and project associations while serving the old release because it lacks the current gallery and association workflow. If a migration fails, inspect which statements completed, recover and verify the failed migration state on a copy, then use Prisma's recovery procedure before retrying. Restore the pre-release database and bucket backups into separate resources if schema recovery is needed, and reconcile writes after the snapshot before switching traffic. [Prisma migration recovery](https://www.prisma.io/docs/orm/v7/prisma-migrate/workflows/patching-and-hotfixing) and [Render deploys](https://render.com/docs/deploys).

## Admin workspace

After building the backend and applying migrations, provision the first super admin from a terminal on the server. From the repository root, enter the owner’s real email and a unique password of at least 15 characters. The password prompt hides input, and the command passes the password through standard input.

```bash
read -rp 'Admin email: ' ghardone_admin_email
read -rsp 'Admin password: ' ghardone_admin_password; printf '\n'
printf '%s' "$ghardone_admin_password" | npm --prefix backend run admin:create -- "$ghardone_admin_email"
unset ghardone_admin_password ghardone_admin_email
```

Set the [Cloudflare Pages workspace secret](docs/cloudflare-pages.md#owner-workspace-url) and open `/workspace/<secret>/` on your Pages domain. Sign in, then use the sidebar to edit projects and services, upload and select cover images, review enquiries, or change the business details shown on the home page. Dashboard counters come from PostgreSQL. Published, draft, and upcoming project totals are mutually exclusive. Recent activity records successful sign-ins, sign-outs, and workspace changes.

Cloudflare Pages serves the owner workspace and proxies `/api/admin` on the same origin. In production, set `NODE_ENV=production` and use the exact HTTPS origin in `APP_ORIGIN`. Express uses `ADMIN_ORIGIN` as the admin-only fallback when `APP_ORIGIN` is unset. For a custom local port, set `ADMIN_ORIGIN` to the exact loopback URL. Publish the React build through a server configured to reach the Express API.

In **Services**, use the arrows to reorder the catalogue. Open a service to replace its cover, edit its content, or preview the page with your current edits. **Save draft** keeps the current public version live. **Publish** updates the home page, directory and service page. Renaming a service keeps its address. Unpublishing takes the page offline, and archiving also moves the service out of the main catalogue. Archived services can be restored as drafts.

Sessions expire after eight hours and signing out revokes the session in PostgreSQL. The database stores a token hash while the browser receives an HTTP-only, SameSite cookie. Production cookies require HTTPS. The API also checks the origin of writes and delays further sign-ins from a client after repeated failures. The delay starts after the third failure, doubles with each failure and is capped at 15 minutes. A successful sign-in clears that client's failures, and other clients are not affected. Keep the bootstrap command and database access restricted to deployment operators.

Use Related services in the project editor to place a published completed project on one or more service pages. The homepage shows up to four published completed projects with available uploaded cover photos. Choose a cover from the media library or upload one directly in the project editor. In the service editor, add uploaded photographs from the media library or upload them directly, then set their order, captions and alternative text. Gallery edits on a live service stay in its draft until published. Media uploads accept JPEG, PNG and WebP up to 8 MB and save them as WebP. Uploaded images stay private until used on a published service or as a cover for a published completed project.

Enquiries submitted from a service page appear in **Enquiries** with the selected service, one reply method, the project description and a record of permission to reply. Use **Filter by service** to narrow the queue. Legacy enquiries retain the fields they originally contained. The public API returns a receipt without customer details. The PostgreSQL rate limit allows eight enquiries per client per 10 minutes and 600 across all clients in the same window. It applies across app replicas, as does the sign-in delay. If the API runs behind a trusted reverse proxy, verify how it sanitizes forwarded addresses and set `TRUST_PROXY_HOPS` to the actual fixed hop count. The default uses the direct peer address, so visitors behind the same ingress can share a limit. Use the deployment ingress to limit aggregate public traffic when load requires it. [Express proxy guidance](https://expressjs.com/en/guide/behind-proxies.html).

In the owner workspace, open **Settings** to enter the approved legal name, address, public contact details, and a monitored privacy requests email. Add the approved grievance contact and email where applicable. The footer shows the reviewed business details after they are saved. See the [pre-launch privacy audit](PRIVACY-AUDIT.md) for open launch items.

### Admin integration check

On a disposable, migrated and seeded database with a CLI-provisioned test admin, set `ADMIN_TEST_EMAIL` and `ADMIN_TEST_PASSWORD` and run `npm --prefix backend run test:admin`. Use a loopback HTTP admin origin or set `ADMIN_ORIGIN` to the test origin. The suite covers sign-in, service editing, draft isolation, publishing, catalogue order, archiving and restoring, stable page addresses, validation, linked projects and enquiry management. To enable the upload and media checks, configure the test server with a private, disposable S3 bucket or test endpoint. Those checks write and remove their own fixtures and verify media visibility before publishing and after archiving.
