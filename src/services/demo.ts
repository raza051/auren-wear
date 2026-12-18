import { z } from 'zod';
import { contactInput,currencies,email,reviewInput } from '../shared/contracts';
import { id,requireUser,save,state,timestamp } from '../mock/store';
import { accountRoute,authRoute } from './demo-identity';
import { catalogProduct,catalogProducts,visible } from './demo-catalog';
import { commerceRoute } from './demo-commerce';
import { adminRoute } from './demo-admin';
import { ApiError,problem,type RequestOptions,type Transport } from './transport';

async function request(path:string,options:RequestOptions){
  options.signal?.throwIfAborted();
  const url=new URL(path,'https://aurenwear.example');
  const route=url.pathname,method=options.method??'GET',body=options.body;
  const params=Object.fromEntries(url.searchParams);
  if(route.startsWith('/auth/'))return authRoute(route,method,body);
  if(route==='/account'||route.startsWith('/account/'))return accountRoute(route,method,body);
  const data=state();
  const entry=()=>({_id:id(),createdAt:timestamp()});
  if(route.startsWith('/admin/'))return adminRoute(route,method,body,params,data);
  if(/^\/(cart|wishlist|checkout|coupons|orders|payments)(\/|$)/.test(route))return commerceRoute(route,method,body,params,data);
  if(method==='GET'){
    if(route==='/products'||route==='/search')return catalogProducts(data,params);
    if(route.startsWith('/products/'))return catalogProduct(data,decodeURIComponent(route.slice('/products/'.length)),z.enum(currencies).default('PKR').parse(params.currency));
    if(route==='/facets'){
      const products=data.products.filter(visible), variants=products.flatMap(p=>p.variants.filter(v=>v.active));
      const distinct=(values:string[])=>[...new Set(values)].sort();
      return {colors:distinct(variants.map(v=>v.color)),fits:distinct(products.map(p=>p.fit)),fabrics:distinct(products.map(p=>p.material))};
    }
    if(route==='/collections')return data.collections;
    if(route==='/categories')return data.categories;
    if(route==='/settings')return data.settings;
    if(route==='/content')return data.content;
    if(route==='/session')return {csrf:'frontend-demo'};
    if(route==='/reviews')return {total:0,average:0,rows:[]};
    if(route.startsWith('/drops/')){
      const product=data.products.find(p=>p.slug===route.split('/')[2]&&p.status==='active'&&p.releaseAt)??problem(404,'Release not found.');
      const released=visible(product);
      return {name:product.name,slug:product.slug,releaseAt:product.releaseAt,available:released&&product.variants.some(v=>v.active&&v.stock>0&&v.currency===(params.currency||'PKR')),released,summary:product.summary,demo:true};
    }
  }
  if(method==='POST'){
    if(route==='/newsletter'){
      const value=z.object({email}).parse(body);
      if(!data.newsletter.some(n=>n.email===value.email))data.newsletter.unshift({...entry(),...value});
      save(data);return {subscribed:true,demo:true};
    }
    if(route==='/contact'){
      data.messages.unshift({...entry(),...contactInput.parse(body)});save(data);
      return {received:true,demo:true};
    }
    if(/^\/drops\/[^/]+\/notify$/.test(route)){
      const value=z.object({email}).parse(body);
      const product=data.products.find(p=>p.slug===route.split('/')[2]&&p.releaseAt&&p.status==='active'&&!visible(p))??problem(409,'This release is not accepting signups.');
      if(!data.notifications.some(n=>n.product===product._id&&n.email===value.email))data.notifications.unshift({...entry(),...value,product:product._id});
      save(data);return {subscribed:true,demo:true};
    }
    if(route==='/reviews'){
      const current=requireUser(data),value=reviewInput.parse(body);
      if(!data.orders.some(o=>o.owner===current._id&&o.status==='delivered'&&o.lines.some(l=>l.productId===value.productId)))problem(403,'Select a delivered demo purchase to preview a review.');
      if(data.reviews.some(r=>r.user===current._id&&r.product===value.productId))problem(409,'A demo review already exists for this product.');
      data.reviews.unshift({...entry(),product:value.productId,user:current._id,name:current.name,title:value.title,body:value.body,rating:value.rating,demo:true,status:'pending'});
      save(data);return {submitted:true,demo:true};
    }
  }
  return problem(404,'This store action is unavailable in the demo.');
}

export const demoTransport:Transport=async(path,options)=>{
  try{return await request(path,options);}
  catch(error){
    if(error instanceof z.ZodError)throw new ApiError(400,error.issues.map(i=>[i.path.join(' '),i.message].filter(Boolean).join(' ')).join('. '));
    throw error;
  }
};
