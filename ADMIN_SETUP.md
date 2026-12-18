# Administrator setup

Use Application Default Credentials belonging to a project operator authorized to manage Firebase Auth users and the owner setup record. From the project root run:

```sh
node functions/bootstrap-admin.mjs PROJECT_ID owner@your-domain.example https://your-store.example
```

The script assigns the initial owner once, creates the administrator record, assigns the Super Admin custom claim, and generates password setup and verification links. Share the links privately with the authorized owner. The owner sets a password, verifies the account email, and signs in at `/admin/login`.

The Super Admin invites staff by email from the Staff screen. The recipient opens the 48-hour link, signs in with the same verified email, and accepts the invitation. New staff can create their Firebase email/password account in the activation screen, verify it, then return to the invitation. Revocation switches the Firestore authorization record to inactive before removing claims and revoking refresh tokens.

Email delivery must be enabled before the invitation can be issued. The Firebase Authentication project handles account verification and password recovery emails. Local emulator testing can inspect generated Auth action codes without an email provider.

[Custom claims and rules](https://firebase.google.com/docs/auth/admin/custom-claims)
