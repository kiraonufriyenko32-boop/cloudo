import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

export default defineConfig({
  plugins: [react()],
  base: './',
  // Lovable запускає dev-сервер на порту 8080 і відкриває превʼю ззовні.
  server: { host: '::', port: 8080 },
  build: {
    rollupOptions: {
      output: {
        // Библиотеки — в отдельные чанки: кэшируются браузером и не тянут основной бандл за 500 КБ.
        manualChunks(id: string) {
          if (!id.includes('node_modules')) return undefined
          if (id.includes('framer-motion') || id.includes('motion-dom') || id.includes('motion-utils')) return 'motion'
          if (id.includes('lucide-react')) return 'icons'
          // pdf.js грузится лениво — только когда ученик добавил PDF.
          if (id.includes('pdfjs-dist')) return undefined
          if (id.includes('react')) return 'react'
          return 'vendor'
        },
      },
    },
  },
})
