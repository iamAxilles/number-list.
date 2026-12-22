import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'

// https://vite.dev/config/
// export default defineConfig(({ isSsrBuild }) => ({
//   plugins: [vue()],
//   build: {
//     copyPublicDir: !isSsrBuild,
//   },
// }))

export default defineConfig({
  plugins: [vue()],
  server: {
    proxy: { '/api': 'http://localhost:3000' },
  },
})