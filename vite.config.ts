import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import tailwindcss from '@tailwindcss/vite'

export default defineConfig(({ mode }) => ({
  plugins: [
    react(),
    tailwindcss(),
    ...(mode === 'production' ? [{ name: 'exclude-developer-tools', transform(code: string, id: string) {
      if (id.includes('/src/App.tsx')) return code.replace("(await import('./features/DeveloperTools')).DeveloperTools", 'undefined')
      if (id.includes('/src/application/workspace.ts')) return code.replace("await import('../devtools/scenarios')", "await Promise.reject(new Error('Developer tools are unavailable in production.'))")
      return undefined
    } }] : []),
  ],
  define: { 'import.meta.env.VITE_DEVTOOLS': JSON.stringify(mode === 'development') },
  build: { outDir: mode === 'development' ? 'dist-dev' : 'dist', ...(mode === 'production' ? { rollupOptions: { external: [/\/src\/devtools\//, /\/src\/features\/DeveloperTools\.tsx/] } } : {}) },
}))
