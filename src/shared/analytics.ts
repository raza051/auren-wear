import { z } from 'zod';
import { currencies, type Collection, type CustomerOrder, type Product, type User } from './contracts.js';
type AnalyticsData = { orders:CustomerOrder[]; products:Product[]; collections:Collection[]; users:(Pick<User,'role'> & {createdAt:string})[]; customerCount?:number };

export function analytics(data: AnalyticsData,query:Record<string,string>){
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
  return {demo:false,grossOrderValue:orders.filter(order=>order.status!=='cancelled').reduce((sum,order)=>sum+order.total,0),customerCount:data.customerCount??data.users.length,revenue,netSales,paidOrders,totalOrders:orders.length,average:paidOrders?Math.round(netSales/paidOrders):0,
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
