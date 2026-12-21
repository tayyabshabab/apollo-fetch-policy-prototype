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
