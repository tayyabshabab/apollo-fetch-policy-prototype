import React, { createContext, useContext, useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { useApolloClient, useQuery } from '@apollo/client/react'
import { OWN_QUERIES, PRODUCT_QUERY, operationName, selectedFields } from './apollo'
import { STRATEGIES } from './strategies'
import { db, PRODUCT, toPrice } from '../backend/db'
import { lastFinishedRequest, lastFinishedRequestOf, log, nextMountNumber, requests, since } from '../devtools/store'

// Per page visit: remembers which data was already fetched (used by the "per-visit flag" strategy).
const VisitContext = createContext(null)

function useServerPrice(currency) {
    return useSyncExternalStore(db.subscribe, () => toPrice(db.getPriceEur(), currency))
}

// The hook every reader uses. The strategy decides the useQuery options, `query` the document.
function useProduct(strategyKey, query, currency, context) {
    const strategy = STRATEGIES[strategyKey]
    const fetchedThisVisit = useContext(VisitContext)
    const key = `product:${currency}`

    // Decided once per mount, so re-renders keep the same choice.
    const [isFirstInVisit] = useState(() => {
        if (strategyKey !== 'entry-flag') return false
        const first = !fetchedThisVisit.has(key)
        fetchedThisVisit.add(key)
        return first
    })

    return useQuery(query, {
        variables: { sku: PRODUCT.sku, currency },
        context,
        ...strategy.options({ isFirstInVisit }),
    })
}

/*
 * Watches one reader and explains where its data came from:
 * the cache, a request it sent itself, or a request another reader sent (merged).
 * Also logs how long it showed an old price.
 */
function useReaderExplanation({ title, readerId, operation, currency, data, loading, price, serverPrice }) {
    const [source, setSource] = useState(null)
    const track = useRef({ waiting: false, readPending: true, lastShown: null, staleSince: null, staleValue: null })

    // A new read starts on mount and on every variables change.
    useEffect(() => {
        track.current.readPending = true
    }, [currency])

    useEffect(() => {
        const t = track.current
        if (loading) {
            t.waiting = true
            return
        }
        if (!data) return
        const shown = `${data.product.price} ${data.product.currency}`
        const changed = t.lastShown != null && t.lastShown !== shown
        t.lastShown = shown
        if (t.waiting) {
            t.waiting = false
            t.readPending = false
            const request = lastFinishedRequest(operation, { sku: PRODUCT.sku, currency })
            if (request && request.reader === readerId) {
                setSource({ kind: 'network', text: `network · sent request #${request.id}` })
                log('shop', 'network', `${title}: got ${shown} from its own request #${request.id}`)
            } else if (request) {
                setSource({ kind: 'merged', text: `network · merged into #${request.id} (sent by ${request.readerTitle})` })
                log(
                    'shop',
                    'merged',
                    `${title}: got ${shown} from request #${request.id}, sent by ${request.readerTitle} (merged, no extra request)`,
                )
            } else {
                // No request for this query: the data arrived in the cache through another component's query.
                setSource({ kind: 'cache', text: "cache · filled by another component's query" })
                log('shop', 'cache', `${title}: got ${shown} from the cache, written by another component's query`)
            }
        } else if (t.readPending) {
            t.readPending = false
            setSource({ kind: 'cache', text: 'cache · no request' })
            log('shop', 'cache', `${title}: showed ${shown} from the cache, no request`)
        } else if (changed) {
            // Nothing was fetched for this box, but the cache entry it watches was updated by someone else.
            const request = lastFinishedRequestOf('shop')
            const by =
                request?.operation === 'UpdatePrice'
                    ? `the admin's change (request #${request.id})`
                    : request
                      ? `request #${request.id} (sent by ${request.readerTitle ?? request.app})`
                      : 'another write'
            setSource({ kind: 'cache', text: `cache · updated by ${by}` })
            log('shop', 'cache', `${title}: now shows ${shown}. The cache was updated by ${by}; no request of its own`)
        }
    }, [loading, data, currency])

    // Stale tracking: compare what the box shows with what the server has.
    useEffect(() => {
        const t = track.current
        if (price == null) return
        const stale = price !== serverPrice
        if (stale && t.staleSince == null) {
            t.staleSince = since()
            t.staleValue = price
        }
        if (!stale && t.staleSince != null) {
            const seconds = (since() - t.staleSince).toFixed(1)
            log('shop', 'stale', `${title}: showed the old price ${t.staleValue} ${currency} for ${seconds} s, now ${price}`)
            t.staleSince = null
        }
    }, [price, serverPrice])

    return source
}

function ProductBox({ title, strategy, ownQueries, currency, note }) {
    const [mount] = useState(() => nextMountNumber(title))
    const readerId = `${title}#${mount}`
    const query = ownQueries ? OWN_QUERIES[title] : PRODUCT_QUERY
    const operation = operationName(query)
    const { data, loading } = useProduct(strategy, query, currency, { app: 'shop', reader: readerId, readerTitle: title })
    const serverPrice = useServerPrice(currency)
    const price = data?.product.price
    const source = useReaderExplanation({ title, readerId, operation, currency, data, loading, price, serverPrice })
    const sent = useSyncExternalStore(requests.subscribe, () => requests.get().filter(r => r.reader === readerId).length)

    const stale = price != null && price !== serverPrice
    const state = loading ? 'waiting' : price == null ? 'empty' : stale ? 'stale' : 'fresh'

    return (
        <div className={`box box-${state}`}>
            <h4>{title}</h4>
            <div className="badges">
                {state === 'fresh' && <span className="badge badge-fresh">FRESH</span>}
                {stale && <span className="badge badge-stale">OLD PRICE</span>}
                {loading && <span className="badge badge-waiting">FETCHING</span>}
            </div>
            {note && <p className="muted small">{note}</p>}
            <p className="product-name">{PRODUCT.name}</p>
            <p className="price">{price != null ? `${price} ${currency}` : 'Loading…'}</p>
            <p className="small">{stale ? <span className="stale-text">Server has {serverPrice} {currency}</span> : ' '}</p>
            <dl className="box-facts">
                <dt>Data from</dt>
                <dd className={source ? `source-${source.kind}` : ''}>{loading ? 'waiting for the network…' : (source?.text ?? '…')}</dd>
                <dt>Query</dt>
                <dd>
                    <code>{operation}</code> {'{ '}
                    {selectedFields(query).join(' ')}
                    {' }'}
                </dd>
                <dt>This mount</dt>
                <dd>
                    mount #{mount} · {sent} request{sent === 1 ? '' : 's'} sent
                </dd>
            </dl>
        </div>
    )
}

export function ShopPage({ strategy, ownQueries, visitRequestCount }) {
    const client = useApolloClient()
    const [currency, setCurrency] = useState('EUR')
    const [showRecentlyViewed, setShowRecentlyViewed] = useState(false)

    // A new Set per page mount = a new visit.
    const [fetchedThisVisit] = useState(() => new Set())

    // Evict on entry. Runs once, during the first render, before the children query.
    useState(() => {
        if (STRATEGIES[strategy].evictOnEntry) {
            client.cache.evict({ fieldName: 'product' })
            client.cache.gc()
            log('shop', 'action', 'Shop page mounted: evicted the product from the shop cache')
        }
        return null
    })

    const toggleRecentlyViewed = () => {
        log(
            'you',
            'action',
            showRecentlyViewed
                ? 'You hid "Recently viewed" (the component unmounts)'
                : 'You showed "Recently viewed" (a new component mounts)',
        )
        setShowRecentlyViewed(s => !s)
    }

    return (
        <VisitContext.Provider value={fetchedThisVisit}>
            <div className="page-toolbar">
                <div className="visit-counter">
                    Requests since you entered this page: <strong>{visitRequestCount}</strong>
                </div>
                <button className="btn" onClick={toggleRecentlyViewed}>
                    {showRecentlyViewed ? 'Hide' : 'Show'} "Recently viewed"
                </button>
                <label className="small">
                    Currency (changes the query variables):{' '}
                    <select
                        value={currency}
                        onChange={e => {
                            log('you', 'action', `You switched the currency to ${e.target.value}`)
                            setCurrency(e.target.value)
                        }}
                    >
                        <option value="EUR">EUR</option>
                        <option value="USD">USD</option>
                    </select>
                </label>
            </div>
            <p className="muted small">
                Three boxes read the same price and mount together. "Recently viewed" mounts later, when you click the
                button.{' '}
                {ownQueries
                    ? 'Each box sends its own query with the fields it needs.'
                    : 'All boxes use the same query through one shared hook.'}
            </p>
            <div className="boxes">
                <ProductBox title="Product list" strategy={strategy} ownQueries={ownQueries} currency={currency} />
                <ProductBox title="Deals banner" strategy={strategy} ownQueries={ownQueries} currency={currency} />
                <ProductBox title="Shopping cart" strategy={strategy} ownQueries={ownQueries} currency={currency} />
                {showRecentlyViewed && (
                    <ProductBox
                        title="Recently viewed"
                        strategy={strategy}
                        ownQueries={ownQueries}
                        currency={currency}
                        note="Mounted later, on demand"
                    />
                )}
            </div>
        </VisitContext.Provider>
    )
}
