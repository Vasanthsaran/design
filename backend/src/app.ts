import { fileURLToPath } from 'node:url'
import cors from 'cors'
import express from 'express'
import helmet from 'helmet'
import { env } from './config/env.ts'
import { handleError, HttpError, logRequest } from './middleware/http.ts'
import { admin } from './routes/admin-routes.ts'
import { api } from './routes/public-routes.ts'

export const app = express()
const frontend = fileURLToPath(new URL('../../frontend/dist/', import.meta.url))

app.disable('x-powered-by')
app.use(logRequest, helmet())
app.use('/api/admin', admin, () => { throw new HttpError(404, 'NOT_FOUND', 'Route not found') })
if (env.FRONTEND_ORIGIN) {
  app.use(cors({ origin: [env.FRONTEND_ORIGIN], methods: ['GET', 'HEAD'] }))
}
app.use('/api', api, () => { throw new HttpError(404, 'NOT_FOUND', 'Route not found') })
app.get(/^\/services\/.+/, (_request, response) => response.sendFile('service-detail.html', { root: frontend }))
app.get('/ghardone-architectural-studio-interior-design.html', (_request, response) => {
  response.sendFile('index.html', { root: frontend })
})
app.use(express.static(frontend))
app.use(() => { throw new HttpError(404, 'NOT_FOUND', 'Route not found') })
app.use(handleError)
