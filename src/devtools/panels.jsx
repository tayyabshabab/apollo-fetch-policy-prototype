import React, { useEffect, useState, useSyncExternalStore } from 'react'
import { db, PRODUCT } from '../backend/db'
import { events } from './store'

export function ServerCard() {
    const price = useSyncExternalStore(db.subscribe, db.getPriceEur)
    return (
        <div className="panel server-card">
            <h3>Server (the truth)</h3>
            <p>
                {PRODUCT.name}: <strong className="price-inline">{price} EUR</strong>
            </p>
            <p className="muted small">Boxes that show a different price are marked OLD PRICE.</p>
        </div>
    )
}

const KIND_LABEL = {
    action: 'you',
    network: 'network',
    cache: 'cache',
    merged: 'merged',
    stale: 'old price',
    server: 'server',
}

export function Timeline() {
    const list = useSyncExternalStore(events.subscribe, events.get)
    const [showAdmin, setShowAdmin] = useState(false)
    const visible = list.filter(e => showAdmin || !(e.app === 'admin' && e.kind === 'network'))

    return (
        <div className="panel">
            <div className="panel-head">
                <h3>What happened</h3>
                <label className="small">
                    <input type="checkbox" checked={showAdmin} onChange={e => setShowAdmin(e.target.checked)} /> show
                    admin app requests
                </label>
            </div>
            <p className="muted small">
                Newest first. Every <span className="kind kind-network">network</span> request is a real HTTP request
                (DevTools Network tab, filter "graphql"). <span className="kind kind-cache">cache</span> and{' '}
                <span className="kind kind-merged">merged</span> reads cost no request.
            </p>
            <ol className="timeline">
                {visible.length === 0 && <li className="muted">Nothing yet.</li>}
                {visible.map(e => (
                    <li key={e.id}>
                        <span className="at">+{e.at.toFixed(1)} s</span>
                        <span className={`kind kind-${e.kind}`}>{KIND_LABEL[e.kind]}</span>
                        <span className={`app app-${e.app}`}>{e.app}</span>
                        <span>{e.text}</span>
                    </li>
                ))}
            </ol>
        </div>
    )
}

function describeCache(client) {
    const products = Object.values(client.cache.extract()).filter(entry => entry.__typename === 'Product')
    return products.length ? products.map(p => `${p.name} = ${p.price} ${p.currency}`) : ['(empty)']
}

export function CachePanel({ shopClient, adminClient, sharedCache }) {
    const [, setTick] = useState(0)
    useEffect(() => {
        const id = setInterval(() => setTick(t => t + 1), 300)
        return () => clearInterval(id)
    }, [])

    return (
        <div className="panel">
            <h3>What each Apollo cache holds</h3>
            <div className="caches">
                <div className="cache cache-shop">
                    <h4>Shop cache{sharedCache ? ' (shared with admin)' : ''}</h4>
                    <ul>
                        {describeCache(shopClient).map(line => (
                            <li key={line}>{line}</li>
                        ))}
                    </ul>
                </div>
                <div className="cache cache-admin">
                    <h4>Admin cache</h4>
                    {sharedCache ? (
                        <p className="muted small">Not used: the admin app uses the shop's client.</p>
                    ) : (
                        <ul>
                            {describeCache(adminClient).map(line => (
                                <li key={line}>{line}</li>
                            ))}
                        </ul>
                    )}
                </div>
            </div>
        </div>
    )
}
