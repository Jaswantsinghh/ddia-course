import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// base './' so the build works under GitHub Pages' /ddia-course/ path (routing is query-string only)
export default defineConfig({
  base: './',
  plugins: [react()],
})
