# Singapore Lambda staging plan (documentation only)

Status: **planned, not run.** Nothing in this plan has been created, migrated or deployed. Each step that changes
AWS, the database or Cloudflare needs separate approval.

## Why this is being considered

- The production API runs in AWS Lambda `gharone-backend` in **ap-south-1 (Mumbai)**.
- The database is Supabase, on the pooler host `aws-1-ap-southeast-1.pooler.supabase.com`, so it is in **ap-southeast-1
  (Singapore)**. Every database round trip from Mumbai therefore crosses regions.
- Measured from India on the live site: a static file takes about 350–410 ms to first byte, and the public API about
  700–800 ms, so the API adds roughly 400 ms. The Lambda handler itself takes a median of about 69 ms (p90 about 416 ms).
  The gap is mostly network and platform overhead, and part of it may be the cross-region database hop. That has not
  been measured separately.
- Cloudflare responses from this network were served from the Singapore and Tokyo points of presence, so Singapore may be
  closer to the Cloudflare hop. This is a hypothesis, not a measurement.

**Singapore is not assumed to be faster.** The test below must show it.

## What is measured, and what must be measured

| Quantity | How it is measured | Already known |
|---|---|---|
| Time to first byte from India, cold and warm | Interleaved requests from at least two Indian networks | Partly (live, from one network) |
| Lambda handler duration | CloudWatch `Duration`, `Init Duration` from each function | Mumbai only: median 69 ms, p90 416 ms |
| Cold-start rate and init time | CloudWatch `Init Duration` on fresh containers | Mumbai only: 2.2% cold, init 1.2–8.3 s |
| Database query time | Timing around the public query in the handler, both regions | Not measured |
| Edge point of presence | `cf-ray` suffix on each response | SIN and NRT seen |

## Staging design

1. **Compute:** a second function, `gharone-backend-staging`, in ap-southeast-1, built from the same
   `backend/Dockerfile.lambda` image. Same memory (512 MB) and timeout (30 s) as production. No provisioned concurrency,
   which would cost money.
2. **Database:** **not** the production database. Options, each needing approval:
   a. a read-only role on a copy or replica in Singapore (a database change, so it needs approval), or
   b. a separate, disposable Supabase project in Singapore seeded from the public catalogue (new paid infrastructure, so it
      needs approval).
   Staging must never write to production data. The staging function must not be reachable from the public site.
3. **Access:** the staging function URL is tested with the staging proxy secret only. The production secret is never used
   or copied.
4. **Cache behaviour:** staging runs with the same version-header and freshness logic as production, so the comparison
   reflects the real API.

## Test procedure

1. Deploy the same commit to both functions, and confirm the response shape and headers match.
2. From each Indian network, run 20 interleaved rounds of: cold request (new connection), warm request, for
   `/api/cache-version`, `/api/health` and `/api/services/<slug>`. Record time to first byte and total time.
3. Run a cold-start test: force 10 new containers on each function (by changing config) and record init time.
4. Pull CloudWatch `Duration` and `Init Duration` for both functions over the same window.
5. Record the Cloudflare point of presence for each request.
6. Delete the staging function and any staging database when the test ends, and confirm no ongoing charges.

## Decision rule

Move production to Singapore **only if all of the following hold:**

- median time to first byte for the public service API improves by at least 100 ms from two or more Indian networks,
  with ranges that do not overlap on the cold path;
- handler duration and cold-start rate are not worse;
- there are no errors or security-header differences;
- the database query time is measurably lower.

Otherwise keep Mumbai and record the measurements.

## Risks and costs

- **Risk to Indian visitors:** Cloudflare may serve Indian visitors from a point of presence in India, where Mumbai is closer.
  The test must include that case, not only the points of presence seen from one network.
- **Risk to the Pages proxy:** production traffic depends on the origin URL configured in Cloudflare Pages. Changing it is a
  production settings change and needs approval, with a tested rollback to the Mumbai URL.
- **Risk to data:** staging must not touch production data. Any database role or copy needs approval first.
- **Risk to operations:** a second region doubles what must be monitored and deployed.
- **Cost:** Lambda charges for the staging invocations, which are small. A new database project would add cost. No
  provisioned concurrency.

## Rollback

- Before any switch: keep the Mumbai function unchanged and tested.
- To roll back a switch: restore the Mumbai origin in the Cloudflare Pages configuration. That is a settings change and
  needs approval at the time.
- Delete the staging function and its database after the test.
