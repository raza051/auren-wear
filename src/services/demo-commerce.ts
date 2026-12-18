import { z } from 'zod';
import { cartInput,cartItem,checkoutInput,email,quoteInput,type CartItem,type Currency,type Line,type Quote } from '../shared/contracts';
import { DEMO_TRACKING,id,owner,publicOrder,requireUser,save,timestamp,type DemoOrder,type State } from '../mock/store';
import { findVariant,paginate,pagination,visible } from './demo-catalog';
import { problem } from './transport';

export type BagItem=CartItem&{name:string;slug?:string;media?:string;stock:number;price?:number;currency?:Currency;color?:string;size?:string;sku?:string};

function bag(data:State, items:CartItem[]):BagItem[]{
  return items.map(item=>{
    const entry=findVariant(data,item.variantId);
    if(!entry) return {...item,name:'Unavailable style',stock:0};
    const {product,variant}=entry;
    return {...item,name:product.name,slug:product.slug,media:variant.media[0]??product.media[0],price:variant.price,currency:variant.currency,
      stock:visible(product)&&variant.active?variant.stock:0,color:variant.color,size:variant.size,sku:variant.sku};
  });
}
function validateAvailable(data:State,item:CartItem){
  const entry=findVariant(data,item.variantId);
  if(!entry||!visible(entry.product)||!entry.variant.active||entry.variant.stock<item.quantity) return problem(409,'An item is unavailable in that quantity.');
  return entry;
}

export function quote(data:State,input:z.infer<typeof quoteInput>):Quote{
  const settings=data.settings;
  if(!settings.enabledCurrencies.includes(input.currency)||(input.currency==='PKR'?input.country!=='PK':input.country!=='US')) problem(400,'Choose an eligible shipping destination for this currency.');
  const lines:Line[]=input.items.map(item=>{
    const {product,variant}=validateAvailable(data,item);
    if(variant.currency!==input.currency)problem(400,'Each item must use the selected checkout currency.');
    return {productId:product._id,variantId:variant._id,slug:product.slug,name:product.name,media:variant.media[0]??product.media[0],size:variant.size,color:variant.color,sku:variant.sku,quantity:item.quantity,unitPrice:variant.price,total:item.quantity*variant.price};
  });
  const subtotal=lines.reduce((sum,line)=>sum+line.total,0);
  const now=Date.now();
  const coupon=input.coupon?data.coupons.find(c=>c.code===input.coupon&&c.active&&(!c.expiresAt||Date.parse(c.expiresAt)>now)&&(!c.startsAt||Date.parse(c.startsAt)<=now)):undefined;
  if(input.coupon&&!coupon)problem(400,'This discount code is invalid or expired.');
  let discount=0;
  if(coupon){
    if((coupon.fixed&&coupon.currency!==input.currency)||subtotal<(coupon.minimum??0))problem(400,'This bag does not meet the discount requirements.');
    if(coupon.usageLimit&&data.orders.filter(order=>order.couponId===coupon._id).length>=coupon.usageLimit)problem(409,'This discount has reached its usage limit.');
    const eligibleLines=lines.filter(line=>
      (!coupon.products?.length||coupon.products.includes(line.slug))&&
      (!coupon.collections?.length||data.products.some(product=>product._id===line.productId&&product.collections.some(slug=>coupon.collections?.includes(slug)))));
    const eligible=eligibleLines.reduce((sum,line)=>sum+line.total,0);
    if(!eligible)problem(400,'There are no eligible styles in your bag for this code.');
    discount=Math.min(eligible,coupon.fixed||Math.floor(eligible*coupon.percent/100));
  }
  const tax=Math.round((subtotal-discount)*settings.taxBps/10000);
  const shipping=subtotal>=settings.freeShipping[input.currency]?0:settings.shipping[input.currency];
  return {lines,subtotal,discount,tax,shipping,total:subtotal-discount+tax+shipping,currency:input.currency};
}

export function commerceRoute(path:string,method:string,body:unknown,query:Record<string,string>,data:State){
  const key=owner(data);
  const items=data.carts[key]||[];
  if(path==='/cart'&&method==='GET')return bag(data,items);
  if(path==='/cart'&&method==='PUT'){
    const next=cartInput.parse(body);
    for(const item of next) if(item.quantity>(items.find(i=>i.variantId===item.variantId)?.quantity??0))validateAvailable(data,item);
    data.carts[key]=next;save(data);
    return bag(data,next);
  }
  if(path==='/cart/items'&&method==='POST'){
    const item=cartItem.parse(body);
    const existing=items.find(line=>line.variantId===item.variantId);
    const quantity=(existing?.quantity||0)+item.quantity;
    if(quantity>10||(!existing&&items.length>=40)) problem(400,'Your bag has reached the item limit.');
    validateAvailable(data,{...item,quantity});
    if(existing)existing.quantity=quantity;
    else items.push(item);
    data.carts[key]=items;save(data);
    return bag(data,items);
  }
  if(path==='/wishlist'&&method==='GET')return data.wishlists[key]||[];
  if(path==='/wishlist/products'&&method==='GET'){
    const currency=query.currency||'PKR', ids=data.wishlists[key]||[];
    return ids.flatMap(productId=>{
      const product=data.products.find(p=>p._id===productId&&visible(p));
      if(!product)return [];
      const variants=product.variants.filter(v=>v.active&&v.currency===currency);
      return variants.length?[{...product,variants}]:[];
    });
  }
  const wish=path.match(/^\/wishlist\/([a-f0-9]{24})$/);
  if(wish&&(method==='POST'||method==='DELETE')){
    const productId=wish[1],saved=data.wishlists[key]||[];
    if(method==='POST'&&!data.products.some(p=>p._id===productId&&visible(p)))problem(404,'This style is unavailable.');
    const next=method==='POST'?[...new Set([...saved,productId])]:saved.filter(i=>i!==productId);
    if(next.length>100)problem(409,'Your wishlist is full.');
    data.wishlists[key]=next;save(data);
    return next;
  }
  if(path==='/payments'&&method==='GET')return {cod:data.settings.cod,stripe:false};
  if((path==='/checkout/quote'||path==='/coupons/validate')&&method==='POST')return quote(data,quoteInput.parse(body));
  if(path==='/checkout'&&method==='POST'){
    const input=checkoutInput.parse(body);
    const prior=data.orders.find(o=>o.owner===key&&o.requestId===input.requestId);
    if(prior)return {order:publicOrder(prior),paymentUrl:null};
    if(!data.settings.cod||input.method!=='cod'||input.address.country!=='PK')problem(400,'The demo supports cash on delivery for eligible Pakistan addresses.');
    const price=quote(data,{...input,country:input.address.country});
    const createdAt=timestamp(), orderId=id();
    const order:DemoOrder={...price,_id:orderId,number:'AW-'+orderId.slice(0,12).toUpperCase(),email:input.email,address:input.address,
      owner:key,requestId:input.requestId,notes:[],method:'cod',status:'confirmed',paymentStatus:'unpaid',createdAt,history:[{status:'confirmed',at:createdAt}],demo:true,
      couponId:input.coupon?data.coupons.find(c=>c.code===input.coupon)?._id:undefined};
    for(const line of price.lines){
      const {variant}=validateAvailable(data,line);
      variant.stock-=line.quantity;
    }
    data.carts[key]=items.map(item=>({...item,quantity:item.quantity-(price.lines.find(line=>line.variantId===item.variantId)?.quantity||0)})).filter(item=>item.quantity>0);
    data.orders.unshift(order);save(data);
    return {order:publicOrder(order),paymentUrl:null};
  }
  if(path==='/orders'&&method==='GET'){
    const user=requireUser(data);
    return paginate(data.orders.filter(o=>o.owner===user._id),pagination.parse(query)).items.map(publicOrder);
  }
  if(path==='/orders/demo'&&method==='GET')return DEMO_TRACKING;
  if(path==='/orders/track'&&method==='POST'){
    const input=z.object({email,number:z.string().trim().toUpperCase().regex(/^AW-[A-Z0-9]{8,24}$/)}).parse(body);
    const o=data.orders.find(o=>o.number===input.number&&o.email===input.email)??problem(404,'No matching order was found.');
    return {number:o.number,status:o.status,paymentStatus:o.paymentStatus,tracking:o.tracking,history:o.history,demo:o.demo};
  }
  const number=path.match(/^\/orders\/(AW-[A-Z0-9]{8,24})$/)?.[1];
  if(number&&method==='GET'){
    const order=data.orders.find(o=>o.number===number&&o.owner===key)??problem(404,'Order not found for this demo profile.');
    return publicOrder(order);
  }
  return problem(404,'This commerce action is unavailable.');
}
