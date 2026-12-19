import { createResourceCache, notifyCacheChange, requestData } from '../shared/resourceCache.js'

export const adminCache = createResourceCache('admin')

const workspaceResources = ['/enquiries', '/services', '/projects', '/media', '/settings']

export async function prefetchAdminWorkspace() {
  const results = await Promise.allSettled(workspaceResources.map((path) => adminCache.read(path)))
  const expired = results.find((result) => result.status === 'rejected' && result.reason.status === 401)
  if (expired) throw expired.reason
}

export async function adminApi(path, { method = 'GET', data, file, signal } = {}) {
  const timeout = AbortSignal.timeout?.(file ? 45_000 : 15_000)
  const result = await requestData(`/api/admin${path}`, {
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
  }, 'The workspace could not connect. Try again.').catch((error) => {
    if (error.status === 401) adminCache.clear()
    throw error
  })
  if (path === '/login' || path === '/logout') {
    adminCache.clear()
    notifyCacheChange(['admin', 'admin-session'], { otherTabsOnly: true })
  } else if (method !== 'GET') {
    const publicChange = /^\/(services|projects|media|settings)(?:\/|$)/.test(path)
    notifyCacheChange(publicChange ? ['admin', 'public'] : ['admin'])
  }
  return result.data
}

export function uploadImage(file) {
  if (file.size > 8 * 1024 * 1024) throw new Error('Choose an image up to 8 MB.')
  return adminApi('/media', { method: 'POST', file })
}
