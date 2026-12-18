import { campaign,defaults,type Address,type CartItem,type Collection,type Content,type CustomerOrder,type Product,type Settings,type User } from '../shared/contracts';
import { isIsolatedAdminDemo } from '../services/store-mode';
import { fixtureDate,fixtureId,mockProducts,mockCollections,mockCategories } from './catalog';
import { problem } from '../services/transport';
import { emptyAdminExtras, type AdminCoupon, type AdminExtras } from '../shared/admin-contracts';

export type Entry={_id:string;createdAt:string};
export type LocalUser=User&{passwordDigest?:string;createdAt:string};
export type DemoOrder=CustomerOrder&{owner:string;requestId:string;notes:string[];demo:true;couponId?:string};
export type Coupon=AdminCoupon;
export type Review=Entry&{product:string;user:string;name:string;rating:number;title:string;body:string;status:'pending'|'approved'|'rejected';demo:true;response?:string};
export type Audit=Entry&{actor:string;action:string;resource:string;target:string};
export type State={
  products:Product[];categories:Collection[];collections:Collection[];orders:DemoOrder[];users:LocalUser[];
  carts:Record<string,CartItem[]>;wishlists:Record<string,string[]>;addresses:Record<string,(Entry&{details:Address})[]>;
  coupons:Coupon[];reviews:Review[];newsletter:(Entry&{email:string})[];notifications:(Entry&{email:string;product:string})[];
  messages:(Entry&{name:string;email:string;subject:string;message:string})[];audits:Audit[];
  settings:Settings;content:Content;admin?:AdminExtras;
};
export const DEMO_CUSTOMER = { _id:fixtureId(101),email:'customer@aurenwear.example',name:'Demo Customer',role:'customer',verified:true,createdAt:fixtureDate(10) } as const;
export const DEMO_ADMIN = { _id:fixtureId(102),email:'operations@aurenwear.example',name:'Demo Operator',role:'admin',verified:true,createdAt:fixtureDate(15) } as const;
export const DEMO_TRACKING = { number:'AW-DEMO0001', email:DEMO_CUSTOMER.email };
export const DEMO_PASSWORD = 'auren-demo-only';
const address: Address={name:'Demo Customer',line1:'1 Sample Street',city:'Lahore',region:'Punjab',postalCode:'54000',country:'PK',phone:'03000000000'};
const orderStatuses=['delivered','shipped','processing','confirmed','delivered','delivered','delivered','cancelled','delivered','processing','delivered','delivered'] as const;
const orders: DemoOrder[]=orderStatuses.map((status,i)=>{
  const p=mockProducts[i%mockProducts.length];
  const v=p.variants[1];
  const quantity=i%4===0?2:1;
  const subtotal=v.price*quantity;
  const createdAt=fixtureDate(2+i*2);
  const number='AW-DEMO'+String(i+1).padStart(4,'0');
  return {
    _id:fixtureId(20000+i), number, owner:DEMO_CUSTOMER._id, requestId:number,email:DEMO_CUSTOMER.email,address,
    currency:'PKR',lines:[{productId:p._id,variantId:v._id,slug:p.slug,name:p.name,media:v.media[0],sku:v.sku,size:v.size,color:v.color,quantity,unitPrice:v.price,total:subtotal}],
    subtotal,discount:0,shipping:35000,tax:0,total:subtotal+35000,status,paymentStatus:status==='delivered'?'paid':'unpaid',method:'cod',
    history:[{status:'confirmed',at:createdAt},...(status==='confirmed'?[]:[{status,at:fixtureDate(i*2)}])],
    tracking:status==='delivered'||status==='shipped'?'AW-PARCEL-'+String(i+1).padStart(4,'0'):undefined,
    notes:[],createdAt,demo:true,
  };
});
const key=isIsolatedAdminDemo?'aw-admin-demo-data-v5':'auren-wear-demo-v1';
const authKey=isIsolatedAdminDemo?'aw-admin-demo-session-v5':'auren-wear-demo-identity';

function initialState(): State {
  return structuredClone({
    products:mockProducts,categories:mockCategories,collections:mockCollections,
    orders,users:[DEMO_CUSTOMER,DEMO_ADMIN],
    carts:{},wishlists:{},addresses:{[DEMO_CUSTOMER._id]:[{_id:fixtureId(500),createdAt:fixtureDate(10),details:address}]},
    coupons:[{_id:fixtureId(510),createdAt:fixtureDate(12),code:'AUREN10',percent:10,active:true}],
    reviews:[],newsletter:[],notifications:[],messages:[],audits:[],
    settings:{...defaults,enabledCurrencies:['PKR']},content:campaign,admin:emptyAdminExtras(),
  });
}

export function state(): State {
  const serialized=localStorage.getItem(key);
  if(serialized){
    try{return JSON.parse(serialized) as State;}catch{problem(500,'The browser demo data could not be read. Clear this site’s saved data to restart.');}
  }
  const value=initialState();
  save(value);
  return value;
}

export function save(value: State) {
  try{localStorage.setItem(key, JSON.stringify(value));}
  catch{problem(507,'Browser storage is full or unavailable. Free some space before continuing.');}
}

export const timestamp=()=>new Date().toISOString();
export const id=()=>crypto.randomUUID().replaceAll('-','').slice(0,24);
export const identity=(data:State)=>data.users.find(user=>user._id===sessionStorage.getItem(authKey));
export const setIdentity=(user?:LocalUser)=>user?sessionStorage.setItem(authKey,user._id):sessionStorage.removeItem(authKey);
export const owner=(data:State)=>identity(data)?._id||'guest';
export function requireUser(data:State){
  return identity(data) ?? problem(401,'Sign in to continue.');
}
export function publicUser(user:LocalUser): User{
  return {_id:user._id,email:user.email,name:user.name,role:user.role,verified:user.verified};
}
export function publicOrder(order: DemoOrder): CustomerOrder {
  const {_id,number,email,address,lines,currency,subtotal,discount,shipping,tax,total,method,status,paymentStatus,history,tracking,createdAt,demo}=order;
  return {_id,number,email,address,lines,currency,subtotal,discount,shipping,tax,total,method,status,paymentStatus,history,tracking,createdAt,demo};
}
