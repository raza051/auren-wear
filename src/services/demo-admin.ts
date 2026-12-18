import { z } from 'zod';
import { contentInput,currencies,productInput,settingsInput,statuses,taxonomyInput,variantInput,id as identifier,type Product,type Variant } from '../shared/contracts';
import { id,requireUser,save,timestamp,type State,type DemoOrder,type Entry } from '../mock/store';
import { findVariant,paginate,pagination } from './demo-catalog';
import { problem } from './transport';
import { couponInput,defaultWorkspaceSettings,emptyAdminExtras,workspaceSettingsInput } from '../shared/admin-contracts';
import { adminTools } from './demo-admin-tools';

const productForm=productInput.extend({variants:z.array(variantInput.safeExtend({_id:identifier.optional(),expectedStock:z.number().int().min(0).optional()})).max(160)});
const orderChange=z.object({status:z.enum(statuses).optional(),tracking:z.string().trim().min(3).max(100).optional(),note:z.string().trim().min(1).max(1000).optional(),markPaid:z.boolean().optional()});
const transitions:Record<string,string[]>={confirmed:['processing','cancelled','refunded'],processing:['shipped','cancelled','refunded'],shipped:['delivered','refunded'],delivered:['refunded']};

function changeOrder(data:State,order:DemoOrder, input:z.infer<typeof orderChange>){
  const status=input.status;
  if(status&&status!==order.status){
    if(!transitions[order.status]?.includes(status))problem(409,'That fulfillment transition is unavailable.');
    if(status==='shipped'&&!(input.tracking||order.tracking))problem(400,'A tracking number is required.');
    if(status==='cancelled'&&order.paymentStatus==='paid')problem(409,'Record a simulated refund for a paid order.');
    if(status==='refunded'&&order.paymentStatus!=='paid')problem(409,'Only a paid demo order may be refunded.');
    if((status==='cancelled'||status==='refunded')&&['confirmed','processing'].includes(order.status)){
      for(const line of order.lines){
        const entry=findVariant(data,line.variantId);
        if(entry) entry.variant.stock+=line.quantity;
      }
    }
    if(status==='refunded')order.paymentStatus='refunded';
    order.status=status;
    order.history.push({at:timestamp(),status});
  }
  if(input.markPaid){
    if(order.status!=='delivered'||order.paymentStatus!=='unpaid')problem(409,'Only a delivered unpaid demo order can be marked paid.');
    order.paymentStatus='paid';
  }
  if(input.tracking)order.tracking=input.tracking;
  if(input.note)order.notes.push(input.note);
  return order;
}

function analytics(data:State,query:Record<string,string>){
  const {days,currency,offset}=z.object({days:z.coerce.number().int().min(7).max(365).default(30),currency:z.enum(currencies).default('PKR'),offset:z.coerce.number().int().min(0).max(366).default(0)}).parse(query);
  const end=new Date();end.setUTCHours(0,0,0,0);end.setUTCDate(end.getUTCDate()+1-offset);
  const start=new Date(end);start.setUTCDate(start.getUTCDate()-days);
  const inPeriod=(value:string)=>Date.parse(value)>=start.getTime()&&Date.parse(value)<end.getTime();
  const orders=data.orders.filter(o=>o.currency===currency&&inPeriod(o.createdAt));
  const groups=new Map<string,number>(),best=new Map<string,{units:number;sales:number}>(),customerCounts=new Map<string,number>();
  const collectionSales=new Map<string,number>(),payments=new Map<string,number>(),buyerOrders=new Map<string,number>();
  const daily=new Map<string,{_id:string;netSales:number;revenue:number;orders:number}>();
  let netSales=0,revenue=0,paidOrders=0,refunds=0,discounts=0,discountedOrders=0;
  for(const o of orders){
    groups.set(o.status,(groups.get(o.status)||0)+1);
    payments.set(o.method,(payments.get(o.method)||0)+1);
    if(o.paymentStatus==='refunded')refunds++;
    const key=o.createdAt.slice(0,10),row=daily.get(key)||{_id:key,netSales:0,revenue:0,orders:0};
    row.orders++;daily.set(key,row);
    if(o.paymentStatus!=='paid'||o.status==='cancelled'||o.status==='refunded')continue;
    const buyer=o.email.toLowerCase();
    buyerOrders.set(buyer,(buyerOrders.get(buyer)||0)+1);
    const net=o.subtotal-o.discount;
    row.netSales+=net;row.revenue+=o.total;
    netSales+=net;revenue+=o.total;paidOrders++;discounts+=o.discount;
    if(o.discount>0)discountedOrders++;
    for(const line of o.lines){
      const product=best.get(line.name)??{units:0,sales:0};
      best.set(line.name,{units:product.units+line.quantity,sales:product.sales+line.total});
      const primary=data.products.find(product=>product._id===line.productId)?.collections[0];
      const collection=data.collections.find(item=>item.slug===primary)?.name??'Unassigned';
      collectionSales.set(collection,(collectionSales.get(collection)||0)+line.total);
    }
  }
  for(const user of data.users.filter(u=>u.role==='customer'&&inPeriod(u.createdAt))){
    const day=user.createdAt.slice(0,10);customerCounts.set(day,(customerCounts.get(day)||0)+1);
  }
  const low=data.products.filter(p=>p.status==='active').flatMap(p=>p.variants).filter(v=>v.active&&v.currency===currency&&v.stock<=5).sort((a,b)=>a.stock-b.stock);
  const inventory=data.products.filter(product=>product.status==='active').flatMap(product=>product.variants).filter(variant=>variant.active&&variant.currency===currency);
  return {demo:true,revenue,netSales,paidOrders,totalOrders:orders.length,average:paidOrders?Math.round(netSales/paidOrders):0,
    grossSales:netSales+discounts,discounts,discountedOrders,refunds,buyers:buyerOrders.size,
    repeatBuyers:[...buyerOrders.values()].filter(count=>count>1).length,
    inventoryValue:inventory.reduce((sum,row)=>sum+row.price*row.stock,0),
    inventoryUnits:inventory.reduce((sum,row)=>sum+row.stock,0),outOfStock:inventory.filter(row=>row.stock===0).length,
    collections:[...collectionSales].map(([name,value])=>({name,value})).sort((a,b)=>b.value-a.value),
    paymentMethods:[...payments].map(([name,value])=>({name,value})),
    sales:[...daily.values()],groups:[...groups].map(([_id,orders])=>({_id,orders})),lowStock:low.slice(0,10),lowStockCount:low.length,
    recent:orders.sort((a,b)=>b.createdAt.localeCompare(a.createdAt)).slice(0,8),
    best:[...best].map(([_id,totals])=>({_id,...totals})).sort((a,b)=>b.units-a.units).slice(0,8),
    customers:[...customerCounts].map(([_id,newCustomers])=>({_id,newCustomers})),
  };
}
function productEditor(data:State, productId:string|undefined, body:unknown){
  const {variants,...input}=productForm.parse(body);
  const previous=productId?data.products.find(p=>p._id===productId)??problem(404,'Product not found.'):undefined;
  if(data.products.some(p=>p.slug===input.slug&&p._id!==previous?._id))problem(409,'That product slug is already in use.');
  if(!data.categories.some(c=>c.slug===input.category)||input.collections.some(s=>!data.collections.some(c=>c.slug===s)))problem(400,'Choose existing categories and collections.');
  const skus=new Set(data.products.filter(p=>p._id!==previous?._id).flatMap(p=>p.variants.map(v=>v.sku)));
  const tuples=new Set<string>();
  const next:Variant[]=variants.map(({_id,expectedStock,...fields})=>{
    const old=_id&&previous?.variants.find(v=>v._id===_id);
    if(_id&&!old)problem(400,'A variant does not belong to this product.');
    if(old&&old.stock!==expectedStock)problem(409,'Inventory changed. Reload the product before editing stock.');
    if(skus.has(fields.sku))problem(409,'That variant SKU is already in use.');
    skus.add(fields.sku);
    const tuple=[fields.size,fields.color.toLowerCase(),fields.currency].join('::');
    if(tuples.has(tuple))problem(409,'Each size and color needs a unique variant.');
    tuples.add(tuple);
    return {_id:_id||id(),...fields};
  });
  for(const old of previous?.variants??[]){
    if(!next.some(v=>v._id===old._id)){
      if(skus.has(old.sku))problem(409,'A previously saved variant already uses this SKU.');
      next.push({...old,active:false});
    }
  }
  const product:Product&{updatedAt:string}={...input,_id:previous?._id??id(),variants:next,createdAt:previous?.createdAt??timestamp(),updatedAt:timestamp()};
  if(previous)data.products=data.products.map(p=>p._id===previous._id?product:p);
  else data.products.unshift(product);
  if(previous&&previous.slug!==product.slug){
    if(data.content.dropSlug===previous.slug)data.content.dropSlug=product.slug;
    for(const look of data.content.lookbook)if(look.product===previous.slug)look.product=product.slug;
    for(const coupon of data.coupons)if(coupon.products)coupon.products=coupon.products.map(slug=>slug===previous.slug?product.slug:slug);
  }
  return product;
}

export function adminRoute(path:string,method:string,body:unknown,query:Record<string,string>,data:State){
  const actor=requireUser(data);
  if(actor.role!=='admin')problem(403,'The demo operator profile is required.');
  const [section,key]=path.slice('/admin/'.length).split('/');
  const log=(action:string,target:string)=>{
    data.audits.unshift({_id:id(),createdAt:timestamp(),actor:actor.name,action,resource:section,target});
    save(data);
  };
  const list=<T,>(rows:T[])=>paginate(rows,pagination.parse(query));
  const extended=adminTools(section,key,method,body,query,data,actor,log);
  if(extended!==undefined)return extended;
  if(section==='analytics'&&method==='GET')return analytics(data,query);
  if(section==='products'){
    if(method==='GET')return key?(data.products.find(p=>p._id===key)??problem(404,'Product not found.')):list(data.products);
    if(method==='PATCH'&&!key){
      const ids=z.array(identifier).min(1).max(500).parse(body);
      const products=ids.map(id=>data.products.find(product=>product._id===id)??problem(404,'A selected product was not found.'));
      products.forEach(product=>{product.status='archived';product.updatedAt=timestamp();});
      log('Archived',products.length+' selected products');return {archived:products.length};
    }
    if(method==='POST'&&key){
      const original=data.products.find(product=>product._id===key)??problem(404,'Product not found.');
      const suffix=id().slice(-6);
      const copy=productEditor(data,undefined,{
        ...original,name:(original.name.slice(0,113)+' (copy)'),slug:(original.slug.slice(0,88)+'-copy-'+suffix),
        status:'draft',featured:false,releaseAt:null,variants:original.variants.map(({_id,...variant})=>({...variant,sku:variant.sku.slice(0,40)+'-'+suffix})),
      });
      log('Duplicated',original.name);return copy;
    }
    if(method==='POST'||method==='PUT'){
      const product=productEditor(data,key,body);log(key?'Updated':'Created',product.name);return product;
    }
    if(method==='DELETE'){
      const row=data.products.find(p=>p._id===key)??problem(404,'Product not found.');
      row.status='archived';row.updatedAt=timestamp();log('Archived',row.name);return {archived:true};
    }
  }
  if(section==='collections'||section==='categories'){
    const rows=data[section];
    if(method==='GET')return list(rows);
    const before=rows.find(c=>c._id===key);
    if(key&&!before)problem(404,'Collection or category not found.');
    if(method==='DELETE'&&before){
      if(data.products.some(p=>section==='categories'?p.category===before.slug:p.collections.includes(before.slug)))problem(409,'Remove the assignment from products before deleting this entry.');
      data[section]=rows.filter(row=>row._id!==key);log('Deleted',before.name);return {deleted:true};
    }
    if(method==='POST'||method==='PUT'){
      const fields=taxonomyInput.parse(body);
      const options=z.object({featured:z.boolean().optional(),releaseAt:z.iso.datetime().nullable().optional(),products:z.array(identifier).max(500).optional()}).parse(body);
      if(section==='collections'&&options.products?.some(id=>!data.products.some(product=>id===product._id)))problem(400,'A selected product no longer exists.');
      if(rows.some(c=>c.slug===fields.slug&&c._id!==key))problem(409,'This slug is already in use.');
      const entry={_id:before?._id??id(),...fields,
        ...(section==='collections'?{featured:options.featured??before?.featured??false,releaseAt:options.releaseAt===undefined?before?.releaseAt:options.releaseAt}:{})};
      if(before){
        for(const p of data.products){
          if(section==='categories'&&p.category===before.slug)p.category=entry.slug;
          if(section==='collections')p.collections=p.collections.map(slug=>slug===before.slug?entry.slug:slug);
        }
        data[section]=rows.map(c=>c._id===key?entry:c);
        if(section==='collections')for(const coupon of data.coupons)if(coupon.collections)coupon.collections=coupon.collections.map(slug=>slug===before.slug?entry.slug:slug);
      }else rows.unshift(entry);
      if(section==='collections'&&options.products){
        const assigned=new Set(options.products);
        for(const product of data.products){
          if(assigned.has(product._id)&&!product.collections.includes(entry.slug)) product.collections.push(entry.slug);
          else if(!assigned.has(product._id)) product.collections=product.collections.filter(slug=>slug!==entry.slug);
        }
      }
      log(before?'Updated':'Created',entry.name);return entry;
    }
  }
  if(section==='inventory'&&method==='GET')return list(data.products.flatMap(p=>p.variants.filter(v=>v.active).map(v=>({...v,productId:p._id,productName:p.name,reserved:0}))));
  if(section==='orders'){
    if(method==='GET'&&!key)return list(data.orders);
    const order=data.orders.find(o=>o._id===key)??problem(404,'Order not found.');
    if(method==='GET')return order;
    if(method==='PATCH'){
      changeOrder(data,order,orderChange.parse(body));log('Updated order',order.number);return order;
    }
  }
  if(section==='coupons'){
    if(method==='GET')return list(data.coupons);
    if(method==='POST'||method==='PUT'){
      const values=couponInput.parse(body),existing=data.coupons.find(c=>c._id===key);
      if(key&&!existing)problem(404,'Discount not found.');
      if(data.coupons.some(c=>c.code===values.code&&c._id!==key))problem(409,'This code already exists.');
      if(values.products.some(slug=>!data.products.some(product=>product.slug===slug))||values.collections.some(slug=>!data.collections.some(collection=>collection.slug===slug)))problem(400,'Use existing product and collection slugs.');
      const entry={_id:existing?._id||id(),createdAt:existing?.createdAt||timestamp(),...values};
      if(existing)data.coupons=data.coupons.map(c=>c._id===key?entry:c);else data.coupons.unshift(entry);
      log(existing?'Updated':'Created',entry.code);return entry;
    }
  }
  if(section==='reviews'&&method==='PATCH'){
    const row=data.reviews.find(r=>r._id===key)??problem(404,'Review not found.');
    Object.assign(row,z.object({status:z.enum(['pending','approved','rejected']).optional(),response:z.string().trim().max(1500).optional()}).parse(body));
    log('Moderated',row.title);return row;
  }
  if(section==='settings'||section==='content'){
    if(method==='GET')return section==='settings' ? {...data.settings,workspace:data.admin?.workspaceSettings??defaultWorkspaceSettings} : data.content;
    if(method==='PUT'){
      if(section==='settings'){
        const settings=settingsInput.parse(body);
        const {workspace}=z.object({workspace:workspaceSettingsInput.optional()}).parse(body);
        data.settings=settings;
        if(workspace)(data.admin??=emptyAdminExtras()).workspaceSettings=workspace;
      }else data.content=contentInput.parse(body);
      log('Updated',section);return data[section];
    }
  }
  if(method==='GET'){
    if(section==='audit-logs')return list(data.audits);
    if(section==='reviews'||section==='messages'||section==='newsletter'||section==='notifications')return list<Entry>(data[section]);
  }
  return problem(404,'This demo operation is unavailable.');
}
