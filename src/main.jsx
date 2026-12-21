import React from 'react'
import { createRoot } from 'react-dom/client'
import { setupWorker } from 'msw/browser'
import { handlers } from './backend/handlers'
import App from './shell/App'
import './styles.css'

const root = createRoot(document.getElementById('root'))

function WorkerError({ error }) {
    return (
        <div className="worker-error">
            <h2>The fake server could not start</h2>
            <p>
                This prototype answers its GraphQL requests with a service worker (Mock Service Worker). Some embedded
                previews block service workers.
            </p>
            <p>
                <strong>Open the preview in its own browser tab</strong> and reload.
            </p>
            <pre>{String(error?.message ?? error)}</pre>
        </div>
    )
}

// Start the fake GraphQL server (a service worker) before the apps send their first request.
setupWorker(...handlers)
    .start({
        onUnhandledRequest: 'bypass',
        quiet: true,
        serviceWorker: { url: `${import.meta.env.BASE_URL}mockServiceWorker.js` },
    })
    .then(() => root.render(<App />))
    .catch(error => root.render(<WorkerError error={error} />))
