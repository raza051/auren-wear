# Order confirmation email

A successful Cash on Delivery order writes its receipt and confirmation job in the same Firestore transaction. The customer receives a branded email with the order reference, item and variant details, charges, delivery address, and tracking link. Order references and totals come from the committed transaction. The confirmation page reports the email as queued when the integration is active.

1. In the authorized Firebase project, configure the Firebase Trigger Email extension for the `emailQueue` collection in the default Firestore database.
2. Provide SMTP credentials inside the extension configuration and use a verified sender address for AUREN WEAR. Configure the default sender and reply-to in the extension.
3. Set `AUREN_EMAIL_ENABLED=true` and HTTPS `AUREN_SITE_ORIGIN` for the Functions deployment. Set the public contact email in admin Settings. Configure the admin notification recipient and optional order status updates there.
4. Place a paid-on-delivery checkout using an approved test inbox. In Firestore check the customer confirmation document for `delivery.state`, attempts, and accepted recipients. Verify the inbox and the tracking link.
5. Inspect the order detail for delivery state. If the provider rejected the original attempt, authorized staff can retry the same job. Verify provider history before retrying a failed send. SMTP acceptance and inbox placement are separate.

Confirmation IDs are stable per order and recipient. Replaying the original checkout returns the existing order and preserves its single confirmation job. Guest tracking requires the reference and checkout email. Mail jobs include customer contact and shipping information, so restrict console access to operators who need it.

Firebase, SMTP, and a real inbox are required to verify live delivery. The emulator verifies the saved queue document without transmitting mail.

[Trigger Email configuration](https://firebase.google.com/docs/extensions/official/firestore-send-email) · [Delivery states and retries](https://firebase.google.com/docs/extensions/official/firestore-send-email/delivery-status)
