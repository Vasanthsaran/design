import { Router } from 'express'
import { getSettings } from '../controllers/admin-workspace.ts'
import { getPublicImage } from '../controllers/admin-media.ts'
import { getService, getServices } from '../controllers/catalogue.ts'
import { getHealth } from '../controllers/health.ts'

export const api = Router()
api.get('/health', getHealth)
api.get('/services', getServices)
api.get('/services/:slug', getService)
api.get('/settings', getSettings)
api.get('/media/:id', getPublicImage)
