import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// GitHub Pages serves the site under /CropChain/; Vercel serves it at the domain root.
export default defineConfig({
  base: process.env.VERCEL ? '/' : '/CropChain/',
  plugins: [react()],
})
