import { getStorage } from 'firebase-admin/storage';
import { Timestamp, type DocumentData, type Query } from 'firebase-admin/firestore';
import { z } from 'zod';
import { analytics } from '../../src/shared/analytics.js';
import { appearanceInput, approvedAppearance, campaignInput, couponInput, defaultWorkspaceSettings, workspaceSettingsInput } from '../../src/shared/admin-contracts.js';
import { campaign, contentInput, defaults, email, id as identifier, mediaUrl, settingsInput, type Collection, type CustomerOrder, type Product } from '../../src/shared/contracts.js';
import { adjustInventory, safeMedia, saveProduct, saveTaxonomy } from './catalog.js';
import { listStaff } from './identity.js';
import { asIso, audited, callable, db, fail, now, requireData, serialize, staff, type Permission } from './platform.js';

const paths: Record<string, readonly Permission[]> = {
  analytics:['analytics'], products:['catalog'], inventory:['catalog'], collections:['catalog'], categories:['catalog'],
  orders:['orders','support'], customers:['support','orders','settings'], coupons:['growth','settings'],
  reviews:['growth','support'], messages:['support','growth'], newsletter:['growth'], notifications:['growth'],
  content:['growth','settings'], appearance:['settings'], settings:['settings'], media:['catalog','growth'],
  'audit-logs':['settings','staff'], staff:['staff'], marketing:['growth'],
};
const resourceMap: Record<string,string> = { 'audit-logs':'auditLogs',messages:'contactMessages',newsletter:'newsletterSubscribers',notifications:'releaseSignups' };
const paging = z.object({ page:z.coerce.number().int().min(1).max(500).default(1),limit:z.coerce.number().int().min(1).max(60).default(24) });
type Params = Record<string,string>;
type Operator = Awaited<ReturnType<typeof staff>>;
const documentKey = z.string().regex(/^[a-zA-Z0-9_-]{1,128}$/);
const docs = <T,>(rows: {id:string;data:()=>DocumentData}[]) => rows.map(doc => ({ ...doc.data(),_id:doc.id } as T));
const pageRows = <T,>(items:T[], params:Params) => {
  const { page,limit } = paging.parse(params);
  return { items:items.slice((page-1)*limit,page*limit),total:items.length,page,limit };
};
async function pageDocs(query: Query, params: Params) {
  const { page,limit } = paging.parse(params);
  const [list,count] = await Promise.all([query.offset((page-1)*limit).limit(limit).get(), query.count().get()]);
  return { items:docs(list.docs),total:count.data().count,page,limit };
}
const newest = (name:string) => db.collection(name).orderBy('createdAt','desc');
const customers = () => db.collection('users').where('role','==','customer');
const can = (actor: Operator, ...permissions: Permission[]) => permissions.some(value => actor.permissions.includes(value));
async function report(params: Params) {
  const days = z.coerce.number().int().min(7).max(365).default(30).parse(params.days);
  const offset = z.coerce.number().int().min(0).max(366).default(0).parse(params.offset);
  const currency = z.enum(['PKR','USD']).default('PKR').parse(params.currency);
  const end = new Date();
  end.setUTCHours(0,0,0,0);end.setUTCDate(end.getUTCDate()+1-offset);
  const start = new Date(end);
  start.setUTCDate(start.getUTCDate()-days);
  const startAt = Timestamp.fromDate(start), endAt = Timestamp.fromDate(end);
  const [records, catalog, collections, accounts, customerCount] = await Promise.all([
    db.collection('orders').where('currency','==',currency).where('createdAt','>=',startAt).where('createdAt','<',endAt).limit(5001).get(),
    db.collection('products').limit(2001).get(),db.collection('collections').limit(2001).get(),
    customers().where('createdAt','>=',startAt).where('createdAt','<',endAt).limit(5001).get(),customers().count().get(),
  ]);
  if (records.size > 5000 || accounts.size > 5000 || catalog.size > 2000 || collections.size > 2000) fail('resource-exhausted','Use a shorter time period. Larger stores require aggregate reports.');
  return analytics({
    orders:serialize(docs(records.docs)) as CustomerOrder[], products:docs<Product>(catalog.docs), collections:docs<Collection>(collections.docs),
    users:accounts.docs.map(doc => ({ role:'customer',createdAt:asIso(doc.data().createdAt) })),customerCount:customerCount.data().count,
  },params);
}
function customerSummary(key: string, value: DocumentData, purchases: CustomerOrder[]) {
  const spending: Record<string,number> = {};
  purchases.filter(order => order.paymentStatus === 'paid' && !['cancelled','refunded'].includes(order.status)).forEach(order => {
    spending[order.currency] = (spending[order.currency] ?? 0) + order.total;
  });
  return { _id:key,name:value.name,email:value.email,verified:value.verified,createdAt:value.createdAt,orders:purchases.length,spending,
    lastPurchase:purchases[0]?.createdAt,segment:purchases.length > 1 ? 'Returning' : purchases.length ? 'Buyer' : 'New' };
}
async function ordersFor(key:string) {
  const rows = await newest('orders').where('owner','==',key).limit(1001).get();
  if (rows.size > 1000) fail('resource-exhausted','This customer requires a paginated order export.');
  return docs<CustomerOrder>(rows.docs);
}
async function customerRecords(actor: Operator, key: string|undefined, method: string, body: unknown, params: Params) {
  if (!key) {
    const list = await pageDocs(customers().orderBy('createdAt','desc'),params);
    const items = await Promise.all((list.items as DocumentData[]).map(async person => customerSummary(person._id,person,await ordersFor(person._id))));
    return { ...list,items };
  }
  const record = requireData(await db.doc('users/' + key).get(),'Customer');
  if (record.role !== 'customer') fail('not-found','Customer was not found.');
  const notesRef = db.doc('customerNotes/' + key);
  if (method === 'PATCH') {
    const { body:note } = z.object({ body:z.string().trim().min(1).max(1000) }).parse(body);
    await db.runTransaction(async tx => {
      const notes = (await tx.get(notesRef)).data()?.notes ?? [];
      if (notes.length >= 100) fail('resource-exhausted','This customer has reached the note limit.');
      tx.set(notesRef,{ notes:[...notes,{ body:note,actor:actor.name,at:new Date().toISOString() }] });
      audited(tx,actor,'customers',key,'Add customer note');
    });
  }
  const [purchases,addresses,wishlist,notes] = await Promise.all([ordersFor(key),db.collection('addresses/' + key + '/entries').limit(35).get(),
    db.doc('wishlists/' + key).get(),notesRef.get()]);
  const products = (wishlist.data()?.items ?? []) as string[];
  const productRefs = products.map(value => db.doc('products/' + value));
  const styles = productRefs.length ? await db.getAll(...productRefs) : [];
  return { ...customerSummary(key,record,purchases), purchases, addresses:addresses.docs.map(doc=>doc.data().details),
    wishlist:styles.flatMap(doc => doc.exists ? [{ name:doc.data()!.name,slug:doc.data()!.slug }] : []), notes:notes.data()?.notes ?? [] };
}
async function search(actor: Operator, params: Params) {
  const term = (params.q ?? '').trim().toLowerCase().slice(0,80);
  if (term.length < 2) return [];
  const matches = (...values:string[]) => values.some(value => value.toLowerCase().includes(term));
  const [products,orders,people] = await Promise.all([
    can(actor,'catalog') ? newest('products').limit(150).get() : undefined,
    can(actor,'orders','support') ? newest('orders').limit(150).get() : undefined,
    can(actor,'orders','support','settings') ? customers().limit(150).get() : undefined,
  ]);
  return [
    ...docs<Product>(products?.docs ?? []).filter(product => matches(product.name,product.slug,...product.variants.map(value=>value.sku))).slice(0,6)
      .map(product=>({ title:product.name,category:'Products',detail:product.variants[0]?.sku ?? '',href:'/products/'+product._id+'/edit' })),
    ...docs<CustomerOrder>(orders?.docs ?? []).filter(order => matches(order.number,order.address.name,order.email)).slice(0,6)
      .map(order=>({ title:order.number,category:'Orders',detail:order.address.name,href:'/orders/'+order._id })),
    ...(people?.docs ?? []).filter(doc=>matches(doc.data().name,doc.data().email)).slice(0,6)
      .map(doc=>({ title:doc.data().name,category:'Customers',detail:doc.data().email,href:'/customers/'+doc.id })),
  ];
}
async function alerts(actor: Operator) {
  const [orders, messages, stocks, activity, preferences] = await Promise.all([
    can(actor,'orders','support') ? newest('notifications').limit(24).get() : undefined,
    can(actor,'support','growth') ? newest('contactMessages').limit(5).get() : undefined,
    can(actor,'catalog') ? db.collection('inventory').where('available','<=',5).orderBy('available').limit(12).get() : undefined,
    can(actor,'settings','staff') ? newest('auditLogs').limit(10).get() : undefined,
    db.doc('adminPreferences/' + actor.uid).get(),
  ]);
  const read = new Set(preferences.data()?.read ?? []);
  const rows = [
    ...(orders?.docs ?? []).map(doc => ({ id:doc.data().key,title:doc.data().title,category:'Orders',detail:doc.data().body,href:doc.data().href,at:doc.data().createdAt })),
    ...(messages?.docs ?? []).map(doc => ({ id:'message:'+doc.id,title:doc.data().subject,category:'Messages',detail:doc.data().name,href:'/newsletter',at:doc.data().createdAt })),
    ...(stocks?.docs ?? []).map(doc => ({ id:'stock:'+doc.id+':'+doc.data().available,title:doc.data().sku,category:'Inventory',detail:doc.data().available+' available',href:'/inventory' })),
    ...(activity?.docs ?? []).map(doc => ({ id:'audit:'+doc.id,title:doc.data().action,category:'Activity',detail:doc.data().actor,href:'/audit-logs',at:doc.data().createdAt })),
  ];
  return rows.map(row=>({ ...row,read:read.has(row.id) }));
}
async function setAlerts(actor: Operator, body:unknown) {
  const input = z.object({ ids:z.array(z.string().regex(/^[a-zA-Z0-9:_-]+$/).max(150)).min(1).max(100),read:z.boolean() }).parse(body);
  const ref = db.doc('adminPreferences/' + actor.uid);
  await db.runTransaction(async tx => {
    const current = new Set((await tx.get(ref)).data()?.read ?? []);
    for (const id of input.ids) { if (input.read) current.add(id); else current.delete(id); }
    tx.set(ref,{ read:[...current].slice(-300),updatedAt:now() });
  });
  return { saved:true };
}
async function write(actor: Operator, collection:string, key:string, values:Record<string,unknown>, action:string, merge = true) {
  return db.runTransaction(async tx => {
    const ref = db.doc(collection + '/' + key);
    if (merge) tx.set(ref,values,{ merge:true }); else tx.create(ref,values);
    audited(tx,actor,collection,key,action);
    return { ...values,_id:key };
  });
}
async function media(actor: Operator, key:string|undefined, method:string, body:unknown, params:Params) {
  const collection = 'media';
  const bucketName = process.env.AUREN_STORAGE_BUCKET;
  if (method === 'GET') return { assets:(await pageDocs(newest(collection),{ ...params,limit:'60' })).items };
  const input = z.object({ storagePath:z.string().regex(/^catalog\/[a-f0-9-]{36}\.(jpeg|png|webp)$/),url:mediaUrl,
    name:z.string().trim().min(1).max(255),width:z.number().int().min(320).max(6000),height:z.number().int().min(320).max(6000) });
  if (method === 'POST') {
    const asset = input.parse(body);
    safeMedia(asset.url);
    if (!bucketName) fail('failed-precondition','Configure Firebase Storage for this store.');
    const expectedMarker = '/o/' + encodeURIComponent(asset.storagePath);
    if (!asset.url.includes(expectedMarker + '?')) fail('invalid-argument','Use the download URL for this uploaded file.');
    const [metadata] = await getStorage().bucket(bucketName).file(asset.storagePath).getMetadata();
    const bytes = Number(metadata.size), type = metadata.contentType ?? '';
    if (bytes < 1 || bytes > 8_000_000 || !['image/jpeg','image/png','image/webp'].includes(type)) fail('invalid-argument','Upload a supported JPEG, PNG or WebP image.');
    return write(actor,collection,asset.storagePath.split('/')[1].split('.')[0],{ ...asset,bytes,type,alt:'',category:'Product',createdAt:now() },'Add media',false);
  }
  if (method === 'PATCH') {
    const { url,alt,category } = z.object({ url:mediaUrl,alt:z.string().trim().max(200),category:z.string().trim().min(1).max(80) }).parse(body);
    const row = (await db.collection('media').where('url','==',url).limit(1).get()).docs[0] ?? fail('not-found','Media was not found.');
    return write(actor,collection,row.id,{ alt,category },'Update media');
  }
  const ref = db.doc('media/' + documentKey.parse(key));
  const asset = requireData(await ref.get(),'Media');
  if (!bucketName) fail('failed-precondition','Configure Firebase Storage for this store.');
  const [products,published,draft] = await Promise.all([db.collection('products').limit(2001).get(),db.doc('siteContent/published').get(),db.doc('siteContent/draft').get()]);
  if (products.size>2000) fail('resource-exhausted','Check references in the managed storage console.');
  const serialized = JSON.stringify([published.data(),draft.data(),...products.docs.map(doc=>doc.data())]);
  if (serialized.includes(asset.url)) fail('failed-precondition','Remove references to this asset before deleting it.');
  await getStorage().bucket(bucketName).file(asset.storagePath).delete({ ignoreNotFound:true });
  await db.runTransaction(async tx => { tx.delete(ref);audited(tx,actor,'media',ref.id,'Delete media'); });
  return { deleted:true };
}
async function adminRequest(actor: Operator, section:string, key:string|undefined, method:string, body:unknown, params:Params) {
  if (section === 'search' && method === 'GET') return search(actor,params);
  if (section === 'alerts') return method === 'GET' ? alerts(actor) : setAlerts(actor,body);
  const allowed = paths[section];
  if (!allowed || !can(actor,...allowed)) fail('permission-denied','Your administrator role does not allow this operation.');
  if (section === 'analytics' && method === 'GET') return report(params);
  if (section === 'products') {
    if (method === 'GET') return key ? requireData(await db.doc('products/' + identifier.parse(key)).get(),'Product') : pageDocs(newest('products'),params);
    return saveProduct(actor,method,key,body);
  }
  if (section === 'categories' || section === 'collections') {
    if (method === 'GET') return pageDocs(db.collection(section).orderBy('position'),params);
    return saveTaxonomy(actor,section,key,method,body);
  }
  if (section === 'inventory') {
    if (method === 'PATCH') return adjustInventory(actor,key,body);
    if (key === 'history') return pageDocs(newest('inventoryMovements'),params);
    const products = await db.collection('products').limit(2001).get();
    if (products.size>2000) fail('resource-exhausted','A larger inventory requires indexed variant pagination.');
    return pageRows(docs<Product>(products.docs).flatMap(product=>product.variants.filter(variant=>variant.active)
      .map(variant=>({ ...variant,productId:product._id,productName:product.name,reserved:0 }))),params);
  }
  if (section === 'orders' && method === 'GET') {
    if (!key) return pageDocs(newest('orders'),params);
    const [order,operations,customerMail] = await db.getAll(db.doc('orders/' + identifier.parse(key)),db.doc('orderOperations/' + key),db.doc('emailQueue/' + key + '-customer-confirmation'));
    const delivery = customerMail.data()?.delivery;
    return { ...requireData(order,'Order'),notes:operations.data()?.notes ?? [],confirmationDelivery:delivery?.state ?? (customerMail.exists ? 'PENDING' : 'UNAVAILABLE') };
  }
  if (section === 'customers') return customerRecords(actor,key,method,body,params);
  if (section === 'staff' && method === 'GET') return listStaff();
  if (section === 'media') return media(actor,key,method,body,params);
  if (section === 'coupons') {
    if (method === 'GET') return pageDocs(newest('coupons'),params);
    const values = couponInput.parse(body);
    if (key && key !== values.code) fail('failed-precondition','An existing code cannot be renamed. Create a new coupon.');
    return write(actor,'coupons',values.code,key ? values : { ...values,used:0,createdAt:now() },key ? 'Update coupon' : 'Create coupon',Boolean(key));
  }
  if (section === 'content') {
    const target = key === 'draft' ? 'draft':'published';
    if (method === 'GET') return (await db.doc('siteContent/' + target).get()).data() ?? (target === 'published' ? campaign : null);
    const values = contentInput.parse(body);
    [values.heroMedia,values.manifestoMedia,values.dropMedia,...values.lookbook.map(look=>look.image)].forEach(safeMedia);
    await db.runTransaction(async tx => {
      tx.set(db.doc('siteContent/' + target),values);
      if(target==='published') tx.delete(db.doc('siteContent/draft'));
      audited(tx,actor,'siteContent',target,target==='draft'?'Save content draft':'Publish storefront content');
    });
    return values;
  }
  if (section === 'appearance') {
    if (method === 'GET') return (await db.doc('storeSettings/appearance').get()).data() ?? approvedAppearance;
    if (key === 'publish' && method === 'POST') {
      const { wordmark,announcement } = appearanceInput.pick({wordmark:true,announcement:true}).parse(body);
      return db.runTransaction(async tx => {
        const [settings,content] = await tx.getAll(db.doc('storeSettings/public'),db.doc('siteContent/published'));
        tx.set(settings.ref,{ ...(settings.data() ?? defaults),brand:wordmark });
        tx.set(content.ref,{ ...(content.data() ?? campaign),announcement });
        audited(tx,actor,'appearance','copy','Publish appearance copy');
        return { published:true };
      });
    }
    const preview = appearanceInput.parse(body);
    if (preview.logo) safeMedia(preview.logo);
    return write(actor,'storeSettings','appearance',preview,'Save appearance preview');
  }
  if (section === 'settings') {
    if (method === 'GET') {
      const [settings,workspace] = await db.getAll(db.doc('storeSettings/public'),db.doc('storeSettings/business'));
      return { ...(settings.data() ?? defaults),workspace:{ ...defaultWorkspaceSettings,...workspace.data() } };
    }
    const settings = settingsInput.parse(body);
    const workspace = workspaceSettingsInput.extend({ notificationRecipients:z.array(email).max(10).optional(),statusEmails:z.boolean().optional() }).parse((body as DocumentData).workspace);
    if (settings.stripe || settings.defaultCurrency !== 'PKR' || settings.enabledCurrencies.some(value=>value!=='PKR')) fail('failed-precondition','The connected store currently accepts Cash on Delivery in PKR.');
    return db.runTransaction(async tx => {
      tx.set(db.doc('storeSettings/public'),{ ...settings,stripe:false });
      tx.set(db.doc('storeSettings/business'),workspace,{ merge:true });
      audited(tx,actor,'settings','store','Save store settings');
      return settings;
    });
  }
  if (section === 'marketing') {
    if (method === 'GET') {
      const [items, subscribers, releaseSignups] = await Promise.all([newest('campaigns').limit(100).get(),db.collection('newsletterSubscribers').where('active','==',true).count().get(),
        db.collection('releaseSignups').where('active','==',true).count().get()]);
      return { items:docs(items.docs),subscribers:subscribers.data().count,releaseSignups:releaseSignups.data().count };
    }
    const values = campaignInput.parse(body);
    const ref = key ?? db.collection('campaigns').doc().id;
    return write(actor,'campaigns',ref,key ? values : { ...values,createdAt:now() },key ? 'Update campaign draft':'Create campaign draft',Boolean(key));
  }
  if (section === 'reviews' && method === 'PATCH' && key) {
    const values = z.object({ status:z.enum(['approved','pending','rejected']),response:z.string().trim().max(1500).default('') }).parse(body);
    const ref = db.doc('reviews/' + key);
    return db.runTransaction(async tx => {
      const row = requireData(await tx.get(ref),'Review');
      tx.update(ref,{ ...values,updatedAt:now() });
      const published = db.doc('publishedReviews/' + key);
      if (values.status === 'approved') tx.set(published,{ title:row.title,body:row.body,name:row.name,rating:row.rating,product:row.product,response:values.response,createdAt:row.createdAt });
      else tx.delete(published);
      audited(tx,actor,'reviews',key,'Moderate review');
      return { saved:true };
    });
  }
  if (section === 'messages' && method === 'PATCH' && key) {
    const values = z.object({ status:z.enum(['unread','read','resolved']) }).parse(body);
    await db.doc('contactMessages/' + key).update({ ...values,updatedAt:now() });
    return write(actor,'contactMessages',key,values,'Update contact message');
  }
  if (method === 'GET' && (section === 'reviews' || Object.hasOwn(resourceMap,section))) return pageDocs(newest(resourceMap[section] ?? section),params);
  return fail('unimplemented','This operation is unavailable.');
}
export const adminOperation = callable(async request => {
  const actor = await staff(request);
  const input = z.object({ section:z.string().regex(/^[a-z-]{1,25}$/),key:documentKey.optional(),method:z.enum(['GET','POST','PUT','PATCH','DELETE']),
    body:z.unknown().optional(),params:z.record(z.string().max(25),z.string().max(120)).default({}) }).parse(request.data);
  return serialize(await adminRequest(actor,input.section,input.key,input.method,input.body,input.params));
});
