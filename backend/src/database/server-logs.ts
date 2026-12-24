import { randomUUID } from 'node:crypto'
import type { Prisma } from '../generated/prisma/client.ts'
import { setLogSink } from '../config/logger.ts'
import { db } from './prisma-client.ts'

const retentionMs = 5 * 24 * 60 * 60 * 1000
const batchSize = 100
const capacity = 1000
const approvedFields: ReadonlyMap<string, readonly string[]> = new Map([
  ['http_request', ['requestId', 'method', 'route', 'status', 'durationMs']],
  ['http_error', ['requestId', 'code', 'errorName']],
  ['server_listening', ['host', 'port']],
  ['server_error', ['code']],
  ['database_disconnect_failed', []],
  ['media_upload_storage_failed', ['requestId', 'errorName', 'storageStatus']],
  ['media_cleanup_failed', ['objectKey']],
])

export function startServerLogs() {
  const queue: (Prisma.ServerLogCreateManyInput & { timestamp: Date })[] = []
  let writing: Promise<boolean> | undefined
  let pruning: Promise<unknown> | undefined
  let inFlight = 0
  let retryAfter = 0
  let lastWarning = -Infinity
  let stopping = false

  function warn(event: string) {
    console.error(JSON.stringify({ time: new Date().toISOString(), level: 'error', event }))
  }

  async function write() {
    while (queue.length) {
      const batch = queue.splice(0, batchSize)
      inFlight = batch.length
      try {
        const cutoff = Date.now() - retentionMs
        const data = batch.filter((entry) => entry.timestamp.getTime() >= cutoff)
        if (data.length) await db.serverLog.createMany({ data, skipDuplicates: true })
      } catch {
        queue.unshift(...batch)
        retryAfter = Date.now() + 1000
        warn('server_log_write_failed')
        return false
      } finally {
        inFlight = 0
      }
    }
    return true
  }

  function flush() {
    if (!writing && queue.length && Date.now() >= retryAfter) {
      writing = write().finally(() => { writing = undefined })
    }
    return writing
  }

  function prune() {
    if (pruning || stopping) return
    pruning = db.serverLog.deleteMany({
      where: { timestamp: { lt: new Date(Date.now() - retentionMs) } },
    }).catch(() => warn('server_log_retention_failed')).finally(() => { pruning = undefined })
  }

  setLogSink((timestamp, level, event, fields) => {
    const keys = approvedFields.get(event)
    if (!keys) return
    const metadata: Record<string, string | number | string[]> = {}
    for (const key of keys) {
      const value = fields[key]
      if (typeof value === 'string' || typeof value === 'number') metadata[key] = value
      if (key === 'route' && value instanceof RegExp) metadata[key] = value.source
      if (key === 'route' && Array.isArray(value)) {
        metadata[key] = value.flatMap((route) => typeof route === 'string' ? [route] : route instanceof RegExp ? [route.source] : [])
      }
    }
    if (queue.length + inFlight >= capacity) {
      queue.shift()
      if (Date.now() - lastWarning >= 60_000) {
        lastWarning = Date.now()
        warn('server_log_buffer_full')
      }
    }
    queue.push({ id: randomUUID(), timestamp, level, event, metadata })
    if (queue.length >= batchSize) flush()
  })

  const flushTimer = setInterval(flush, 1000).unref()
  const retentionTimer = setInterval(prune, 15 * 60 * 1000).unref()
  prune()

  return async function stopServerLogs() {
    stopping = true
    setLogSink()
    clearInterval(flushTimer)
    clearInterval(retentionTimer)
    await writing
    retryAfter = 0
    if (await flush() === false) warn('server_log_shutdown_flush_failed')
    await pruning
  }
}
