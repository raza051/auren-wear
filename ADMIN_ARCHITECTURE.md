# AUREN WEAR Commerce Command Center

The admin is a React Router application loaded at `/admin/` through a separate Vite entry. The storefront keeps its own entry, styles, and shopping routes. The V3 storefront checkpoint immediately before this work is `af92f89`.

## Application structure

| Location | Responsibility |
| --- | --- |
| `src/admin/AdminLayout.tsx`, `navigation.ts`, `command.tsx` | Grouped navigation, sticky toolbar, breadcrumbs, keyboard command palette, notifications, profile menu, and theme. |
| `src/admin/overview.tsx`, `sales-trend.tsx` | Overview and analytics, accessible trends, Recharts breakdowns, and persistent widget order. |
| `src/admin/products.tsx`, `catalog.tsx`, `image-order.tsx` | TanStack Table, bulk catalog operations, product editor, and dnd-kit media ordering. |
| `src/admin/inventory.tsx`, `collections.tsx` | Variant stock and movements, validated CSV adjustments, product assignment, and collection order. |
| `src/admin/operations.tsx`, `workspaces.tsx` | Orders, customers, coupons, marketing, reviews, newsletter, staff previews, and audit. |
| `src/admin/studio.tsx`, `content-studio.tsx`, `media.tsx` | Store settings, content draft and publication, and image library. |
| `src/admin/ui.tsx`, `records.ts`, `preferences.ts` | Admin UI primitives, query pagination, CSV output, and browser-local UI preferences. |
| `src/shared/admin-contracts.ts`, `src/services/demo-admin.ts`, `demo-admin-tools.ts` | Typed admin contracts, Zod validation, version-compatible demo mutations, and shared catalog state. |

The app uses React Query over the existing service client, with TanStack Table for product sorting and selection, Recharts for chart breakdowns, Inter and Space Grotesk for typography, and Motion for short route and metric transitions. The operator menu follows the shadcn Dropdown Menu composition with the installed Radix primitive. Native dialogs provide focus isolation for command search, confirmations, mobile navigation, and editing. [shadcn Dropdown Menu](https://ui.shadcn.com/docs/components/radix/dropdown-menu) · [Radix Dropdown Menu](https://www.radix-ui.com/primitives/docs/components/dropdown-menu)

## State and data

- The existing browser demo adapter owns catalog and commerce records. Older snapshots receive admin-only defaults when the admin adapter first opens them.
- `src/services/client.ts` remains the UI entry point. UI details such as the selected theme, sidebar groups, reading state, and recent commands use browser preferences. Domain mutations pass through the validated adapter.
- Stock changes validate all expected quantities before applying a batch. Stock history and demo audit entries are appended with the operator and timestamp. Archived products stay available to the existing order history.
- Media uses JPEG, PNG, or WebP references from bundled assets, Cloudinary HTTPS paths, or validated browser-local data URLs. Uploads are bounded to 440 KB each. Fixed discounts, usage caps, scheduling, and eligibility are enforced during simulated checkout.
- Reports use UTC date buckets and currency-specific order totals. Gross merchandise sales exclude delivery and tax. Net sales deduct discounts. Collected revenue uses paid order totals. Repeat buyers are customers with multiple paid orders within the selected window. Collection sales are attributed to each product’s current primary collection.
- The content studio saves local drafts separately from publication. A confirmed publish updates only existing storefront content fields. Appearance controls use an admin preview. Confirmed wordmark and announcement edits use the existing shared content and settings.

# Accessibility and deployment

The pages support keyboard-operable tables, disclosures, menu items, chart inspection, reorder buttons, native focus trapping, reduced-motion preferences, and scrollable tables rather than document overflow. Storefront and admin maintain independent theme preferences.

Hosted applications should enforce access at the service boundary. The demo operator session and role previews illustrate workflows for local development.
