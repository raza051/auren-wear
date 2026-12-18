# Commerce adapter migration

Storefront and admin components use the `api`, `post`, `patch`, and `remove` helpers in `src/services/client.ts`. The Firebase-specific adapter handles catalog, orders, account, and admin routes. The Firebase program stays outside presentational components except for the media upload progress adapter. Shared Zod contracts and integer money fields carry over to a future REST adapter.

Use `createRestTransport` with `configureTransport` when a replacement API exposes equivalent paths, errors, and response models. Replace realtime subscriptions with the replacement system’s event stream and invalidate the same query keys. Migrate authoritative transaction and idempotency semantics before switching checkout traffic. Preserve existing product IDs, receipts, and processed email job identifiers when importing live records.
