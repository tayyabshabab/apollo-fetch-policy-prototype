import { ApolloClient, InMemoryCache, gql } from '@apollo/client'
import { createInstrumentedLink } from '../devtools/instrumentedLink'

// The admin micro-frontend has its own copy of the GraphQL documents. It shares the schema with the shop, not code.
export const ADMIN_PRODUCT_QUERY = gql`
    query AdminProduct($sku: ID!, $currency: String!) {
        product(sku: $sku, currency: $currency) {
            id
            sku
            name
            price
            currency
        }
    }
`

export const UPDATE_PRICE = gql`
    mutation UpdatePrice($sku: ID!, $priceEur: Float!) {
        updatePrice(sku: $sku, priceEur: $priceEur) {
            id
            sku
            name
            price
            currency
        }
    }
`

// The admin app's own Apollo client and cache, created once when the micro-frontend is loaded.
export const adminClient = new ApolloClient({
    cache: new InMemoryCache(),
    link: createInstrumentedLink('admin'),
})
