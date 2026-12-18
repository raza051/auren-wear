import { createHash, randomBytes } from 'node:crypto';
import { Timestamp } from 'firebase-admin/firestore';
import { z } from 'zod';
import { staffInput } from '../../src/shared/admin-contracts.js';
import { audited, auth, callable, customer, db, fail, now, rateLimit, requireData, serialize, staff } from './platform.js';

const digest = (token: string) => createHash('sha256').update(token).digest('hex');
const expires = 48 * 60 * 60 * 1000;
export const adminSession = callable(async request => {
  const account = await staff(request);
  return { _id:account.uid,name:account.name,email:account.email,role:'admin',verified:true,adminRole:account.role,permissions:account.permissions };
});
export const inviteStaff = callable(async request => {
  const actor = await staff(request,'staff');
  const input = staffInput.parse(request.data);
  if (input.role === 'Super Admin') fail('permission-denied','Super Admin accounts are provisioned in the trusted owner environment.');
  if (input.email === actor.email.toLowerCase()) fail('invalid-argument','Choose another staff member.');
  const emulator = process.env.FUNCTIONS_EMULATOR === 'true';
  const origin = process.env.AUREN_SITE_ORIGIN ?? (emulator ? 'http://127.0.0.1:5173' : '');
  if (!origin || process.env.AUREN_EMAIL_ENABLED !== 'true') fail('failed-precondition','Configure transactional email before inviting staff.');
  const endpoint = new URL(origin);
  if (endpoint.protocol !== 'https:' && !emulator) fail('failed-precondition','Invitations require an HTTPS store URL.');
  const token = randomBytes(32).toString('base64url');
  const key = digest(token);
  const invitation = db.doc('adminInvitations/' + key);
  const emailKey = db.doc('pendingStaff/' + digest(input.email));
  const link = new URL('/admin/activate',endpoint);
  link.searchParams.set('invitation',token);
  await db.runTransaction(async tx => {
    const previous = (await tx.get(emailKey)).data();
    if (previous?.invitation) {
      const prior = db.doc('adminInvitations/' + previous.invitation);
      const old = (await tx.get(prior)).data();
      if (old?.status === 'pending') tx.update(prior,{ status:'revoked',updatedAt:now() });
    }
    tx.set(emailKey,{ invitation:key,email:input.email });
    tx.create(invitation,{ ...input,invitedBy:actor.uid,status:'pending',expiresAt:Timestamp.fromMillis(Date.now()+expires),createdAt:now() });
    tx.create(db.doc('emailQueue/invite-' + key),{ to:[input.email], kind:'staff-invitation', createdAt:now(),message:{
      subject:'AUREN WEAR administrator invitation',
      text:['You have been invited to AUREN WEAR Commerce Command Center.','Use this invitation within 48 hours and sign in using this verified email address.',link.href].join('\n'),
    } });
    audited(tx,actor,'staff',input.email,'Invite staff member');
  });
  return { invited:true };
});
export const acceptStaffInvitation = callable(async request => {
  const identity = customer(request);
  if (!identity.token.email_verified || !identity.token.email) fail('failed-precondition','Verify the email address on your Firebase account before accepting this invitation.');
  const token = z.string().regex(/^[A-Za-z0-9_-]{43}$/).parse(request.data?.token);
  const ref = db.doc('adminInvitations/' + digest(token));
  const role = await db.runTransaction(async tx => {
    const invite = requireData(await tx.get(ref),'Invitation');
    const adminRef = db.doc('administrators/' + identity.uid);
    const admin = (await tx.get(adminRef)).data();
    if (invite.email !== String(identity.token.email).toLowerCase()) fail('permission-denied','This invitation belongs to a different email address.');
    if (invite.status === 'accepted' && invite.acceptedBy === identity.uid && admin?.active && admin.role === invite.role) return invite.role;
    if (invite.status !== 'pending' || invite.expiresAt.toMillis() <= Date.now()) fail('failed-precondition','This invitation has expired or was already used.');
    if (admin?.role === 'Super Admin') fail('permission-denied','An owner role cannot be changed by invitation.');
    tx.set(adminRef,{ _id:identity.uid,email:invite.email,name:invite.name,role:invite.role,active:true,createdAt:admin?.createdAt ?? now(),updatedAt:now() });
    tx.update(ref,{ status:'accepted',acceptedBy:identity.uid,acceptedAt:now() });
    audited(tx,{ uid:identity.uid,name:invite.name },'staff',identity.uid,'Accept staff invitation');
    return invite.role;
  });
  const current = await auth.getUser(identity.uid);
  await auth.setCustomUserClaims(identity.uid,{ ...current.customClaims,aurenRole:role });
  return { activated:true };
});
export const revokeStaff = callable(async request => {
  const actor = await staff(request,'staff');
  const uid = z.string().regex(/^[A-Za-z0-9_-]{1,128}$/).parse(request.data?.uid);
  if (uid === actor.uid) fail('permission-denied','You cannot revoke your own administrator access.');
  await db.runTransaction(async tx => {
    const ref = db.doc('administrators/' + uid);
    if (requireData(await tx.get(ref),'Administrator').role === 'Super Admin') fail('permission-denied','Use the trusted owner environment to manage a Super Admin.');
    tx.update(ref,{ active:false,updatedAt:now() });
    audited(tx,actor,'staff',uid,'Revoke administrator access');
  });
  const user = await auth.getUser(uid);
  const claims = { ...user.customClaims };
  delete claims.aurenRole;
  await auth.setCustomUserClaims(uid,claims);
  await auth.revokeRefreshTokens(uid);
  return { revoked:true };
});
export async function listStaff() {
  const [active,pending] = await Promise.all([db.collection('administrators').limit(150).get(),db.collection('adminInvitations').where('status','==','pending').limit(100).get()]);
  return [...active.docs.map(doc => ({ ...doc.data(),_id:doc.id,owner:doc.data().role === 'Super Admin',status:doc.data().active ? 'Active':'Revoked' })),
    ...pending.docs.filter(doc => doc.data().expiresAt.toMillis() > Date.now()).map(doc => {
      const { email,name,role,createdAt } = doc.data();
      return { _id:doc.id,email,name,role,createdAt,status:'Invitation pending' };
    })].map(serialize);
}
export const deleteCustomerAccount = callable(async request => {
  const identity = customer(request);
  if (Date.now()/1000 - identity.token.auth_time > 300) fail('failed-precondition','Sign in again before deleting your account.');
  if (identity.token.aurenRole || (await db.doc('administrators/' + identity.uid).get()).exists) fail('permission-denied','Staff accounts must be handled by the store owner.');
  await rateLimit(identity.uid,'remove-account',3);
  await Promise.all([db.recursiveDelete(db.doc('addresses/' + identity.uid)),db.doc('users/' + identity.uid).delete(),
    db.doc('carts/' + identity.uid).delete(),db.doc('wishlists/' + identity.uid).delete()]);
  await auth.deleteUser(identity.uid);
  return { deleted:true };
});
