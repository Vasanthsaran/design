import { Router } from 'express'
import { getSettings } from '../controllers/workspace-controller.ts'
import { getPublicImage } from '../controllers/media-controller.ts'
import { getService, getServices } from '../controllers/service-catalogue-controller.ts'
import { getHealth } from '../controllers/health.ts'

export const api = Router()
api.get('/health', getHealth)
api.get('/services', getServices)
api.get('/services/:slug', getService)
api.get('/settings', getSettings)
api.get('/media/:id', getPublicImage)
