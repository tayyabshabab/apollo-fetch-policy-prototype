import { ApolloClient, InMemoryCache, gql } from '@apollo/client'
import { createInstrumentedLink } from '../devtools/instrumentedLink'

export const PRODUCT_QUERY = gql`
    query Product($sku: ID!, $currency: String!) {
        product(sku: $sku, currency: $currency) {
            id
            sku
            name
            price
            currency
        }
    }
`

// The shop app (the host). It renders the shop page and has its own Apollo client and cache.
export const shopClient = new ApolloClient({
    cache: new InMemoryCache(),
    link: createInstrumentedLink('shop'),
})

/*
 * "Each box has its own query": every component asks for exactly the fields it needs,
 * the way colocated GraphQL queries usually work. The results land on the same cache entry
 * (Product:coffee-EUR), but Apollo only merges requests with the same query document and
 * variables, so different queries are never merged into one request.
 */
export const OWN_QUERIES = {
    'Product list': gql`
        query ProductListBox($sku: ID!, $currency: String!) {
            product(sku: $sku, currency: $currency) {
                id
                sku
                name
                price
                currency
            }
        }
    `,
    'Deals banner': gql`
        query DealsBannerBox($sku: ID!, $currency: String!) {
            product(sku: $sku, currency: $currency) {
                id
                name
                price
                currency
            }
        }
    `,
    'Shopping cart': gql`
        query ShoppingCartBox($sku: ID!, $currency: String!) {
            product(sku: $sku, currency: $currency) {
                id
                sku
                price
                currency
            }
        }
    `,
    'Recently viewed': gql`
        query RecentlyViewedBox($sku: ID!, $currency: String!) {
            product(sku: $sku, currency: $currency) {
                id
                name
                price
                currency
            }
        }
    `,
}

export const operationName = document => document.definitions[0].name.value

// The fields a query selects on `product`, for display.
export const selectedFields = document =>
    document.definitions[0].selectionSet.selections[0].selectionSet.selections.map(s => s.name.value)
