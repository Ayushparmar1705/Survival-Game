import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    host: true,
  },
  build: {
    target: 'es2020',
    chunkSizeWarningLimit: 900,
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (!id.includes('node_modules')) return
          if (id.includes('@react-three') || id.includes('postprocessing') || id.includes('n8ao')) {
            return 'r3f-vendor'
          }
          if (id.includes('three')) {
            return 'three-vendor'
          }
          if (id.includes('lucide-react') || id.includes('zustand') || id.includes('react')) {
            return 'ui-vendor'
          }
        },
      },
    },
  },
})
