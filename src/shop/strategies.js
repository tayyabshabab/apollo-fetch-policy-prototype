/*
 * The strategies to compare. `options()` returns what a reader passes to useQuery.
 * `code` is what the strategy looks like in a real app, shown in the UI.
 */
export const STRATEGIES = {
    'cache-first': {
        label: 'cache-first',
        tag: 'Apollo default',
        summary: 'Uses the cache if the data is there. Goes to the network only when it is missing.',
        options: () => ({ fetchPolicy: 'cache-first' }),
        code: `useQuery(PRODUCT_QUERY, { variables })
// fetchPolicy: 'cache-first' is the default`,
    },
    'cache-and-network': {
        label: 'cache-and-network',
        summary: 'Shows the cached data right away, then always asks the network and updates.',
        options: () => ({ fetchPolicy: 'cache-and-network' }),
        code: `useQuery(PRODUCT_QUERY, {
  variables,
  fetchPolicy: 'cache-and-network',
})`,
    },
    'network-only-next': {
        label: "network-only + nextFetchPolicy: 'cache-first'",
        summary: 'Each component goes to the network once when it mounts, then uses the cache while it stays mounted.',
        options: () => ({ fetchPolicy: 'network-only', nextFetchPolicy: 'cache-first' }),
        code: `useQuery(PRODUCT_QUERY, {
  variables,
  fetchPolicy: 'network-only',
  nextFetchPolicy: 'cache-first',
})`,
    },
    'entry-flag': {
        label: 'Refresh on entry: per-visit flag',
        summary:
            'The page root remembers what was fetched during this visit. Only the first reader goes to the network, the others read the cache.',
        options: ({ isFirstInVisit }) =>
            isFirstInVisit
                ? { fetchPolicy: 'network-only', nextFetchPolicy: 'cache-first' }
                : { fetchPolicy: 'cache-first' },
        code: `// Page root: a new Set on every visit
<VisitContext.Provider value={useState(() => new Set())[0]}>

// Each reader (shared hook):
const fetched = useContext(VisitContext)
const [first] = useState(() => !fetched.has(key) && !!fetched.add(key))
useQuery(PRODUCT_QUERY, first
  ? { variables, fetchPolicy: 'network-only', nextFetchPolicy: 'cache-first' }
  : { variables, fetchPolicy: 'cache-first' })`,
    },
    'evict-on-entry': {
        label: 'Refresh on entry: evict on entry',
        summary:
            'The page root removes the product from the cache when the page mounts. Every reader uses cache-first and finds the data missing. Readers with the same query share one request; readers with their own query each send one.',
        evictOnEntry: true,
        options: () => ({ fetchPolicy: 'cache-first' }),
        code: `// Page root, before the children render:
useState(() => {
  client.cache.evict({ fieldName: 'product' })
  client.cache.gc()
})

// Each reader:
useQuery(PRODUCT_QUERY, { variables }) // cache-first`,
    },
}
