import { defineConfig } from 'vitest/config'
import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { buildSync } from 'esbuild'
import react from '@vitejs/plugin-react'
export default defineConfig({
  base: './',
  // Avoid a dev-server reload in the middle of the first TSX import.
  optimizeDeps: { include: ['typescript'] },
  resolve: {
    alias: {
      'decode-named-character-reference': fileURLToPath(
        import.meta.resolve('decode-named-character-reference'),
      ),
    },
  },
  worker: { format: 'es' },
  plugins: [
    react(),
    {
      name: 'reflectio-sandbox',
      resolveId(id) {
        if (id === 'virtual:lab-runtime') return '\0lab-runtime'
      },
      load(id) {
        if (id !== '\0lab-runtime') return
        const bundle = buildSync({
          entryPoints: ['src/genui/sdk/runtime.tsx'],
          bundle: true,
          write: false,
          minify: true,
          target: 'es2020',
          metafile: true,
          define: { 'process.env.NODE_ENV': '"production"' },
        })
        // Vite resolves watched files as imports during dev. esbuild returns
        // paths relative to its working directory, including npm dependencies.
        for (const file of Object.keys(bundle.metafile.inputs)) {
          if (file.startsWith('src/')) this.addWatchFile(resolve(file))
        }
        return 'export default ' + JSON.stringify(bundle.outputFiles[0].text)
      },
    },
  ],
  build: {
    outDir: 'build',
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (
            id.includes('/node_modules/react-dom/') ||
            id.includes('/node_modules/react/')
          )
            return 'react-runtime'
        },
      },
    },
  },
  test: { include: ['tests/*.test.ts'] },
})
