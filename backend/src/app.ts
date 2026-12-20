import { fileURLToPath } from 'node:url'
import cors from 'cors'
import express from 'express'
import helmet from 'helmet'
import { env } from './config/env.ts'
import { handleError, HttpError, logRequest } from './middleware/http.ts'
import { pagesProxy } from './middleware/pages-proxy.ts'
import { admin } from './routes/admin-routes.ts'
import { api } from './routes/public-routes.ts'

export const app = express()
const frontend = fileURLToPath(new URL('../../frontend/dist/', import.meta.url))

app.disable('x-powered-by')
app.set('trust proxy', env.TRUST_PROXY_HOPS)
app.use(logRequest, helmet())
app.use('/api', pagesProxy)
app.use('/api/admin', admin, () => { throw new HttpError(404, 'NOT_FOUND', 'Route not found') })
if (env.FRONTEND_ORIGIN) {
  const origin = [env.FRONTEND_ORIGIN]
  app.use(/^\/api\/services\/[^/]+\/enquiries\/?$/, cors({ origin, methods: ['POST'] }))
  app.use(cors({ origin, methods: ['GET', 'HEAD'], exposedHeaders: ['X-Cache-Version'] }))
}
app.use('/api', api, () => { throw new HttpError(404, 'NOT_FOUND', 'Route not found') })
app.get(/^\/admin(?:\.html)?(?:\/|$)/i, (_request, response) => {
  response.status(404).sendFile('404.html', { root: frontend }, (error) => {
    if (error) response.status(404).type('text').send('Page not found')
  })
})
app.use('/workspace', (_request, response, next) => {
  response.set({
    'Cache-Control': 'no-store',
    'X-Robots-Tag': 'noindex, nofollow',
    'Referrer-Policy': 'strict-origin',
  })
  next()
})
if (env.APP_ORIGIN) {
  const origin = env.APP_ORIGIN
  const host = new URL(origin).host
  app.get(['/', /^\/(services|projects|workspace)\/.+/, /\.html$/], (request, response, next) => {
    if (request.get('host')?.toLowerCase() === host) return next()
    const path = request.originalUrl.startsWith('/') ? request.originalUrl : '/'
    response.set('Cache-Control', 'no-store').redirect(307, origin + path)
  })
}
app.get(/^\/services\/.+/, (_request, response) => response.sendFile('service-detail.html', { root: frontend }))
app.get(/^\/projects\/.+/, (_request, response) => response.sendFile('project-detail.html', { root: frontend }))
app.get(['/projects', '/projects/'], (_request, response) => response.redirect(308, '/projects.html'))
app.get('/ghardone-architectural-studio-interior-design.html', (_request, response) => {
  response.sendFile('index.html', { root: frontend })
})
app.use('/assets', express.static(fileURLToPath(new URL('../../frontend/dist/assets/', import.meta.url)), { immutable: true, maxAge: '1y' }))
app.use(express.static(frontend))
app.use(() => { throw new HttpError(404, 'NOT_FOUND', 'Route not found') })
app.use(handleError)
