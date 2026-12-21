/*
 * The fake backend's "database": one product, price stored in EUR.
 * Lives in browser memory, so every viewer has their own copy. "Reset" restores it.
 */

const INITIAL_PRICE_EUR = 18
const EUR_TO_USD = 1.1

let priceEur = INITIAL_PRICE_EUR
const listeners = new Set()
const notify = () => listeners.forEach(l => l())

export const PRODUCT = { sku: 'coffee', name: 'Coffee beans 1 kg' }

export const toPrice = (eur, currency) => (currency === 'USD' ? Math.round(eur * EUR_TO_USD * 100) / 100 : eur)

export const db = {
    getPriceEur: () => priceEur,
    setPriceEur: value => {
        priceEur = value
        notify()
    },
    reset: () => {
        priceEur = INITIAL_PRICE_EUR
        notify()
    },
    subscribe: listener => {
        listeners.add(listener)
        return () => listeners.delete(listener)
    },
}
