import { createResourceCache, notifyCacheChange } from '../shared/resourceCache.js'

export const adminCache = createResourceCache('admin')

export async function adminApi(path, { method = 'GET', data, file, signal } = {}) {
  const timeout = AbortSignal.timeout?.(file ? 45_000 : 15_000)
  const response = await fetch(`/api/admin${path}`, {
    method,
    signal: signal && timeout && AbortSignal.any ? AbortSignal.any([signal, timeout]) : signal ?? timeout,
    cache: 'no-store',
    ...(file ? {
      headers: { 'Content-Type': file.type, 'X-File-Name': encodeURIComponent(file.name) },
      body: file,
    } : data ? {
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
    } : {}),
  }).catch((error) => {
    if (error.name === 'AbortError') throw error
    throw new Error('The workspace could not connect. Try again.')
  })
  const payload = await response.json().catch(() => null)
  if (!response.ok || payload?.success !== true) {
    if (response.status === 401) adminCache.clear()
    throw Object.assign(new Error(payload?.error?.message ?? 'The request could not be completed. Try again.'), {
      status: response.status,
    })
  }
  if (method !== 'GET') {
    const publicChange = /^\/(services|projects|media|settings)(?:\/|$)/.test(path)
    notifyCacheChange(publicChange ? ['admin', 'public'] : ['admin'], { otherTabsOnly: path === '/logout' })
  }
  return payload.data
}
