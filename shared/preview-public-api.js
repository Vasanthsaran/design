// Preview deployments read public data through the production site's API proxy instead of the backend. They hold no
// proxy secret, so their only route to the backend is GET or HEAD on the public paths below, on one fixed origin.
export const PREVIEW_UPSTREAM_ORIGIN = 'https://gharone.in'

const publicReadOnlyPaths = [
  /^\/api\/(cache-version|catalogue|services|localities|projects|settings)$/,
  /^\/api\/services\/[^/]+$/,
  /^\/api\/projects\/[^/]+$/,
  /^\/api\/media\/[^/]+$/,
]

export function isPreviewReadOnly(env) {
  return env?.PREVIEW_READ_ONLY === 'true'
}

export function isPublicReadOnlyRequest(method, pathname) {
  return ['GET', 'HEAD'].includes(method) && publicReadOnlyPaths.some((path) => path.test(pathname))
}
