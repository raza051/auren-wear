# Firebase setup

The storefront and Commerce Command Center use one Firebase project. Existing public design assets ship with the application. A new Firebase project starts with an empty catalog and order history.

1. Use Node.js 22 for the Functions runtime. Firebase CLI 16 and Firestore emulator 1.23 require Java 25 for local testing. Run `npm ci` and `npm --prefix functions ci`.
2. Register a Firebase web app. Copy the public identifiers from the console into a local `.env.local` based on [.env.example](.env.example). Enable Email/Password and Anonymous Authentication, then add the storefront host to the authorized domains.
3. Create the default Firestore database and a Storage bucket. Register reCAPTCHA Enterprise App Check for the storefront web app and set its public site key in the web environment. Callable Functions validate App Check on checkout, tracking, and public form submissions.
4. Use [functions/.env.example](functions/.env.example) as a template for `functions/.env.PROJECT_ID`. Set the storefront HTTPS origin and media bucket. Keep `AUREN_ENABLE_LIVE_CHECKOUT=false` on the server and `VITE_ENABLE_LIVE_CHECKOUT=false` on the frontend until the staging verification in [VERCEL_DEPLOYMENT.md](VERCEL_DEPLOYMENT.md) has passed. See [EMAIL_SETUP.md](EMAIL_SETUP.md) for the delivery switch.
5. From the intended Firebase project, deploy Firestore rules and indexes, Storage rules, and Firebase Functions. Connect the Storage rules service account to Firestore when prompted. Build the web app with the matching web settings and deploy the generated `dist` directory with SPA routing.
6. Bootstrap the owner from an authorized workstation using [ADMIN_SETUP.md](ADMIN_SETUP.md). Add a category, collection, and active product through the admin before exercising checkout.

Local emulator setup uses `VITE_USE_FIREBASE_EMULATORS=true` and project `demo-auren-wear`. Run `npm run functions:build` and start Firebase CLI with `firebase emulators:start --project demo-auren-wear --only auth,firestore,functions,storage`. Set `AUREN_ENABLE_LIVE_CHECKOUT=true` in `functions/.env.local` for the isolated emulator checkout test. Enable the local confirmation queue there with `AUREN_EMAIL_ENABLED=true`, `AUREN_SITE_ORIGIN=http://127.0.0.1:5173`, and `AUREN_STORAGE_BUCKET=demo-auren-wear.appspot.com`. Leave SMTP disconnected for queue tests. Serve the storefront at `127.0.0.1:5173`.

Run `npm run test:email` after compiling Functions to check receipt content and transaction behavior. Use `firebase emulators:exec --project demo-auren-wear --only auth,firestore,functions "npm run test:emulator"` to run the integration test with the local confirmation queue enabled.

Without Firebase settings, `npm run dev` and `npm run build:vercel` open the browser demo. The standard `npm run build` shows the campaign with an empty catalog and unavailable store operations until configured. A partial Firebase configuration also shows the unavailable state.

[Firebase emulator guidance](https://firebase.google.com/docs/emulator-suite/install_and_configure) · [Callable Functions](https://firebase.google.com/docs/functions/callable)
