# Ghar One frontend on Cloudflare Pages

Pages builds the existing Vite frontend and serves it from `frontend/dist`. The Pages Function forwards same-origin `/api` requests to the existing Express service on Render. PostgreSQL, admin sessions, rate limits, and private media stay on Render and its current providers.

## Pages project settings

| Setting | Value |
| --- | --- |
| Root directory | Repository root (leave blank) |
| Build system | v3 |
| Framework preset | None |
| Build command | `npm --prefix frontend ci --include=dev && npm --prefix frontend run build` |
| Build output directory | `frontend/dist` |
| Build variables | `NODE_VERSION=24`, `SKIP_DEPENDENCY_INSTALL=1` |
| Functions compatibility date | `2026-12-01` or newer |
| Functions variable | `RENDER_API_ORIGIN` set to the Render service's direct HTTPS origin, with no path or query |
| Functions secret | `PAGES_PROXY_SECRET` set to the same 64-character lowercase hexadecimal value as the private Render environment variable |
| Optional variable | `PUBLIC_SITE_ORIGIN` set to the canonical public origin, such as `https://gharone.in`. Defaults to that value when unset. Used for canonical URLs, the sitemap and structured data. |

Configure the settings in both Pages environments and use distinct secrets and Render services for preview and production. Generate each secret with `openssl rand -hex 32` and store it in the platform secret settings. Remove any old `VITE_API_ORIGIN` build variable. Browser API requests, uploaded media and enquiries all use the website origin. Leave database credentials, S3 credentials, and admin passwords in their existing backend systems. The repo root contains the Pages `functions/` directory. [Pages build configuration](https://developers.cloudflare.com/pages/configuration/build-configuration/) · [Build image settings](https://developers.cloudflare.com/pages/configuration/build-image/) · [Functions bindings](https://developers.cloudflare.com/pages/functions/bindings/)

Set `TRUST_PROXY_HOPS=0` on Render and leave `FRONTEND_ORIGIN` unset for Pages. Render checks the proxy secret before API routing, with direct `GET` and `HEAD` on `/api/health` available for Render's health probe. Express still checks the original browser origin on admin writes and requires a valid admin session for protected routes. Pages rebuilds forwarding headers and sends Cloudflare's visitor IP in an authenticated header. Render uses it for enquiry limits only after checking the secret and validating the IP. Missing or invalid IPs use the socket address. Keep Cloudflare's visitor IP header enabled and confirm distinct client buckets in staging. [Cloudflare visitor IP headers](https://developers.cloudflare.com/fundamentals/reference/http-headers/) · [Express proxy configuration](https://expressjs.com/en/guide/behind-proxies.html)

`_redirects` keeps the existing HTML URLs and rewrites `/services/:slug` to the service detail shell while preserving the requested path, query, and fragment in the browser. This also preserves the admin editor's `/service-detail.html?preview` iframe and the legacy home URL. `_routes.json` invokes Functions for the API, the owner workspace, retired admin URLs, `/services/*`, `/projects/*`, `/te/*` and `/hi/*` (Telugu and Hindi pages, which return 404 until their locale is approved in `shared/i18n.js`), and `/sitemap.xml`. The service, project and localized Functions return crawlable HTML from the live catalogue, and the sitemap is generated from the same data. `functions/_middleware.js` redirects `www.gharone.in` to the apex with a 301 for Function-served paths; the Cloudflare Redirect Rule in [search setup](SEO_SETUP.md) covers every path, including the static home page, and is the control to rely on. The `_redirects` rules that previously sent these paths to the shells were removed, so the Functions answer them. Check the routing with `wrangler pages dev` after changing either file. See [SEO audit](SEO_AUDIT.md) and [search setup](SEO_SETUP.md). Pages middleware returns an uncached HTTP 404 for `/admin`, `/admin.html` and their subpaths before static routing. `_headers` gives fingerprinted Vite assets one year of immutable browser caching. HTML and unversioned public assets use Pages revalidation. API subrequests bypass Cloudflare caching. The proxy permits private browser revalidation for anonymous requests when Render explicitly allows it and sets `no-store` for admin and credentialed requests, responses setting cookies, and other responses. Bypass zone-level caching for `/api` and `/api/*`. [Pages redirects](https://developers.cloudflare.com/pages/configuration/redirects/) · [Pages static caching](https://developers.cloudflare.com/pages/configuration/serving-pages/) · [Functions routing](https://developers.cloudflare.com/pages/functions/routing/)

## Edge cache for service pages (optional, off by default)

`shared/edge-cache.js` can keep the public data behind `/services/<slug>` (and the Telugu and Hindi pages) in each Cloudflare location. A copy is served without waiting for 60 seconds, then served while it is refreshed in the background, and never served once it is 5 minutes old. An admin change to services, projects, settings or localities purges the affected copies everywhere, also when the backend's answer was lost or was a 5xx, because the change may have been saved. It runs only on `gharone.in`: preview deployments, `*.pages.dev` and `www` never read, store or purge.

| Name | Type | Value |
| --- | --- | --- |
| `EDGE_CACHE_ENABLED` | Variable | `true` turns the feature on. Any other value, or none, leaves it off. |
| `CF_PURGE_ZONE_ID` | Secret | The 32-character Zone ID on the `gharone.in` overview page in Cloudflare. |
| `CF_PURGE_API_TOKEN` | Secret | The API token described below. |

Set these only in the **Production** environment, never in Preview, in a `VITE_` variable or in the repository. For local work use the ignored `.dev.vars` file with made-up values.

1. In Cloudflare, open **My Profile → API Tokens → Create Token → Create Custom Token**.
2. Add one permission: **Zone · Cache Purge · Purge**. Under **Zone Resources** choose **Include · Specific zone · gharone.in**. Add nothing else. Set an expiry date if you will renew it.
3. In **Workers & Pages → your Pages project → Settings → Variables and Secrets → Production**, add the token and Zone ID, both encrypted. Leave `EDGE_CACHE_ENABLED` unset.
4. Deploy, then set `EDGE_CACHE_ENABLED` to `true` and redeploy.
5. Check the purge: open a service page twice, save a small edit to that service in the workspace, wait a few seconds and reload the page source. The edit must appear. Repeat from another network if you can. Look for `edge_cache_purge_failed` in the Function logs.

**To turn it off,** remove `EDGE_CACHE_ENABLED` and redeploy. Stored copies are no longer read and expire by themselves. **To replace the token,** create a new one, update the secret, redeploy, then delete the old token.

| Log event | Meaning |
| --- | --- |
| `edge_cache_purge_failed`, `not_configured` | The token or Zone ID is missing or malformed. |
| `edge_cache_purge_failed`, `request_failed` | `status` 401 or 403: the token is wrong or lacks permission. 429: too many purges. 0: no answer. Copies still expire within 5 minutes. |
| `edge_cache_refresh_failed` | A background refresh failed. The copy keeps its real age. |
| `edge_cache_store_failed` | The location's cache could not be written. The page was still served. |

Changes made directly in the database or by a script do not purge. They appear after the next background refresh, or within 5 minutes.

## Owner workspace URL

1. Run `openssl rand -hex 16` locally and save the output in your password manager. This is the random part of the new address.
2. In Cloudflare, open **Workers & Pages → your Pages project → Settings → Variables and Secrets**. Select **Production**, click **Add**, and enter `ADMIN_ROUTE` as the name and the generated text as the value. Select **Encrypt** (Secret) and save. Use a separate value for **Preview** if owners need access there. An unset or invalid value leaves the workspace closed. The value is the lowercase hexadecimal text alone. [Cloudflare Pages secrets](https://developers.cloudflare.com/pages/functions/bindings/#secrets)
3. Deploy the branch with the workspace Function. After future edits to the secret, redeploy the current source from **Deployments**. Open `https://<your-domain>/workspace/<secret>/` with the final slash and sign in. Check that the previous URL, `/admin.html`, and the new path with `index.html` appended all return 404.
4. Bypass zone caching for `/workspace/*`, `/admin`, `/admin.html` and their subpaths. If a retired URL shows an older page with `CF-Cache-Status: HIT` after redeploying, purge that cached URL through Cloudflare if the hostname is on a zone you manage. The Function sends `no-store` and `noindex` and keeps the path out of application logs and referrers. Exclude workspace request URLs from any Cloudflare request or invocation log collection and exports. Restrict older deployment URLs as well, since a deployment-specific URL may still run the version it was built with. [Cloudflare invocation logs](https://developers.cloudflare.com/workers/observability/logs/workers-logs/#invocation-logs)

Cloudflare checks the address at request time. The frontend build contains the workspace's JavaScript and CSS with no standalone admin HTML page and no secret. Authentication and permissions are enforced by the existing API. For local Pages development, add a disposable `ADMIN_ROUTE` value to the ignored `.dev.vars` file and use the Wrangler command below. The plain Vite server serves customer pages.

## Review and cutover

1. Set the preview `RENDER_API_ORIGIN` to a staging Render service with disposable PostgreSQL and private test storage. Set that backend's `APP_ORIGIN` to the exact HTTPS preview origin you open. Use a stable preview alias if previews regenerate. Express checks the original browser `Origin` on admin writes. Production admin cookies are host-only, Secure, HttpOnly and SameSite=Strict.
2. Verify the HTML entries, published and missing services, the admin workspace and preview iframe, public and private media, and an enquiry against staging. Verify that two Lambda instances using the same Supabase database and schema share one sign-in delay for a client after repeated failures, and that a correct sign-in from another client still succeeds. Use a disposable staging database because this test temporarily delays sign-in. Confirm direct Render access to the API returns `403` except for the health probe, and admin writes through Pages reject an invalid or missing origin. Check anonymous conditional responses, authenticated `no-store` responses, and distinct enquiry rate-limit buckets.
3. After approval, attach the existing frontend hostname to Pages. Use the direct Render service origin as the production proxy target. Keep `APP_ORIGIN` on Render set to the exact public frontend HTTPS origin. If the site currently uses a Render-owned hostname, agree on a new public hostname first. Check that the Render release supplies the current API contract and supports the proxy secret. Coordinate activation of the Render secret with frontend cutover because it blocks the old frontend's direct API calls. Use parallel Render instances if an uninterrupted transition is required.
4. Keep the Render combined build available for rollback. Restore the previous frontend DNS target and remove the Pages proxy secret from the backend serving that restored frontend. Restore the prior `APP_ORIGIN` if the canonical hostname changed.

### Diagnose `502 API_UNAVAILABLE`

Open the affected deployment's Functions logs and look for `pages_api_unavailable`. The event contains a reason code and, for a redirect, an HTTP status. [Pages Functions logging](https://developers.cloudflare.com/pages/functions/debugging-and-logging/)

| Reason | Check |
| --- | --- |
| `render_origin_missing`, `render_origin_invalid_url`, `render_origin_not_bare`, `render_origin_matches_pages`, `render_origin_not_https` | Set `RENDER_API_ORIGIN` in the affected Pages runtime environment to the direct Render HTTPS origin, such as `https://design-1-nsoc.onrender.com`. Use the bare origin without an API path, query, fragment or credentials. |
| `proxy_secret_missing`, `proxy_secret_invalid_format` | Set `PAGES_PROXY_SECRET` as a Pages runtime secret in the affected environment. Use the same 64 lowercase hexadecimal characters as Render, with no quotes or whitespace in the value. |
| `upstream_request_failed`, `upstream_fetch_failed`, `upstream_response_failed` | Compare Pages and Render logs for the request. These codes identify request construction, the Fetch call, or response handling respectively. For a Fetch failure, check Render reachability and TLS from the Pages environment. |
| `upstream_redirect` | Check the logged status and verify the configured Render API endpoint responds directly. The proxy does not follow redirects carrying credentials. |
| `public_media_fetch_failed` | Check the optional `PUBLIC_MEDIA` service binding and its Worker logs. This path is limited to public media reads. |

A `403 PROXY_REQUIRED` from a catalogue request through Pages means Render rejected the proxy credential. Render's direct `/api/health` probe is exempt from that check, so verify both health and catalogue after any approved configuration change.

For local verification, build from the repository root and point Wrangler to a disposable backend. Put `RENDER_API_ORIGIN=http://127.0.0.1:4000` and the local `PAGES_PROXY_SECRET` in the ignored root `.dev.vars` file. On the local backend, use the same secret, `TRUST_PROXY_HOPS=0`, and `ADMIN_ORIGIN=http://127.0.0.1:8788` if `APP_ORIGIN` is unset.

```sh
npm --prefix frontend run build
node --test scripts/test-pages-proxy.mjs scripts/test-pages-workspace.mjs
npx wrangler pages dev frontend/dist --ip 127.0.0.1 --port 8788 --compatibility-date 2026-12-01
```

### Confirm the sitemap and robots after a deploy

Production was found serving the static "Page not found" page for `/sitemap.xml`, with the pre-SEO service shell (no canonical link, no structured data). That means the live deployment did not include the Pages Functions or the current `_routes.json`. After any deploy, check the live site:

```sh
curl -sI https://gharone.in/sitemap.xml        # expect 200, content-type application/xml
curl -s https://gharone.in/sitemap.xml | head -3   # expect <?xml ...> and <urlset ...>
curl -s https://gharone.in/robots.txt | grep Sitemap  # expect Sitemap: https://gharone.in/sitemap.xml
curl -s https://gharone.in/services/plumbing | grep -o 'rel="canonical"[^>]*'
```

A `503 Temporarily unavailable` from the sitemap means the Function cannot reach the API; check `RENDER_API_ORIGIN` and `PAGES_PROXY_SECRET` in the Pages runtime environment. A `404` with the static page means the Function is not deployed. If the zone's Cloudflare managed robots.txt setting is on, it can replace the repository's `robots.txt`; the production file currently carries Cloudflare's content-signals text and no `Sitemap:` line.

## Backend migration blockers

See [Workers storage setup and migration checks](cloudflare-storage.md) for the separate public media Worker, its Hyperdrive and private R2 bindings, and the backup and restore procedure.

| Dependency | Work needed for a later backend migration |
| --- | --- |
| Express and the Node server entry point | Port the listener and process lifecycle to a Workers request handler or supported Node HTTP bridge. Review filesystem-backed serving and proxy trust separately. |
| Prisma, `@prisma/adapter-pg`, and Render PostgreSQL | Verify the generated Prisma client and adapter in Workers, arrange a reachable private database path or Hyperdrive, and validate connection handling, transactions, and database-backed sessions and rate limits. Keep migrations in a separate release step. |
| `sharp` and libvips | Native image processing cannot be copied into Pages Functions as-is. Keep it on Node or reimplement WebP conversion, dimension limits, metadata stripping, and variants with a supported image service. |
| AWS SDK and private S3 media | Verify endpoint reachability, private credentials/bindings, buffered upload limits, and authorization for public and private media before moving traffic. |

[Workers Node.js compatibility](https://developers.cloudflare.com/workers/runtime-apis/nodejs/) · [Prisma and Hyperdrive](https://developers.cloudflare.com/hyperdrive/examples/connect-to-postgres/postgres-drivers-and-libraries/prisma-orm/)
