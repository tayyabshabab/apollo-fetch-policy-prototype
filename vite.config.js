import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// The fake GraphQL server runs in the browser (see src/backend), so no server plugin is needed.
// `base: './'` lets the build work from any sub-path or static host.
export default defineConfig({
    base: './',
    plugins: [react()],
})
