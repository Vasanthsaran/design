import { spawn } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { createRequire } from 'node:module'
import { fileURLToPath } from 'node:url'

const root = fileURLToPath(new URL('../', import.meta.url))
const connectionString = process.env.VERIFY_DATABASE_URL
const url = connectionString && new URL(connectionString)
if (!url || !['postgres:', 'postgresql:'].includes(url.protocol) ||
    url.hostname !== '127.0.0.1' || !/^\/ghardone_verify(?:_[a-z0-9]+)*$/.test(url.pathname) ||
    url.search || url.hash) {
  throw new Error('Set VERIFY_DATABASE_URL to a fresh loopback PostgreSQL database named ghardone_verify or ghardone_verify_<suffix>.')
}

const require = createRequire(new URL('../backend/package.json', import.meta.url))
const { Client } = require('pg')
const database = new Client({ connectionString, connectionTimeoutMillis: 3000 })
// Test processes may only connect to this machine. The browser suite imports the same guard.
const localOnly = { NODE_OPTIONS: '--import=' + new URL('../frontend/test/e2e/local-only.js', import.meta.url) }
const env = {
  PATH: process.env.PATH,
  HOME: process.env.HOME,
  CI: process.env.CI,
  PLAYWRIGHT_BROWSERS_PATH: process.env.PLAYWRIGHT_BROWSERS_PATH,
  VERIFY_BROWSER_EXECUTABLE: process.env.VERIFY_BROWSER_EXECUTABLE,
  DATABASE_URL: connectionString,
  APP_ORIGIN: 'http://127.0.0.1:4173',
  FRONTEND_ORIGIN: 'https://frontend.example',
  ADMIN_TEST_EMAIL: 'verification@example.invalid',
  ADMIN_TEST_PASSWORD: randomUUID(),
}
for (const key of Object.keys(env)) if (env[key] === undefined) delete env[key]

function run(directory, args, input, extraEnv) {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, args, {
      cwd: root + directory, env: { ...env, ...extraEnv }, stdio: [input === undefined ? 'inherit' : 'pipe', 'inherit', 'inherit'],
    })
    child.on('error', reject)
    child.on('close', (code, signal) => {
      if (code === 0) resolve()
      else reject(new Error(`${args.join(' ')} exited with ${signal ?? code}`))
    })
    if (input !== undefined) child.stdin.end(input)
  })
}

await database.connect()
try {
  const { rows: [lock] } = await database.query('SELECT pg_try_advisory_lock(184702601) AS acquired')
  if (!lock.acquired) throw new Error('This database is already in use by verification.')
  const { rowCount } = await database.query(`
    SELECT 1 FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE n.nspname NOT IN ('pg_catalog', 'information_schema')
      AND n.nspname NOT LIKE 'pg_%'
    UNION ALL
    SELECT 1 FROM pg_namespace
    WHERE nspname NOT IN ('public', 'pg_catalog', 'information_schema')
      AND nspname NOT LIKE 'pg_%'
    LIMIT 1
  `)
  if (rowCount) throw new Error('Verification needs an empty database. Create a fresh database for this run.')
  await run('backend', ['node_modules/prisma/build/index.js', 'generate', '--generator', 'client'])
  await run('backend', ['node_modules/typescript/bin/tsc'])
  await run('frontend', ['node_modules/vite/bin/vite.js', 'build'])
  await run('backend', ['node_modules/prisma/build/index.js', 'migrate', 'deploy'])
  await run('backend', ['src/database/seed-service-catalogue.ts'])
  await run('backend', ['src/database/create-super-admin.ts', env.ADMIN_TEST_EMAIL], env.ADMIN_TEST_PASSWORD)
  await run('', ['--test', 'frontend/test/resource-cache.test.mjs', 'frontend/test/service-order.test.mjs', 'frontend/test/offering-coverage.test.mjs', 'scripts/test-pages-proxy.mjs', 'scripts/test-pages-workspace.mjs', 'scripts/test-seo.mjs', 'scripts/test-edge-cache.mjs'], undefined, localOnly)
  await run('backend', ['--test', '--test-concurrency=1', 'test/*.test.ts'], undefined, localOnly)
  await run('frontend', ['node_modules/@playwright/test/cli.js', 'test'])
} finally {
  await database.end()
}
