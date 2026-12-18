import { applicationDefault, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { FieldValue, getFirestore } from 'firebase-admin/firestore';
import { randomBytes } from 'node:crypto';

const [projectId, ownerEmail, origin] = process.argv.slice(2);
if (!projectId || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(ownerEmail ?? '') || !origin) {
  throw new Error('Usage: node functions/bootstrap-admin.mjs PROJECT_ID OWNER_EMAIL HTTPS_SITE_ORIGIN');
}
const emulator = Boolean(process.env.FIREBASE_AUTH_EMULATOR_HOST && process.env.FIRESTORE_EMULATOR_HOST);
const endpoint = new URL(origin);
if ((emulator && !projectId.startsWith('demo-')) || (!emulator && endpoint.protocol !== 'https:')) throw new Error('Use a demo project in the emulator or an HTTPS storefront URL in production.');
initializeApp(emulator ? { projectId } : { projectId, credential:applicationDefault() });
const auth = getAuth(), db = getFirestore();
const setupRef = db.doc('bootstrap/owner');
const prior = (await setupRef.get()).data();
const email = ownerEmail.trim().toLowerCase();
if (prior && prior.email !== email) throw new Error('The owner record is already assigned.');
let user;
try { user=await auth.getUserByEmail(email); }
catch (error) {
  if (error.code !== 'auth/user-not-found') throw error;
  user=await auth.createUser({email,displayName:'Store Owner',password:randomBytes(30).toString('base64url')});
}
await db.runTransaction(async tx => {
  const current=(await tx.get(setupRef)).data();
  if (current && current.owner !== user.uid) throw new Error('This project already has a different owner.');
  const ref=db.doc('administrators/' + user.uid);
  const before=await tx.get(ref);
  if (!current) tx.create(setupRef,{ owner:user.uid,email,createdAt:FieldValue.serverTimestamp() });
  tx.set(ref,{ _id:user.uid,name:user.displayName ?? 'Store Owner',email,role:'Super Admin',active:true,
    createdAt:before.data()?.createdAt ?? FieldValue.serverTimestamp() },{merge:true});
});
await auth.setCustomUserClaims(user.uid,{ ...user.customClaims,aurenRole:'Super Admin' });
const settings={ url:new URL('/admin/login',endpoint).href };
console.log('Share these links privately with the authorized owner.');
console.log(await auth.generatePasswordResetLink(email,settings));
if (!user.emailVerified) console.log(await auth.generateEmailVerificationLink(email,settings));
