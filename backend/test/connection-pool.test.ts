import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'

const { DATABASE_URL } = process.env
if (!DATABASE_URL) throw new Error('Set DATABASE_URL to a test database.')

// Runs in its own process because the client is created once, from the environment, on import.
function mostConnections(poolMax?: string) {
  const env: NodeJS.ProcessEnv = { ...process.env }
  delete env.DATABASE_POOL_MAX
  if (poolMax !== undefined) env.DATABASE_POOL_MAX = poolMax
  return spawnSync(process.execPath, ['--input-type=module', '-e', `
    const { db } = await import(${JSON.stringify(new URL('../src/database/prisma-client.ts', import.meta.url).href)})
    const rows = await Promise.all(Array.from({ length: 6 }, () => db.$queryRaw\`SELECT pg_backend_pid() AS pid, pg_sleep(0.05)::text\`))
    console.log(new Set(rows.map(([row]) => row.pid)).size)
    await db.$disconnect()
  `], { env, encoding: 'utf8', timeout: 20_000 })
}

test('one database connection serves parallel queries when the limit is 1', () => {
  const result = mostConnections('1')
  assert.equal(result.status, 0, result.stderr)
  assert.equal(result.stdout.trim(), '1')
})

test('without the setting the pool keeps its default size', () => {
  const result = mostConnections()
  assert.equal(result.status, 0, result.stderr)
  assert.ok(Number(result.stdout) > 1, result.stdout)
})

test('an unusable limit stops the server from starting', () => {
  for (const value of ['0', 'two', '']) assert.match(mostConnections(value).stderr, /Invalid environment variables: DATABASE_POOL_MAX/)
})

test('the Lambda image limits each instance to one connection', () => {
  assert.match(readFileSync(new URL('../Dockerfile.lambda', import.meta.url), 'utf8'), /\bDATABASE_POOL_MAX=1\b/)
})
