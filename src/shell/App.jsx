import React, { useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { ApolloProvider } from '@apollo/client/react'
import { shopClient } from '../shop/apollo'
import { ShopPage } from '../shop/ShopPage'
import { STRATEGIES } from '../shop/strategies'
import { mount as mountAdmin, debug as adminDebug } from '../admin-mfe'
import { db } from '../backend/db'
import { NETWORK_DELAY_MS } from '../backend/handlers'
import { CachePanel, ServerCard, Timeline } from '../devtools/panels'
import { log, requests, resetDevtools, since } from '../devtools/store'

// Settings live in the URL, so a link can point at one exact case.
function readUrlSettings() {
    const params = new URLSearchParams(window.location.search)
    const strategy = params.get('strategy')
    return {
        strategy: strategy in STRATEGIES ? strategy : 'cache-first',
        sharedCache: params.get('cache') === 'shared',
        keepAlive: params.get('keepAlive') === '1',
        ownQueries: params.get('queries') === 'own',
    }
}

function writeUrlSettings({ strategy, sharedCache, keepAlive, ownQueries }) {
    const params = new URLSearchParams()
    params.set('strategy', strategy)
    if (sharedCache) params.set('cache', 'shared')
    if (keepAlive) params.set('keepAlive', '1')
    if (ownQueries) params.set('queries', 'own')
    window.history.replaceState(null, '', `${window.location.pathname}?${params}`)
}

// The host mounts the admin micro-frontend into a plain DOM element.
function MicroFrontendSlot({ hostClient }) {
    const ref = useRef(null)
    useEffect(() => mountAdmin(ref.current, { hostClient }), [hostClient])
    return <div ref={ref} />
}

function useVisitRequestCount(visitStart) {
    return useSyncExternalStore(
        requests.subscribe,
        () => requests.get().filter(r => r.app === 'shop' && r.startedAt >= visitStart).length,
    )
}

function HowToTest() {
    return (
        <div className="panel how-to">
            <h3>How to test</h3>
            <ol>
                <li>
                    On the <strong>Shop page</strong>, note the price and the requests.
                </li>
                <li>
                    Open the <strong>Admin page</strong> and click <strong>+1 EUR</strong>.
                </li>
                <li>
                    Go back to the <strong>Shop page</strong>. Is the price fresh? How many requests did it cost?
                </li>
                <li>
                    Click <strong>Show "Recently viewed"</strong>, then hide and show it again. Does a component that
                    mounts later cost a request?
                </li>
            </ol>
            <p className="muted small">
                Then pick another strategy and repeat. Changing a setting starts a fresh run: caches, server price and
                log are reset.
            </p>
            <h3>More to try</h3>
            <ul className="small">
                <li>
                    <strong>Only hides it (keep-alive)</strong> with a network-only strategy: does refresh on entry still
                    work?
                </li>
                <li>
                    <strong>One shared cache</strong> with cache-first: no strategy needed? Then switch the currency to
                    USD.
                </li>
                <li>
                    <strong>Each box has its own query</strong>: Apollo only merges identical queries. How many requests
                    does a visit cost now?
                </li>
                <li>
                    <strong>Currency</strong> USD, then back to EUR: does a cached EUR price get fetched again?
                </li>
            </ul>
        </div>
    )
}

export default function App() {
    const [settings, setSettings] = useState(readUrlSettings)
    const { strategy, sharedCache, keepAlive, ownQueries } = settings
    const [page, setPage] = useState('shop')
    const [run, setRun] = useState({ id: 0, resetting: false })
    const [visitStart, setVisitStart] = useState(0)
    const shopVisited = useRef(true)
    const visitRequestCount = useVisitRequestCount(visitStart)

    useEffect(() => writeUrlSettings(settings), [settings])

    // Reset in two steps: first unmount everything, then clear caches and remount.
    useEffect(() => {
        if (!run.resetting) return
        let cancelled = false
        // clearStore (not cache.reset) also drops requests still in flight from the previous run,
        // so a late response cannot write old data into the fresh cache.
        Promise.all([shopClient.clearStore(), adminDebug.client.clearStore()]).then(() => {
            if (cancelled) return
            db.reset()
            resetDevtools()
            shopVisited.current = page === 'shop'
            setVisitStart(0)
            log('you', 'action', `Fresh run: ${STRATEGIES[strategy].label}${page === 'shop' ? ', Shop page mounted' : ''}`)
            setRun(r => ({ id: r.id + 1, resetting: false }))
        })
        return () => {
            cancelled = true
        }
    }, [run.resetting])

    // Logged during the first render, so it comes before the shop's first request.
    useState(() => log('you', 'action', `Started: ${STRATEGIES[strategy].label}, Shop page mounted`))

    const reset = () => setRun(r => ({ ...r, resetting: true }))
    const changeSettings = patch => {
        setSettings(s => ({ ...s, ...patch }))
        reset()
    }

    const goTo = next => {
        if (next === page) return
        if (page === 'shop') {
            log(
                'you',
                'action',
                keepAlive
                    ? 'You left the Shop page. It stays mounted, only hidden (keep-alive): its queries keep running'
                    : 'You left the Shop page. It unmounts: its components and queries are gone',
            )
        }
        if (next === 'shop') {
            setVisitStart(since())
            log(
                'you',
                'action',
                keepAlive && shopVisited.current
                    ? 'You opened the Shop page. It was only hidden, so nothing mounts again'
                    : 'You opened the Shop page. It mounts again, with new components and queries',
            )
            shopVisited.current = true
        } else {
            log('you', 'action', 'You opened the Admin page. The admin micro-frontend mounts')
        }
        setPage(next)
    }

    const strategyInfo = STRATEGIES[strategy]

    return (
        <ApolloProvider client={shopClient}>
            <header className="header">
                <h1>When does Apollo Client fetch, and when does it use the cache?</h1>
                <p className="lead">
                    Two apps run in one page, like micro-frontends: a <span className="app app-shop">shop</span> app
                    (the host) and an <span className="app app-admin">admin</span> app it embeds. Each has its own Apollo
                    Client and cache. The admin raises a price. When you go back to the shop, does it show the new
                    price, and how many requests does that cost? Fake server, {NETWORK_DELAY_MS} ms delay, Apollo Client
                    4.
                </p>
            </header>

            <section className="settings">
                <div className="panel">
                    <h3>1. Pick a strategy (what the shop boxes pass to useQuery)</h3>
                    <div className="strategy-layout">
                        <div className="strategies">
                            {Object.entries(STRATEGIES).map(([key, s]) => (
                                <label key={key} className={`strategy ${key === strategy ? 'selected' : ''}`}>
                                    <input
                                        type="radio"
                                        name="strategy"
                                        checked={key === strategy}
                                        onChange={() => changeSettings({ strategy: key })}
                                    />
                                    <span>
                                        <strong>{s.label}</strong>
                                        {s.tag && <span className="tag">{s.tag}</span>}
                                        <span className="muted small block">{s.summary}</span>
                                    </span>
                                </label>
                            ))}
                        </div>
                        <pre className="code">{strategyInfo.code}</pre>
                    </div>
                </div>
                <div className="panel">
                    <h3>2. Setup</h3>
                    <fieldset>
                        <legend>Apollo caches</legend>
                        <label className="block">
                            <input
                                type="radio"
                                checked={!sharedCache}
                                onChange={() => changeSettings({ sharedCache: false })}
                            />{' '}
                            One cache per app (today)
                        </label>
                        <label className="block">
                            <input
                                type="radio"
                                checked={sharedCache}
                                onChange={() => changeSettings({ sharedCache: true })}
                            />{' '}
                            One shared cache (the shop passes its client to the admin app)
                        </label>
                    </fieldset>
                    <fieldset>
                        <legend>Queries in the shop boxes</legend>
                        <label className="block">
                            <input
                                type="radio"
                                checked={!ownQueries}
                                onChange={() => changeSettings({ ownQueries: false })}
                            />{' '}
                            Same query in every box (one shared hook)
                        </label>
                        <label className="block">
                            <input
                                type="radio"
                                checked={ownQueries}
                                onChange={() => changeSettings({ ownQueries: true })}
                            />{' '}
                            Each box has its own query (colocated, own fields)
                        </label>
                    </fieldset>
                    <fieldset>
                        <legend>Leaving the Shop page</legend>
                        <label className="block">
                            <input
                                type="radio"
                                checked={!keepAlive}
                                onChange={() => changeSettings({ keepAlive: false })}
                            />{' '}
                            Unmounts it (normal routing)
                        </label>
                        <label className="block">
                            <input type="radio" checked={keepAlive} onChange={() => changeSettings({ keepAlive: true })} />{' '}
                            Only hides it (keep-alive tabs)
                        </label>
                    </fieldset>
                    <button className="btn" onClick={reset}>
                        Start a fresh run
                    </button>
                </div>
                <HowToTest />
            </section>

            {!run.resetting && (
                <main className="main" key={run.id}>
                    <div className="app-frame-column">
                        <nav className="tabs">
                            <button className={page === 'shop' ? 'tab active' : 'tab'} onClick={() => goTo('shop')}>
                                Shop page
                            </button>
                            <button className={page === 'admin' ? 'tab active' : 'tab'} onClick={() => goTo('admin')}>
                                Admin page
                            </button>
                        </nav>

                        {(page === 'shop' || (keepAlive && shopVisited.current)) && (
                            <div className="frame frame-shop" style={{ display: page === 'shop' ? 'block' : 'none' }}>
                                <div className="frame-label">
                                    Shop app (host) · shop Apollo client and cache · strategy: {strategyInfo.label}
                                </div>
                                <ShopPage strategy={strategy} ownQueries={ownQueries} visitRequestCount={visitRequestCount} />
                            </div>
                        )}
                        {page === 'admin' && (
                            <div className="frame frame-admin">
                                <div className="frame-label">
                                    Admin app (micro-frontend) · separate React root ·{' '}
                                    {sharedCache ? "uses the shop's Apollo client" : 'own Apollo client and cache'}
                                </div>
                                <MicroFrontendSlot hostClient={sharedCache ? shopClient : undefined} />
                            </div>
                        )}
                    </div>
                    <aside className="side">
                        <ServerCard />
                        <CachePanel shopClient={shopClient} adminClient={adminDebug.client} sharedCache={sharedCache} />
                        <Timeline />
                    </aside>
                </main>
            )}
        </ApolloProvider>
    )
}
