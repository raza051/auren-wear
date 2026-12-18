# Frontend architecture

Vite builds one static app. The entry loads the storefront or the separately routed admin application according to the URL. Both route trees lazily load screens. They share Zod contracts, typography tokens and the promise-based service interface.

## Data flow

React Query caches reads and invalidates related queries after edits. Zustand owns transient storefront overlays and persisted viewing preferences. The demo transport stores the catalog, variants, addresses, bags, saved items, and simulated orders in versioned browser local storage. The demo identity is tab-scoped in session storage. Demo writes are immediate within a tab. Cross-tab locking, real account protection, and server-authoritative order state are future backend responsibilities.

The frontend-facing service call sites use api, post, patch and remove. configureTransport accepts a compatible service adapter with the same paths and data envelope. createRestTransport is the HTTP adapter starting point. Add host-provided authentication and mutation headers there when the backend contract is implemented. Keep REST authorization, stock verification, payment and rate limits on the future backend.

The app displays explicit demo notices where a shopper submits an order, previews tracking or views customer orders. The operations shell and analytics views are labeled as demo. The fixtures and stored order history allow a shopper to see how an admin edit affects the customer-facing experience.
