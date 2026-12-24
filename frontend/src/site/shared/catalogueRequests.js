export function createCatalogueLoader() {
  let batch

  return (path, request) => {
    if (path !== '/services' && path !== '/projects') return request(path)

    // Reads that miss the cache together share one HTTP request.
    if (!batch) {
      const requested = new Set()
      const result = Promise.resolve().then(() => {
        batch = undefined
        const include = [...requested].sort().join(',')
        return request('/catalogue?include=' + include)
      })
      batch = { requested, result }
    }
    const list = path.slice(1)
    batch.requested.add(list)
    return batch.result.then(({ data, version }) => ({ data: data?.[list], version }))
  }
}
