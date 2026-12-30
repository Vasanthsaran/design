// Server-rendered service pages carry their data, so they do not ask the API. Tests that decide what the API answers
// remove that copy before the app reads it, and then behave the same on a server that embeds data and one that does not.
export function ignoreEmbeddedData(page) {
  return page.addInitScript(() => {
    new MutationObserver(() => document.getElementById('gharone-service-data')?.remove())
      .observe(document, { childList: true, subtree: true })
  })
}
