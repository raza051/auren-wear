export const firebaseEmulator = import.meta.env.VITE_USE_FIREBASE_EMULATORS === 'true';
const firebaseFields = [import.meta.env.VITE_FIREBASE_API_KEY, import.meta.env.VITE_FIREBASE_PROJECT_ID,
  import.meta.env.VITE_FIREBASE_AUTH_DOMAIN, import.meta.env.VITE_FIREBASE_APP_ID];
const configured = firebaseFields.every(Boolean);
const missingFirebaseConfig = firebaseFields.some(Boolean) && !configured;
const localHost = ['localhost','127.0.0.1','[::1]'].includes(location.hostname);
export const isIsolatedAdminDemo = /^\/admin\/demo(?:\/|$)/.test(location.pathname);
export const storeMode = isIsolatedAdminDemo ? 'demo' : firebaseEmulator
  ? localHost ? 'firebase' : 'unconfigured'
  : configured ? 'firebase'
    : !missingFirebaseConfig && (import.meta.env.DEV || import.meta.env.MODE === 'demo') &&
      import.meta.env.VITE_COMMERCE_MODE !== 'unconfigured' ? 'demo' : 'unconfigured';
export const isDemoStore = storeMode === 'demo';
export const isConnectedStore = storeMode === 'firebase';
