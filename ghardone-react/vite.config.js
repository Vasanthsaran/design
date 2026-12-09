import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig(({ mode }) => {
  const { API_PROXY_TARGET = 'http://127.0.0.1:4000' } = loadEnv(mode, process.cwd(), 'API_PROXY_TARGET')
  const proxy = { '/api': API_PROXY_TARGET }

  return {
    plugins: [react()],
    server: { proxy },
    preview: { proxy },
    build: { rollupOptions: { input: ['index.html', 'services.html', 'admin.html'] } },
  }
})
