import { initializeApp } from 'firebase/app';
import { connectAuthEmulator,getAuth,signInAnonymously } from 'firebase/auth';
import { connectFirestoreEmulator,getFirestore } from 'firebase/firestore';
import { connectFunctionsEmulator,getFunctions,httpsCallable } from 'firebase/functions';
import { connectStorageEmulator,getStorage } from 'firebase/storage';
import { initializeAppCheck,ReCaptchaEnterpriseProvider } from 'firebase/app-check';
import { FirebaseError } from 'firebase/app';
import { ApiError } from './transport';
import { firebaseEmulator } from './store-mode';

const appCheckSiteKey = import.meta.env.VITE_FIREBASE_APP_CHECK_SITE_KEY;
const bucket = import.meta.env.VITE_FIREBASE_STORAGE_BUCKET;
const projectId = firebaseEmulator ? import.meta.env.VITE_FIREBASE_PROJECT_ID || 'demo-auren-wear' : import.meta.env.VITE_FIREBASE_PROJECT_ID;
const app = initializeApp(firebaseEmulator ? {
  projectId,apiKey:'local-emulator-key',authDomain:'localhost',appId:'1:000000000000:web:aurenlocal',
  storageBucket:projectId + '.appspot.com',
} : {
  projectId,apiKey:import.meta.env.VITE_FIREBASE_API_KEY,authDomain:import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,appId:import.meta.env.VITE_FIREBASE_APP_ID,
  storageBucket:bucket,messagingSenderId:import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID,
});
export const auth = getAuth(app);
export const db = getFirestore(app);
export const functions = getFunctions(app,'us-central1');
export const storage = getStorage(app);
export const secureFormsReady = firebaseEmulator || Boolean(appCheckSiteKey);
export const liveCheckoutReady = secureFormsReady && (firebaseEmulator || import.meta.env.VITE_ENABLE_LIVE_CHECKOUT === 'true');
export const storageReady = firebaseEmulator || Boolean(bucket);
if (firebaseEmulator) {
  connectAuthEmulator(auth,'http://127.0.0.1:9099',{ disableWarnings:true });
  connectFirestoreEmulator(db,'127.0.0.1',8080);
  connectFunctionsEmulator(functions,'127.0.0.1',5001);
  connectStorageEmulator(storage,'127.0.0.1',9199);
} else if (appCheckSiteKey) {
  initializeAppCheck(app,{ provider:new ReCaptchaEnterpriseProvider(appCheckSiteKey),isTokenAutoRefreshEnabled:true });
}

let signingGuest: ReturnType<typeof signInAnonymously> | undefined;
export async function session() {
  await auth.authStateReady();
  return auth.currentUser;
}
export async function guestSession() {
  const user = await session();
  if (user) return user;
  signingGuest ??= signInAnonymously(auth).finally(()=>{signingGuest=undefined;});
  return (await signingGuest).user;
}
const statuses: Record<string,number> = {
  'unauthenticated':401,'permission-denied':403,'not-found':404,'invalid-argument':400,'failed-precondition':409,
  'already-exists':409,'aborted':409,'resource-exhausted':429,'unavailable':503,'deadline-exceeded':503,'unimplemented':503,
};
const authErrors: Record<string,string> = {
  'invalid-credential':'That email and password combination could not be verified.',
  'wrong-password':'That email and password combination could not be verified.',
  'user-not-found':'That email and password combination could not be verified.',
  'email-already-in-use':'An account already uses this address. Try signing in or resetting its password.',
  'requires-recent-login':'Sign in again to make this account change.',
  'expired-action-code':'This email link expired. Request a new one.',
  'invalid-action-code':'This email link is invalid or was already used.',
  'too-many-requests':'Too many attempts. Please wait and try again.',
  'network-request-failed':'The connection is unavailable. Reconnect and try again.',
  'auth-domain-config-required':'Configure the Firebase authentication domain before continuing.',
  'operation-not-allowed':'This sign-in method has not been enabled for the storefront.',
};
export function firebaseError(error:unknown) {
  if (error instanceof ApiError) return error;
  if (!(error instanceof FirebaseError)) return new ApiError(500,'The store service could not complete this action.');
  const code = error.code.split('/').at(-1) ?? '';
  if (error.code.startsWith('auth/')) return new ApiError(code === 'too-many-requests' ? 429 : 400,authErrors[code] ?? 'Your account request could not be completed.');
  const status = statuses[code] ?? 500;
  const message = error.code.startsWith('functions/') && status < 500 && !['unauthenticated','resource-exhausted'].includes(code) ? error.message :
    status === 401 ? 'Sign in to continue.' : status === 403 ? 'Your account cannot access this resource.' :
    status === 429 ? 'Too many attempts. Please wait and try again.' : 'The store service is unavailable. Reconnect and try again.';
  return new ApiError(status,message);
}
export async function call<T>(name:string,data:unknown={}) {
  return (await httpsCallable<unknown,T>(functions,name,{ timeout:25_000 })(data)).data;
}
export async function publicCall<T>(name:string,data:unknown,guest=true) {
  if (!secureFormsReady) throw new ApiError(503,'This store form is unavailable until secure submissions are configured.');
  if (guest) await guestSession();
  return call<T>(name,data);
}
