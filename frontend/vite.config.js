import { fileURLToPath } from 'node:url'
import { readFileSync } from 'node:fs'
import { defineConfig, loadEnv, searchForWorkspaceRoot } from 'vite'
import react from '@vitejs/plugin-react'

const workspace = '/workspace/733f56eb7258678b9e7e949cf9cc72b7/'
const notFound = readFileSync(new URL('./public/404.html', import.meta.url))

function detailRoutes(server) {
  server.middlewares.use((request, response, next) => {
    const [path] = request.url.split('?', 1)
    if (/^\/admin(?:\.html)?(?:\/|$)/i.test(path) ||
        (path.startsWith('/workspace/') && ![workspace, workspace + 'index.html', workspace.slice(0, -1)].includes(path))) {
      response.writeHead(404, { 'Content-Type': 'text/html; charset=utf-8' })
      return response.end(notFound)
    }
    if (path === workspace.slice(0, -1)) {
      response.writeHead(308, { Location: workspace + request.url.slice(path.length) })
      return response.end()
    }
    if (path.startsWith(workspace)) {
      response.setHeader('Cache-Control', 'no-store')
      response.setHeader('X-Robots-Tag', 'noindex, nofollow')
      response.setHeader('Referrer-Policy', 'strict-origin')
    }
    if (/^\/services\/[^?]+/.test(request.url)) {
      request.url = '/service-detail.html'
    } else if (/^\/projects\/[^?]+/.test(request.url)) {
      request.url = '/project-detail.html'
    } else if (/^\/projects\/?(?:\?|$)/.test(request.url)) {
      request.url = '/projects.html'
    }
    next()
  })
}

export default defineConfig(({ mode }) => {
  const { API_PROXY_TARGET = 'http://127.0.0.1:4000' } = loadEnv(mode, process.cwd(), 'API_PROXY_TARGET')
  const proxy = { '/api': API_PROXY_TARGET }

  return {
    plugins: [react(), {
      name: 'detail-routes',
      configureServer: detailRoutes,
      configurePreviewServer: detailRoutes,
    }],
    server: {
      proxy,
      fs: {
        allow: [
          searchForWorkspaceRoot(process.cwd()),
          fileURLToPath(new URL('../backend/prisma/enquiry-notice.json', import.meta.url)),
        ],
      },
    },
    preview: { proxy },
    build: { rollupOptions: { input: ['index.html', 'contact.html', 'services.html', 'service-detail.html', 'projects.html', 'project-detail.html', workspace.slice(1) + 'index.html', 'privacy.html', 'terms.html'] } },
  }
})
