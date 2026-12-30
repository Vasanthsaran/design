import { z } from 'zod'

const httpUrl = z.url({ protocol: /^https?$/ })
const browserOrigin = httpUrl.refine((value) => {
  const url = new URL(value)
  return url.href === `${url.origin}/` && (url.protocol === 'https:' || ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname))
}, 'Use an HTTPS origin or a loopback HTTP origin').transform((value) => new URL(value).origin)
const schema = z.object({
  DATABASE_URL: z.url({ protocol: /^(postgres|postgresql)$/ }),
  // Connections this process may hold. Unset keeps the driver's default of 10.
  DATABASE_POOL_MAX: z.coerce.number().int().min(1).optional(),
  HOST: z.string().min(1).default('127.0.0.1'),
  PORT: z.coerce.number().int().min(1).max(65535).default(4000),
  APP_ORIGIN: browserOrigin.optional(),
  ADMIN_ORIGIN: browserOrigin.optional(),
  FRONTEND_ORIGIN: httpUrl.transform((value) => new URL(value).origin).optional(),
  TRUST_PROXY_HOPS: z.coerce.number().int().min(0).max(10).default(0),
  // combined: the API serves the website too (documented Render setup). split: Cloudflare Pages
  // proxies /api to this service, so every API request must carry PAGES_PROXY_SECRET.
  DEPLOYMENT_MODE: z.enum(['combined', 'split']).optional(),
  NODE_ENV: z.string().optional(),
  PAGES_PROXY_SECRET: z.string().regex(/^[a-f0-9]{64}$/).optional(),
  S3_BUCKET: z.string().min(1).optional(),
  S3_REGION: z.string().min(1).optional(),
  S3_ACCESS_KEY_ID: z.string().optional(),
  S3_SECRET_ACCESS_KEY: z.string().optional(),
  S3_ENDPOINT: httpUrl.optional(),
  S3_FORCE_PATH_STYLE: z.enum(['true', 'false']).default('false').transform((value) => value === 'true'),
}).refine(({ S3_BUCKET, S3_REGION, S3_ENDPOINT, S3_FORCE_PATH_STYLE }) => {
  return Boolean(S3_BUCKET && S3_REGION) || (!S3_BUCKET && !S3_REGION && !S3_ENDPOINT && !S3_FORCE_PATH_STYLE)
}, { path: ['S3_BUCKET'], message: 'Set S3_BUCKET and S3_REGION together' }).refine(
  ({ PAGES_PROXY_SECRET, TRUST_PROXY_HOPS }) => !PAGES_PROXY_SECRET || TRUST_PROXY_HOPS === 0,
  { path: ['TRUST_PROXY_HOPS'], message: 'Use 0 with the authenticated Pages proxy' },
).refine(
  ({ DEPLOYMENT_MODE, NODE_ENV, PAGES_PROXY_SECRET }) => !(DEPLOYMENT_MODE === 'split' && NODE_ENV === 'production') || Boolean(PAGES_PROXY_SECRET),
  { path: ['PAGES_PROXY_SECRET'], message: 'Set PAGES_PROXY_SECRET for a split production deployment' },
)

const result = schema.safeParse(process.env)
if (!result.success) {
  const fields = result.error.issues.map(({ path }) => path.join('.'))
  throw new Error(`Invalid environment variables: ${[...new Set(fields)].join(', ')}`)
}

export const env = result.data
export const adminOrigin = env.APP_ORIGIN ?? env.ADMIN_ORIGIN
