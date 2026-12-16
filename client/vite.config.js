import process from 'node:process'
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { adminMock } from './scripts/adminMock.js'

// https://vite.dev/config/
export default defineConfig({
  // ADMIN_MOCK_DIR (dev server only) previews /admin with local draft files.
  plugins: [react(), ...(process.env.ADMIN_MOCK_DIR ? [adminMock(process.env.ADMIN_MOCK_DIR)] : [])],
  // The prerender build (scripts/prerender.js) bundles this CommonJS package
  // so Node can import it as ES modules.
  ssr: { noExternal: ['react-helmet-async'] },
})
