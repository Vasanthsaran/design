// Loopback adapter for the Pages workspace entry, with the normal Express API and static site.
import './local-only.js'
import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
import { app } from '../../../backend/dist/app.js'
import { onRequest } from '../../../functions/workspace/[[path]].js'

const origin = 'http://127.0.0.1:4173'
// Cloudflare sends public/_headers with the static pages, so pages are tested under that policy, not Express's own.
// Service and project pages come from a Pages Function, which does not add these headers: this is stricter than live.
const headers = await readFile(new URL('../../public/_headers', import.meta.url), 'utf8')
const pagePolicy = headers.match(/Content-Security-Policy: (.*)/)[1]
const server = createServer(async (req, res) => {
  const url = new URL(req.url, origin)
  if (!url.pathname.startsWith('/workspace/')) {
    const setHeader = res.setHeader.bind(res)
    res.setHeader = (name, value) => setHeader(name, name.toLowerCase() === 'content-security-policy' ? pagePolicy : value)
    return app(req, res)
  }

  try {
    const response = await onRequest({
      request: new Request(url, { method: req.method }),
      env: {
        ADMIN_ROUTE: '0123456789abcdef0123456789abcdef',
        ASSETS: {
          fetch: async () => new Response(await readFile(new URL('../../dist/build-manifest.json', import.meta.url))),
        },
      },
    })
    res.writeHead(response.status, Object.fromEntries(response.headers))
    res.end(await response.text())
  } catch {
    res.writeHead(500).end()
  }
})
server.listen(4173, '127.0.0.1')
