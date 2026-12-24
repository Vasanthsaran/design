import type { RequestHandler, Response } from 'express'
import { db } from '../database/prisma-client.ts'
import { ok } from '../middleware/http.ts'

type Scope = 'public' | 'admin'
type Entries = { version: string; values: Map<string, Promise<unknown>> }
const scopes = new Map<Scope, Entries>()

const requestVersions = new WeakMap<Response, Promise<Record<Scope, string>>>()

export async function getCacheVersion(response: Response, scope: Scope) {
  let versions = requestVersions.get(response)
  if (!versions) {
    versions = Promise.resolve(db.cacheVersion.findUniqueOrThrow({ where: { id: 1 } }))
    requestVersions.set(response, versions)
  }
  return (await versions)[scope]
}

export function cacheVersion(scope: Scope): RequestHandler {
  return async (_request, response) => {
    response.set('Cache-Control', 'no-store')
    ok(response, await getCacheVersion(response, scope))
  }
}

export async function cachedData<T>(response: Response, scope: Scope, key: string, load: () => Promise<T>): Promise<T> {
  const current = await getCacheVersion(response, scope)
  let entries = scopes.get(scope)
  if (entries?.version !== current) {
    entries = { version: current, values: new Map() }
    scopes.set(scope, entries)
  }
  const values = entries.values
  let pending = values.get(key) as Promise<T> | undefined
  if (!pending) {
    pending = load()
    values.set(key, pending)
    if (values.size > 128) values.delete(values.keys().next().value!)
    pending.catch(() => {
      if (values.get(key) === pending) values.delete(key)
    })
  }
  const data = await pending
  response.set('X-Cache-Version', current)
  if (scope === 'public') response.set('Cache-Control', 'private, no-cache')
  return data
}

export function cachedEndpoint(scope: Scope, key: string, load: () => Promise<unknown>): RequestHandler {
  return async (_request, response) => ok(response, await cachedData(response, scope, key, load))
}
