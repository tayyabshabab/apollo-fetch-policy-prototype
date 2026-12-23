# Apollo fetch policy prototype

**Try it live: https://tayyabshabab.github.io/apollo-fetch-policy-prototype/**

A small React + Apollo Client 4 app that shows when Apollo goes to the network and when it
serves data from its cache, across micro-frontends that each have their own Apollo cache.

The example is a tiny online shop:

- The **shop** app (the host) shows one product price in several boxes on one page.
- An **admin** app, embedded in the shop like a micro-frontend, changes the price. It has
  **its own Apollo client and cache**, so the shop's cache is not told about the change.

The question: after the price changes in the admin app, does the shop show the new price
when you go back to it, and how many requests does that cost? The app compares five
strategies for the shop's `useQuery` calls.

## Try it

**Live: https://tayyabshabab.github.io/apollo-fetch-policy-prototype/** (updated on every push to `main`).

The settings are part of the URL, so you can link to one case directly:

- [`cache-first`](https://tayyabshabab.github.io/apollo-fetch-policy-prototype/?strategy=cache-first): the problem, the shop keeps the old price
- [Refresh on entry, evict on entry](https://tayyabshabab.github.io/apollo-fetch-policy-prototype/?strategy=evict-on-entry): one request per visit, no old price
- [`network-only` + `nextFetchPolicy` with keep-alive](https://tayyabshabab.github.io/apollo-fetch-policy-prototype/?strategy=network-only-next&keepAlive=1): hiding the page instead of unmounting it breaks refresh on entry
- [One shared cache](https://tayyabshabab.github.io/apollo-fetch-policy-prototype/?strategy=cache-first&cache=shared): the old setup, for comparison
- [`network-only` + `nextFetchPolicy`, each box with its own query](https://tayyabshabab.github.io/apollo-fetch-policy-prototype/?strategy=network-only-next&queries=own): the realistic cost, one request per component

## Run locally

```bash
npm install
npm run dev
```

Then open the URL Vite prints. To build the static site yourself: `npm run build`, then serve
`dist/`. Online sandboxes that serve their preview through their own service worker
(StackBlitz, for example) cannot run the fake server.

## How it works

- **Fake server in the browser.** [Mock Service Worker](https://mswjs.io) answers
  `POST /graphql` with a 500 ms delay, so every request that gets past the Apollo cache is a
  real HTTP request. You can see it in the DevTools Network tab (filter `graphql`;
  `?client=shop` or `?client=admin` tells the two clients apart). The data lives in browser
  memory, so every viewer has their own copy and a reload resets it. No Node server is
  needed, so the app runs as a static site.
- **Two separate apps.** `src/shop` is the host. `src/admin-mfe` is the micro-frontend: its
  own React root, its own `ApolloProvider` and client, and no imports from the shop. The host
  mounts it into a DOM element with `mount(element)`. With "One shared cache" the host
  passes its own client in, so both apps share one cache.
- **Instrumentation.** `src/devtools` records every request and every read, so each box can
  show where its data came from: the cache, its own request, or a request another box sent
  (Apollo merges identical requests that are in flight at the same time).
- **Same query or own queries.** By default every box uses the same query through one shared
  hook. With "Each box has its own query" every box sends its own query with the fields it
  needs (`ProductListBox`, `DealsBannerBox`…), the way colocated GraphQL queries usually
  work. All results land on the same cache entry, but Apollo only merges requests with the
  same query document and variables.
- **Settings in the URL.** For example `?strategy=evict-on-entry&keepAlive=1&queries=own`, so a
  link can point at one exact case.

## Main scenario

1. On the **Shop page**, note the price and the requests.
2. Open the **Admin page** and click **+1 EUR**.
3. Go back to the **Shop page**. Is the price fresh? How many requests did it cost?
4. Click **Show "Recently viewed"**, then hide and show it again.

## Results (Apollo Client 4.3, checked in the browser)

### Same query in every box (best case)

| Strategy | Back on the shop after a price change | Requests on return | Each later mount of "Recently viewed" |
|---|---|---|---|
| `cache-first` (default) | **Old** price | 0 | 0 (old price) |
| `cache-and-network` | Old price for 0.5 s, then new | 1 | +1 |
| `network-only` + `nextFetchPolicy: 'cache-first'` | Loading, then new | 1 | +1 |
| Refresh on entry, per-visit flag | First box loading, the others show the **old** price for 0.5 s | 1 | 0 |
| Refresh on entry, evict on entry | Loading, then new | 1 | 0 |
| Keep-alive + `network-only` / `nextFetchPolicy` | **Old** price | 0 | +1 (and it updates the other boxes) |
| One shared cache + `cache-first` | New price | 0 | 0 |

### Each box has its own query (realistic)

Three boxes on the page, each with its own query.

| Strategy | First visit | Back on the shop after a price change | Requests on return | Each later mount of "Recently viewed" |
|---|---|---|---|---|
| `cache-first` (default) | 3 | **Old** price | 0 | 0 (old price) |
| `cache-and-network` | 3 | Old price for 0.5 s, then new | 3 | +1 |
| `network-only` + `nextFetchPolicy: 'cache-first'` | 3 | Loading, then new | 3 | +1 |
| Refresh on entry, per-visit flag | 3 | First box loading, the others show the **old** price for 0.5 s | 1 | 0 |
| Refresh on entry, evict on entry | 3 | Loading, then new | 3 | 0 |

What this shows:

- **`nextFetchPolicy` only lives as long as the component.** Leaving the page unmounts the
  components. Coming back creates new queries that start again with `network-only`. The same
  goes for any component that mounts later on the page: each mount is one request.
- **Components that mount together share one request only if they send the same query.**
  Apollo merges requests with the same query document and variables while they are in
  flight. With a separate query per component, every component that goes to the network
  sends its own request: with `network-only` + `nextFetchPolicy` that is one request per
  component per mount, here 3 per visit.
- **The per-visit flag and evict on entry only save requests with a shared query.** With own
  queries, evict on entry costs one request per component (each finds its data missing). The
  per-visit flag gets back to 1 only because the other components read the cache, and they
  show the old price until the first request returns.
- **Keep-alive breaks refresh on entry.** If the page is only hidden, its queries never
  restart, so it shows the old price.
- **Evict on entry gives one request per visit and no old-price flash.**
- **A shared cache updates for free, but only for what the mutation returns.** The mutation
  returns the EUR price, so the USD price stays old.
- **Changing variables resets the fetch policy.** With `network-only` + `nextFetchPolicy`,
  switching to USD and back to EUR fetches EUR again although it is cached.

The same results were measured earlier with Apollo Client 3.14.

## Limits

- Client behaviour only: it does not measure real backend load or latency.
- One product and one mutation; real pages have many queries with different shapes.
