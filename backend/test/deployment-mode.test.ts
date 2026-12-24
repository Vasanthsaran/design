import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'

const envModule = fileURLToPath(new URL('../src/config/env.ts', import.meta.url))
const base = { DATABASE_URL: 'postgres://user:pass@127.0.0.1:5432/ghardone', APP_ORIGIN: 'https://www.example.com' }
const secret = 'a'.repeat(64)

// Load the config in a child process so each case sees only the environment it names.
function loadEnv(variables: Record<string, string>) {
  return spawnSync(process.execPath, ['--input-type=module', '-e', `await import(${JSON.stringify(envModule)})`], {
    env: { PATH: process.env.PATH, ...base, ...variables },
    encoding: 'utf8',
  })
}

test('a split production deployment refuses to start without PAGES_PROXY_SECRET', () => {
  const result = loadEnv({ NODE_ENV: 'production', DEPLOYMENT_MODE: 'split' })
  assert.notEqual(result.status, 0)
  assert.match(result.stderr, /PAGES_PROXY_SECRET/)
})

test('a split production deployment starts when PAGES_PROXY_SECRET is set', () => {
  const result = loadEnv({ NODE_ENV: 'production', DEPLOYMENT_MODE: 'split', PAGES_PROXY_SECRET: secret })
  assert.equal(result.status, 0, result.stderr)
})

test('a combined deployment, as documented in the README, starts without the proxy secret', () => {
  const result = loadEnv({ NODE_ENV: 'production', DEPLOYMENT_MODE: 'combined' })
  assert.equal(result.status, 0, result.stderr)
})

test('deployment mode is unchanged when it is not set', () => {
  const result = loadEnv({ NODE_ENV: 'production' })
  assert.equal(result.status, 0, result.stderr)
})

test('an unknown deployment mode is rejected', () => {
  const result = loadEnv({ DEPLOYMENT_MODE: 'edge' })
  assert.notEqual(result.status, 0)
  assert.match(result.stderr, /DEPLOYMENT_MODE/)
})
