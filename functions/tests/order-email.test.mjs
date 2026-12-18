import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { orderEmail,statusEmail } from '../lib/functions/src/order-email.js';

const order={
  _id:'b'.repeat(24),number:'AW-'+'A'.repeat(24),email:'guest@example.test',currency:'PKR',createdAt:'2026-12-17T12:00:00Z',
  lines:[{ name:'Auren <Archive>',media:'/media/editorial-01.webp',size:'M',color:'Black & Charcoal',quantity:2,unitPrice:125000,total:250000 }],
  address:{ name:'A&B <Guest>',line1:'17 Studio Lane',city:'Lahore',region:'Punjab',postalCode:'54000',country:'PK',phone:'03001234567' },
  subtotal:250000,discount:15000,shipping:35000,tax:0,total:270000,method:'cod',paymentStatus:'unpaid',status:'confirmed',
};
const config={ origin:'https://store.example.test',support:'support@example.test' };
test('customer confirmation contains the saved receipt and escapes customer fields',()=>{
  const mail=orderEmail(order,order.email,config,'customer');
  assert.deepEqual(mail.data.to,[order.email]);
  assert.equal(mail.data.message.subject,'Order Confirmed — AUREN WEAR #'+order.number);
  assert.match(mail.data.message.text,/Black & Charcoal × 2/);
  assert.match(mail.data.message.text,/PKR\s*2,700/);
  assert.match(mail.data.message.text,/payment due on delivery/);
  assert.match(mail.data.message.html,/A&amp;B &lt;Guest&gt;/);
  assert.match(mail.data.message.html,/Auren &lt;Archive&gt;/);
  assert.match(mail.data.message.html,/https:\/\/store\.example\.test\/track-order\?number=AW-/);
  assert.match(mail.data.message.html,/https:\/\/store\.example\.test\/media\/editorial-01\.webp/);
  assert.equal(mail.key,orderEmail(order,order.email,config,'customer').key);
  assert.equal(mail.data.message.messageId,orderEmail(order,order.email,config,'customer').data.message.messageId);
});
test('operator and shipment messages target their own recipients and links',()=>{
  const admin=orderEmail(order,'operations@example.test',config,'admin','-123456789012');
  assert.deepEqual(admin.data.to,['operations@example.test']);
  assert.match(admin.data.message.html,/\/admin\/orders\//);
  const shipped=statusEmail({...order,status:'shipped',tracking:'PAK-1234'},config);
  assert.deepEqual(shipped.data.to,[order.email]);
  assert.match(shipped.data.message.html,/PAK-1234/);
  assert.equal(shipped.key,order._id+'-status-shipped');
});
