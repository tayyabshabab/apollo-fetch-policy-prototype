import { http, HttpResponse, delay } from 'msw'
import { buildSchema, graphql } from 'graphql'
import { db, PRODUCT, toPrice } from './db'

/*
 * A fake GraphQL server, run in the browser by Mock Service Worker (MSW).
 * Apollo sends real HTTP requests to POST /graphql; the service worker answers them.
 * So every request that gets past the Apollo cache shows up in the DevTools Network tab,
 * and no Node server is needed (works in CodeSandbox, StackBlitz or any static host).
 */

export const NETWORK_DELAY_MS = 500

const schema = buildSchema(`
    type Product {
        id: ID!
        sku: ID!
        name: String!
        price: Float!
        currency: String!
    }

    type Query {
        product(sku: ID!, currency: String!): Product!
    }

    type Mutation {
        updatePrice(sku: ID!, priceEur: Float!): Product!
    }
`)

const toProduct = currency => ({
    // Each currency is its own entity (Product:coffee-EUR, Product:coffee-USD), so the cache keeps them apart.
    id: `${PRODUCT.sku}-${currency}`,
    sku: PRODUCT.sku,
    name: PRODUCT.name,
    price: toPrice(db.getPriceEur(), currency),
    currency,
})

const rootValue = {
    product: ({ currency }) => toProduct(currency),
    updatePrice: ({ priceEur }) => {
        db.setPriceEur(priceEur)
        // Like many real mutations, it only returns the entity it was called for (EUR).
        return toProduct('EUR')
    },
}

export const handlers = [
    http.post('*/graphql', async ({ request }) => {
        const { query, variables, operationName } = await request.json()
        await delay(NETWORK_DELAY_MS)
        const result = await graphql({ schema, source: query, rootValue, variableValues: variables, operationName })
        return HttpResponse.json(result)
    }),
]
