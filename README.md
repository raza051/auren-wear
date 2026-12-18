# AUREN WEAR

A frontend-only streetwear storefront and operations console. V2 introduces a layered cinematic campaign, staggered studio drop, interactive garment study, and photography-led collection and lookbook layouts. Both surfaces share a typed service contract and a local demo store. The bundled catalog contains 25 fictional styles across six collections, including one scheduled sample release.

## Run locally

Use Node.js 24.x, Node.js 22.12 or newer in the 22.x line, or Node.js 20.19 or newer in the 20.x line.

```sh
npm ci
npm run dev
```

- [Campaign and storefront](http://127.0.0.1:5173/)
- [Demo operations console](http://127.0.0.1:5173/admin/)
- [Track a sample order](http://127.0.0.1:5173/track-order)

Choose **Use demo account** on the sign-in page or create a local customer using sample details. Choose **Enter demo console** at /admin/. To try checkout, select an in-stock hoodie size, add it to your bag, and use a sample Pakistan shipping address. The demo discount code is `AUREN10`. The order remains in this browser and appears in the admin console. Tracking also offers a prefilled sample order.

## Features

- Campaign preloader, transparent-to-solid navigation, magnetic CTA, GSAP text and collection motion, an interactive garment study, sample limited drop, and shoppable lookbook.
- Catalog search and suggestions, URL-linked filters and sorting, variant-specific prices and stock, product galleries, wishlist, cart, discount codes and validated simulated checkout.
- Demo customer registration, sign-in, profile, saved addresses, order history, tracking and review submission.
- Demo admin analytics, product and variant editing, inventory corrections, order transitions, campaign settings and an audit history.

## Deploy on Vercel

Use the [Vercel deployment guide](VERCEL_DEPLOYMENT.md) to import the project from GitHub and verify the storefront and admin deep links. Run `npm run build:vercel` for the same production build Vercel uses. Without Firebase configuration this build opens the full browser-local showcase. Real checkout remains closed during launch preparation.

## Project layout

| Path | Responsibility |
| --- | --- |
| `src/storefront` | Storefront shell, route modules, commerce hooks, editorial and animation components |
| `src/admin` | Lazy-loaded operations shell, charts, catalog and fulfillment tools |
| `src/design` | Shared typography, palette and spacing tokens |
| `src/shared` | Types, validation, campaign defaults and money formatting |
| `src/services` | Typed UI entry point, REST adapter and local service implementations |
| `src/mock` | Demo fixture catalog and browser storage |
| `public/media` | Optimized campaign, garment and lookbook images |
| `tests` | Desktop and mobile Playwright journeys |

Switch adapters at `src/services/client.ts` when the REST service is ready. The static host should fall back to `index.html` for routes including direct /product/... and /admin/... URLs. Store and admin should use the same origin to share demo data.

## Verification

```sh
npm run lint
npm run typecheck
npm run build
npx playwright install chromium
npm test
```

Playwright serves the production build with Vite Preview by default. Set `AUREN_TEST_URL` to target a running dev server and `AUREN_CHROMIUM_PATH` to use a compatible local Chromium browser. See [FRONTEND_PLAN.md](FRONTEND_PLAN.md) for the verification record.

## Demo boundaries

Use fictional credentials, email, phone and shipping information. Account identities and transactions are browser-local simulations, and analytics are calculated from demo data. Password recovery, verification email, newsletter delivery, media uploads and payment processing require connected services. Clear the site’s browser data for a clean demo. The viewer uses generated photography and hotspots. The [V2 asset requirements](ASSET_REQUIREMENTS.md) list the shipped campaign files, transparent layers, and remaining production imagery.

## V5 managed commerce

Run `npm ci` and `npm run dev` to review the storefront locally. Open `http://127.0.0.1:5173/admin/demo/` and select **Enter demo console** for the separate browser-local admin workspace. Order activity in the demo uses sample data and does not trigger email delivery. Firebase setup is deferred. The connected checkout setup is in [FIREBASE_SETUP.md](FIREBASE_SETUP.md). [ADMIN_SETUP.md](ADMIN_SETUP.md) explains owner activation, and [EMAIL_SETUP.md](EMAIL_SETUP.md) covers the customer order confirmation and administrator notification emails.
