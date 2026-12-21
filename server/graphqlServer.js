import { buildSchema, graphql } from 'graphql'

/*
 * A fake GraphQL backend for a small online shop, served by the Vite dev server
 * at POST /graphql (see vite.config.js). Every request the app sends is a real
 * HTTP request, visible in the browser DevTools Network tab.
 */

const schema = buildSchema(`
    type Product {
        id: ID!
        sku: ID!
        name: String!
        price: Float!
        currency: String!
    }

    type Query {
        products(currency: String!): [Product!]!
    }

    type Mutation {
        updatePrice(sku: ID!, price: Float!): Product!
    }
`)

// The "database", with prices stored in EUR. Edits persist until the dev server restarts.
const db = [
    { sku: 'coffee', name: 'Coffee beans 1 kg', price: 18 },
    { sku: 'mug', name: 'Ceramic mug', price: 9 },
    { sku: 'grinder', name: 'Hand grinder', price: 45 },
]

const EUR_TO_USD = 1.1

const toProduct = (row, currency) => ({
    // Each currency is its own entity, so the cache keeps them apart.
    id: `${row.sku}-${currency}`,
    sku: row.sku,
    name: row.name,
    price: currency === 'USD' ? Math.round(row.price * EUR_TO_USD * 100) / 100 : row.price,
    currency,
})

const rootValue = {
    products: ({ currency }) => db.map(row => toProduct(row, currency)),
    updatePrice: ({ sku, price }) => {
        const row = db.find(r => r.sku === sku)
        row.price = price
        return toProduct(row, 'EUR')
    },
}

const NETWORK_DELAY_MS = 500

const readBody = req =>
    new Promise((resolve, reject) => {
        let body = ''
        req.on('data', chunk => (body += chunk))
        req.on('end', () => resolve(body))
        req.on('error', reject)
    })

export function graphqlMiddleware() {
    return async (req, res, next) => {
        if (!req.url.startsWith('/graphql') || req.method !== 'POST') return next()
        const { query, variables, operationName } = JSON.parse(await readBody(req))
        const result = await graphql({ schema, source: query, rootValue, variableValues: variables, operationName })
        setTimeout(() => {
            res.setHeader('Content-Type', 'application/json')
            res.end(JSON.stringify(result))
        }, NETWORK_DELAY_MS)
    }
}
