import { ApolloLink, HttpLink, from } from '@apollo/client'

/*
 * Client-side network layer: a logging link in front of a real HttpLink.
 * Every operation that gets past the cache is sent as a real HTTP request to
 * POST /graphql (served by the Vite dev server) and also listed in the
 * in-app request log. Cache hits never reach this link.
 */

// Tiny store for the request log, readable from React with useSyncExternalStore.
let log = []
const listeners = new Set()
export const requestLog = {
    subscribe: listener => {
        listeners.add(listener)
        return () => listeners.delete(listener)
    },
    getSnapshot: () => log,
    add: entry => {
        log = [{ ...entry, at: new Date().toLocaleTimeString() }, ...log].slice(0, 50)
        listeners.forEach(l => l())
    },
    clear: () => {
        log = []
        listeners.forEach(l => l())
    },
}

const loggingLink = clientName =>
    new ApolloLink((operation, forward) => {
        requestLog.add({
            client: clientName,
            operation: operation.operationName,
            variables: JSON.stringify(operation.variables),
        })
        return forward(operation)
    })

export const createNetworkLink = clientName =>
    from([
        loggingLink(clientName),
        // The query string makes each client's requests easy to tell apart in DevTools.
        new HttpLink({ uri: `/graphql?client=${clientName}` }),
    ])
