import { ApolloClient, InMemoryCache, gql } from '@apollo/client'
import { createNetworkLink } from './network'

export const PRODUCTS_QUERY = gql`
    query Products($currency: String!) {
        products(currency: $currency) {
            id
            sku
            name
            price
            currency
        }
    }
`

export const UPDATE_PRICE = gql`
    mutation UpdatePrice($sku: ID!, $price: Float!) {
        updatePrice(sku: $sku, price: $price) {
            id
            sku
            name
            price
            currency
        }
    }
`

// The main shop app: renders the shop page.
export const shopClient = new ApolloClient({
    name: 'shop',
    cache: new InMemoryCache(),
    link: createNetworkLink('shop'),
})

// The admin app, embedded in the shop as a micro-frontend with its own Apollo client and cache.
// Price changes made through it only update its own cache, not the shop's.
export const adminClient = new ApolloClient({
    name: 'admin',
    cache: new InMemoryCache(),
    link: createNetworkLink('admin'),
})
