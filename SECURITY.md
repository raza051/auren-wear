# Access and security

Firestore and Storage rules deny access by default. Published documents are separate projections. Customers can access their own private records. Orders, inventory, payments, claims, and email jobs are written by trusted Functions.

Administrator privileges require a verified Firebase ID token, an allowed custom claim, and a matching active role record. The trusted functions independently authorize resource access. The bootstrap script is operated under project credentials. Invitation documents are hashed, recipient-bound, and consumed transactionally.

Checkout trusts variant identifiers and quantities only. It verifies price and stock and creates jobs in the stock transaction. Public mutation callables use App Check with UID-based limits. Order tracking returns fulfillment data after a matching checkout email and high-entropy reference.

Install SMTP credentials under the Firebase extension. Keep service-account credentials outside the repository and client environment. Treat protected Firestore, Functions logs, and Storage console access as production access.

Optional identity-provider MFA enrollment, card processing, marketing dispatch, and an automated retention policy require separate provider configuration or implementation. The current workspace preference labels are informational for those integrations.

[Firebase rules and auth](https://firebase.google.com/docs/rules/rules-and-auth)
