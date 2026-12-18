import { strict as assert } from 'node:assert';
import { randomUUID } from 'node:crypto';
import { initializeApp as initializeAdmin } from 'firebase-admin/app';
import { getAuth as getAdminAuth } from 'firebase-admin/auth';
import { getFirestore as getAdminDb } from 'firebase-admin/firestore';
import { initializeApp,deleteApp } from 'firebase/app';
import { connectAuthEmulator,createUserWithEmailAndPassword,getAuth,signInAnonymously } from 'firebase/auth';
import { connectFirestoreEmulator,doc,getDoc,getFirestore,setDoc,terminate } from 'firebase/firestore';
import { connectFunctionsEmulator,getFunctions,httpsCallable } from 'firebase/functions';

if (process.env.FIRESTORE_EMULATOR_HOST!=='127.0.0.1:8080' || process.env.FIREBASE_AUTH_EMULATOR_HOST!=='127.0.0.1:9099') {
  throw new Error('Run against the local Firebase emulator only.');
}
const projectId='demo-auren-wear',tag=randomUUID().slice(0,8);
const admin=initializeAdmin({projectId}), database=getAdminDb(admin), accounts=getAdminAuth(admin);
const apps=[];
function client(name) {
  const app=initializeApp({ projectId,apiKey:'local-emulator-key',authDomain:'localhost' },name);
  const auth=getAuth(app),db=getFirestore(app),functions=getFunctions(app,'us-central1');
  connectAuthEmulator(auth,'http://127.0.0.1:9099',{disableWarnings:true});
  connectFirestoreEmulator(db,'127.0.0.1',8080);
  connectFunctionsEmulator(functions,'127.0.0.1',5001);
  apps.push({app,db});
  return {auth,db,call:async(name,data)=> (await httpsCallable(functions,name)(data)).data};
}
try {
  const operator=client('staff'),shopper=client('guest'),other=client('other');
  const member=(await createUserWithEmailAndPassword(operator.auth,'staff-'+tag+'@example.test','EmulatorOnly-92!')).user;
  await accounts.updateUser(member.uid,{emailVerified:true});
  await accounts.setCustomUserClaims(member.uid,{aurenRole:'Super Admin'});
  await database.doc('administrators/'+member.uid).set({ active:true,role:'Super Admin',name:'Emulator operator' });
  await member.getIdToken(true);
  await signInAnonymously(shopper.auth);
  await signInAnonymously(other.auth);
  await assert.rejects(shopper.call('adminSession',{}),/administrator|permission/i);
  const operation=(section,method,body)=>operator.call('adminOperation',{section,method,body});
  const slug='emulator-'+tag,media='/media/editorial-01.webp';
  await operation('categories','POST',{name:'Emulator category',slug,description:'Local smoke fixture',media});
  const product=await operation('products','POST',{name:'Emulator hoodie',slug,description:'Local smoke fixture',summary:'Local smoke fixture',media:[media],
    collections:[],category:slug,material:'Cotton',weight:'480 GSM',fit:'Relaxed',care:'Cold wash',status:'active',featured:false,
    variants:[{sku:'TEST-'+tag,size:'M',color:'Black',hex:'#111111',price:125000,currency:'PKR',stock:1,media:[media],active:true}]});
  const variantId=product.variants[0]._id;
  assert.equal((await getDoc(doc(shopper.db,'publishedProducts',product._id))).data().variants[0].stock,1);
  await assert.rejects(setDoc(doc(shopper.db,'inventory',variantId),{available:999}),/permission/i);
  const email='guest-'+tag+'@example.test';
  const order={ items:[{variantId,quantity:1}],requestId:randomUUID(),currency:'PKR',email,method:'cod',
    address:{name:'Local tester',line1:'1 Test Street',city:'Lahore',region:'Punjab',postalCode:'',phone:'03000000000',country:'PK'} };
  const [first,second]=await Promise.all([shopper.call('placeOrder',order),shopper.call('placeOrder',order)]);
  assert.equal(first.order._id,second.order._id);
  assert.equal(first.order.emailConfirmation,'queued');
  assert.equal(first.order.paymentStatus,'unpaid');
  assert.equal(first.order.total,160000);
  assert.equal((await database.doc('inventory/'+variantId).get()).data().available,0);
  await assert.rejects(other.call('placeOrder',{...order,requestId:randomUUID()}),/unavailable/i);
  const mailRef='emailQueue/'+first.order._id+'-customer-confirmation';
  const mail=(await database.doc(mailRef).get()).data();
  assert.deepEqual(mail.to,[email]);
  assert.match(mail.message.subject,/Order Confirmed/);
  await assert.rejects(getDoc(doc(shopper.db,mailRef)),/permission/i);
  await assert.rejects(getDoc(doc(other.db,'orders',first.order._id)),/permission/i);
  const notification=(await database.doc('notifications/'+first.order._id).get()).data();
  assert.equal(notification.href,'/orders/'+first.order._id);
  assert.equal((await other.call('trackOrder',{number:first.order.number,email})).status,'confirmed');
  await operator.call('updateOrder',{id:first.order._id,status:'cancelled'});
  assert.equal((await database.doc('inventory/'+variantId).get()).data().available,1);
  console.log('Passed: role checks, direct access rules, catalog, concurrent idempotent checkout, no overselling, confirmation job, notification, tracking and cancellation.');
} finally {
  await Promise.all(apps.map(async({app,db})=>{await terminate(db);await deleteApp(app);}));
  await database.terminate();
}
