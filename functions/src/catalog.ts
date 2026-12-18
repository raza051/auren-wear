import { createHash } from 'node:crypto';
import { type Transaction } from 'firebase-admin/firestore';
import { onSchedule } from 'firebase-functions/v2/scheduler';
import { z } from 'zod';
import { id as identifier, productInput, slug, taxonomyInput, variantInput, type Product, type Variant } from '../../src/shared/contracts.js';
import { stockAdjustment } from '../../src/shared/admin-contracts.js';
import { audited, db, fail, id, now, region, requireData, type staff } from './platform.js';
import { publishProduct } from './commerce.js';

type Operator = Awaited<ReturnType<typeof staff>>;
const variantForm = variantInput.safeExtend({ _id:identifier.optional(), expectedStock:z.number().int().nonnegative().optional() });
const productForm = productInput.extend({ variants:z.array(variantForm).min(1).max(60) });
export function safeMedia(url: string) {
  if (url.startsWith('data:')) fail('invalid-argument','Upload the image to the media library before using it.');
  if (url.startsWith('http:') && process.env.FUNCTIONS_EMULATOR !== 'true') fail('invalid-argument','Use an HTTPS media URL.');
  if (url.includes('/v0/b/') && process.env.FUNCTIONS_EMULATOR !== 'true') {
    const bucket = process.env.AUREN_STORAGE_BUCKET;
    if (!bucket || !url.startsWith('https://firebasestorage.googleapis.com/v0/b/' + bucket + '/o/')) fail('invalid-argument','Use the configured store media bucket.');
  }
}
function claim(kind: string, value: string) {
  return db.doc('catalogKeys/' + kind + '-' + createHash('sha256').update(value).digest('hex'));
}
function updateProduct(tx: Transaction, product: Product) {
  tx.set(db.doc('products/' + product._id), product);
  publishProduct(tx,product);
}
export async function saveProduct(actor: Operator, method: string, key: string | undefined, body: unknown) {
  if (method === 'DELETE' || method === 'PATCH') {
    const ids = key ? [identifier.parse(key)] : z.array(identifier).min(1).max(100).parse(body);
    await db.runTransaction(async tx => {
      const docs = await tx.getAll(...[...new Set(ids)].map(value => db.doc('products/' + value)));
      for (const doc of docs) {
        const product = requireData(doc,'Product') as Product;
        updateProduct(tx,{ ...product,status:'archived',updatedAt:new Date().toISOString() });
        audited(tx,actor,'products',doc.id,'Archive product');
      }
    });
    return { archived:ids.length };
  }
  let input = body, productId = key ? identifier.parse(key) : id();
  if (key && method === 'POST') {
    const source = requireData(await db.doc('products/' + productId).get(),'Product') as Product;
    const suffix = id().slice(0,8);
    input = { ...source, name:(source.name.slice(0,112) + ' Copy'), slug:source.slug.slice(0,85).replace(/-+$/,'') + '-copy-' + suffix, status:'draft', releaseAt:null,
      variants:source.variants.filter(variant => variant.active).map(variant => ({ ...variant,_id:undefined, sku:variant.sku.slice(0,39) + '-' + suffix,stock:0 })) };
    productId = id();
    key = undefined;
  }
  const { variants, ...fields } = productForm.parse(input);
  [...fields.media,...variants.flatMap(variant => variant.media)].forEach(safeMedia);
  const suppliedIds = variants.flatMap(variant => variant._id ? [variant._id] : []);
  const skus = variants.map(variant => variant.sku);
  const combinations = variants.map(variant => [variant.color.toLowerCase(),variant.size,variant.currency].join('/'));
  if (new Set(suppliedIds).size !== suppliedIds.length || new Set(skus).size !== skus.length || new Set(combinations).size !== combinations.length) {
    fail('invalid-argument','Use a unique SKU and size, color, and currency combination for each variant.');
  }
  return db.runTransaction(async tx => {
    const ref = db.doc('products/' + productId);
    const before = key ? requireData(await tx.get(ref),'Product') as Product : undefined;
    if (before && before.slug !== fields.slug) fail('failed-precondition','Keep the existing slug to preserve storefront links.');
    const unique = [claim('product',fields.slug),...skus.map(sku => claim('sku',sku))];
    const taxonomy = [db.doc('categories/' + fields.category),...fields.collections.map(value => db.doc('collections/' + value))];
    const reads = await tx.getAll(...unique,...taxonomy);
    if (reads.slice(unique.length).some(doc => !doc.exists)) fail('invalid-argument','Select existing categories and collections.');
    if (reads.slice(0,unique.length).some(doc => doc.exists && doc.data()?.productId !== productId)) fail('already-exists','The product slug or a SKU is already in use.');
    const existing = new Map(before?.variants.map(variant => [variant._id,variant]));
    const requested = variants.map(({ _id, expectedStock, ...variant }) => {
      const old = _id ? existing.get(_id) : undefined;
      if (_id && !old) fail('invalid-argument','A variant does not belong to this product.');
      if (old && old.stock !== expectedStock) fail('aborted','Inventory changed. Reload the product before saving.');
      if (old && old.sku !== variant.sku) fail('failed-precondition','Keep the SKU attached to an existing variant.');
      return { ...variant, _id:_id ?? id() };
    });
    const retired = [...existing.values()].filter(old => !suppliedIds.includes(old._id)).map(old => ({ ...old,active:false }));
    if (retired.some(old => skus.includes(old.sku))) fail('already-exists','A retired variant already owns that SKU.');
    const combined = [...requested,...retired];
    if (combined.length > 100) fail('resource-exhausted','This product has reached its variant limit.');
    const timestamp = new Date().toISOString();
    const product: Product = { ...fields,_id:productId,variants:combined,createdAt:before?.createdAt ?? timestamp,updatedAt:timestamp };
    for (const ref of unique) tx.set(ref,{ productId });
    for (const variant of combined) {
      const previous = existing.get(variant._id);
      tx.set(db.doc('productVariants/' + variant._id),{ ...variant,productId });
      tx.set(db.doc('inventory/' + variant._id),{ available:variant.stock, reserved:0, productId, sku:variant.sku, updatedAt:now() },{ merge:true });
      if (!previous || previous.stock !== variant.stock) movement(tx,actor,variant,previous?.stock ?? 0,variant.stock);
    }
    updateProduct(tx,product);
    audited(tx,actor,'products',productId,before ? 'Update product' : 'Create product');
    return product;
  });
}
function movement(tx: Transaction, actor: Operator, variant: Variant, before: number, after: number) {
  tx.create(db.collection('inventoryMovements').doc(),{ variantId:variant._id,sku:variant.sku,before,after,actor:actor.name,reason:'adjustment',createdAt:now() });
}
export async function adjustInventory(actor: Operator, key: string | undefined, body: unknown) {
  const rows = z.array(stockAdjustment).min(1).max(100).parse(key ? [{ ...(body as object),variantId:key }] : body);
  if (new Set(rows.map(row => row.variantId)).size !== rows.length) fail('invalid-argument','Each variant can appear only once.');
  return db.runTransaction(async tx => {
    const docs = await tx.getAll(...rows.map(row => db.doc('inventory/' + row.variantId)));
    const stocks = docs.map(doc => requireData(doc,'Inventory record'));
    const productIds = [...new Set(stocks.map(stock => String(stock.productId)))];
    const products = new Map((await tx.getAll(...productIds.map(key => db.doc('products/' + key)))).map(doc => [doc.id, requireData(doc,'Product') as Product]));
    for (const [index,row] of rows.entries()) {
      const stock = stocks[index];
      if (stock.available !== row.expected) fail('aborted',stock.sku + ' changed. Reload inventory and retry.');
      if (stock.available === row.stock) continue;
      const product = products.get(stock.productId)!;
      const variant = product.variants.find(value => value._id === row.variantId) ?? fail('failed-precondition','Reload the product and retry.');
      tx.update(docs[index].ref,{ available:row.stock,updatedAt:now() });
      tx.update(db.doc('productVariants/' + row.variantId),{ stock:row.stock });
      product.variants = product.variants.map(value => value._id === row.variantId ? { ...value,stock:row.stock } : value);
      movement(tx,actor,variant,stock.available,row.stock);
    }
    for (const product of products.values()) updateProduct(tx,{ ...product,updatedAt:new Date().toISOString() });
    audited(tx,actor,'inventory',String(rows.length) + ' variants','Adjust stock');
    return { updated:rows.length };
  });
}
const taxonomyForm = taxonomyInput.extend({ featured:z.boolean().optional(),releaseAt:z.iso.datetime().nullable().optional(),products:z.array(identifier).max(100).optional() });
export async function saveTaxonomy(actor: Operator, section: 'collections'|'categories', key: string | undefined, method: string, body: unknown) {
  if (section === 'collections' && key === 'arrange' && method === 'PATCH') {
    const order = z.array(slug).max(150).parse(body);
    if (new Set(order).size !== order.length) fail('invalid-argument','Collection order contains duplicate entries.');
    if (!order.length) return { saved:true };
    return db.runTransaction(async tx => {
      const rows = await tx.getAll(...order.map(value => db.doc('collections/' + value)));
      rows.forEach((doc,index) => { requireData(doc,'Collection');tx.update(doc.ref,{ position:index }); });
      audited(tx,actor,section,'all','Reorder collections');
      return { saved:true };
    });
  }
  if (method === 'DELETE') {
    const value = slug.parse(key);
    const products = section === 'categories' ? db.collection('products').where('category','==',value) : db.collection('products').where('collections','array-contains',value);
    return db.runTransaction(async tx => {
      if (!(await tx.get(products.limit(1))).empty) fail('failed-precondition','Remove assigned products before deleting this entry.');
      tx.delete(db.doc(section + '/' + value));
      audited(tx,actor,section,value,'Delete taxonomy');
      return { deleted:true };
    });
  }
  const { products, ...fields } = taxonomyForm.parse(body);
  safeMedia(fields.media);
  if (key && key !== fields.slug) fail('failed-precondition','Keep the existing slug to preserve storefront links.');
  const ref = db.doc(section + '/' + fields.slug);
  return db.runTransaction(async tx => {
    const existing = await tx.get(ref);
    if (method === 'POST' && existing.exists) fail('already-exists','That slug is already in use.');
    if (method === 'PUT') requireData(existing,'Collection or category');
    if (section === 'collections' && products) {
      const assigned = await tx.get(db.collection('products').where('collections','array-contains',fields.slug).limit(151));
      if (assigned.size > 150) fail('resource-exhausted','Manage a larger collection from the product editor.');
      const selected = products.length ? await tx.getAll(...[...new Set(products)].map(value => db.doc('products/' + value))) : [];
      const all = new Map([...assigned.docs,...selected].map(doc => [doc.id,requireData(doc,'Product') as Product]));
      for (const [key,product] of all) {
        const keep = products.includes(key);
        if (keep === product.collections.includes(fields.slug)) continue;
        if (keep && product.collections.length >= 12) fail('failed-precondition','A selected product already belongs to 12 collections.');
        updateProduct(tx,{ ...product,collections:keep ? [...product.collections,fields.slug] : product.collections.filter(value => value !== fields.slug) });
      }
    }
    const entry = { ...fields, _id:fields.slug, position: existing.data()?.position ?? Date.now() };
    tx.set(ref,entry);
    audited(tx,actor,section,fields.slug,key ? 'Update taxonomy':'Create taxonomy');
    return entry;
  });
}
export const publishScheduledDrops = onSchedule({ region, schedule:'every 5 minutes',maxInstances:1 },async () => {
  const queue = await db.collection('scheduledDrops').where('releaseAt','<=',new Date().toISOString()).orderBy('releaseAt').limit(150).get();
  await Promise.all(queue.docs.map(doc => db.runTransaction(async tx => {
    const current = (await tx.get(doc.ref)).data();
    if (!current) return;
    const product = (await tx.get(db.doc('products/' + current.productId))).data() as Product | undefined;
    if (!product) { tx.delete(doc.ref);return; }
    publishProduct(tx,product);
  })));
});
