import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { randomUUID } from 'node:crypto';
import { checkoutQuote,placeOrder } from '../lib/functions/src/commerce.js';
import { db } from '../lib/functions/src/platform.js';

test('live checkout blocks quotes and order writes when the trusted switch is off',async t=>{
  const previous = process.env.AUREN_ENABLE_LIVE_CHECKOUT;
  delete process.env.AUREN_ENABLE_LIVE_CHECKOUT;
  t.after(()=>{
    if(previous===undefined)delete process.env.AUREN_ENABLE_LIVE_CHECKOUT;
    else process.env.AUREN_ENABLE_LIVE_CHECKOUT=previous;
  });
  t.mock.method(db,'doc',()=>assert.fail('Closed checkout accessed Firestore'));
  t.mock.method(db,'runTransaction',()=>assert.fail('Closed checkout started a transaction'));
  const request = { auth:{uid:'customer',token:{email_verified:true}},data:{} };
  for (const call of [checkoutQuote,placeOrder]) {
    await assert.rejects(call.run(request),{ code:'failed-precondition',message:'Online checkout is not accepting orders yet.' });
  }
});

test('saved checkout writes one customer confirmation and replays the original receipt',async t=>{
  const previous={ enabled:process.env.AUREN_EMAIL_ENABLED,origin:process.env.AUREN_SITE_ORIGIN,checkout:process.env.AUREN_ENABLE_LIVE_CHECKOUT };
  process.env.AUREN_EMAIL_ENABLED='true';
  process.env.AUREN_SITE_ORIGIN='https://store.example.test';
  process.env.AUREN_ENABLE_LIVE_CHECKOUT='true';
  t.after(()=>{
    if(previous.enabled===undefined)delete process.env.AUREN_EMAIL_ENABLED;else process.env.AUREN_EMAIL_ENABLED=previous.enabled;
    if(previous.origin===undefined)delete process.env.AUREN_SITE_ORIGIN;else process.env.AUREN_SITE_ORIGIN=previous.origin;
    if(previous.checkout===undefined)delete process.env.AUREN_ENABLE_LIVE_CHECKOUT;else process.env.AUREN_ENABLE_LIVE_CHECKOUT=previous.checkout;
  });
  const variantId='1'.repeat(24),productId='2'.repeat(24), variant={
    _id:variantId,productId,sku:'TEST-M',size:'M',color:'Obsidian',hex:'#111111',price:125000,currency:'PKR',stock:1,
    media:['/media/editorial-01.webp'],active:true,
  };
  const records=new Map([
    ['products/'+productId,{_id:productId,status:'active',name:'Archive Hoodie',slug:'archive-hoodie',media:variant.media,variants:[variant],collections:[]}],
    ['productVariants/'+variantId,variant],
    ['inventory/'+variantId,{productId,available:1,reserved:0,sku:variant.sku}],
    ['storeSettings/business',{notificationEmail:'ops@example.test'}],
  ]);
  const snapshot=ref=>({ id:ref.id,ref,exists:records.has(ref.path),data:()=>records.get(ref.path) });
  const ref=path=>({path,id:path.split('/').at(-1),get:async()=>snapshot({path,id:path.split('/').at(-1)})});
  t.mock.method(db,'doc',ref);
  t.mock.method(db,'collection',path=>({doc:()=>ref(path+'/'+randomUUID())}));
  t.mock.method(db,'runTransaction',async command=>{
    const writes=[];
    const result=await command({
      get:async ref=>snapshot(ref),
      getAll:async (...refs)=>refs.map(snapshot),
      create:(ref,data)=>writes.push(()=>{assert.equal(records.has(ref.path),false);records.set(ref.path,data);}),
      set:(ref,data)=>writes.push(()=>records.set(ref.path,data)),
      update:(ref,data)=>writes.push(()=>records.set(ref.path,{...records.get(ref.path),...data})),
      delete:ref=>writes.push(()=>records.delete(ref.path)),
    });
    writes.forEach(write=>write());
    return result;
  });
  const input={
    auth:{uid:'checkout-guest',token:{firebase:{sign_in_provider:'anonymous'}}},
    data:{items:[{variantId,quantity:1,unitPrice:1}],requestId:randomUUID(),currency:'PKR',email:'guest@example.test',
      method:'cod',total:1,address:{name:'Guest',line1:'1 Street',city:'Lahore',region:'Punjab',postalCode:'',phone:'03000000000',country:'PK'}},
  };
  const placed=await placeOrder.run(input);
  const retried=await placeOrder.run(input);
  assert.equal(retried.order._id,placed.order._id);
  assert.equal(placed.order.total,160000);
  assert.equal(placed.order.paymentStatus,'unpaid');
  assert.equal(records.get('inventory/'+variantId).available,0);
  assert.equal([...records.keys()].filter(key=>key.startsWith('orders/')).length,1);
  const customerMail=records.get('emailQueue/'+placed.order._id+'-customer-confirmation');
  assert.deepEqual(customerMail.to,[input.data.email]);
  assert.equal([...records.keys()].filter(key=>key.startsWith('emailQueue/')).length,2);
  assert.equal(records.get('notifications/'+placed.order._id).href,'/orders/'+placed.order._id);
  await assert.rejects(placeOrder.run({...input,data:{...input.data,requestId:randomUUID()}}),/unavailable/i);
  assert.equal([...records.keys()].filter(key=>key.startsWith('emailQueue/')).length,2);
});
