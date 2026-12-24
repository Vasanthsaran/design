import express, { Router } from 'express'
import { login, logout, session } from '../controllers/admin-auth-controller.ts'
import { getAdminImage, getMedia, uploadMedia } from '../controllers/media-controller.ts'
import { deleteProject, getDashboard, getEnquiries, getProjects, getSettings, saveEnquiry, saveProject, saveSettings } from '../controllers/workspace-controller.ts'
import { getServices, reorderServices, saveService } from '../controllers/admin-services-controller.ts'
import { createLocality, getSeo, getTranslation, saveServiceSeo, saveTranslation, updateLocality } from '../controllers/admin-seo-controller.ts'
import { adminRequest, requireAdmin } from '../middleware/admin-session.ts'
import { jsonBody } from '../middleware/http.ts'

const json = jsonBody('32kb')
const serviceJson = jsonBody('512kb')
export const admin = Router()
admin.use(adminRequest)
admin.post('/login', json, login)
admin.use(requireAdmin)
admin.post('/logout', logout)
admin.get('/session', session)
admin.get('/dashboard', getDashboard)
admin.get('/projects', getProjects)
admin.post('/projects', json, saveProject)
admin.put('/projects/:id', json, saveProject)
admin.delete('/projects/:id', deleteProject)
admin.get('/services', getServices)
admin.post('/services', serviceJson, saveService)
admin.put('/services/order', serviceJson, reorderServices)
admin.put('/services/:id', serviceJson, saveService)
admin.get('/seo', getSeo)
admin.put('/services/:id/seo', json, saveServiceSeo)
admin.get('/services/:id/translations/:locale', getTranslation)
admin.put('/services/:id/translations/:locale', serviceJson, saveTranslation)
admin.post('/localities', json, createLocality)
admin.put('/localities/:id', json, updateLocality)
admin.get('/media', getMedia)
admin.post('/media', express.raw({ type: 'image/*', limit: '8mb', inflate: false }), uploadMedia)
admin.get('/media/:id', getAdminImage)
admin.get('/enquiries', getEnquiries)
admin.put('/enquiries/:id', json, saveEnquiry)
admin.get('/settings', getSettings)
admin.put('/settings', json, saveSettings)
