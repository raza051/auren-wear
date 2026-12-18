import { FirebaseError } from 'firebase/app';
import { collection,doc,getDoc,getDocs,limit,onSnapshot,orderBy,query,runTransaction,serverTimestamp,where,Timestamp,type FirestoreError } from 'firebase/firestore';
import { onIdTokenChanged } from 'firebase/auth';
import { z,ZodError } from 'zod';
import { campaign,cartInput,cartItem,currencies,defaults,id,type CartItem,type CustomerOrder,type Product,type Settings } from '../shared/contracts';
import { catalogProduct,catalogProducts,findVariant,pagination } from './demo-catalog';
import { authOperation,accountOperation,accountUser } from './firebase-identity';
import { auth,call,db,firebaseError,guestSession,liveCheckoutReady,publicCall,secureFormsReady,session } from './firebase-platform';
import { ApiError,problem,type Transport } from './transport';

type Client = Pick<import('@tanstack/react-query').QueryClient,'invalidateQueries'|'removeQueries'>;
const cartKey = 'aw-guest-cart-v5', wishlistKey = 'aw-guest-wishlist-v5';
const guestWishlist = z.array(id).max(100);
const catalogLimit = 301;
const published = query(collection(db,'publishedProducts'),where('published','==',true),limit(catalogLimit));
let catalogCache: Product[] | undefined;
let catalogRequest: Promise<Product[]> | undefined;
const local = <T,>(key:string,schema:z.ZodType<T>,fallback:T):T => {
  try { const value=schema.safeParse(JSON.parse(localStorage.getItem(key) ?? 'null'));return value.success ? value.data : fallback; }
  catch { return fallback; }
};
const storeLocal = (key:string,value:unknown) => localStorage.setItem(key,JSON.stringify(value));
const parseCart = (data:unknown) => cartInput.catch([]).parse(data);
const parseWish = (data:unknown) => guestWishlist.catch([]).parse(data);
async function catalog() {
  if (catalogCache) return catalogCache;
  catalogRequest ??= getDocs(published).then(result=>result.docs.map(row=>row.data() as Product)).finally(()=>{catalogRequest=undefined;});
  const result = await catalogRequest;
  if (result.length === catalogLimit) return problem(503,'The catalogue requires a narrower storefront index.');
  return result;
}
const anonCart = () => local(cartKey,cartInput,[]);
const anonWishlist = () => local(wishlistKey,guestWishlist,[]);
const cleanCart = (items:CartItem[], removed:CartItem[]) => items.map(line=>({ ...line,
  quantity:line.quantity-(removed.find(purchased=>purchased.variantId===line.variantId)?.quantity ?? 0) })).filter(line=>line.quantity>0);
async function accountId() { const user=await session();return user && !user.isAnonymous ? user.uid : undefined; }
async function mergeGuest() {
  const uid = await accountId();
  if (!uid) return;
  const guest = anonCart(), wish = anonWishlist();
  if (!guest.length && !wish.length) return;
  const cart = doc(db,'carts',uid), wishlist=doc(db,'wishlists',uid);
  await runTransaction(db,async tx=>{
    const previous = await tx.get(cart), saved = await tx.get(wishlist);
    const items = new Map(parseCart(previous.data()?.items).map(item=>[item.variantId,item.quantity]));
    for (const item of guest) items.set(item.variantId,Math.max(items.get(item.variantId) ?? 0,item.quantity));
    if (guest.length) tx.set(cart,{ items:[...items].slice(0,40).map(([variantId,quantity])=>({variantId,quantity})),updatedAt:serverTimestamp() });
    if (wish.length) tx.set(wishlist,{ items:[...new Set([...parseWish(saved.data()?.items),...wish])].slice(0,100),updatedAt:serverTimestamp() });
  });
  if (guest.length) storeLocal(cartKey,[]);
  if (wish.length) storeLocal(wishlistKey,[]);
}
async function cart(path:string,method:string,body:unknown) {
  const uid = await accountId(), products = await catalog(), ref=uid ? doc(db,'carts',uid) : undefined;
  function update(current:CartItem[]) {
    const item=path==='/cart/items' ? cartItem.parse(body) : undefined;
    const items=item ? [...current.filter(line=>line.variantId!==item.variantId),{ ...item,
      quantity:item.quantity+(current.find(line=>line.variantId===item.variantId)?.quantity ?? 0) }] : cartInput.parse(body);
    const parsed=cartInput.parse(items);
    for (const line of parsed) {
      const existing=current.find(row=>row.variantId===line.variantId)?.quantity ?? 0;
      if (line.quantity<=existing) continue;
      const entry=findVariant({products},line.variantId);
      if (!entry?.variant.active || entry.variant.stock<line.quantity) problem(409,'This variant is unavailable in that quantity.');
    }
    return parsed;
  }
  let items:CartItem[];
  if (method === 'GET') items=ref ? parseCart((await getDoc(ref)).data()?.items) : anonCart();
  else if (ref) {
    items=await runTransaction(db,async tx=>{
      const next=update(parseCart((await tx.get(ref)).data()?.items));
      tx.set(ref,{ items:next,updatedAt:serverTimestamp() });return next;
    });
  } else { items=update(anonCart());storeLocal(cartKey,items); }
  return items.map(line=>{
    const entry=findVariant({products},line.variantId);
    if (!entry) return {...line,name:'Unavailable style',stock:0};
    const {product,variant}=entry;
    return { ...line,name:product.name,slug:product.slug,media:variant.media[0] ?? product.media[0],price:variant.price,currency:variant.currency,
      stock:variant.active?variant.stock:0,color:variant.color,size:variant.size,sku:variant.sku };
  });
}
async function wishlist(path:string,method:string,params:Record<string,string>) {
  const uid=await accountId(),ref=uid ? doc(db,'wishlists',uid) : undefined;
  if (method === 'GET') {
    const ids=ref ? parseWish((await getDoc(ref)).data()?.items) : anonWishlist();
    if (path === '/wishlist') return ids;
    const choices=await catalog();
    const currency=z.enum(currencies).default('PKR').parse(params.currency);
    return ids.flatMap(key=>{
      const product=choices.find(row=>row._id===key);
      return product ? [catalogProduct({products:[product]},product.slug,currency)] : [];
    });
  }
  const item=id.parse(path.split('/').at(-1));
  const update=(before:string[])=>guestWishlist.parse(method==='DELETE' ? before.filter(value=>value!==item) : [...new Set([item,...before])]);
  if (!ref) { const items=update(anonWishlist());storeLocal(wishlistKey,items);return items; }
  return runTransaction(db,async tx=>{
    const items=update(parseWish((await tx.get(ref)).data()?.items));
    tx.set(ref,{ items,updatedAt:serverTimestamp() });return items;
  });
}
async function readOrders(params:Record<string,string>) {
  const user=await accountUser();
  const { page,limit: length }=pagination.parse(params);
  if (length*page>1000) return problem(400,'Select an earlier order-history page.');
  const result=await getDocs(query(collection(db,'orders'),where('owner','==',user.uid),orderBy('createdAt','desc'),limit(length*page)));
  return result.docs.slice((page-1)*length).map(row=>{
    const record={ ...row.data() };
    for (const privateField of ['owner','couponCode','updatedAt']) delete record[privateField];
    return { ...record,_id:row.id,createdAt:(record.createdAt as Timestamp).toDate().toISOString() };
  });
}
async function publicCatalog(route:string,params:Record<string,string>) {
  if (route === '/settings') return (await getDoc(doc(db,'storeSettings','public'))).data() ?? defaults;
  if (route === '/content') return (await getDoc(doc(db,'siteContent','published'))).data() ?? campaign;
  if (route === '/payments') {
    if (!liveCheckoutReady) return { cod:false,stripe:false,configured:secureFormsReady,checkoutEnabled:false };
    const config=(await getDoc(doc(db,'storeSettings','public'))).data() as Settings | undefined;
    return { cod:(config ?? defaults).cod,stripe:false,configured:true };
  }
  if (route === '/categories' || route === '/collections') {
    const result=await getDocs(query(collection(db,route.slice(1)),orderBy('position'),limit(200)));
    return result.docs.map(row=>row.data());
  }
  if (route === '/reviews') {
    const filters=params.product ? [where('product','==',id.parse(params.product))] : [];
    const data=await getDocs(query(collection(db,'publishedReviews'),...filters,orderBy('createdAt','desc'),limit(300)));
    const rows=data.docs.map(row=>({ ...row.data(),_id:row.id })) as {_id:string;rating:number}[];
    return { total:rows.length,average:rows.length ? rows.reduce((sum,row)=>sum+row.rating,0)/rows.length : 0,rows:rows.slice(0,6) };
  }
  if (route.startsWith('/drops/')) {
    const slug=z.string().regex(/^[a-z0-9-]{1,100}$/).parse(route.split('/')[2]);
    const active=(await catalog()).find(row=>row.slug===slug&&row.releaseAt);
    if (active) return { name:active.name,slug,releaseAt:active.releaseAt,available:active.variants.some(variant=>variant.stock>0&&variant.currency===(params.currency ?? 'PKR')),released:true,summary:active.summary };
    const result=(await getDoc(doc(db,'scheduledDrops',slug))).data();
    return result ? { ...result,available:false,released:false } : problem(404,'Release not found.');
  }
  const products=await catalog();
  if (route === '/products' || route === '/search') return catalogProducts({ products,orders:[] },params);
  if (route.startsWith('/products/')) return catalogProduct({products},decodeURIComponent(route.slice(10)),z.enum(currencies).default('PKR').parse(params.currency));
  if (route === '/facets') {
    const distinct=(rows:string[])=>[...new Set(rows)].sort();
    return { colors:distinct(products.flatMap(row=>row.variants.map(variant=>variant.color))),fits:distinct(products.map(row=>row.fit)),fabrics:distinct(products.map(row=>row.material)) };
  }
  return problem(404,'This store action is unavailable.');
}
export const firebaseTransport: Transport = async (path,options) => {
  try {
    options.signal?.throwIfAborted();
    const url=new URL(path,location.origin),route=url.pathname, params=Object.fromEntries(url.searchParams),method=options.method ?? 'GET',body=options.body;
    if (route.startsWith('/auth/')) return await authOperation(route,method,body,mergeGuest);
    if (route === '/account' || route.startsWith('/account/')) return await accountOperation(route,method,body);
    if (route.startsWith('/admin/')) {
      const [section,key]=route.slice(7).split('/');
      if (section==='staff' && method==='POST') return await call('inviteStaff',body);
      if (section==='staff' && method==='DELETE') return await call('revokeStaff',{ uid:key });
      if (section==='orders' && key && method==='PATCH') return await call('updateOrder',{ ...(body as object),id:key });
      if (section==='email-retry' && method==='POST') return await call('retryOrderEmail',body);
      return await call('adminOperation',{ section,...(key ? { key } : {}),method,...(body === undefined ? {} : { body }),params });
    }
    if (route === '/cart' || route === '/cart/items') return await cart(route,method,body);
    if (route.startsWith('/wishlist')) return await wishlist(route,method,params);
    if (method === 'POST' && (route === '/checkout/quote' || route === '/checkout') && !liveCheckoutReady) {
      return problem(503,'Online checkout is not accepting orders yet.');
    }
    if (route === '/checkout/quote' && method === 'POST') return await publicCall('checkoutQuote',body,false);
    if (route === '/checkout' && method === 'POST') {
      const current=await guestSession();
      const payload=await publicCall<{order:CustomerOrder}>('placeOrder',body,false);
      if (current.isAnonymous) {
        try { storeLocal(cartKey,cleanCart(anonCart(),payload.order.lines.map(({variantId,quantity})=>({variantId,quantity})))); } catch { /* The saved order remains authoritative. */ }
      }
      return payload;
    }
    if (route === '/orders' && method === 'GET') return await readOrders(params);
    if (route === '/orders/track' && method === 'POST') return await publicCall('trackOrder',body);
    if (route.startsWith('/orders/') && method === 'GET') { await guestSession();return await call('readOrder',{ number:decodeURIComponent(route.slice(8)) }); }
    if (method==='POST') {
      const intake=({ '/contact':'contact','/newsletter':'newsletter','/reviews':'review','/newsletter/unsubscribe':'unsubscribe' } as Record<string,string>)[route];
      if (intake) return await publicCall('customerSubmission',{kind:intake,body});
      const release=route.match(/^\/drops\/([^/]+)\/notify$/)?.[1];
      if (release) return await publicCall('customerSubmission',{kind:'newsletter',body:{...(body as object),product:release}});
    }
    if (method==='GET') return await publicCatalog(route,params);
    return problem(404,'This store action is unavailable.');
  } catch(error) {
    if (error instanceof ZodError) throw new ApiError(400,error.issues.map(issue=>issue.message).slice(0,4).join(' '));
    if (error instanceof DOMException && error.name==='AbortError') throw error;
    throw firebaseError(error);
  }
};

export function connectRealtime(client:Client, area:'storefront'|'admin', onConnection:(value:'online'|'offline'|'denied')=>void) {
  const invalidate=(...keys:string[][])=>keys.forEach(queryKey=>void client.invalidateQueries({queryKey}));
  const listenError=(error:FirestoreError)=>onConnection(error.code==='permission-denied' ? 'denied':'offline');
  const subscriptions:(()=>void)[]=[];
  const identitySubscriptions:(()=>void)[]=[];
  let previousUid:string|undefined;
  const stopIdentity=()=>identitySubscriptions.splice(0).forEach(stop=>stop());
  const watchDoc=(path:string,...keys:string[][])=>onSnapshot(doc(db,path),{includeMetadataChanges:true},result=>{
    if (!result.metadata.fromCache) onConnection('online');
    invalidate(...keys);
  },listenError);
  if (area==='storefront') {
    subscriptions.push(onSnapshot(published,{includeMetadataChanges:true},rows=>{
      const refresh=!rows.metadata.fromCache || rows.size>0;
      if (refresh) { catalogCache=rows.size<catalogLimit ? rows.docs.map(row=>row.data() as Product) : undefined;
        invalidate(['products'],['product'],['facets'],['bag'],['wishlist-products'],['drop']); }
      if (!rows.metadata.fromCache) onConnection('online');
    },error=>{catalogCache=undefined;listenError(error);}));
    subscriptions.push(watchDoc('storeSettings/public',['settings'],['payment-methods']),watchDoc('siteContent/published',['content']));
  }
  subscriptions.push(onIdTokenChanged(auth,async user=>{
    stopIdentity();
    const identity=user && !user.isAnonymous ? user.uid : undefined;
    if (area==='storefront' && identity!==previousUid) {
      for (const key of ['addresses','orders','order','order-confirmation','bag','wishlist','wishlist-products']) client.removeQueries({queryKey:[key]});
      invalidate(['user'],['bag'],['wishlist'],['wishlist-products']);
    }
    previousUid=identity;
    if (area==='admin') invalidate(['admin-session']);
    if (!user || !identity) return;
    if (area==='storefront') {
      identitySubscriptions.push(watchDoc('carts/'+identity,['bag']),watchDoc('wishlists/'+identity,['wishlist'],['wishlist-products']));
      identitySubscriptions.push(onSnapshot(query(collection(db,'orders'),where('owner','==',identity),orderBy('createdAt','desc'),limit(12)),
        ()=>invalidate(['orders'],['order'],['order-confirmation']),listenError));
      return;
    }
    let operator;
    try { operator=await call<{permissions:string[]}>('adminSession'); }
    catch(error) { if (error instanceof FirebaseError && error.code==='functions/unavailable') onConnection('offline');return; }
    if (auth.currentUser?.uid!==identity) return;
    identitySubscriptions.push(watchDoc('administrators/'+identity,['admin-session']));
    if (operator.permissions.includes('orders') || operator.permissions.includes('support')) {
      identitySubscriptions.push(onSnapshot(query(collection(db,'notifications'),orderBy('createdAt','desc'),limit(24)),
        ()=>invalidate(['admin','alerts'],['admin','orders'],['admin','analytics'],['admin','inventory']),listenError));
    }
    if (operator.permissions.includes('catalog')) {
      identitySubscriptions.push(onSnapshot(query(collection(db,'products'),orderBy('updatedAt','desc'),limit(30)),
        ()=>invalidate(['admin','products'],['admin','inventory'],['admin','analytics']),listenError));
    }
  }));
  return ()=>{subscriptions.forEach(stop=>stop());stopIdentity();catalogCache=undefined;};
}
