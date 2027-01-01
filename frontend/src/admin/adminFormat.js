// Shared display helpers for admin screens. Business rules stay in the backend.
export const projectStates = { published: 'Published', draft: 'Draft', upcoming: 'Upcoming' }
export const projectStatus = (item) => item.upcoming ? 'upcoming' : item.published ? 'published' : 'draft'
export const plural = (count, one, many = one + 's') => `${count} ${count === 1 ? one : many}`

// Small card image for a project. Live projects use the resized public image; the full-size admin image is the
// fallback, and the only source for drafts, whose photos are private.
export const projectCover = (item, assets = []) => {
  const assetId = item.media?.[0]?.assetId
  if (!assetId) return {}
  const publicPath = assets.find(({ id }) => id === assetId)?.publicPath
  if (publicPath) return { src: publicPath }
  const original = `/api/admin/media/${assetId}`
  return projectStatus(item) === 'published' ? { src: `/api/media/${assetId}?width=480`, fallback: original } : { src: original }
}
