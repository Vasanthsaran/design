import cors from 'cors'
import express from 'express'
import helmet from 'helmet'
import { env } from './config/env.ts'
import { handleError, HttpError, logRequest } from './middleware/http.ts'
import { admin } from './routes/admin-routes.ts'
import { api } from './routes/public-routes.ts'

export const app = express()
app.disable('x-powered-by')
app.use(logRequest, helmet())
app.use('/api/admin', admin, () => { throw new HttpError(404, 'NOT_FOUND', 'Route not found') })
if (env.FRONTEND_ORIGIN) {
  app.use(cors({ origin: [env.FRONTEND_ORIGIN], methods: ['GET', 'HEAD'] }))
}
app.use('/api', api)
app.use(() => { throw new HttpError(404, 'NOT_FOUND', 'Route not found') })
app.use(handleError)
