# Deploy AUREN WEAR on Vercel

The first deployment can run as a browser-local showcase with the sample catalog, the full campaign, and Admin Demo. Sample orders stay in the browser. Live checkout is closed by default.

Vercel's Hobby plan is for personal, non-commercial use. Use it only if this showcase qualifies. Confirm the applicable plan before publishing a commercial storefront. [Vercel Hobby plan](https://vercel.com/docs/plans/hobby)

## 1. Verify the project locally

Open a terminal in `auren-wear`, the folder containing `package.json` and `vercel.json`. Use Node.js 24.x for the deployment build.

```powershell
npm ci
npm run lint
npm run typecheck
npm run build:vercel
npm run preview -- --port 4182
```

The last command serves the built files at `http://127.0.0.1:4182/`. Choose another unused port if 4182 is occupied. The production build writes to `dist`.

## 2. Push the source to GitHub

1. Create an empty GitHub repository for AUREN WEAR. Skip the README and .gitignore options because this project already includes them. [Add an existing project to GitHub](https://docs.github.com/en/migrations/importing-source-code/using-the-command-line-to-import-source-code/adding-locally-hosted-code-to-github)
2. If you started from the extracted source ZIP and it has no Git repository, run `git init -b main` in the project folder.
3. Stage and review the initial commit. If you are using the existing workspace and Git reports a clean working tree, skip directly to step 4.

   ```powershell
   git add .
   git status --short
   git diff --cached --check
   git commit -m "Prepare AUREN WEAR for Vercel"
   ```

   Check that your staged files exclude local environment values, service-account JSON, `node_modules`, `dist`, and `.vercel`. Commit `.env.example` and `package-lock.json`.
4. If you are preparing an existing repository for its first push and the local branch is named `master`, run `git branch -m main`. Copy the HTTPS URL from GitHub and substitute your actual URL below. Use `git remote -v` to check whether an `origin` already exists. For an existing origin, verify that it points to the intended repository and omit the `git remote add` command.

   ```powershell
   git remote add origin https://github.com/YOUR_USERNAME/auren-wear.git
   git push -u origin main
   ```

## 3. Import the GitHub repository into Vercel

1. In Vercel, select **Add New → Project**, connect GitHub, and select **Import** next to the repository. [Vercel Git deployments](https://vercel.com/docs/git)
2. Select the repository root if `package.json` and `vercel.json` appear there. If this project is in a monorepo, choose the folder containing those two files.
3. Review these settings. The first four are included in `vercel.json`. Use the Node.js setting in **Settings → Build and Deployment** if it is not shown during import.

   | Setting | Value |
   | --- | --- |
   | Framework preset | Vite |
   | Install command | `npm ci` |
   | Build command | `npm run build:vercel` |
   | Output directory | `dist` |
   | Node.js major version | `24.x` |

   [Vite configuration on Vercel](https://vercel.com/docs/frameworks/frontend/vite) · [Vercel Node.js versions](https://vercel.com/docs/functions/runtimes/node-js/node-js-versions)
4. Leave the Firebase variables blank for the initial showcase. Leave `VITE_ENABLE_LIVE_CHECKOUT` and `VITE_USE_FIREBASE_EMULATORS` unset or set both to `false`.
5. Select **Deploy**. When it finishes, use the assigned Vercel URL and visit these paths in a fresh browser tab. Then refresh each route.

   | Path | Expected result |
   | --- | --- |
   | `/` | Campaign, Garment Genesis intro, and sample catalog |
   | `/shop` | Shop |
   | `/product/auren-01` | Product detail |
   | `/collections/oversized-society` | Collection |
   | `/admin/login` | Admin sign-in screen |
   | `/admin/demo/` | Admin Demo sign-in and sample workspace |
   | `/admin/demo/products` | Product manager after selecting **Enter demo console** in the same tab |

   Vercel serves `index.html` for browser routes and React Router resolves the URL. Requests for `/assets/`, `/media/`, `/favicon.svg`, and `/robots.txt` use their files. [Vercel rewrite syntax](https://vercel.com/docs/project-configuration/vercel-json#rewrites)

## 4. Firebase variables for a later connected deployment

Enter the applicable values under **Project → Settings → Environment Variables**. Use the web app settings from Firebase **Project settings → General → Your apps**. Assign variables to Production and Preview deliberately, then redeploy to apply changes. Use a separate staging Firebase project for connected Preview testing. [Vercel environment variables](https://vercel.com/docs/environment-variables/managing-environment-variables)

| Variable | Requirement |
| --- | --- |
| `VITE_FIREBASE_PROJECT_ID` | Required together with the next three values for connected mode |
| `VITE_FIREBASE_APP_ID` | Firebase web app ID |
| `VITE_FIREBASE_API_KEY` | Firebase web API key from the same project's web config |
| `VITE_FIREBASE_AUTH_DOMAIN` | Firebase Auth domain from the same web config |
| `VITE_FIREBASE_STORAGE_BUCKET` | Required for connected media uploads |
| `VITE_FIREBASE_MESSAGING_SENDER_ID` | Optional value from the web config |
| `VITE_FIREBASE_APP_CHECK_SITE_KEY` | Public reCAPTCHA Enterprise site key for App Check-protected form requests |
| `VITE_USE_FIREBASE_EMULATORS` | `false` on Vercel |
| `VITE_ENABLE_LIVE_CHECKOUT` | `false` until the live checkout launch has passed the staging checks below |

Add the exact Vercel or custom hostname to Firebase Authentication's authorized domains and to the appropriate reCAPTCHA Enterprise/App Check configuration. All `VITE_` values are public browser configuration. Keep Firebase Admin credentials, SMTP passwords, and private API keys in the approved backend or provider, outside the frontend environment. [Firebase web API keys](https://firebase.google.com/docs/projects/api-keys) · [Authorized domains](https://firebase.google.com/docs/auth/faq-and-troubleshooting) · [App Check for web](https://firebase.google.com/docs/app-check/web/recaptcha-enterprise-provider)

Firebase Functions and rules have their own deployment. Keep `AUREN_ENABLE_LIVE_CHECKOUT=false` in the Functions environment for this release. The deployed Functions must also enforce the checkout guard before exposing a connected storefront. Test guest and signed-in checkout, user and administrator permissions, cross-account access, App Check, trusted totals, duplicate submission, and concurrent inventory on a staging project before authorizing live checkout. See [Firebase setup](FIREBASE_SETUP.md) and [Security](SECURITY.md).
