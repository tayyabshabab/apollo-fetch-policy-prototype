import { ApolloLink, HttpLink } from '@apollo/client'
import { tap } from 'rxjs'
import { endRequest, log, startRequest } from './store'

/*
 * Network layer for one Apollo client: a recording link in front of a real HttpLink.
 * Only operations that get past the cache reach this link. Apollo merges identical requests
 * that are in flight at the same time *before* the link, so a merged read never shows up here.
 *
 * Each reader passes `context: { app, reader, readerTitle }`, so a request can be traced
 * back to the component that triggered it.
 */
const recordingLink = clientName =>
    new ApolloLink((operation, forward) => {
        const { app = clientName, reader, readerTitle } = operation.getContext()
        const request = startRequest({
            client: clientName,
            app,
            reader,
            readerTitle,
            operation: operation.operationName,
            variables: operation.variables,
        })
        const by = readerTitle ? ` · sent by ${readerTitle}` : ''
        const vars = operation.variables.currency ? ` (${operation.variables.currency})` : ''
        log(app, 'network', `Request #${request.id}: ${operation.operationName}${vars}${by} · ${clientName} client`)
        return forward(operation).pipe(tap({ next: () => endRequest(request.id), error: () => endRequest(request.id) }))
    })

export const createInstrumentedLink = clientName =>
    ApolloLink.from([
        recordingLink(clientName),
        // The query string makes each client's requests easy to tell apart in the DevTools Network tab.
        new HttpLink({ uri: `${import.meta.env.BASE_URL}graphql?client=${clientName}` }),
    ])
