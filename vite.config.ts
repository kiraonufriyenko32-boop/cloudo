import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: { alias: { '@': new URL('./src', import.meta.url).pathname } },
  base: './',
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
