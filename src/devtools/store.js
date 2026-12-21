/*
 * Prototype instrumentation, not part of either app.
 * Records every network request and every notable event so the UI can explain what happened.
 */

const createStore = initial => {
    let value = initial
    const listeners = new Set()
    return {
        get: () => value,
        set: next => {
            value = typeof next === 'function' ? next(value) : next
            listeners.forEach(l => l())
        },
        subscribe: listener => {
            listeners.add(listener)
            return () => listeners.delete(listener)
        },
    }
}

let startedAt = performance.now()
let nextRequestId = 1
let nextEventId = 1

export const since = () => (performance.now() - startedAt) / 1000

// Network requests: { id, client, app, reader, readerTitle, operation, variables, startedAt, endedAt }
export const requests = createStore([])

// Timeline events: { id, at, app, kind, text }
// kind: 'action' (user did something), 'network', 'cache', 'merged', 'stale', 'fresh', 'server'
export const events = createStore([])

export const log = (app, kind, text) => {
    events.set(list => [{ id: nextEventId++, at: since(), app, kind, text }, ...list].slice(0, 300))
}

export const startRequest = info => {
    const request = { id: nextRequestId++, startedAt: since(), endedAt: null, ...info }
    requests.set(list => [...list, request])
    return request
}

export const endRequest = id => {
    requests.set(list => list.map(r => (r.id === id ? { ...r, endedAt: since() } : r)))
}

// The latest finished request for an operation and its variables.
export const lastFinishedRequest = (operation, variables) => {
    const key = JSON.stringify(variables)
    return requests
        .get()
        .filter(r => r.operation === operation && JSON.stringify(r.variables) === key && r.endedAt != null)
        .sort((a, b) => b.endedAt - a.endedAt)[0]
}

// The latest finished request of one client, whatever the operation.
export const lastFinishedRequestOf = client =>
    requests
        .get()
        .filter(r => r.client === client && r.endedAt != null)
        .sort((a, b) => b.endedAt - a.endedAt)[0]

// How often each box was mounted since the last reset, to tell mounts apart.
const mountCounts = new Map()
export const nextMountNumber = title => {
    const n = (mountCounts.get(title) ?? 0) + 1
    mountCounts.set(title, n)
    return n
}

export const resetDevtools = () => {
    startedAt = performance.now()
    nextRequestId = 1
    mountCounts.clear()
    requests.set([])
    events.set([])
}
