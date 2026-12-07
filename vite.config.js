import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { ensurePlanFile, handleApiRequest } from './planStore.js'

function planApiPlugin() {
  return {
    name: 'plan-api',
    configureServer(server) {
      ensurePlanFile()
      server.middlewares.use(async (req, res, next) => {
        const handled = await handleApiRequest(req, res)
        if (!handled) next()
      })
    },
  }
}

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), planApiPlugin()],
})
