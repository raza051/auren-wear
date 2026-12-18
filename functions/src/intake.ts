import { createHash } from 'node:crypto';
import { z } from 'zod';
import { contactInput, email, reviewInput, slug } from '../../src/shared/contracts.js';
import { callable, customer, db, fail, now, rateLimit, signed } from './platform.js';

const key = (value: string) => createHash('sha256').update(value).digest('hex');
const newsletter = z.object({ email, consent:z.literal(true), product:slug.optional() });
export const customerSubmission = callable(async request => {
  const { uid } = signed(request);
  const kind = z.enum(['newsletter','contact','review','unsubscribe']).parse(request.data?.kind);
  await rateLimit(uid,'submission-' + kind,kind === 'contact' ? 5 : 12);
  if (kind === 'contact') {
    const fields = contactInput.parse(request.data.body);
    await db.collection('contactMessages').add({ ...fields,status:'unread',createdAt:now() });
    return { received:true };
  }
  if (kind === 'unsubscribe') {
    const identity = customer(request);
    if (!identity.token.email_verified) fail('permission-denied','Verify your email before changing newsletter consent.');
    const address = email.parse(identity.token.email);
    const ref = db.doc('newsletterSubscribers/' + key(address));
    if ((await ref.get()).exists) await ref.update({ active:false,unsubscribedAt:now() });
    return { unsubscribed:true };
  }
  if (kind === 'newsletter') {
    const { email:address, product } = newsletter.parse(request.data.body);
    const ref = db.doc((product ? 'releaseSignups' : 'newsletterSubscribers') + '/' + key((product ?? '') + address));
    await db.runTransaction(async tx => {
      const prior = (await tx.get(ref)).data();
      if (prior?.active) return;
      if (prior) fail('failed-precondition','An unsubscribed address can only renew consent from a verified account.');
      tx.create(ref,{ email:address,...(product ? { product } : {}), active:true,consent:true,consentedAt:now(),createdAt:now() });
    });
    return { subscribed:true };
  }
  const identity = customer(request);
  if (!identity.token.email_verified) fail('permission-denied','Verify your account email before posting a review.');
  const result = reviewInput.parse(request.data.body);
  const orderLines = await db.collection('orders').where('owner','==',uid).where('status','==','delivered').limit(200).get();
  if (!orderLines.docs.some(doc => doc.data().lines.some((line: {productId:string}) => line.productId === result.productId))) fail('permission-denied','Reviews are available for delivered purchases.');
  const ref = db.doc('reviews/' + key(uid + ':' + result.productId));
  await db.runTransaction(async tx => {
    if ((await tx.get(ref)).exists) fail('already-exists','You already submitted a review for this product.');
    tx.create(ref,{ product:result.productId,user:uid,name:String(identity.token.name || 'AUREN WEAR customer'),rating:result.rating,title:result.title,body:result.body,status:'pending',createdAt:now() });
  });
  return { submitted:true };
});
