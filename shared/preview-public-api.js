// Preview deployments read public data through the production site's API proxy instead of the backend. They hold no
// proxy secret, so their only route to the backend is GET or HEAD on the public paths below, on one fixed origin.
export const PREVIEW_UPSTREAM_ORIGIN = 'https://gharone.in'

// Slugs and ids match the backend's own rules (serviceSlug in backend/src/controllers/workspace-controller.ts, and
// z.uuid for media). Percent-encoded text never matches, so encoded traversal such as %2F cannot reach the backend.
const slug = '(?=.{1,120}$)[a-z0-9]+(?:-[a-z0-9]+)*'
const uuid = '[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}'
const publicReadOnlyPaths = [
  /^\/api\/(cache-version|catalogue|services|localities|projects|settings)$/,
  new RegExp(`^/api/services/${slug}$`),
  new RegExp(`^/api/projects/${slug}$`),
  new RegExp(`^/api/media/${uuid}$`),
]

export function isPreviewReadOnly(env) {
  return env?.PREVIEW_READ_ONLY === 'true'
}

export function isPublicReadOnlyRequest(method, pathname) {
  return ['GET', 'HEAD'].includes(method) && publicReadOnlyPaths.some((path) => path.test(pathname))
}
