// The single source of truth for the order of the main services. The homepage, the services directory, the contact
// page and the server-rendered localized listings all sort with this list. Services not listed here follow the
// listed ones, in the order the API returns them (the database position).
export const SERVICE_ORDER = Object.freeze([
  'construction-works',
  'interior-designs',
  'fabrication-works',
  'doors-and-windows',
  'tiles-and-granites',
  'paint-works',
  'electrical',
  'plumbing',
  'plans-and-design',
  'services-and-material-supply',
])

export function sortServices(services) {
  const rank = new Map(SERVICE_ORDER.map((slug, index) => [slug, index]))
  const unlisted = SERVICE_ORDER.length
  return services
    .map((service, index) => ({ service, index, rank: rank.get(service?.slug) ?? unlisted }))
    .sort((a, b) => a.rank - b.rank || a.index - b.index)
    .map(({ service }) => service)
}
