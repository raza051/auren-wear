# Future backend integration requirements

## API boundary

The UI uses `src/services/client.ts`; replace the demo transport with a versioned REST adapter. Preserve response shapes and validation error structure so management views and the storefront can share stable contracts.

| Demo endpoint | Server responsibility |
| --- | --- |
| `GET /admin/search`, `GET /admin/alerts` | Filter permitted records, paginate or cursor results, and derive access-scoped events. |
| `GET /admin/analytics` | Aggregate date and currency windows from the reporting tables. Define refund recognition, timezone, tax and shipping treatments, and historical collection attribution. |
| `/admin/products`, `/admin/categories`, `/admin/collections` | Enforce unique slugs and SKUs. Make reorder, duplication, archival, and collection assignment transactional. |
| `GET/PATCH /admin/inventory`, `GET /admin/inventory/history` | Recheck variant versions, preserve atomic adjustment batches, and record on-hand, available, reserved, and movement quantities. |
| `/admin/orders` | Enforce a fulfillment state machine and idempotency for financial actions. Use authenticated provider webhooks for paid and refunded status. |
| `/admin/customers`, `/admin/staff` | Enforce data access, immutable identifiers, roles, audit records, staff invitations, and customer-data retention. |
| `/admin/coupons`, `/admin/marketing`, `/admin/reviews` | Validate eligibility and discount usage atomically during checkout. Use scheduled jobs and consent rules for campaigns. |
| `/admin/content`, `/admin/appearance`, `/admin/settings` | Store revisioned drafts, validate allowed settings, separate preview from publication, and invalidate cache after publishing. |
| `/admin/media` | Replace data URLs with signed uploads to Cloudinary or another managed provider. Validate MIME, dimensions, and quotas, retain source metadata, and block removal of in-use assets. |
| `/admin/audit-logs` | Write append-only, server-owned events with operator ID, resource, duration, and request correlation. |

## Identity and integration controls

- Use server-enforced authorization for every admin operation, with secure sessions, CSRF or equivalent origin protections, MFA, and role-specific scopes. Demo staff labels are separate from authentication or permission enforcement.
- Store payment-provider secrets server-side. Use signed provider webhooks, idempotent identifiers, and reconciliation for money movement.
- Use delivery providers for real shipments and authorized messaging providers for email. Honor consent, opt-outs, retries, and provider callbacks.
- Validate uploads server-side. Serve sanitized derivative files with appropriate caching, content headers, and access policy.
- Keep prices in integer minor units, preserve currencies, and record timezone and attribution rules consistently. Add explicit funnel events before computing conversion.
- Provide import dry-run validation, optimistic concurrency, idempotent commits, and a recovery path for interrupted operations.
- Keep a separate automated fixture environment with fictional accounts. Use retention policies and audit export for production customer and staff records.
