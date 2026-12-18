import { randomBytes } from 'node:crypto';
import { initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { FieldValue, getFirestore, Timestamp, type DocumentData, type DocumentSnapshot, type Transaction } from 'firebase-admin/firestore';
import { HttpsError, onCall, type CallableRequest, type FunctionsErrorCode } from 'firebase-functions/v2/https';
import { ZodError } from 'zod';
import { staffRoles } from '../../src/shared/admin-contracts.js';

initializeApp();
export const db = getFirestore();
export const auth = getAuth();
export const now = () => FieldValue.serverTimestamp();
export const id = () => randomBytes(12).toString('hex');
export const asIso = (time: unknown) => time instanceof Timestamp ? time.toDate().toISOString() : String(time ?? '');
export function serialize(value: unknown): unknown {
  if (value instanceof Timestamp) return asIso(value);
  if (Array.isArray(value)) return value.map(serialize);
  if (value && typeof value === 'object') return Object.fromEntries(Object.entries(value).map(([key, entry]) => [key, serialize(entry)]));
  return value;
}
export const fail = (code: FunctionsErrorCode, message: string): never => { throw new HttpsError(code, message); };
export const requireData = (doc: DocumentSnapshot, label: string): DocumentData => doc.data() ?? fail('not-found', label + ' was not found.');
export function signed(request: CallableRequest) {
  return request.auth ?? fail('unauthenticated', 'Sign in to continue.');
}
export function customer(request: CallableRequest) {
  const identity = signed(request);
  if (identity.token.firebase.sign_in_provider === 'anonymous') fail('unauthenticated', 'Sign in to your customer account.');
  return identity;
}

export const roles = staffRoles;
export type Role = typeof roles[number];
export type Permission = 'settings' | 'catalog' | 'orders' | 'growth' | 'support' | 'staff' | 'analytics';
const access: Record<Role, readonly Permission[]> = {
  'Super Admin': ['settings','catalog','orders','growth','support','staff','analytics'],
  'Store Manager': ['settings','catalog','orders','growth','support','analytics'],
  'Product Manager': ['catalog'],
  'Order Manager': ['orders','analytics'],
  'Marketing Manager': ['growth'],
  'Customer Support': ['support'],
};
export async function staff(request: CallableRequest, permission?: Permission) {
  const identity = signed(request);
  const claim = identity.token.aurenRole as Role;
  if (!identity.token.email_verified || !Object.hasOwn(access, claim)) fail('permission-denied', 'An active, verified administrator account is required.');
  const record = (await db.doc('administrators/' + identity.uid).get()).data();
  if (!record?.active || record.role !== claim || (permission && !access[claim].includes(permission))) fail('permission-denied', 'Your administrator role does not allow this operation.');
  return { uid: identity.uid, email: String(identity.token.email), name: String(record?.name ?? identity.token.email), role: claim, permissions: access[claim] };
}

export function audited(tx: Transaction, actor: {uid: string; name: string}, resource: string, target: string, action: string) {
  const ref = db.collection('auditLogs').doc();
  tx.create(ref, { _id: ref.id, actor: actor.name, actorId: actor.uid, resource, target, action, createdAt: now() });
}
export const region = 'us-central1';
export function callable(handler: (request: CallableRequest) => Promise<unknown>, publicMutation = false) {
  return onCall({ region, maxInstances: 12, timeoutSeconds: 40, enforceAppCheck: publicMutation && process.env.FUNCTIONS_EMULATOR !== 'true' }, async request => {
    try { return await handler(request); }
    catch (error) {
      if (error instanceof ZodError) fail('invalid-argument', error.issues.map(issue => issue.message).slice(0, 4).join(' '));
      throw error;
    }
  });
}

export async function rateLimit(uid: string, operation: string, max: number, minutes = 15) {
  const bucket = Math.floor(Date.now() / (60_000 * minutes));
  const ref = db.doc('requestLimits/' + operation + '-' + uid + '-' + bucket);
  await db.runTransaction(async tx => {
    const used = (await tx.get(ref)).data()?.count ?? 0;
    if (used >= max) fail('resource-exhausted', 'Too many requests. Please try again later.');
    tx.set(ref, { count: used + 1, expiresAt: Timestamp.fromMillis((bucket + 2) * minutes * 60_000) });
  });
}
