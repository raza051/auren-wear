# Firestore schema

| Documents | Purpose and access |
| --- | --- |
| `users/{uid}`, `addresses/{uid}/entries/{id}` | Private customer profiles and saved delivery addresses. |
| `administrators/{uid}`, `adminInvitations/{digest}` | Trusted role records and email-bound, expiring invitation records. |
| `products/{id}`, `productVariants/{id}`, `inventory/{variantId}` | Editorial product with stable variant IDs, authoritative price, and authoritative available stock. Product and variant writes synchronize transactionally. |
| `publishedProducts/{id}`, `scheduledDrops/{slug}`, `categories/{slug}`, `collections/{slug}` | Public store views. Scheduled releases expose limited preview metadata. |
| `orders/{id}`, `orderOperations/{id}`, `payments/{id}` | Server-generated receipts, restricted operational notes, and separate payment state. |
| `checkoutRequests/{digest}`, `orderReferences/{number}` | Private idempotency and order-reference lookups. |
| `carts/{uid}`, `wishlists/{uid}`, `coupons/{code}` | Customer selections and trusted coupon definitions. |
| `inventoryMovements/{id}`, `notifications/{id}`, `adminPreferences/{uid}` | Stock history, staff alerts, and read state. |
| `reviews/{id}`, `publishedReviews/{id}`, `contactMessages/{id}`, `newsletterSubscribers/{digest}`, `releaseSignups/{digest}` | Submissions, consent, and moderated review projections. |
| `storeSettings/{id}`, `siteContent/{id}`, `media/{id}`, `campaigns/{id}` | Store configuration, draft/published content, asset metadata, and campaign preparation. |
| `emailQueue/{id}`, `auditLogs/{id}`, `requestLimits/{bucket}` | Restricted email documents, audit events, and expiring request counters. |

Amounts use integer minor units with a currency code. The connected checkout accepts PKR and standard delivery to Pakistan. Authoritative order and audit creation timestamps come from Firestore. Each order stores its price and variant snapshot so subsequent catalog changes do not alter receipts. COD starts unpaid and payment status stays independent of fulfillment.
