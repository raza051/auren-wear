import { useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { motion } from 'motion/react';
import { ArrowDown, ArrowRight, ArrowUp, Download, Package, Plus } from 'lucide-react';
import { Bar, BarChart, Cell, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { SalesTrend } from './sales-trend';
import { money, type Currency, type CustomerOrder } from '../shared/contracts';
import { api } from '../services/client';
import { isDemoStore } from '../services/store-mode';
import { Badge, date, Heading, Notice, Table } from './ui';
import { downloadCsv, useAllRecords } from './records';
import { usePreference } from './preferences';

type Bucket = {_id:string; revenue:number; netSales:number; orders:number};
type Report = {
  revenue:number; netSales:number; grossSales:number; totalOrders:number; paidOrders:number; average:number; buyers:number; repeatBuyers:number;
  refunds:number; discounts:number; discountedOrders:number; lowStockCount:number; outOfStock:number; inventoryUnits:number; inventoryValue:number;
  sales:Bucket[]; groups:{_id:string;orders:number}[]; lowStock:{_id:string;sku:string;stock:number;size:string;color:string}[];
  recent:CustomerOrder[]; best:{_id:string;units:number;sales:number}[]; customers:{_id:string;newCustomers:number}[];
  collections:{name:string;value:number}[]; paymentMethods:{name:string;value:number}[];
};
type Measure = 'netSales' | 'revenue' | 'orders';
type Interval = 'Daily'|'Weekly'|'Monthly';
const baseWidgets=['trend','status','orders','stock','bestsellers','quick','activity'] as const;
type Widget = typeof baseWidgets[number];
const captions:Record<Widget,string>={trend:'Sales trend',status:'Order status',orders:'Recent orders',stock:'Low-stock alerts',bestsellers:'Best-selling products',quick:'Quick actions',activity:'Administrative activity'};
const percent=(part:number,total:number)=>total?Math.round(part/total*1000)/10:0;
const swatches=['var(--accent-ink)','var(--info)','var(--warning)','var(--success)','var(--danger)','var(--muted)'];

function series(report:Report|undefined,days:number,offset:number,interval:Interval,measure:Measure){
  const selections=new Map(report?.sales.map(row=>[row._id,row]));
  const points=new Map<string,{day:string;amount:number}>();
  const today=new Date();
  for(let index=0;index<days;index++){
    const current=new Date(today);current.setUTCDate(today.getUTCDate()-days+1+index-offset);
    const date=current.toISOString().slice(0,10);
    const group=interval==='Monthly'?date.slice(0,7):interval==='Weekly'?String(Math.floor(index/7)):date;
    const point=points.get(group)??{day:current.toLocaleDateString('en',{month:'short',...(interval==='Monthly'?{year:'2-digit'}:{day:'numeric'}),timeZone:'UTC'}),amount:0};
    point.amount+=(selections.get(date)?.[measure]??0)/(measure==='orders'?1:100);points.set(group,point);
  }
  return [...points.values()];
}

function Metric({title,value,note,change,trend}:{title:string;value:string;note:string;change?:number;trend?:number[]}){
  const data=(trend??[]).slice(-14);
  const peak=Math.max(1,...data);
  const line=data.map((amount,i)=>(i?'L':'M')+(i*58/Math.max(1,data.length-1)+1)+' '+(19-amount*17/peak)).join(' ');
  return <motion.article initial={{opacity:.66,y:5}} animate={{opacity:1,y:0}} transition={{duration:.2}} title={note}>
    <div>{title}</div><strong>{value}</strong><div className="kpi-foot"><small>{change===undefined?note:<span className={change<0?'negative':'positive'}>{change>0?'+':''}{change}% vs previous</span>}</small>
      {data.length>1&&<svg className="sparkline" viewBox="0 0 60 21" aria-hidden><path d={line} fill="none" stroke="currentColor" strokeWidth="1.5"/></svg>}</div>
  </motion.article>;
}

function DetailChart({title,data,format=String,pie=false}:{title:string;data:{name:string;value:number}[];format?:(value:number)=>string;pie?:boolean}){
  return <section className="panel"><div className="panel-title"><h2>{title}</h2></div>
    {data.some(item=>item.value>0)?<>
      <div className="detail-chart" aria-hidden><ResponsiveContainer width="100%" height="100%">
        {pie?<PieChart><Pie data={data} nameKey="name" dataKey="value" innerRadius="52%" outerRadius="81%" paddingAngle={2}>
          {data.map((row,i)=><Cell key={row.name} fill={swatches[i%swatches.length]}/>)}</Pie><Tooltip formatter={value=>format(Number(value))}/></PieChart>:
          <BarChart data={data} layout="vertical" margin={{left:12,right:18,top:12,bottom:10}}>
            <YAxis dataKey="name" type="category" width={95} tick={{fill:'var(--muted)',fontSize:10}}/><XAxis type="number" hide/>
            <Tooltip formatter={value=>format(Number(value))} cursor={{fill:'var(--raised)'}}/><Bar dataKey="value" name={title} fill="var(--accent-ink)" radius={[0,3,3,0]}/>
          </BarChart>}
      </ResponsiveContainer></div>
      <ul className="chart-legend">{data.map((row,i)=><li key={row.name}><i style={{background:pie?swatches[i%swatches.length]:'var(--accent-ink)'}} aria-hidden/><span>{row.name}</span><strong>{format(row.value)}</strong></li>)}</ul>
    </>:<Notice text="No activity in this period."/>}
  </section>;
}

export default function Overview({analytics=false}:{analytics?:boolean}){
  const [days,setDays]=useState(30),[currency,setCurrency]=useState<Currency>('PKR'),[comparison,setComparison]=useState(false);
  const [measure,setMeasure]=useState<Measure>('netSales'),[interval,setInterval]=useState<Interval>('Daily'),[arrange,setArrange]=useState(false);
  const [widgetOrder,setWidgetOrder]=usePreference<Widget[]>('widgets',[...baseWidgets]);
  const report=useQuery({queryKey:['admin','analytics',days,currency],queryFn:()=>api<Report>('/admin/analytics?days='+days+'&currency='+currency)});
  const previous=useQuery({queryKey:['admin','analytics','prior',days,currency],queryFn:()=>api<Report>('/admin/analytics?days='+days+'&currency='+currency+'&offset='+days),enabled:comparison});
  const operator=useQuery({queryKey:['admin-session'],queryFn:()=>api<{name:string}>('/auth/me')});
  const activity=useAllRecords<{createdAt:string;action:string;actor:string;target:string}>('audit-logs');
  const data=report.data;
  const trend=series(data,days,0,interval,measure);
  const prior=previous.data&&comparison?series(previous.data,days,days,interval,measure):undefined;
  const label=measure==='orders'?'Order volume':measure==='revenue'?'Collected revenue':'Net sales';
  const widgetList=[...widgetOrder.filter(key=>baseWidgets.includes(key)),...baseWidgets.filter(key=>!widgetOrder.includes(key))];
  function move(index:number,direction:number){
    const next=[...widgetList],target=index+direction;if(target<0||target>=next.length)return;
    [next[index],next[target]]=[next[target],next[index]];setWidgetOrder(next);
  }
  const delta=(current:number,old:number|undefined)=>comparison&&old?Math.round((current-old)/old*100):undefined;
  const renderDate=new Intl.DateTimeFormat('en-PK',{dateStyle:'full',timeZone:'Asia/Karachi'}).format(new Date());
  const trendPanel=<section className="panel graph"><div className="panel-title"><div><h2>{label}</h2><strong>{measure==='orders'?data?.totalOrders:money(measure==='revenue'?(data?.revenue??0):(data?.netSales??0),currency)}</strong></div>
    <div className="report-filters"><label>View<select value={measure} onChange={event=>setMeasure(event.target.value as Measure)}><option value="netSales">Net sales</option><option value="revenue">Revenue</option><option value="orders">Orders</option></select></label>
      <label>Aggregate<select value={interval} onChange={event=>setInterval(event.target.value as Interval)}>{['Daily','Weekly','Monthly'].map(period=><option key={period}>{period}</option>)}</select></label></div></div>
    <div className="chart"><SalesTrend trend={trend} comparison={prior} currency={currency} metric={measure} interval={interval}/></div>
    {comparison&&<p className="panel-copy demo-note">Dashed line shows the preceding {days}-day period.</p>}
    <details className="chart-data"><summary>View chart data</summary><Table headers={['Period','Current',...(comparison?['Previous']:[])]}
      rows={trend.map((point,i)=>[point.day,measure==='orders'?point.amount:money(point.amount*100,currency),...(comparison?[measure==='orders'?prior?.[i]?.amount??'—':prior?.[i]?money(prior[i].amount*100,currency):'—']:[])])}/></details>
  </section>;
  const statusPanel=data&&<DetailChart title="Order status" pie data={data.groups.map(row=>({name:row._id,value:row.orders}))}/>;
  const rows=data?.recent??[];
  const content:Record<Widget,ReactNode>={
    trend:trendPanel,status:statusPanel,
    orders:<section className="panel"><div className="panel-title"><h2>Recent orders</h2><Link to="/orders">View orders <ArrowRight size={15}/></Link></div>
      <Table headers={['Order','Customer','Date','Total','Fulfillment','Payment']} rows={rows.map(order=>[<Link className="mono" to={'/orders/'+order._id}>{order.number}</Link>,order.address.name,date(order.createdAt),money(order.total,order.currency),<Badge>{order.status}</Badge>,<Badge>{order.paymentStatus}</Badge>])}/></section>,
    stock:<section className="panel"><div className="panel-title"><h2>Low-stock alerts</h2><Link to="/inventory">Inventory <ArrowRight size={15}/></Link></div>
      <Table headers={['SKU','Variant','Available']} rows={(data?.lowStock??[]).map(row=>[<span className="mono">{row.sku}</span>,row.color+' / '+row.size,row.stock])}/></section>,
    bestsellers:<section className="panel"><div className="panel-title"><h2>Best-selling products</h2><span>Paid units</span></div>
      <Table headers={['Product','Units','Merchandise gross']} rows={(data?.best??[]).map(row=>[row._id,row.units,money(row.sales,currency)])}/></section>,
    quick:<section className="panel form-panel"><h2>Quick actions</h2><div className="admin-controls"><Link className="a-button primary" to="/products/new"><Plus size={15}/> Create product</Link><Link className="a-button" to="/orders">Review orders</Link><Link className="a-button" to="/content">Open content studio</Link><Link className="a-button" to="/inventory"><Package size={15}/> Adjust stock</Link></div></section>,
    activity:<section className="panel form-panel"><h2>Administrative activity</h2><ul className="activity-list">{(activity.data??[]).slice(0,5).map((event,i)=><li key={i}><strong>{event.action} · {event.target}</strong><small>{event.actor} · {date(event.createdAt)}</small></li>)}</ul>
      {!activity.data?.length&&<p>Store updates appear here.</p>}<Link className="table-link" to="/audit-logs">Audit log <ArrowRight size={15}/></Link></section>
  };
  return <>
    <Heading title={analytics?'Analytics':'Overview'} detail={analytics?'Compare sales, customers, inventory, and payment results.':`Welcome, ${operator.data?.name??'operator'}. ${renderDate}.`}
      action={<button className="a-button" onClick={()=>downloadCsv('auren-'+measure,[['Period',label,...(comparison?['Previous']:[])],...trend.map((point,i)=>[point.day,point.amount,...(comparison?[prior?.[i]?.amount]:[])])])}><Download size={16}/> Export report</button>}/>
    <div className="report-band"><div><p className="demo-note">{isDemoStore?'Demonstration analytics · local store records':'Store performance'}</p><small>Conversion unavailable without visitor events.</small></div>
      <div className="admin-controls"><label>Period<select value={days} onChange={event=>setDays(Number(event.target.value))}>{[7,30,90,365].map(value=><option key={value} value={value}>Last {value} days</option>)}</select></label>
        <label>Currency<select value={currency} onChange={event=>setCurrency(event.target.value as Currency)}><option>PKR</option><option>USD</option></select></label>
        <label>Comparison<select value={comparison?'prior':'off'} onChange={event=>setComparison(event.target.value==='prior')}><option value="off">This period</option><option value="prior">Previous period</option></select></label></div>
    </div>
    {report.isPending?<Notice text="Loading report…"/>:report.isError?<Notice error={report.error} onRetry={()=>report.refetch()}/>:data&&<>
      <div className="metrics">
        <Metric title="Gross revenue" value={money(data.grossSales,currency)} note="Paid merchandise before discounts" change={delta(data.grossSales,previous.data?.grossSales)}/>
        <Metric title="Net sales" value={money(data.netSales,currency)} note="Paid merchandise after discounts" change={delta(data.netSales,previous.data?.netSales)} trend={series(data,days,0,interval,'netSales').map(point=>point.amount)}/>
        <Metric title="Total orders" value={String(data.totalOrders)} note="Orders placed in this period" change={delta(data.totalOrders,previous.data?.totalOrders)} trend={series(data,days,0,interval,'orders').map(point=>point.amount)}/>
        <Metric title="Avg. order value" value={money(data.average,currency)} note="Net sales per paid order" change={delta(data.average,previous.data?.average)}/>
        <Metric title="Paying customers" value={String(data.buyers)} note="Distinct buyers with paid orders" change={delta(data.buyers,previous.data?.buyers)}/>
        <Metric title="Repeat customer rate" value={data.buyers?percent(data.repeatBuyers,data.buyers)+'%':'—'} note="Multiple paid orders in this period"/>
        <Metric title="Refund rate" value={data.totalOrders?percent(data.refunds,data.totalOrders)+'%':'—'} note={data.refunds+' refunded orders'}/>
        <Metric title="Low-stock variants" value={String(data.lowStockCount)} note="Five units or fewer"/>
      </div>
      {analytics?<><div className="overview-grid">{trendPanel}{statusPanel}</div>
        <div className="overview-grid"><DetailChart title="Sales by primary collection" data={data.collections} format={value=>money(value,currency)}/>
          <DetailChart title="Sales by product" data={data.best.map(row=>({name:row._id,value:row.sales}))} format={value=>money(value,currency)}/></div>
        <div className="overview-grid"><DetailChart title="Payment methods" pie data={data.paymentMethods}/><DetailChart title="Customer acquisition" data={data.customers.map(row=>({name:date(row._id),value:row.newCustomers}))}/></div>
        <div className="overview-grid"><section className="panel form-panel"><h2>Inventory performance</h2>
          <p>{data.inventoryUnits} units available · {money(data.inventoryValue,currency)} retail stock value · {data.outOfStock} out-of-stock variants</p></section>
          <section className="panel form-panel"><h2>Discount and refund activity</h2><p>{data.discountedOrders} discounted paid orders · {money(data.discounts,currency)} discounts · {data.refunds} refunded orders</p><p>{data.repeatBuyers} buyers placed multiple paid orders during this period.</p></section></div>
        </>:<>
          <div className="widget-actions"><button className="a-button" aria-pressed={arrange} onClick={()=>setArrange(!arrange)}>{arrange?'Done arranging':'Arrange widgets'}</button>
            {arrange&&<button className="a-button" onClick={()=>setWidgetOrder([...baseWidgets])}>Restore widget order</button>}</div>
          <div className="dashboard-widgets">{widgetList.map((key,index)=><div key={key} className={'widget widget-'+key}>
            {arrange&&<div className="widget-actions"><strong>{captions[key]}</strong><button className="a-icon" aria-label={'Move '+captions[key]+' up'} disabled={!index} onClick={()=>move(index,-1)}><ArrowUp size={15}/></button><button className="a-icon" aria-label={'Move '+captions[key]+' down'} disabled={index===widgetList.length-1} onClick={()=>move(index,1)}><ArrowDown size={15}/></button></div>}
            {content[key]}</div>)}</div></>}
    </>}
  </>;
}
