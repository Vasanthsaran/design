// Shared display helpers for admin screens. Business rules stay in the backend.
export const projectStates = { published: 'Published', draft: 'Draft', upcoming: 'Upcoming' }
export const projectStatus = (item) => item.upcoming ? 'upcoming' : item.published ? 'published' : 'draft'
// Prefer the library's public path, as the service covers do; fall back to the admin media route.
export const projectCoverUrl = (item, assets = []) => {
  const assetId = item.media?.[0]?.assetId
  if (!assetId) return null
  return assets.find(({ id }) => id === assetId)?.publicPath || `/api/admin/media/${assetId}`
}

