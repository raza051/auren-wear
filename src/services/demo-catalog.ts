import { z } from 'zod';
import { currencies,sizes,type Product,type Currency,type Variant } from '../shared/contracts';
import { problem } from './transport';
import type { State } from '../mock/store';

export const visible = (p:Product) => p.status==='active' && (!p.releaseAt || new Date(p.releaseAt).getTime()<=Date.now());

export function catalogProduct(data:Pick<State,'products'>, slug:string, currency:Currency){
  const p=data.products.find(p=>p.slug===slug&&visible(p)) ?? problem(404,'This style is unavailable.');
  return {...p,variants:p.variants.filter(v=>v.active&&v.currency===currency)};
}

export function findVariant(data:Pick<State,'products'>, variantId:string){
  for(const product of data.products){
    const variant=product.variants.find(v=>v._id===variantId);
    if(variant) return {product,variant};
  }
  return undefined;
}

export const pagination=z.object({
  page:z.coerce.number().int().min(1).max(500).default(1),
  limit:z.coerce.number().int().min(1).max(60).default(24),
});

export function paginate<T>(rows:T[], query:{page:number;limit:number}){
  const {page,limit}=query;
  return {items:rows.slice((page-1)*limit,page*limit),total:rows.length,page,limit};
}

const filter = pagination.extend({
  q:z.string().trim().max(100).optional(),currency:z.enum(currencies).default('PKR'),collection:z.string().optional(),category:z.string().optional(),
  color:z.string().optional(),size:z.enum(sizes).optional(),min:z.coerce.number().min(0).optional(),max:z.coerce.number().min(0).optional(),
  fabric:z.string().optional(),fit:z.string().optional(),inStock:z.enum(['1','0']).optional(),featured:z.literal('1').optional(),
  sort:z.enum(['featured','newest','price-asc','price-desc','popular']).default('featured'),
});

export function catalogProducts(data:Pick<State,'products'|'orders'>, query:Record<string,string>){
  const f=filter.parse(query);
  const term=f.q?.toLowerCase().split(/\s+/).filter(Boolean)??[];
  const rows=data.products.filter(p=>{
    const text=[p.name,p.summary,p.description,p.material,p.fit,p.category,p.collections.join(' '),...p.variants.map(v=>v.color)].join(' ').toLowerCase();
    return visible(p)&&(!f.featured||p.featured)&&(!f.collection||p.collections.includes(f.collection))&&(!f.category||p.category===f.category)
      &&(!f.fit||p.fit===f.fit)&&(!f.fabric||p.material===f.fabric)&&term.every(word=>text.includes(word));
  }).flatMap(p=>{
    const eligible=p.variants.filter(v=>v.active&&v.currency===f.currency&&(!f.size||v.size===f.size)&&(!f.color||v.color===f.color)
      &&(f.min===undefined||v.price>=f.min*100)&&(f.max===undefined||v.price<=f.max*100));
    const inStock=eligible.some(v=>v.stock>0);
    if(!eligible.length||(f.inStock==='0'&&inStock)||(f.inStock==='1'&&!inStock)) return [];
    return [{...p,variants:eligible}];
  });
  const minPrice=(variants:Variant[])=>Math.min(...variants.map(v=>v.price));
  const sold=new Map<string,number>();
  if(f.sort==='popular') for(const order of data.orders.filter(o=>o.status!=='cancelled'&&o.status!=='refunded')){
    for(const line of order.lines) sold.set(line.productId,(sold.get(line.productId)||0)+line.quantity);
  }
  rows.sort((a,b)=>{
    if(f.sort==='price-asc') return minPrice(a.variants)-minPrice(b.variants);
    if(f.sort==='price-desc') return minPrice(b.variants)-minPrice(a.variants);
    if(f.sort==='popular') return (sold.get(b._id)||0)-(sold.get(a._id)||0);
    if(f.sort==='featured'&&a.featured!==b.featured)return Number(b.featured)-Number(a.featured);
    return b.createdAt.localeCompare(a.createdAt);
  });
  return paginate(rows,f);
}
