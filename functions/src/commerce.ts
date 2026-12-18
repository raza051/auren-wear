import { createHash } from 'node:crypto';
import { FieldValue, type DocumentData, type Transaction } from 'firebase-admin/firestore';
import { z } from 'zod';
import { cartInput, checkoutInput, defaults, email, id as recordId, quoteInput, statuses, type CustomerOrder, type Line, type Product, type Settings, type Variant } from '../../src/shared/contracts.js';
import { audited, callable, db, fail, id, now, rateLimit, requireData, serialize, signed, staff } from './platform.js';
import { orderEmail, statusEmail, type EmailContext } from './order-email.js';

export type StoredOrder = CustomerOrder & { owner: string; couponCode?: string; shippingMethod: 'standard'; orderNotes: string };
type Lookup = { number: string; id: string; owner: string };
type Reader = Pick<Transaction, 'get' | 'getAll'>;
type Stock = { available: number; reserved: number; productId: string; sku: string };
type StoredVariant = Variant & { productId: string };
export function isVisible(product: Product) {
  return product.status === 'active' && (!product.releaseAt || Date.parse(product.releaseAt) <= Date.now());
}
export function publishProduct(tx: Transaction, product: Product) {
  const ref = db.doc('publishedProducts/' + product._id);
  const teaser = db.doc('scheduledDrops/' + product.slug);
  if (!isVisible(product)) {
    tx.delete(ref);
    if (product.status === 'active' && product.releaseAt) tx.set(teaser,{ productId:product._id,name:product.name,slug:product.slug,releaseAt:product.releaseAt,summary:product.summary });
    else tx.delete(teaser);
    return;
  }
  const { variants, ...fields } = product;
  tx.set(ref, { ...fields, variants: variants.filter(variant => variant.active), published: true });
  tx.delete(teaser);
}
async function configuration(reader: Reader) {
  const [publicConfig, business] = await reader.getAll(db.doc('storeSettings/public'), db.doc('storeSettings/business'));
  const settings = (publicConfig.data() ?? defaults) as Settings;
  const raw = business.data();
  const website = process.env.AUREN_SITE_ORIGIN ?? (process.env.FUNCTIONS_EMULATOR === 'true' ? 'http://127.0.0.1:5173' : '');
  let context: EmailContext | undefined;
  if (process.env.AUREN_EMAIL_ENABLED === 'true' && website) {
    const origin = new URL(website);
    if (origin.protocol !== 'https:' && process.env.FUNCTIONS_EMULATOR !== 'true') fail('failed-precondition', 'The store email configuration requires an HTTPS storefront URL.');
    context = { origin: origin.origin, support: settings.contactEmail };
  }
  const recipients = [...new Set([...(Array.isArray(raw?.notificationRecipients) ? raw.notificationRecipients : []), raw?.notificationEmail]
    .filter(value => typeof value === 'string' && email.safeParse(value).success)
    .map((value: string) => value.trim().toLowerCase()))].slice(0, 10);
  return { settings, context, recipients, statusEmails: raw?.statusEmails === true };
}
async function price(reader: Reader, input: z.infer<typeof quoteInput>, settings: Settings) {
  if (!settings.cod || input.currency !== 'PKR' || !settings.enabledCurrencies.includes('PKR') || input.country !== 'PK') {
    fail('failed-precondition', 'Cash on Delivery is available for orders in Pakistan using PKR.');
  }
  const variants = await reader.getAll(...input.items.map(item => db.doc('productVariants/' + item.variantId)));
  const stocks = await reader.getAll(...input.items.map(item => db.doc('inventory/' + item.variantId)));
  const productKeys = [...new Set(variants.map(doc => (requireData(doc, 'Variant') as StoredVariant).productId))];
  const docs = await reader.getAll(...productKeys.map(key => db.doc('products/' + key)));
  const products = new Map(docs.map(doc => [doc.id, requireData(doc, 'Product') as Product]));
  const records = input.items.map((item, index) => {
    const variant = requireData(variants[index], 'Variant') as StoredVariant;
    const stock = requireData(stocks[index], 'Inventory') as Stock;
    const product = products.get(variant.productId);
    if (!product || !isVisible(product) || stock.available < item.quantity || !variant.active || variant.currency !== input.currency ||
      stock.productId !== variant.productId || !Number.isSafeInteger(variant.price) || variant.price < 1) {
      return fail('failed-precondition', 'One or more items are unavailable at that quantity. Review your bag.');
    }
    const line: Line = { productId: product._id, variantId: variant._id, slug: product.slug, name: product.name,
      ...(variant.media[0] || product.media[0] ? { media: variant.media[0] || product.media[0] } : {}),
      size: variant.size, color: variant.color, sku: variant.sku, quantity: item.quantity, unitPrice: variant.price, total: item.quantity * variant.price };
    return { line, variant, stock };
  });
  const lines = records.map(row => row.line);
  const subtotal = lines.reduce((sum,line) => sum + line.total,0);
  let discount = 0;
  let couponRef;
  if (input.coupon) {
    if (!/^[A-Z0-9-]{3,32}$/.test(input.coupon)) fail('invalid-argument','Enter a valid discount code.');
    couponRef = db.doc('coupons/' + input.coupon);
    const coupon = (await reader.get(couponRef)).data();
    if (!coupon || !coupon.active || (coupon.startsAt && Date.parse(coupon.startsAt) > Date.now()) ||
        (coupon.expiresAt && Date.parse(coupon.expiresAt) <= Date.now()) ||
        (coupon.fixed && coupon.currency !== input.currency) || subtotal < (coupon.minimum ?? 0) ||
        (coupon.usageLimit && (coupon.used ?? 0) >= coupon.usageLimit)) {
      return fail('failed-precondition', 'This discount code is invalid or unavailable for your bag.');
    }
    const eligible = lines.filter(line => (!coupon.products?.length || coupon.products.includes(line.slug)) &&
      (!coupon.collections?.length || products.get(line.productId)?.collections.some(slug => coupon.collections.includes(slug))))
      .reduce((sum,line) => sum + line.total,0);
    if (!eligible) fail('failed-precondition','No items in this bag qualify for that discount.');
    discount = Math.min(eligible, coupon.fixed || Math.floor(eligible * coupon.percent / 100));
  }
  const shipping = subtotal >= settings.freeShipping.PKR ? 0 : settings.shipping.PKR;
  const tax = Math.round((subtotal - discount) * settings.taxBps / 10000);
  return { quote:{ currency: input.currency, lines, subtotal, discount, shipping, tax, total: subtotal - discount + shipping + tax }, records, products, couponRef };
}
function requireLiveCheckout() {
  if (process.env.AUREN_ENABLE_LIVE_CHECKOUT !== 'true') fail('failed-precondition', 'Online checkout is not accepting orders yet.');
}

export const checkoutQuote = callable(async request => {
  requireLiveCheckout();
  const input = quoteInput.parse(request.data);
  return db.runTransaction(async tx => {
    const { settings } = await configuration(tx);
    return (await price(tx,input,settings)).quote;
  }, { readOnly: true });
}, true);
const placeInput = checkoutInput.extend({ method: z.literal('cod'), orderNotes: z.string().trim().max(600).default(''), shippingMethod: z.literal('standard').default('standard') });
const publicOrder = (order: DocumentData) => {
  const receipt = { ...order };
  for (const privateField of ['owner','requestId','couponCode','updatedAt']) delete receipt[privateField];
  return serialize(receipt);
};
export const placeOrder = callable(async request => {
  requireLiveCheckout();
  const identity = signed(request);
  const input = placeInput.parse(request.data);
  if (identity.token.firebase.sign_in_provider !== 'anonymous' && identity.token.email !== input.email && !identity.token.email_verified) {
    fail('failed-precondition', 'Verify your account email or use your account email for checkout.');
  }
  const requestKey = createHash('sha256').update(identity.uid + ':' + input.requestId).digest('hex');
  const intent = createHash('sha256').update(JSON.stringify(input)).digest('hex');
  const requestRef = db.doc('checkoutRequests/' + requestKey);
  const lookup = (await requestRef.get()).data();
  const replay = async (key: DocumentData) => {
    if (key.intent !== intent) fail('already-exists', 'This order attempt already used different details.');
    return { order: publicOrder(requireData(await db.doc('orders/' + key.orderId).get(),'Order')) };
  };
  if (lookup) return replay(lookup);
  await rateLimit(identity.uid,'checkout',12);
  const orderId = id();
  const number = 'AW-' + id().toUpperCase();
  const result = await db.runTransaction(async tx => {
    const existing = (await tx.get(requestRef)).data();
    if (existing) {
      if (existing.intent !== intent) fail('already-exists', 'This order attempt already used different details.');
      return existing.orderId as string;
    }
    const config = await configuration(tx);
    const { quote, records, products, couponRef } = await price(tx,{ ...input, country:input.address.country },config.settings);
    const cartRef = db.doc('carts/' + identity.uid);
    const currentCart = cartInput.safeParse((await tx.get(cartRef)).data()?.items);
    const timestamp = new Date().toISOString();
    const order: StoredOrder = { ...quote, _id:orderId, number, owner:identity.uid, email:input.email, address:input.address,
      method:'cod', shippingMethod:input.shippingMethod, orderNotes:input.orderNotes, status:'confirmed', paymentStatus:'unpaid',
      createdAt:timestamp, history:[{status:'confirmed',at:timestamp}],
      emailConfirmation:config.context ? 'queued' : 'unavailable', ...(input.coupon ? { couponCode: input.coupon } : {}) };
    for (const row of records) {
      const available = row.stock.available - row.line.quantity;
      tx.update(db.doc('inventory/' + row.line.variantId), { available, updatedAt: now() });
      tx.update(db.doc('productVariants/' + row.line.variantId), { stock: available });
      const product = products.get(row.variant.productId)!;
      product.variants = product.variants.map(variant => variant._id === row.variant._id ? { ...variant, stock: available } : variant);
      tx.create(db.collection('inventoryMovements').doc(), { variantId: row.line.variantId, sku: row.variant.sku, before: row.stock.available, after: available, actor:'Checkout', reason:'order', orderId, createdAt:now() });
    }
    for (const product of products.values()) {
      tx.update(db.doc('products/' + product._id), { variants:product.variants, updatedAt:now() });
      publishProduct(tx, product);
    }
    if (couponRef) tx.update(couponRef,{ used: FieldValue.increment(1) });
    if (currentCart.success) {
      const purchased = new Map(input.items.map(item => [item.variantId,item.quantity]));
      const items = currentCart.data.map(item => ({ ...item, quantity: item.quantity - (purchased.get(item.variantId) ?? 0) })).filter(item => item.quantity > 0);
      tx.set(cartRef, { items, updatedAt:now() });
    }
    tx.create(requestRef, { orderId, intent, createdAt:now() });
    tx.create(db.doc('orderReferences/' + number), { id:orderId, owner:identity.uid, number } satisfies Lookup);
    tx.create(db.doc('orders/' + orderId), { ...order, createdAt:now(), updatedAt:now() });
    tx.create(db.doc('payments/' + orderId), { orderId, method:'cod', amount:quote.total, currency:quote.currency, status:'unpaid', createdAt:now() });
    tx.create(db.doc('notifications/' + orderId), { _id:orderId, key:'order:' + orderId, category:'Orders', title:'New order ' + number, body:'Cash on Delivery · PKR ' + (quote.total / 100).toLocaleString('en-PK'), href:'/orders/' + orderId, createdAt:now() });
    if (config.context) {
      const customerMessage = orderEmail(order, input.email, config.context, 'customer');
      tx.create(db.doc('emailQueue/' + customerMessage.key), customerMessage.data);
      for (const recipient of config.recipients) {
        const suffix = '-' + createHash('sha256').update(recipient).digest('hex').slice(0,12);
        const mail = orderEmail(order, recipient, config.context, 'admin', suffix);
        tx.create(db.doc('emailQueue/' + mail.key), mail.data);
      }
    }
    return orderId;
  });
  return { order: publicOrder(requireData(await db.doc('orders/' + result).get(), 'Order')) };
}, true);

const numberInput = z.string().trim().toUpperCase().regex(/^AW-[A-F0-9]{24}$/);
export const readOrder = callable(async request => {
  const { uid } = signed(request);
  const number = numberInput.parse(request.data?.number);
  const ref = (await db.doc('orderReferences/' + number).get()).data() as Lookup | undefined;
  if (!ref || ref.owner !== uid) return fail('not-found','Order not found. Use the tracking form to find a guest order.');
  return publicOrder(requireData(await db.doc('orders/' + ref.id).get(),'Order'));
});
export const trackOrder = callable(async request => {
  const { uid } = signed(request);
  const input = z.object({ number:numberInput, email }).parse(request.data);
  await rateLimit(uid,'order-track',20);
  const ref = (await db.doc('orderReferences/' + input.number).get()).data() as Lookup | undefined;
  if (!ref) return fail('not-found', 'No order matched that number and email.');
  const order = (await db.doc('orders/' + ref.id).get()).data();
  if (!order || order.email !== input.email) return fail('not-found','No order matched that number and email.');
  const { number, status, tracking, paymentStatus, history } = order;
  return { number, status, ...(tracking ? { tracking } : {}), paymentStatus, history };
}, true);

const transitions: Record<string, readonly string[]> = {
  pending: ['confirmed','cancelled'], confirmed:['processing','cancelled'],
  processing:['shipped','cancelled'], shipped:['delivered'], delivered:[], cancelled:[],
};
export const updateOrder = callable(async request => {
  const actor = await staff(request,'orders');
  const input = z.object({ id:recordId, status:z.enum(statuses).optional(), tracking:z.string().trim().max(100).optional(),
    note:z.string().trim().max(1000).optional(), markPaid:z.boolean().optional() }).parse(request.data);
  const ref = db.doc('orders/' + input.id);
  await db.runTransaction(async tx => {
    const order = requireData(await tx.get(ref),'Order') as StoredOrder;
    const notesRef = db.doc('orderOperations/' + input.id);
    const notes = (await tx.get(notesRef)).data()?.notes ?? [];
    const status = input.status ?? order.status;
    const changed = status !== order.status;
    if (changed && !transitions[order.status]?.includes(status)) fail('failed-precondition','That fulfillment transition is unavailable.');
    if (status === 'shipped' && !(input.tracking || order.tracking)) fail('invalid-argument','Provide the shipment tracking number.');
    if (input.markPaid && (status !== 'delivered' || order.paymentStatus !== 'unpaid')) fail('failed-precondition','Only a delivered, unpaid order can be marked paid.');
    if (input.note && notes.length >= 200) fail('resource-exhausted','The internal note limit for this order has been reached.');
    const config = await configuration(tx);
    if (changed && status === 'cancelled') {
      const stockDocs = await tx.getAll(...order.lines.map(line => db.doc('inventory/' + line.variantId)));
      const productKeys = [...new Set(order.lines.map(line => line.productId))];
      const productDocs = await tx.getAll(...productKeys.map(key => db.doc('products/' + key)));
      const products = new Map(productDocs.map(doc => [doc.id, requireData(doc,'Product') as Product]));
      for (let index=0; index<order.lines.length; index++) {
        const line = order.lines[index], stock = requireData(stockDocs[index],'Inventory') as Stock;
        const available = stock.available + line.quantity;
        tx.update(stockDocs[index].ref,{ available, updatedAt:now() });
        tx.update(db.doc('productVariants/' + line.variantId),{ stock:available });
        const product = products.get(line.productId)!;
        product.variants = product.variants.map(variant => variant._id === line.variantId ? { ...variant, stock:available } : variant);
        tx.create(db.collection('inventoryMovements').doc(),{ variantId:line.variantId,sku:line.sku,before:stock.available,after:available,actor:actor.name,reason:'cancelled',orderId:input.id,createdAt:now() });
      }
      for (const product of products.values()) {
        tx.update(db.doc('products/' + product._id),{ variants:product.variants,updatedAt:now() });
        publishProduct(tx,product);
      }
    }
    const tracking = input.tracking || order.tracking;
    const history = changed ? [...order.history,{ status, at:new Date().toISOString() }] : order.history;
    const paymentStatus = input.markPaid ? 'paid' : order.paymentStatus;
    tx.update(ref,{ status,history,paymentStatus,updatedAt:now(),...(tracking ? { tracking } : {}) });
    if (changed || input.markPaid) tx.set(db.doc('notifications/' + input.id),{ body:'Fulfillment: ' + status + ' · Payment: ' + paymentStatus,updatedAt:now() },{ merge:true });
    if (input.markPaid) tx.update(db.doc('payments/' + input.id),{ status:'paid', paidAt:now(), actor:actor.uid });
    if (input.note) tx.set(notesRef,{ notes:[...notes,input.note], updatedAt:now() });
    if (changed && config.context && config.statusEmails) {
      const mail = statusEmail({ ...order,status,history,paymentStatus,tracking },config.context);
      tx.create(db.doc('emailQueue/' + mail.key),mail.data);
    }
    audited(tx,actor,'orders',input.id,'Update order');
  });
  return { saved:true };
});
export const retryOrderEmail = callable(async request => {
  const actor = await staff(request,'settings');
  const key = z.string().regex(/^[a-f0-9]{24}-(customer-confirmation|admin-confirmation-[a-f0-9]{12}|status-[a-z]+)$/).parse(request.data?.key);
  if (request.data?.confirmedRejected !== true) fail('invalid-argument','Verify that the provider rejected the previous attempt before retrying.');
  await db.runTransaction(async tx => {
    const ref = db.doc('emailQueue/' + key);
    const row = requireData(await tx.get(ref),'Email');
    if (row.delivery?.state !== 'ERROR' || (row.delivery?.attempts ?? 0) >= 3) fail('failed-precondition','This message is not eligible to retry.');
    tx.update(ref,{ 'delivery.state':'RETRY', retryRequestedAt:now() });
    audited(tx,actor,'emailQueue',key,'Retry rejected order email');
  });
  return { queued:true };
});
