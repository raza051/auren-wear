# AUREN WEAR V3 motion system

The storefront keeps the approved V2 composition, photographs, type, palette, and commerce flows. The hero keeps the male model between the outlined “NOT MADE” and the solid “TO FIT IN.” The V2 baseline checkpoint is `83ac263`.

## Garment Genesis — 001

| Approximate elapsed time | Scene |
| --- | --- |
| 0–500 ms | Lime construction paths draw over a technical grid and outlined 480 GSM. |
| 500–1,330 ms | A bottom-to-top mask reveals the existing Obsidian garment cutout. A scanning line and construction annotations follow. |
| 1,330–2,720 ms | NOT., MADE., and TO FIT IN. enter through letter masks. Their screen times are 420 ms, 430 ms, and 540 ms. |
| 2,720–3,460 ms | The wordmark, tagline, and lime signature enter. The timeline pauses near the end of this scene if critical media is pending. |
| 3,460–4,030 ms | The diagonal curtain opens and the hero entrance starts underneath it. |

The indicator counts three settled tasks. These are the actual responsive hero images, the preloader’s hoodie image, and the display and body font loads. Failure settles the corresponding task and an unavailable hoodie leaves the SVG blueprint visible. A 4.8-second recovery clock releases the readiness gate if a resource stalls. The intro plays on the first eligible homepage load in a browser-tab session. Skip intro and Escape dismiss it immediately. A reduced-motion preference, a direct hash link, or an existing scroll position bypasses it. The native dialog makes the underlying page inert during playback, and cleanup restores the prior document overflow state.

## Scroll and timeline ownership

| Module | Responsibility |
| --- | --- |
| `src/storefront/motion/presets.ts` | Shared easing, clip masks, input capability, viewport, and reduced-motion conditions. |
| `src/storefront/motion/BrandPreloader.tsx` | Intro playback, readiness, lock, and hero handoff. |
| `src/storefront/motion/scroll.tsx` | Single Lenis instance, passive position and velocity samples, ScrollTrigger synchronization, route wipe, focus, anchors, and history restoration. |
| `src/storefront/campaign-hero.tsx` | Entrance and reversible departure. Separate layers own the reveal, drift, and scroll transforms. |
| `src/storefront/motion/homepage-motion.ts` | Drop masks, desktop garment story, collection rail, manifesto images, and release choreography. |
| `src/storefront/motion/typography.tsx` | Accessible text splitting, one-shot and scrubbed reveals, velocity marquee, count transitions, and wordmark fill. |
| `src/storefront/motion/v3.css` | Intro presentation, masks, pointer and checkout micro-interactions, and reduced-motion styling. |

Lenis handles the main page on fine-pointer devices. Touch and reduced-motion modes use native scrolling. Dialogs and horizontal rails retain their own scroll handling. Public route changes use a 340 ms pointer-transparent curtain. Push navigation focuses main content without moving the viewport a second time. History entries keep their vertical positions within the running storefront, with brief retries while lazy route content grows. Native anchors use the document’s scroll padding.

The garment study pins below the floating navbar for 2.1 viewport heights at 960 × 700 CSS pixels and above with a fine pointer. Its hoodie, outline, and detail chapters also follow scroll on touch and in smaller viewports, using the natural page flow. Scroll selects fleece, shoulder and fit, then care. Choosing a hotspot, detail tab, or finish takes precedence until the section is remounted. Reduced motion shows a static composition with manual controls.

The collection rail pins at 1100 × 700 CSS pixels and above with a fine pointer. It calculates its travel from actual overflow, refreshes after media and fonts settle, and brings offscreen focused cards into view. Other layouts use a native swipeable rail. On touch screens, horizontal scroll drives the image offset, caption offset, and progress bar. Previous and next controls move one card while vertical gestures continue through the page.

## Kinetic text and interaction

- `SplitTextReveal`, `MaskedText`, `BlurText`, `KineticHeading`, and `StaggeredText` cover character, word, and explicit line masks with directional, shallow-depth, and brief blur variants.
- `ScrollTextReveal` reversibly inks the manifesto word by word. `OutlineToSolidText` and `AnimatedWordmark` use a scroll-linked fill at the footer.
- `VariableProximityText` and `TextPressure` respond to mouse proximity in the variable body font. On touch, pressure text enters with a scroll-triggered letter scale. `DecryptedText` uses a short technical-label animation. Kinetic copies are decorative and expose a single accessible text string.
- `ScrollVelocityText` wraps two identical tracks, changes direction with scroll, and eases speed changes. It stops ticking outside the viewport and has a keyboard-accessible pause control that is also visible on touch screens.
- `RollingNumber` animates changed countdown values. The countdown recalculates against the stored release timestamp and refreshes release status at expiry. Its timer is local to the digits.
- Motion handles product variant image and detail changes. CSS handles pressed states, the bag badge, wishlist feedback, dialog and search entry, and signup feedback. Existing commerce actions run immediately.

Effects are local implementations. The reference review covered splitting, pressure, proximity, decryption, scroll velocity, and parallax. [React Bits text animations](https://reactbits.dev/c/text-animations) · [Aceternity parallax examples](https://ui.aceternity.com/categories/parallax) · [Magic UI marquee](https://magicui.design/docs/components/marquee) · [Magic UI number ticker](https://magicui.design/docs/components/number-ticker)

## Known limitations

- The garment uses a single photographic cutout with a fixed viewpoint. The motion is limited to perspective tilt, scale, and position.
- Release data, notifications, checkout, accounts, and administration use the existing frontend demo services.
- The browser matrix uses Chromium-based Microsoft Edge with emulated mobile viewports. Safari, Firefox, and physical mobile hardware were outside this run. The frame timings describe this headless run only.

## Verification

- ESLint, TypeScript, and the Vite production build passed. Rollup emitted the existing non-blocking Zod annotation notices.
- Playwright ran against the production preview at http://127.0.0.1:4173/ with installed Chromium-based Microsoft Edge. Seventeen cases passed and three desktop-specific checks were skipped in the mobile project. The separate Browser plugin with its Browser skill was unavailable. The brief allowed direct Playwright testing.
- Assertions cover all intro scenes, once-per-session playback, critical-media wait and failure behavior, skip and scroll restoration, the hero handoff, route wipe and focus, reverse scrolling, keyboard rail access, manual garment detail priority, reduced motion, pin cleanup, and commerce and admin regressions.
- A separate browser run verified marquee movement in both directions and the keyboard pause control. It also checked the expected page title, usable hero content, clean application console, and zero horizontal document overflow at 1920, 1440, 768, 390, and 320 px.
- The screenshots and raw frame intervals summary are in the workspace’s work/auren-wear-v3 directory. These five baseline samples used requestAnimationFrame during the production intro before the pacing adjustment. Screenshot capture occurred after each timing sample.

| Width | Sampled frames | Median interval | 95th percentile |
| --- | ---: | ---: | ---: |
| 1920 px | 76 | 16.7 ms | 50.0 ms |
| 1440 px | 120 | 16.7 ms | 33.3 ms |
| 768 px | 130 | 16.7 ms | 16.8 ms |
| 390 px | 129 | 16.7 ms | 16.8 ms |
| 320 px | 132 | 16.7 ms | 16.8 ms |

## Mobile motion

- Garment Genesis uses the complete desktop scene sequence and asset handoff at every width. The touch skip control is 44 px high.
- Touch uses native scrolling. Hero departure, garment movement, product image parallax, manifesto photography, release photography, and lookbook movement use shorter ranges or direct scroll progress. The garment float only runs when its image intersects the viewport.
- Resize observations share one ScrollTrigger refresh per frame. ScrollTrigger ignores small height-only changes from mobile browser chrome on touch-only devices.
- Garment detail space is sized to the longest chapter on touch layouts. Hotspots, finish swatches, and collection arrows have larger touch targets.
