# Ghar One API on AWS Lambda

This branch provides an API-only image for `ap-south-1` (Mumbai). Cloudflare Pages continues to serve the site. The Render baseline uses `scripts/build.sh`, an explicit pre-deploy migration, `npm --prefix backend start`, and `/api/health`. The repository has no Render blueprint or prior Dockerfile. The Lambda image builds the existing Express API on Node 24, generates Prisma Client, and packages Sharp and its Linux native dependencies. The Lambda Web Adapter runs as an extension and forwards to port 8080. Its readiness probe and the container health check use `GET /api/health`, which checks PostgreSQL with `SELECT 1`. Database connectivity is required for cold-start readiness. The image starts the compiled server directly and contains no migration command in its startup path. [AWS Lambda Web Adapter](https://aws.github.io/aws-lambda-web-adapter/)

## Runtime configuration

| Variable | Value |
| --- | --- |
| `DATABASE_URL` | Required. Existing PostgreSQL database and schema, using a Lambda-reachable endpoint with the provider's verified TLS configuration. Inject as a secret. |
| `APP_ORIGIN` | Required. Exact HTTPS origin used by the browser, including the hostname serving the admin workspace. Use the preview origin for a preview deployment. |
| `PAGES_PROXY_SECRET` | Required. A 64-character lowercase hex secret matched on the Pages environment. Use a separate preview secret. |
| `S3_BUCKET`, `S3_REGION` | Existing bucket and its configured region (for example `auto` for R2). Required together for uploads and stored media. |
| `S3_ENDPOINT`, `S3_FORCE_PATH_STYLE` | Preserve the existing S3-compatible endpoint and path-style configuration, if applicable. |
| `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY` | Use the existing S3-compatible credential pair as secrets. For AWS S3, omit them and use the Lambda execution role with bucket permissions. |
| `DATABASE_POOL_MAX` | Defaults to `2` in the image. Size together with Lambda reserved concurrency and the connections already used by Render and any media Worker. |
| `NODE_ENV`, `HOST`, `PORT`, `TRUST_PROXY_HOPS` | Image defaults to `production`, `0.0.0.0`, `8080`, and `0`. Keep these values. |
| `AWS_LWA_PORT`, `AWS_LWA_READINESS_CHECK_PATH`, `AWS_LWA_READINESS_CHECK_MIN_UNHEALTHY_STATUS` | Image defaults to `8080`, `/api/health`, and `400`. |
| `FRONTEND_ORIGIN`, `ADMIN_ORIGIN` | Leave unset for the same-origin Pages deployment. `APP_ORIGIN` supplies the admin origin. |

The existing Prisma PostgreSQL adapter and pool are instantiated once per Node process and reused across warm invocations. If the database is on Render, its private hostname is scoped to Render networking. Use the provider's externally reachable endpoint or a separately established private network route. Verify TLS, firewall rules, and egress to PostgreSQL and object storage from Mumbai before routing traffic. If the database requires source IP allowlisting, arrange controlled egress first. Budget roughly two connections per active execution environment with the default pool, plus warm connections and other clients. Set reserved concurrency against the spare connection budget, and verify the existing schema is current before enabling traffic.

Admin sessions, rate limits, and cache versions are stored in PostgreSQL. Uploads are converted with Sharp and stored in the existing object bucket. The process also has a bounded in-memory cache. Cold starts can discard that cache. The image needs no durable writable filesystem or frontend build. Cloudflare Pages serves the browser assets, and the existing `PUBLIC_MEDIA` binding can handle public media reads.

## Request size and preview gates

The current Express image route accepts up to 8 MiB of raw image data. A buffered Lambda invocation has a 6 MiB request and response limit. Lambda Function URL payloads encode binary bodies in Base64 inside an event, so the practical input ceiling is below 4.5 MiB. Use 4 MiB as a conservative preview budget and allow room for the headers and event envelope. Files above the ingress limit can be rejected before Express or Sharp sees them. Buffered binary responses have the same overhead. Check existing large originals and admin downloads, including public media Worker fallback. If production needs the full current upload range, keep Render serving production until an approved upload design preserves that behavior. [Lambda quotas](https://docs.aws.amazon.com/lambda/latest/dg/gettingstarted-limits.html) · [Function URL event format](https://docs.aws.amazon.com/lambda/latest/dg/urls-invocation.html)

For a later isolated preview, use a buffered Function URL. The current Pages Function sends a shared secret and does not sign AWS requests, so a direct Function URL with this integration needs `NONE` auth. Such a URL is publicly invocable, including requests the application rejects. The application checks the shared secret for API routes, with the direct GET/HEAD health probe exempt. Budget reserved concurrency for both database capacity and origin exposure. Set the **preview** Pages `RENDER_API_ORIGIN` binding to the bare HTTPS Function URL and set its matching `PAGES_PROXY_SECRET`. Keep the preview on a test database and test bucket for write checks. Verify login, reload, logout, an upload and image read, origin rejection, a missing or wrong proxy secret, and a large file on the real preview ingress. Keep the production Pages bindings, DNS, Render service, and storage configuration in place. If a later cutover is approved, retain the prior production Pages origin and secret so rollback can restore the existing upstream.

## ECR commands for a later deployment

Run from the repository root after approval. These commands publish a single x86-64 image to ECR and print the image URI for a separately configured Lambda function. They require the AWS CLI, Docker Buildx and an AWS identity with ECR permissions. Repository creation is a one-time operation. Use a clean checkout of the intended revision for the build tag. [AWS Lambda image requirements](https://docs.aws.amazon.com/lambda/latest/dg/images-create.html) · [ECR authentication and push](https://docs.aws.amazon.com/AmazonECR/latest/userguide/docker-push-ecr-image.html)

```bash
set -euo pipefail
region=ap-south-1
repository=ghar-one-api
account_id="$(aws sts get-caller-identity --region "$region" --query Account --output text)"
registry="$account_id.dkr.ecr.$region.amazonaws.com"
image="$registry/$repository:$(git rev-parse --short=12 HEAD)-amd64"

aws ecr create-repository --region "$region" --repository-name "$repository" \
  --image-tag-mutability IMMUTABLE --image-scanning-configuration scanOnPush=true
aws ecr get-login-password --region "$region" \
  | docker login --username AWS --password-stdin "$registry"
docker buildx build --platform linux/amd64 --provenance=false --sbom=false --load \
  --file backend/Dockerfile.lambda --tag "$image" backend
docker push "$image"
printf '%s\n' "$image"
```

To update an already configured x86-64 preview function, use the published URI from the commands above.

```bash
aws lambda update-function-code --region "$region" \
  --function-name ghar-one-api-preview --image-uri "$image"
aws lambda wait function-updated --region "$region" \
  --function-name ghar-one-api-preview
```

## Local verification

The x86-64 image built with rootless Podman. It served requests with a read-only root filesystem and an unprivileged UID. The packaged adapter handled Function URL v2 events through a local Runtime API emulator. The test ran the Pages proxy against that adapter and covered PostgreSQL readiness and catalogue reads, missing and incorrect proxy secrets, origin checks, login, secure cookie forwarding, authenticated requests, logout, and PNG upload and WebP readback via a local S3-compatible fixture. The backend API, admin, and media suites passed 15 tests. The Pages proxy suite passed seven tests. The fixture database was migrated explicitly before testing.

For a local HTTP smoke test, prepare a mode-0600 environment file outside the build context with a disposable PostgreSQL URL reachable from the container, a test HTTPS browser origin, and a test proxy secret. Prepare the database schema separately. Include test object-storage settings to exercise uploads.

```bash
docker buildx build --platform linux/amd64 --provenance=false --sbom=false --load \
  --file backend/Dockerfile.lambda --tag ghar-one-lambda:local backend
docker run --rm --read-only --user 10001:10001 \
  --env-file /path/to/lambda-local.env -p 127.0.0.1:8080:8080 ghar-one-lambda:local
```

In another terminal, `curl --fail http://127.0.0.1:8080/api/health` should return a healthy response. Requesting `/api/services` directly without the proxy secret should return 403.

The live Lambda ingress, Mumbai-to-database TLS and network path, and existing bucket access still need verification in an isolated AWS preview. No AWS resources or production services were modified during local testing.
