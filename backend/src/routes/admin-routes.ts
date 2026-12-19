import express, { Router } from 'express'
import { login, logout, session } from '../controllers/admin-auth-controller.ts'
import { getAdminImage, getMedia, uploadMedia } from '../controllers/media-controller.ts'
import { deleteProject, getDashboard, getEnquiries, getProjects, getSettings, saveEnquiry, saveProject, saveSettings, unpublishProject } from '../controllers/workspace-controller.ts'
import { changeServiceStatus, getServices, reorderServices, saveService } from '../controllers/admin-services-controller.ts'
import { adminRequest, requireAdmin } from '../middleware/admin-session.ts'
import { jsonBody } from '../middleware/http.ts'
import { cacheVersion } from '../services/cache.ts'

const json = jsonBody('32kb')
const serviceJson = jsonBody('512kb')
export const admin = Router()
admin.use(adminRequest)
admin.post('/login', json, login)
admin.use(requireAdmin)
admin.post('/logout', logout)
admin.get('/session', session)
admin.get('/cache-version', cacheVersion('admin'))
admin.get('/dashboard', getDashboard)
admin.get('/projects', getProjects)
admin.post('/projects', json, saveProject)
admin.put('/projects/:id', json, saveProject)
admin.patch('/projects/:id/unpublish', unpublishProject)
admin.delete('/projects/:id', deleteProject)
admin.get('/services', getServices)
admin.post('/services', serviceJson, saveService)
admin.put('/services/order', serviceJson, reorderServices)
admin.put('/services/:id', serviceJson, saveService)
admin.patch('/services/:id/status', json, changeServiceStatus)
admin.get('/media', getMedia)
admin.post('/media', express.raw({ type: 'image/*', limit: '8mb', inflate: false }), uploadMedia)
admin.get('/media/:id', getAdminImage)
admin.get('/enquiries', getEnquiries)
admin.put('/enquiries/:id', json, saveEnquiry)
admin.get('/settings', getSettings)
admin.put('/settings', json, saveSettings)
