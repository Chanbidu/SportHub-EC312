import fs from 'node:fs'
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

const apiProxyTarget =
  process.env.VITE_API_PROXY_TARGET ||
  (fs.existsSync('/.dockerenv') ? 'http://server-api:80' : 'http://127.0.0.1:80')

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
        target: apiProxyTarget,
        changeOrigin: true,
        secure: false,
      },
      '/uploads': {
        target: 'http://localhost', // Hỗ trợ hiển thị ảnh sản phẩm/sân ngay cả khi truy cập trực tiếp cổng 5173
        changeOrigin: true,
        secure: false,
      }
    }
  }
})
