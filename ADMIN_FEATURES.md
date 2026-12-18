# Commerce Command Center features

| Workspace | Available demo workflows |
| --- | --- |
| Admin shell | Collapsible grouped sidebar, breadcrumbs, mobile drawer, Light and Dark theme, keyboard command search, operator menu, and a preview link. |
| Notifications | Local orders, messages, low-stock events, and administrative changes. Filter categories, set preferences, and mark notifications read or unread. |
| Overview and analytics | Currency, period, previous-period comparison, daily/weekly/monthly trends, revenue and volume views, CSV export, status and payment charts, collection/product sales, customer acquisition, inventory and discount metrics, and movable dashboard widgets. |
| Products | Search name/SKU, filter category/collection/status, table or grid, multi-sort, columns, pagination, row selection, CSV, draft duplication, and confirmed bulk archive. Editor supports variants, pricing, stock, publication, specifications, SEO preview, and image reordering. |
| Inventory | Stock totals, SKU search, filters, local threshold, size/color matrix, adjustment form, movement history, paired import/export, CSV validation and confirmation. |
| Orders | Reference or customer search, fulfillment and payment filters, date window, CSV, image and variant details, totals, shipping, tracking, local status history, notes, and confirmed simulated financial changes. |
| Customers | Search, segment, CSV, purchase history, paid totals and AOV by currency, addresses, wishlist, activity, and notes. |
| Collections | Editorial card grid, create/edit, assign products, image and description, preview metadata, reorder, preview-link, and confirmed deletion. |
| Growth | Percentage and fixed discounts with local eligibility, dates and usage limits. Campaign drafts and simulated schedules, newsletter and release signups, messages, review search, moderation, and demo responses. |
| Content and appearance | Side-by-side desktop/tablet/mobile content preview, saved drafts, defaults, explicit publication, editable copy and media. The appearance preview stores controlled themes and publishes only confirmed wordmark and announcement edits. |
| Media | Image library grid/list, search and filters, drag-and-drop image upload, metadata and alt text, asset inspection, copy reference, and deletion guard. |
| Staff and settings | Demo invitations and role previews, local activity, business details, currency/dispatch/tax, card preferences, contact, policies, delivery/email preferences, and future session/security policies. |
| Audit log | Searchable local activity with timestamp, operator, resource, and action. |

## Demo limitations

- **Reporting.** Conversion is unavailable because the storefront has no visitor event stream. Inventory value uses retail price. Separate warehouse reservations and billing address records are unavailable in the demo.
- **Appearance and media.** Color, logo, type, visibility, and motion settings stay in the admin preview. Browser uploads are limited by local storage. Production media delivery and asset optimization require a storage provider.
- **Operations.** Payment, shipment, review moderation, invitations, notifications, and marketing schedules are local demo workflows. Browser role previews and audit history are illustrative.
- **Viewport coverage.** Browser checks in this delivery use Chromium-based Microsoft Edge and emulated mobile devices.

## Verification

- ESLint, TypeScript, and the Vite production build passed.
- The production Playwright run reported 28 passed and six desktop-only checks skipped by the mobile project.
- Admin layout checks used widths of 1920, 1440, 1280, 1024, 768, 390, and 320 px. Before-and-after captures are in the workspace under `work/auren-wear-v4/before` and `work/auren-wear-v4/after`.
- Home, Shop, About, and Cart reached the same fully filled storefront wordmark in Light mode. The Playwright suite also tested theme persistence, the campaign intro, the garment study, cart, and simulated checkout.
