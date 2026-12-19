import { fileURLToPath } from 'node:url'
import { defineConfig, loadEnv, searchForWorkspaceRoot } from 'vite'
import react from '@vitejs/plugin-react'

function detailRoutes(server) {
  server.middlewares.use((request, _response, next) => {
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
    build: { rollupOptions: { input: ['index.html', 'contact.html', 'services.html', 'service-detail.html', 'projects.html', 'project-detail.html', 'admin.html', 'privacy.html', 'terms.html'] } },
  }
})
