import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { archives } from './server.mjs'

const api = server => {
  server.middlewares.use((req, res, next) => req.url?.startsWith('/api/') ? archives(req, res) : next())
}
export default defineConfig({
  plugins: [react(), { name: 'archives', configureServer: api, configurePreviewServer: api }],
  build: { target: ['es2022', 'safari16'] },
})
