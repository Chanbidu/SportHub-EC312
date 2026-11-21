import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    watch: {
      usePolling: true,
      interval: 600,
    },
    proxy: {
      '/api': {
        target: 'http://localhost', // Trỏ thẳng sang Backend/Nginx đang chạy ở cổng 80 của Docker
        changeOrigin: true,
        secure: false,
      }
    }
  }
})
