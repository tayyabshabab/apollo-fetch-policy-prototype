import React from 'react'
import { createRoot } from 'react-dom/client'
import { ApolloProvider, useMutation, useQuery } from '@apollo/client/react'
import { ADMIN_PRODUCT_QUERY, UPDATE_PRICE, adminClient } from './apollo'
import { log } from '../devtools/store'

/*
 * The admin micro-frontend. It imports nothing from the shop app.
 * The host mounts it into a DOM element with `mount(element, options)`, the way a federated
 * remote or a web component would be mounted, and gets an unmount function back.
 *
 * - Default: it uses its own Apollo client and cache (how micro-frontends work today).
 * - `hostClient`: the host passes in its own client, so both apps share one cache
 *   (the older setup, for comparison).
 */

const context = { app: 'admin' }

function AdminApp({ usesHostCache }) {
    // The admin reads with network-only so it always shows what the server has.
    const { data } = useQuery(ADMIN_PRODUCT_QUERY, {
        variables: { sku: 'coffee', currency: 'EUR' },
        fetchPolicy: 'network-only',
        context,
    })
    const [updatePrice, { loading }] = useMutation(UPDATE_PRICE, { context })
    const product = data?.product

    const raise = async () => {
        const next = product.price + 1
        log('admin', 'action', `You clicked "+1 EUR" in the admin app (sending ${next} EUR to the server)`)
        await updatePrice({ variables: { sku: product.sku, priceEur: next } })
        log(
            'admin',
            'server',
            usesHostCache
                ? `Server price is now ${next} EUR. The mutation result was written to the shared cache.`
                : `Server price is now ${next} EUR. Only the admin cache knows; the shop cache was not told.`,
        )
    }

    return (
        <div>
            <p className="muted small">
                {usesHostCache
                    ? 'This micro-frontend uses the Apollo client the shop passed in, so both apps share one cache.'
                    : 'This micro-frontend has its own Apollo client and cache. The shop cache is not told about changes made here.'}
            </p>
            {product ? (
                <div className="admin-row">
                    <span>
                        {product.name}: <strong className="price-inline">{product.price} EUR</strong>
                    </span>
                    <button className="btn btn-primary" disabled={loading} onClick={raise}>
                        {loading ? 'Saving…' : '+1 EUR'}
                    </button>
                </div>
            ) : (
                <p>Loading…</p>
            )}
        </div>
    )
}

export function mount(element, { hostClient } = {}) {
    const root = createRoot(element)
    root.render(
        <ApolloProvider client={hostClient ?? adminClient}>
            <AdminApp usesHostCache={!!hostClient} />
        </ApolloProvider>,
    )
    // Unmount after the host's current render finishes.
    return () => queueMicrotask(() => root.unmount())
}

// Prototype instrumentation only: lets the host's debug panels show this app's cache.
export const debug = { client: adminClient }
