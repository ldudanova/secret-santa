import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

// На GitHub Pages сайт живёт по адресу https://ldudanova.github.io/secret-santa/,
// поэтому при сборке все пути к файлам начинаются с /secret-santa/.
// Локально (npm run dev) сайт работает от корня: http://localhost:5173/
export default defineConfig(({ command }) => ({
  base: command === 'build' ? '/secret-santa/' : '/',
  plugins: [react(), tailwindcss()],
}))
