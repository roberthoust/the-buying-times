import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  // The prerender build (scripts/prerender.js) bundles this CommonJS package
  // so Node can import it as ES modules.
  ssr: { noExternal: ['react-helmet-async'] },
})
