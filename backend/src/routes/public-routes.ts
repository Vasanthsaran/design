import { Router } from 'express'
import { limitEnquiry, submitEnquiry } from '../controllers/enquiry-controller.ts'
import { getPublicSettings } from '../controllers/workspace-controller.ts'
import { getPublicImage } from '../controllers/media-controller.ts'
import { getCatalogue, getCompletedProjects, getLocalities, getProject, getService, getServices } from '../controllers/service-catalogue-controller.ts'
import { getHealth } from '../controllers/health.ts'
import { jsonBody } from '../middleware/http.ts'
import { cacheVersion } from '../services/cache.ts'

export const api = Router()
api.get('/health', getHealth)
api.get('/cache-version', cacheVersion('public'))
api.get('/catalogue', getCatalogue)
api.get('/services', getServices)
api.get('/localities', getLocalities)
api.get('/projects', getCompletedProjects)
api.get('/projects/:slug', getProject)
api.get('/services/:slug', getService)
api.post('/services/:slug/enquiries', limitEnquiry, jsonBody('16kb'), submitEnquiry)
api.get('/settings', getPublicSettings)
api.get('/media/:id', getPublicImage)
