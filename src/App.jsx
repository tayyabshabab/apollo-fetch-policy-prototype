import React, { createContext, useContext, useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { ApolloProvider, useMutation, useQuery } from '@apollo/client'
import { adminClient, shopClient, PRODUCTS_QUERY, UPDATE_PRICE } from './apollo'
import { requestLog } from './network'

/*
 * Strategies to compare. Each one decides the options passed to useQuery.
 */
const STRATEGIES = {
    'cache-first': {
        label: 'cache-first (Apollo default)',
        hint: 'Network only when the data is not in the cache yet. Coming back after a change elsewhere shows the old price.',
    },
    'cache-and-network': {
        label: 'cache-and-network',
        hint: 'Shows cached data first, then always asks the network. Every mounting component triggers a request (unless one is already in flight).',
    },
    'network-only-next': {
        label: "network-only + nextFetchPolicy: 'cache-first'",
        hint: 'Each useQuery goes to the network once when it mounts, then uses the cache while it stays mounted.',
    },
    'entry-flag': {
        label: 'Refresh on entry — shared hook with per-visit flag',
        hint: 'Only the first useProducts call per page visit goes to the network. Others read the cache (may briefly show the old price until the first request returns).',
    },
    'evict-on-entry': {
        label: 'Refresh on entry — evict on entry + cache-first',
        hint: 'The page evicts the products from the cache when it mounts, then every reader uses cache-first. One request per visit, no flash of the old price.',
    },
}

// Per page visit: remembers which resources were already fetched.
const VisitContext = createContext(null)

function useProducts(strategy, currency) {
    const fetchedThisVisit = useContext(VisitContext)
    const key = `products:${currency}`

    // Decide once per component mount, so re-renders keep the same choice.
    const [isFirstInVisit] = useState(() => {
        if (strategy !== 'entry-flag' || !fetchedThisVisit) return false
        const first = !fetchedThisVisit.has(key)
        fetchedThisVisit.add(key)
        return first
    })

    let options
    switch (strategy) {
        case 'cache-and-network':
            options = { fetchPolicy: 'cache-and-network' }
            break
        case 'network-only-next':
            options = { fetchPolicy: 'network-only', nextFetchPolicy: 'cache-first' }
            break
        case 'entry-flag':
            options = isFirstInVisit
                ? { fetchPolicy: 'network-only', nextFetchPolicy: 'cache-first' }
                : { fetchPolicy: 'cache-first' }
            break
        default:
            options = { fetchPolicy: 'cache-first' }
    }

    return useQuery(PRODUCTS_QUERY, { variables: { currency }, ...options })
}

function ProductBox({ title, strategy, currency }) {
    const { data, loading } = useProducts(strategy, currency)
    return (
        <div className="card">
            <h4>{title}</h4>
            {loading && !data && <p className="muted">Loading…</p>}
            <ul>
                {data?.products.map(p => (
                    <li key={p.id}>
                        {p.name}:{' '}
                        <strong>
                            {p.price} {p.currency}
                        </strong>
                    </li>
                ))}
            </ul>
            {loading && data && <p className="muted">Refreshing…</p>}
        </div>
    )
}

function ShopPage({ strategy }) {
    const [currency, setCurrency] = useState('EUR')
    const [showRecentlyViewed, setShowRecentlyViewed] = useState(false)

    // A new Set per page mount = a new visit.
    const [fetchedThisVisit] = useState(() => new Set())

    // Evict on entry. Runs once, during the first render, before the children query.
    useState(() => {
        if (strategy === 'evict-on-entry') {
            shopClient.cache.evict({ fieldName: 'products' })
            shopClient.cache.gc()
        }
        return null
    })

    return (
        <VisitContext.Provider value={fetchedThisVisit}>
            <section>
                <h2>Shop</h2>
                <p className="muted">
                    Three boxes show the same product prices. They mount together, so Apollo can merge their requests
                    if they are in flight at the same moment. "Recently viewed" mounts later, on demand.
                </p>
                <div className="toolbar">
                    <label>
                        Currency (query variables):{' '}
                        <select value={currency} onChange={e => setCurrency(e.target.value)}>
                            <option value="EUR">EUR</option>
                            <option value="USD">USD</option>
                        </select>
                    </label>
                    <button onClick={() => setShowRecentlyViewed(s => !s)}>
                        {showRecentlyViewed ? 'Hide' : 'Show'} recently viewed (mounts a 4th reader)
                    </button>
                </div>
                <div className="cards">
                    <ProductBox title="Product list" strategy={strategy} currency={currency} />
                    <ProductBox title="Deals banner" strategy={strategy} currency={currency} />
                    <ProductBox title="Shopping cart" strategy={strategy} currency={currency} />
                    {showRecentlyViewed && (
                        <ProductBox title="Recently viewed" strategy={strategy} currency={currency} />
                    )}
                </div>
            </section>
        </VisitContext.Provider>
    )
}

function AdminPage({ editClient }) {
    const client = editClient === 'admin' ? adminClient : shopClient
    // The admin page reads with its own client so it always shows the backend's latest prices.
    const { data } = useQuery(PRODUCTS_QUERY, {
        client,
        variables: { currency: 'EUR' },
        fetchPolicy: 'network-only',
    })
    const [updatePrice, { loading }] = useMutation(UPDATE_PRICE, { client })

    return (
        <section>
            <h2>
                Admin: change prices (
                {editClient === 'admin' ? 'separate app with its own Apollo client and cache' : 'shop client'})
            </h2>
            <p className="muted">Raise a price here, then go back to the shop and compare what each strategy shows.</p>
            <ul>
                {data?.products.map(p => (
                    <li key={p.id}>
                        {p.name}:{' '}
                        <strong>
                            {p.price} {p.currency}
                        </strong>{' '}
                        <button
                            disabled={loading}
                            onClick={() => updatePrice({ variables: { sku: p.sku, price: p.price + 1 } })}
                        >
                            +1 {p.currency}
                        </button>
                    </li>
                ))}
            </ul>
        </section>
    )
}

function RequestLogPanel() {
    const entries = useSyncExternalStore(requestLog.subscribe, requestLog.getSnapshot)
    return (
        <div className="panel">
            <h3>Network requests ({entries.length})</h3>
            <p className="muted">
                Every row is a real HTTP request to POST /graphql (also visible in the DevTools Network tab). Cache hits
                do not appear.
            </p>
            <table>
                <thead>
                    <tr>
                        <th>Time</th>
                        <th>Client</th>
                        <th>Operation</th>
                        <th>Variables</th>
                    </tr>
                </thead>
                <tbody>
                    {entries.map((e, i) => (
                        <tr key={i}>
                            <td>{e.at}</td>
                            <td>{e.client}</td>
                            <td>{e.operation}</td>
                            <td>{e.variables}</td>
                        </tr>
                    ))}
                </tbody>
            </table>
        </div>
    )
}

function CachePanel() {
    const [, setTick] = useState(0)
    useEffect(() => {
        const id = setInterval(() => setTick(t => t + 1), 500)
        return () => clearInterval(id)
    }, [])

    const describe = client =>
        Object.values(client.cache.extract())
            .filter(entry => entry.__typename === 'Product')
            .map(p => `${p.name} = ${p.price} ${p.currency}`)

    return (
        <div className="panel">
            <h3>Cache contents</h3>
            <h4>Shop cache</h4>
            <ul>
                {describe(shopClient).map(line => (
                    <li key={line}>{line}</li>
                ))}
            </ul>
            <h4>Admin cache</h4>
            <ul>
                {describe(adminClient).map(line => (
                    <li key={line}>{line}</li>
                ))}
            </ul>
        </div>
    )
}

export default function App() {
    const [page, setPage] = useState('shop')
    const [strategy, setStrategy] = useState('cache-first')
    const [editClient, setEditClient] = useState('admin')
    const [keepAlive, setKeepAlive] = useState(false)
    const [runId, setRunId] = useState(0)
    const visitedShop = useRef(false)

    const reset = () => {
        shopClient.cache.reset()
        adminClient.cache.reset()
        requestLog.clear()
        setRunId(id => id + 1)
    }

    if (page === 'shop') visitedShop.current = true

    return (
        <ApolloProvider client={shopClient}>
            <header>
                <h1>Apollo fetch policy prototype</h1>
                <div className="settings">
                    <label>
                        Strategy:{' '}
                        <select
                            value={strategy}
                            onChange={e => {
                                setStrategy(e.target.value)
                                reset()
                            }}
                        >
                            {Object.entries(STRATEGIES).map(([value, { label }]) => (
                                <option key={value} value={value}>
                                    {label}
                                </option>
                            ))}
                        </select>
                    </label>
                    <label>
                        Price changes go through:{' '}
                        <select value={editClient} onChange={e => setEditClient(e.target.value)}>
                            <option value="admin">Admin app client (own cache)</option>
                            <option value="shop">Shop client (shared cache)</option>
                        </select>
                    </label>
                    <label>
                        <input type="checkbox" checked={keepAlive} onChange={e => setKeepAlive(e.target.checked)} />{' '}
                        Keep shop page mounted when hidden
                    </label>
                    <button onClick={reset}>Reset caches and log</button>
                </div>
                <p className="hint">{STRATEGIES[strategy].hint}</p>
                <nav>
                    <button className={page === 'shop' ? 'active' : ''} onClick={() => setPage('shop')}>
                        Shop
                    </button>
                    <button className={page === 'admin' ? 'active' : ''} onClick={() => setPage('admin')}>
                        Admin
                    </button>
                </nav>
            </header>

            <main key={runId}>
                <div className="page">
                    {keepAlive ? (
                        // Keep-alive: the shop page stays mounted and is only hidden.
                        visitedShop.current && (
                            <div style={{ display: page === 'shop' ? 'block' : 'none' }}>
                                <ShopPage strategy={strategy} />
                            </div>
                        )
                    ) : (
                        // Normal routing: leaving the page unmounts it.
                        page === 'shop' && <ShopPage strategy={strategy} />
                    )}
                    {page === 'admin' && <AdminPage editClient={editClient} />}
                </div>
                <aside>
                    <RequestLogPanel />
                    <CachePanel />
                </aside>
            </main>
        </ApolloProvider>
    )
}
