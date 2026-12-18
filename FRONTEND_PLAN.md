# Frontend development checklist

- [x] Inspect the prior campaign, assets, and React route designs.
- [x] Verify dependency engines and peer versions, and generate a frontend-only npm lockfile.
- [x] Establish the AUREN WEAR design tokens and preserve the original campaign treatment.
- [x] Build the responsive homepage, product discovery and editorial routes.
- [x] Connect the typed demo adapter, 25 hoodie styles, six collections, cart, wishlist, and checkout.
- [x] Build local customer registration, sign-in, profile, saved addresses, order history, and tracking.
- [x] Build demo admin analytics, product and variant editing, inventory control, and order transitions.
- [x] Run the local Vite server and inspect desktop and 320 px mobile layouts.
- [x] Verify the built storefront and admin with Playwright and run lint, type checking, and the production build.
- [x] Document local startup, demo boundaries, the service adapter and garment imagery.

## Verification

- ESLint, TypeScript, and the Vite production build completed.
- All eight Playwright cases passed against the production build at 1440 × 900 and 320 × 820 in Chromium-based Microsoft Edge. Coverage includes search and filters, gallery controls, wishlist, bag persistence, a coupon, simulated checkout and tracking, registration and sign-in, product editing, stock adjustments, order transitions, and the sales chart.
- The desktop motion case verifies the pinned collection route unmounts safely. The mobile case verifies native horizontal collection scrolling with reduced motion.
- Additional browser smoke checks reached a product through mobile navigation, found no page overflow, and verified garment hotspots, release notification signups, newsletter signups, and the corresponding admin records.
- Reviewed campaign, product, and operations screenshots. Fixed a desktop scroll-pin lifecycle crash, account sign-in cache state, and tight mobile control spacing.
- Build output includes non-blocking Rollup notices about source comments in Zod.

## Remaining integration

All customer and admin operations here use sample or browser-local data. A live REST service, server-side authentication, payment processing, transactional email, and media uploads are future work. Replace representative generated garment photographs with production SKU images before merchandising. The interactive garment study uses photography because a suitable 3D garment asset is unavailable.

## V2 creative overhaul

- Captured the V1 homepage at 1440, 1920, 768, 390, and 320 px before editing. Captured and inspected the V2 homepage at the same widths.
- Rebuilt the hero with separate photographic layers, live typography, lime SVG linework, pointer parallax, and a coordinated GSAP entrance.
- Rebuilt the homepage merchandising, garment study, collection rail, split-screen manifesto, limited release, shoppable editorial lookbook, and footer. Kept the regular shop grid and existing commerce call sites.
- Checked viewport widths, hero text masks, local image loading, menu previews, search results, and reduced-motion behavior. Browser motion checks measured pointer drift and rail movement and found no pinned nodes after route navigation.
- The storefront uses local demo services and the existing admin consumes the same data contract. The garment viewer uses image layers. See ASSET_REQUIREMENTS.md for the production GLB and photography brief.

Visual evidence is in the sibling auren-wear-v2-review folder.

V2 regression coverage includes all eight original desktop and mobile cases and two new cases for color changes, construction callouts, release signup, and product links from the lookbook. The browser suite uses Chromium-based Microsoft Edge installed on this machine.

## Hero model refresh

- Replaced both responsive hero cutouts with the new male model. Aligned a foreground outline with the original headline to keep the M in “MADE” visible where it overlaps the model.
- Verified hero image loading, headline alignment, and page width at 1490, 768, 390, and 320 px. Reviewed the updated desktop, tablet, and mobile layouts.
- ESLint, TypeScript, the Vite production build, and all 10 Playwright tests passed.

## Hero headline layering

- Placed the outlined headline entirely behind the male model and kept the solid second line in front, following the supplied visual reference. Adjusted spacing and figure placement at desktop and tablet widths.
- Verified the stacking order and heading accessibility at 1490, 1024, 768, 390, and 320 px. Reviewed screenshots at each width.
- ESLint, TypeScript, the production build, and all 10 Playwright tests passed.

## V3 cinematic motion

- Created the approved V2 Git baseline before editing. Added the Garment Genesis intro, scroll provider, kinetic text library, desktop garment and collection pins, homepage section choreography, route wipes, and commerce feedback.
- Lint, TypeScript, and the Vite production build passed. Seventeen Playwright cases passed and three desktop-specific cases were skipped in the mobile project.
- Reviewed desktop, tablet, and mobile screenshots, verified marquee direction and pause, and measured intro frame intervals at 1920, 1440, 768, 390, and 320 px. See MOTION_SYSTEM.md for the test matrix and timing results.

## Garment Genesis pacing

- Retimed the intro to about four seconds. Lengthened the kinetic phrases, gave the wordmark and tagline time on screen, and kept the hero handoff aligned with the curtain.
- Browser sampling measured 4.067 seconds at 1440 and 390 px. Verified all three kinetic phrases and the full hero handoff at both widths.
- ESLint, TypeScript, and the Vite production build passed. Seven cinematic Playwright checks passed and three desktop-specific cases were skipped in the mobile project.

## Garment Study and storefront themes

- Restored reversible scroll animation at compact desktop, short-window, and touch sizes. The desktop study pins below the navbar, while touch-sized and short viewports use natural page scrolling. Hotspots remain clickable during pointer tilt.
- Added a persistent Light and Dark mode switch in the storefront navbar. Light mode covers campaign sections, shopping pages, dialogs, and the footer.
- Verified scroll chapters with wheel input at 1080 × 740 and 1024 × 650 and touch-size scroll at 390 px. Reviewed both themes and checked navigation width at 320 px.
- ESLint, TypeScript, and the Vite production build passed. Twenty-one Playwright cases passed and three desktop-specific cases were skipped in the mobile project.

## V4 Commerce Command Center and storefront refinements

- Created the V3 checkpoint at `af92f89` and captured the existing admin before implementing V4. The before-and-after screenshots are in the workspace under `work/auren-wear-v4`.
- Completed the responsive admin shell, commerce and growth workflows, studios, local staff tools, and audit log. Documented the frontend architecture, demo behavior, and REST integration requirements.
- Improved storefront Light-mode text contrast and typography. Verified the shared footer wordmark fully fills on Home, Shop, About, and Cart.
- Verified admin layouts from 320 to 1920 px, script errors during screenshot capture, and publication of supported edits back to the storefront.
- ESLint, TypeScript, and the production build passed. Playwright reported 28 passed and six desktop-only checks skipped by the mobile project.

## V5 Firebase commerce and customer confirmation

- Created the pre-V5 checkpoint at `72cffc5`. Added a Firebase adapter, restricted admin activation, server-priced COD checkout, transaction-based inventory, order notifications, and a customer and administrator email queue.
- Firebase Functions target Node.js 22. The Firebase CLI and its downloaded emulators may require a newer JDK depending on the installed CLI version.
- ESLint, frontend and function type checks, and both production builds passed. The Playwright demo regression suite reported 28 passed and six desktop-only checks skipped by the mobile project. The email suite reported three passed, including a checkout transaction test with a replaced Firestore connection.
- Rendered the unconfigured production campaign and administrator entry at 1440 and 390 px. The dedicated admin demo now loads its browser-local transport only on the explicitly selected demo route.
- Live Firebase credentials, an approved test inbox, and SMTP configuration are needed for a production email delivery check. Instructions are in FIREBASE_SETUP.md and EMAIL_SETUP.md.

## Admin demo handoff

- Added a dedicated `/admin/demo/` entry for trying admin workflows without credentials. Its browser data and session use separate storage keys.
- Firebase deployment and live email delivery were deferred. The Firestore emulator reached startup, then the Windows Java loopback failed before the security integration suite could run.
- Verified the built admin demo in Playwright at 1440 and 390 px. Credential-free entry showed sample orders, and revisiting the live admin showed its configuration status. The demo made no Firebase requests.

## Mobile cinematic motion

- Preserved the complete Garment Genesis sequence. Touch uses native page scrolling, reversible garment movement, reduced parallax travel and scroll-responsive collection imagery. Added arrows for swiping alternatives, a visible marquee pause control, and larger garment and lookbook targets.
- Verified scroll gestures and taps using Playwright with Chromium-based Microsoft Edge at 320, 360, 390, 414, 430, and 768 px. Confirmed the rail allows up-and-down gestures, the headline fits, garment detail changes reserve the same space, and the document width matches the viewport.
- Verified reduced motion separately. ESLint, TypeScript, and the Vite production demo build passed. The Playwright results recorded 35 passed and 13 skipped for project-specific cases.
- Captures are in `work/auren-wear-mobile/final-browser`. These are emulated touch checks. Physical devices and Safari were outside this run.

## Vercel deployment preparation

- Added a Vite build for the browser-local showcase and Vercel SPA rewrites covering storefront and nested admin pages. Static media and JavaScript keep their own paths.
- Live checkout defaults to closed in both the Firebase browser adapter and the trusted quote and order Functions. The isolated admin demo remains available. Blank environment templates and ignore rules keep credentials and local deployment metadata out of Git.
- ESLint, TypeScript, the Vercel production build, and four backend unit tests passed. The production Playwright suite recorded 37 passed and 13 project-specific skips.
- A local server using the rewrite rule verified direct visits and reloads on desktop and mobile for the shop, a product page, admin login, and nested admin demo pages. Built assets served their expected content types, and missing assets returned 404. An unused environment probe was absent from the generated bundle.
- GitHub import, Vercel settings, and the later Firebase staging requirements are documented in VERCEL_DEPLOYMENT.md. Hosted deployment and Firebase activation remain pending.
