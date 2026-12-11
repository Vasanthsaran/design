# Ghar One

Ghar One serves the React home page at `/`, the service directory at `/services.html`, and service details at `/services/:slug`. The pages read published service content from PostgreSQL through the API. The repository-root Vercel build serves these same React pages.

## Repository layout

- `frontend/` contains React pages, the admin workspace, and public website assets.
- `backend/` contains Express routes, application logic, and the Prisma schema and migrations.
- `scripts/` contains the repository-wide build script used by Render.
- `legacy-static/` contains reference HTML, CSS, and featured work photos. It shares the service photos in `frontend/public`. Render and Vercel serve the React build.

## Local development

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
| `GET /api/services` | Published services ordered by position and slug. |
| `GET /api/services/:slug` | One published service. Invalid slugs return HTTP 400 and missing services return HTTP 404. |
| `GET /api/admin/services` | All services, cover references, pending drafts and archive status. |
| `POST /api/admin/services` | Create a service. Set `published` to control visibility. |
| `PUT /api/admin/services/:id` | Save or publish a service by UUID. Set `saveDraft: true` to keep any published page live while saving edits. |
| `PUT /api/admin/services/order` | Reorder the catalogue. Send the previous and new lists of service UUIDs as `previousIds` and `ids`. |
| `PATCH /api/admin/services/:id/status` | Send `action` (`unpublish`, `archive` or `restore`) and the current `revision`. |

Successful JSON responses use `{ "success": true, "data": ... }`. Errors use `{ "success": false, "error": { "code": "...", "message": "...", "requestId": "..." } }`. The response also carries `X-Request-Id` for correlation with JSON logs. The API logs request metadata without request bodies or headers.

The public responses include `slug` and the database UUID as `serviceId`. The legacy `id` field still contains the slug. Details include ordered `process` and `faqs` arrays of two-string pairs and published related services. Admin writes accept `process`, `faqs`, and `relatedSlugs`. Omitted fields keep their current values on updates. Send an empty array to clear a field.

The backend separates routing, controllers, services, middleware, configuration, and database access under `backend/src`. The Prisma schema and SQL migrations in `backend/prisma` cover admins, projects, services, their ordered media, enquiries, business settings, and media assets. Run `db:seed` on a fresh database to add the ten catalogue services and their image references. For an existing database, deploy the migrations. The service page migration backfills detail content for the original slugs, updates copy only where it still matches the original seed, and adds the two previously bundled services to existing published catalogues. Conflicting slugs keep their existing records and publication status.

Run `FRONTEND_ORIGIN=https://frontend.example npm --prefix backend test` against a freshly migrated and seeded development database. The integration checks cover readiness, catalogue order and content, validation, 404 responses, and CORS.

## Media storage

The server-side storage service supports putting, reading, and deleting objects via the AWS SDK. In `backend/.env`, set `S3_BUCKET` and `S3_REGION` to configure an existing bucket. For S3-compatible providers, set `S3_ENDPOINT` and enable `S3_FORCE_PATH_STYLE=true` if the provider requires path-style addressing. Use a private bucket and credentials from the AWS SDK credential chain, such as a workload role or the `AWS_*` settings in the example. Scope access to the bucket and the object operations needed.

The seeded catalogue references WebP files under `frontend/public/service-photos`. When S3 storage is configured, the admin workspace accepts JPEG, PNG and WebP uploads up to 8 MB and stores them as WebP.

Run `npm --prefix backend run media:convert-webp` with the deployment's database and S3 settings to convert existing JPEG and PNG uploads. The command preserves media IDs and image URLs, keeps the original S3 objects as backups, and skips images already converted. It can be rerun after a failure.

## Deployment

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

Set `DATABASE_URL` to the existing database connection URL. For Render Postgres in the same region, use its internal URL. Set `HOST=0.0.0.0`, `NODE_ENV=production`, `NODE_VERSION=24.x`, and `ADMIN_ORIGIN` to the exact public HTTPS origin, such as `https://your-service.onrender.com`. Render supplies `PORT`. Leave `FRONTEND_ORIGIN` and `VITE_API_ORIGIN` unset for this setup.

On Render Free, append `&& npm --prefix backend run db:migrate` to the build command. Seed once only if starting with an empty database and you want the starter services. Use the same HTTPS origin for the site and `/admin.html`.

### Separate frontend and API hosts

Build the React app and serve `frontend/dist`. Configure the host to internally rewrite `/services/:slug` to `/service-detail.html` while keeping the requested URL in the browser. Vite dev and preview and the repository-root Vercel configuration include this rewrite. Route `/api` to Express when both apps share an origin. For separate origins, including a Vercel frontend with an independently hosted backend, set `VITE_API_ORIGIN` before building React and set `FRONTEND_ORIGIN` on Express to the public frontend origin.

Build the backend with dev dependencies available for Prisma generation and TypeScript compilation. Apply migrations as a separate release step, then start the compiled server with `npm --prefix backend start`. Seed an empty deployment database once if it should start with the existing catalogue. The compiled server accepts runtime environment variables, supports `HOST=0.0.0.0` for a container, and handles termination signals. Use `/api/health` for container readiness.

## Admin workspace

After building the backend and applying migrations, provision the first super admin from a terminal on the server. From the repository root, enter the owner’s real email and a unique password of at least 15 characters. The password prompt hides input, and the command passes the password through standard input.

```bash
read -rp 'Admin email: ' ghardone_admin_email
read -rsp 'Admin password: ' ghardone_admin_password; printf '\n'
printf '%s' "$ghardone_admin_password" | npm --prefix backend run admin:create -- "$ghardone_admin_email"
unset ghardone_admin_password ghardone_admin_email
```

Open `http://localhost:5173/admin.html` with Vite running. Sign in, then use the sidebar to edit projects and services, upload and select cover images, review enquiries, or change the business details shown on the home page. Dashboard counters come from PostgreSQL. Published, draft, and upcoming project totals are mutually exclusive. Recent activity records successful sign-ins, sign-outs, and workspace changes.

Serve `admin.html` and proxy `/api/admin` on the same origin. For production, set `NODE_ENV=production` and `ADMIN_ORIGIN` to the exact HTTPS origin, with no trailing slash. Admin calls use that same origin even when the public API uses `VITE_API_ORIGIN`. For a custom local port, set `ADMIN_ORIGIN` to the exact loopback URL. Publish the React build through a server configured to reach the Express API.

In **Services**, use the arrows to reorder the catalogue. Open a service to replace its cover, edit its content, or preview the page with your current edits. **Save draft** keeps the current public version live. **Publish** updates the home page, directory and service page. Renaming a service keeps its address. Unpublishing takes the page offline, and archiving also moves the service out of the main catalogue. Archived services can be restored as drafts.

Sessions expire after eight hours and signing out revokes the session in PostgreSQL. The database stores a token hash while the browser receives an HTTP-only, SameSite cookie. Production cookies require HTTPS. The API also checks the origin of writes and limits the shared sign-in budget to eight attempts per five minutes. Keep the bootstrap command and database access restricted to deployment operators.

Project status is managed in the admin workspace. The public site continues to use phone and email contact links, and the Enquiries screen works with existing database records. Media uploads accept JPEG, PNG and WebP up to 8 MB. Unattached uploads stay private. Images attached to published services are served through the public media endpoint.

### Admin integration check

On a disposable, migrated and seeded database with a CLI-provisioned test admin, set `ADMIN_TEST_EMAIL` and `ADMIN_TEST_PASSWORD` and run `npm --prefix backend run test:admin`. Use a loopback HTTP admin origin or set `ADMIN_ORIGIN` to the test origin. The test covers sign-in, service editing, draft isolation, publishing, catalogue order, archiving and restoring, stable page addresses, validation, related service visibility, and sign-out.
