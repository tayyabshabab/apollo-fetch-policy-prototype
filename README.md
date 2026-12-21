# Apollo fetch policy prototype

A small React + Apollo Client 3.14 app that shows when Apollo goes to the network and when
it serves from the cache, for different fetch policies and "refresh on entry" strategies.

Why it exists and what it found: see [ABOUT.md](ABOUT.md).

The example is a tiny online shop:

- The **shop** app shows product prices in several boxes on one page.
- An **admin** app, embedded in the shop like a micro-frontend, changes prices. It has
  **its own Apollo client and cache**.

The question it answers: after a price changes in the admin app, does the shop page show
the new price when you go back to it, and how many requests does that cost?

The backend is a fake GraphQL server served by the Vite dev server at `POST /graphql`
(`server/graphqlServer.js`, 500 ms delay). Every request that gets past the Apollo cache is
a real HTTP request: it shows up in the browser DevTools **Network** tab (filter by
`graphql`; `?client=shop` or `?client=admin` tells the two clients apart) and in the in-app
**Network requests** panel. Cache hits appear in neither.

The fake server only exists in dev mode (`npm run dev`), not in `npm run build` output.

## Run

```bash
npm install
npm run dev
```

Then open the URL Vite prints (default http://localhost:5173).

## What is on screen

- **Shop page:** three boxes (product list, deals banner, shopping cart) that read the same
  product prices and mount together, plus a "recently viewed" box that mounts later on
  demand. Uses the shop's Apollo client.
- **Admin page:** raises a product's price. By default this goes through the **admin app's
  own Apollo client**. Switch "Price changes go through" to the shop client to see what a
  single shared cache does.
- **Network requests** and **Cache contents** panels on the right.

Settings:

- **Strategy:** what the shop boxes pass to `useQuery`. Changing it resets the caches and
  the log.
- **Keep shop page mounted when hidden:** instead of unmounting the shop page when you leave
  it, it is only hidden (like keep-alive tabs).
- **Currency:** changes the query variables while you stay on the shop page.

## Main scenario

1. Open **Shop**. Note the request.
2. Go to **Admin** and click **+1 EUR** on the coffee beans.
3. Go back to **Shop**. Compare the coffee price and the request log.
4. Click **Show recently viewed** to mount one more reader on the same page.

## Results (checked in the browser)

| Strategy | Back on the shop after a price change | Requests on return | "Recently viewed" mounted later |
|---|---|---|---|
| `cache-first` (default) | **Old** price | 0 | 0 |
| `cache-and-network` | Old price first, then the new one "plops in" | 1 | +1 |
| `network-only` + `nextFetchPolicy: 'cache-first'` | Loading, then the new price | 1 | +1 |
| Refresh on entry, per-visit flag | First box loading; the others briefly show the **old** price, then all new | 1 | 0 |
| Refresh on entry, evict on entry + `cache-first` | Loading, then the new price | 1 | 0 |

What this shows:

- **`nextFetchPolicy` resets on remount.** Leaving the page unmounts the components, and
  coming back creates new queries that start again with `network-only`.
- **Boxes that mount together share one request.** Apollo deduplicates identical requests
  that are in flight at the same moment, whatever the fetch policy. Extra requests only
  happen for readers that mount *later* ("recently viewed").
- **Keep-alive breaks refresh on entry.** With "Keep shop page mounted when hidden" and
  `network-only` + `nextFetchPolicy`, coming back makes **0** requests and shows the old
  price, because the queries never unmounted.
- **A shared cache needs no strategy at all.** With price changes going through the shop
  client and `cache-first`, the shop shows the new price with 0 extra requests: the
  mutation result updates the normalized `Product` in the same cache. That only works for
  the entities the mutation returns: the USD prices stay old.
- **Changing variables** (currency select) resets the fetch policy to the initial one in
  Apollo 3.x, so `network-only` strategies fetch again.
