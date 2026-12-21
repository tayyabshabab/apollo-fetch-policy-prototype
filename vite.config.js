import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { graphqlMiddleware } from './server/graphqlServer.js'

// Serves the fake GraphQL backend at POST /graphql from the dev server.
const fakeGraphqlServer = {
    name: 'fake-graphql-server',
    configureServer(server) {
        server.middlewares.use(graphqlMiddleware())
    },
}

export default defineConfig({
    plugins: [react(), fakeGraphqlServer],
})
