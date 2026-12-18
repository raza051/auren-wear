import { useState, type FormEvent } from 'react';
import { Link, useLocation, useParams } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowUpRight, Download, Plus } from 'lucide-react';
import { money, statuses, type CustomerOrder } from '../shared/contracts';
import type { AdminCoupon } from '../shared/admin-contracts';
import { api, patch, post } from '../services/client';
import { isDemoStore } from '../services/store-mode';
import { Badge, date, Heading, Modal, Notice, Table } from './ui';
import { downloadCsv, localTime, matchesTerm, useAllRecords } from './records';

type Review={_id:string;product:string;name:string;rating:number;title:string;body:string;status:string;demo?:boolean;response?:string};
type Order=CustomerOrder&{notes:string[]; confirmationDelivery?:string; orderNotes?:string};

function Orders(){
  const records=useAllRecords<Order>('orders');
  const [search,setSearch]=useState(''),[status,setStatus]=useState(''),[payment,setPayment]=useState('');
  const [start,setStart]=useState(''),[end,setEnd]=useState('');
  const rows=(records.data??[]).filter(order=>
    matchesTerm(search,order.number,order.address.name,order.email,order.tracking)&&(!status||order.status===status)&&(!payment||order.paymentStatus===payment)&&
    (!start||order.createdAt.slice(0,10)>=start)&&(!end||order.createdAt.slice(0,10)<=end));
  return <><Heading title="Orders" detail="Manage fulfillment, delivery tracking, and payment status."
    action={<button className="a-button" onClick={()=>downloadCsv('auren-orders',[['Order','Customer','Date','Total (minor units)','Currency','Fulfillment','Payment'],...rows.map(order=>[order.number,order.address.name,order.createdAt,order.total,order.currency,order.status,order.paymentStatus])])}><Download size={16}/> Export CSV</button>}/>
    <div className="tab-strip" aria-label="Order statuses"><button className="a-button" aria-pressed={!status} onClick={()=>setStatus('')}>All orders</button>
      {statuses.map(value=><button className="a-button" key={value} aria-pressed={value===status} onClick={()=>setStatus(value)}>{value[0].toUpperCase()+value.slice(1)}</button>)}</div>
    <div className="admin-controls"><label>Search orders<input type="search" value={search} onChange={event=>setSearch(event.target.value)} placeholder="Order, customer, or tracking"/></label>
      <label>Payment status<select value={payment} onChange={event=>setPayment(event.target.value)}><option value="">All payments</option>{['paid','unpaid','refunded'].map(value=><option key={value}>{value}</option>)}</select></label>
      <label>From (UTC)<input type="date" value={start} max={end||undefined} onChange={event=>setStart(event.target.value)}/></label><label>To (UTC)<input type="date" value={end} min={start||undefined} onChange={event=>setEnd(event.target.value)}/></label></div>
    {records.isPending?<Notice/>:records.isError?<Notice error={records.error} onRetry={()=>records.refetch()}/>:
      <Table headers={['Order','Customer','Date','Total','Fulfillment','Payment','Action']} rows={rows.map(order=>[
        <span className="mono">{order.number} {order.demo&&<Badge>Demo</Badge>}</span>,order.address.name,date(order.createdAt),money(order.total,order.currency),<Badge>{order.status}</Badge>,<Badge>{order.paymentStatus}</Badge>,
        <Link className="table-link" to={'/orders/'+order._id}>Open <ArrowUpRight size={14}/></Link>,
      ])}/>}
  </>;
}

const allowed:Record<string,string[]>={pending:['confirmed','cancelled'],confirmed:['processing','cancelled','refunded'],processing:['shipped','cancelled','refunded'],shipped:['delivered','refunded'],delivered:['refunded']};
type OrderChange = {status?:string;tracking?:FormDataEntryValue;note?:FormDataEntryValue;markPaid:boolean};

function OrderView(){
  const {id}=useParams();
  const query=useQuery({queryKey:['admin','orders',id],queryFn:()=>api<Order>('/admin/orders/'+id)});
  const [busy,setBusy]=useState(false),[error,setError]=useState(''),[message,setMessage]=useState(''),[pending,setPending]=useState<OrderChange>();
  const [documentType,setDocumentType]=useState<'Invoice'|'Packing slip'>();
  const client=useQueryClient();
  if(!query.data)return query.isPending?<Notice/>:<Notice error={query.error} onRetry={()=>query.refetch()}/>;
  const order=query.data;
  async function save(change:OrderChange){
    setBusy(true);setError('');setMessage('');
    try{
      await patch('/admin/orders/'+id,change);
      await Promise.all([client.invalidateQueries({queryKey:['admin','orders']}),client.invalidateQueries({queryKey:['admin','alerts']})]);
      setPending(undefined);setMessage(isDemoStore?'Demo order updated.':'Order updated.');
    }catch(error){setError((error as Error).message);}finally{setBusy(false);}
  }
  function submit(event:FormEvent<HTMLFormElement>){
    event.preventDefault();
    const data=new FormData(event.currentTarget),status=String(data.get('status')||'');
    const change:OrderChange={status:status||undefined,tracking:data.get('tracking')||undefined,note:data.get('note')||undefined,markPaid:data.has('markPaid')};
    if(['cancelled','refunded'].includes(status)||change.markPaid){setError('');setPending(change);}
    else void save(change);
  }
  return <><Heading title={order.number} detail={'Placed '+date(order.createdAt)+(order.demo?' · Demonstration order':'')} action={<Link className="a-button" to="/orders">All orders</Link>}/>
    {!isDemoStore&&<div className="row-buttons"><button className="a-button" onClick={()=>setDocumentType('Invoice')}>View invoice</button><button className="a-button" onClick={()=>setDocumentType('Packing slip')}>Packing slip</button></div>}
    <div className="section-layout">
      <section className="panel"><div className="panel-title"><h2>Order items</h2><Badge>{order.status}</Badge></div>
      <Table headers={['Product','SKU','Variant','Quantity','Amount']} rows={order.lines.map(line=>[
        <span className="product-cell">{line.media&&<img src={line.media} alt="" width="42" height="42"/>}<strong>{line.name}</strong></span>,
        <span className="mono">{line.sku}</span>,line.color+' / '+line.size,line.quantity,money(line.total,order.currency),
      ])}/>
      <dl className="order-totals">{([['Subtotal',order.subtotal],['Discount',order.discount],['Shipping',order.shipping],['Tax',order.tax],['Total',order.total]] as const).map(([label,value])=><div key={label}><dt>{label}</dt><dd>{money(value,order.currency)}</dd></div>)}</dl></section>
      <section className="panel form-panel"><h2>Customer and shipping</h2><p>{order.address.name}<br/>{order.email}<br/>{order.address.phone}</p>
        <p>{order.address.line1}<br/>{order.address.line2&&<>{order.address.line2}<br/></>}{order.address.city}, {order.address.region} {order.address.postalCode}<br/>{order.address.country}</p>
        <h2>Billing and payment</h2><p>{order.method==='cod'?'Cash on delivery':'Card payment'} · <Badge>{order.paymentStatus}</Badge></p>{order.confirmationDelivery&&<p>Confirmation email · <Badge>{order.confirmationDelivery}</Badge></p>}{order.orderNotes&&<p>Delivery notes: {order.orderNotes}</p>}
        <h2>Tracking</h2><p className="mono">{order.tracking??'Awaiting tracking reference'}</p></section>
    </div>
    <div className="section-layout"><section className="panel form-panel"><h2>{isDemoStore?'Update demo order':'Update order'}</h2>
      {order.confirmationDelivery==='ERROR'&&<button className="a-button" disabled={busy} onClick={async()=>{
        if (!window.confirm('Retry only after confirming the email provider rejected the previous attempt. Retry now?')) return;
        try { await post('/admin/email-retry',{ key:order._id+'-customer-confirmation',confirmedRejected:true });await query.refetch(); }
        catch(error){setError((error as Error).message);}
      }}>Retry rejected confirmation email</button>}
      <form className="admin-form" onSubmit={submit} key={order.status+order.paymentStatus+order.notes.length+order.tracking}>
        <label>Fulfillment status<select name="status" aria-label="Fulfillment status"><option value="">Keep {order.status}</option>
          {(allowed[order.status]||[]).filter(status=>status==='refunded'?isDemoStore&&order.paymentStatus==='paid':status==='cancelled'?order.method==='cod'&&order.paymentStatus==='unpaid':true)
            .map(status=><option key={status}>{status}</option>)}</select></label>
        <label>Tracking number<input name="tracking" defaultValue={order.tracking} maxLength={100}/></label>
        <label>Internal note<textarea name="note" maxLength={1000}/></label>
        {order.method==='cod'&&order.paymentStatus==='unpaid'&&order.status==='delivered'&&<label className="check"><input type="checkbox" name="markPaid"/> {isDemoStore?'Record demo COD payment':'Record cash collected'}</label>}
        {error&&!pending&&<Notice error={error}/>} {message&&<Notice text={message}/>}<button className="a-button primary" disabled={busy}>Save changes</button>
      </form></section>
      <section className="panel form-panel"><h2>Order timeline</h2><ol className="order-timeline">{order.history.map((entry,i)=><li key={i}><Badge>{entry.status}</Badge><span>{date(entry.at)}</span></li>)}</ol>
        <h2>Internal notes</h2>{order.notes.length?<ul className="activity-list">{order.notes.map((note,i)=><li key={i}>{note}</li>)}</ul>:<p>No notes yet.</p>}</section></div>
    {pending&&<Modal title={isDemoStore?'Confirm simulated order update':'Confirm order update'} close={()=>setPending(undefined)}>
      <p>{!isDemoStore?(pending.status==='cancelled'?'This cancels the order and restores eligible inventory.':'Confirm that cash was collected.') : pending.status==='refunded'?'A simulated refund updates the local order record.':pending.status==='cancelled'?'This cancels the browser-local demo order.':'This records simulated cash collection.'}</p>
      {error&&<Notice error={error}/>}<button className="a-button danger" disabled={busy} onClick={()=>void save(pending)}>{isDemoStore?'Confirm demo update':'Confirm update'}</button></Modal>}
    {documentType&&<Modal title={documentType} close={()=>setDocumentType(undefined)}>
      <article className="order-print-document"><h2>AUREN WEAR</h2><h3>{documentType} · {order.number}</h3>
        <p>{order.address.name}<br/>{order.address.line1}<br/>{order.address.line2&&<>{order.address.line2}<br/></>}
          {order.address.city}, {order.address.region} {order.address.postalCode}<br/>{order.address.phone}</p>
        <Table headers={documentType==='Invoice'?['Product','SKU','Variant','Quantity','Amount']:['Product','SKU','Variant','Quantity']}
          rows={order.lines.map(line=>[line.name,line.sku,line.size+' / '+line.color,line.quantity,...(documentType==='Invoice'?[money(line.total,order.currency)]:[])])}/>
        {documentType==='Invoice'&&<p>Order total {money(order.total,order.currency)} · Payment {order.paymentStatus}</p>}
      </article>
      <button className="a-button" onClick={()=>window.print()}>Print {documentType.toLowerCase()}</button>
    </Modal>}
  </>;
}

function Discounts(){
  const query=useAllRecords<AdminCoupon>('coupons');
  const client=useQueryClient();
  const [edit,setEdit]=useState<Partial<AdminCoupon>>(),[fixed,setFixed]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState('');
  function open(value:Partial<AdminCoupon>){setEdit(value);setFixed(Boolean(value.fixed));setError('');}
  async function submit(event:FormEvent<HTMLFormElement>){
    event.preventDefault();setBusy(true);setError('');
    const values=new FormData(event.currentTarget);
    const datetime=(key:string)=>values.get(key)?new Date(String(values.get(key))).toISOString():null;
    const slugs=(key:string)=>String(values.get(key)??'').split(/[ ,]+/).filter(Boolean);
    const amount=(key:string)=>Math.round(Number(values.get(key))*100);
    const data={code:values.get('code'),percent:fixed?0:Number(values.get('amount')),fixed:fixed?amount('amount'):0,currency:values.get('currency'),
      minimum:amount('minimum'),usageLimit:Number(values.get('limit'))||null,startsAt:datetime('startsAt'),expiresAt:datetime('expiresAt'),
      products:slugs('products'),collections:slugs('collections'),active:values.has('active')};
    try{
      await api('/admin/coupons'+(edit?._id?'/'+edit._id:''),{method:edit?._id?'PUT':'POST',body:data});
      await client.invalidateQueries({queryKey:['admin','coupons']});setEdit(undefined);
    }catch(error){setError((error as Error).message);}finally{setBusy(false);}
  }
  return <><Heading title="Discounts" detail="Schedule local checkout codes with product and order rules." action={<button className="a-button primary" onClick={()=>open({active:true})}><Plus size={16}/> New code</button>}/>
    {query.isPending?<Notice/>:query.isError?<Notice error={query.error}/>:<Table headers={['Code','Value','Minimum','Limit','Status','Expires','Actions']} rows={query.data.map(row=>[
      <span className="mono">{row.code}</span>,row.fixed?money(row.fixed,row.currency):row.percent+'%',row.minimum?money(row.minimum,row.currency):'—',row.usageLimit??'Unlimited',
      <Badge>{!row.active?'Inactive':row.expiresAt&&Date.parse(row.expiresAt)<=Date.now()?'Expired':row.startsAt&&Date.parse(row.startsAt)>Date.now()?'Scheduled':'Active'}</Badge>,
      date(row.expiresAt??undefined),<button className="a-button" onClick={()=>open(row)}>Edit</button>,
    ])}/>}
    {edit&&<Modal title={edit._id?'Edit discount':'New discount'} close={()=>setEdit(undefined)}><form className="admin-form" onSubmit={submit}>
      <div className="admin-fields"><label>Code<input name="code" required maxLength={32} defaultValue={edit.code}/></label><label>Discount type<select value={fixed?'fixed':'percent'} onChange={event=>setFixed(event.target.value==='fixed')}><option value="percent">Percentage</option><option value="fixed">Fixed amount</option></select></label>
        <label>{fixed?'Amount':'Percentage'}<input key={String(fixed)} name="amount" type="number" min={fixed ? .01 : 1} max={fixed ? 1000000 : 90} step={fixed ? .01 : 1} required defaultValue={fixed ? (edit.fixed??0)/100 : edit.percent||10}/></label>
        <label>Currency for fixed amount<select name="currency" defaultValue={edit.currency??'PKR'}><option>PKR</option><option>USD</option></select></label>
        <label>Minimum order amount<input name="minimum" type="number" min={0} step=".01" defaultValue={(edit.minimum??0)/100}/></label>
        <label>Usage limit<input name="limit" type="number" min={1} step={1} defaultValue={edit.usageLimit??''}/></label>
        <label>Start (local time)<input name="startsAt" type="datetime-local" defaultValue={localTime(edit.startsAt??'')}/></label>
        <label>Expiry (local time)<input name="expiresAt" type="datetime-local" defaultValue={localTime(edit.expiresAt??'')}/></label>
        <label>Product slugs, optional<input name="products" defaultValue={edit.products?.join(', ')}/></label>
        <label>Collection slugs, optional<input name="collections" defaultValue={edit.collections?.join(', ')}/></label>
      </div><label className="check"><input name="active" type="checkbox" defaultChecked={edit.active}/> Active</label>
      {error&&<Notice error={error}/>}<button className="a-button primary" disabled={busy}>Save discount</button></form></Modal>}
  </>;
}

function Reviews(){
  const query=useAllRecords<Review>('reviews');
  const client=useQueryClient();
  const [search,setSearch]=useState(''),[status,setStatus]=useState(''),[rating,setRating]=useState('');
  const [open,setOpen]=useState<Review>(),[error,setError]=useState(''),[busy,setBusy]=useState(false);
  const reviews=query.data??[];
  const rows=reviews.filter(row=>matchesTerm(search,row.name,row.title,row.body)&&(!status||status===row.status)&&(!rating||Number(rating)===row.rating));
  async function save(event:FormEvent<HTMLFormElement>){
    event.preventDefault();setBusy(true);setError('');
    try{await patch('/admin/reviews/'+open?._id,Object.fromEntries(new FormData(event.currentTarget)));await client.invalidateQueries({queryKey:['admin','reviews']});setOpen(undefined);}
    catch(error){setError((error as Error).message);}finally{setBusy(false);}
  }
  return <><Heading title="Reviews" detail="Moderate and respond to customer reviews."/>{isDemoStore&&<p className="demo-note">Reviews here belong to simulated storefront activity.</p>}
    <div className="metrics">{['pending','approved','rejected'].map(status=><article key={status}><div>{status}</div><strong>{reviews.filter(review=>review.status===status).length}</strong></article>)}
      <article><div>Average rating</div><strong>{reviews.length?(reviews.reduce((sum,review)=>sum+review.rating,0)/reviews.length).toFixed(1):'—'}</strong></article></div>
    <div className="admin-controls"><label>Search reviews<input type="search" value={search} onChange={event=>setSearch(event.target.value)}/></label>
      <label>Status<select value={status} onChange={event=>setStatus(event.target.value)}><option value="">All statuses</option>{['pending','approved','rejected'].map(value=><option key={value}>{value}</option>)}</select></label>
      <label>Rating<select value={rating} onChange={event=>setRating(event.target.value)}><option value="">Any rating</option>{[5,4,3,2,1].map(value=><option key={value}>{value}</option>)}</select></label></div>
    {query.isPending?<Notice/>:query.isError?<Notice error={query.error}/>:<Table headers={['Review','Customer','Rating','Status','Action']} rows={rows.map(row=>[
      <div className="review-cell"><strong>{row.title}</strong> {row.demo&&<Badge>Demo</Badge>}<p>{row.body}</p></div>,row.name,row.rating+' / 5',<Badge>{row.status}</Badge>,
      <button className="a-button" onClick={()=>{setError('');setOpen(row);}}>Moderate</button>,
    ])}/>}
    {open&&<Modal title="Moderate review" close={()=>setOpen(undefined)}><form className="admin-form" onSubmit={save}><p>{open.body}</p>
      <label>Status<select name="status" defaultValue={open.status}>{['pending','approved','rejected'].map(value=><option key={value}>{value}</option>)}</select></label>
      <label>Admin response<textarea name="response" maxLength={1500} defaultValue={open.response}/></label>
      {error&&<Notice error={error}/>}<button className="a-button primary" disabled={busy}>Save moderation</button></form></Modal>}
  </>;
}

type Entry={_id:string;createdAt:string;name?:string;email?:string;actor?:string;action?:string;resource?:string;target?:string;product?:string;subject?:string;message?:string};
const lists={
  newsletter:{title:'Newsletter',detail:'Subscriptions from the storefront.',headers:['Email','Subscribed'],cells:(row:Entry)=>[row.email,date(row.createdAt)]},
  'audit-logs':{title:'Audit log',detail:'Administrative actions and their responsible operators.',headers:['Timestamp','Actor','Action','Resource','Target'],cells:(row:Entry)=>[new Date(row.createdAt).toLocaleString(),row.actor,row.action,row.resource,row.target]},
  notifications:{title:'Release signups',detail:'Product-specific release subscriptions.',headers:['Email','Product ID','Subscribed'],cells:(row:Entry)=>[row.email,row.product,date(row.createdAt)]},
  messages:{title:'Contact messages',detail:'Messages received from the storefront.',headers:['Name','Email','Subject','Message','Received'],cells:(row:Entry)=>[row.name,row.email,row.subject,row.message,date(row.createdAt)]},
};
function RecordList({resource,embed=false}:{resource:keyof typeof lists;embed?:boolean}){
  const query=useAllRecords<Entry>(resource),config=lists[resource];
  const [term,setTerm]=useState(''),[resourceFilter,setResourceFilter]=useState('');
  const rows=(query.data??[]).filter(row=>matchesTerm(term,row.name,row.email,row.actor,row.action,row.resource,row.target,row.subject,row.message)&&(!resourceFilter||row.resource===resourceFilter));
  return <>{embed?<h2>{config.title}</h2>:<Heading title={config.title} detail={config.detail}/>}
    <div className="admin-controls"><label>Search {config.title.toLowerCase()}<input type="search" value={term} onChange={event=>setTerm(event.target.value)}/></label>
      {resource==='audit-logs'&&<label>Resource<select value={resourceFilter} onChange={event=>setResourceFilter(event.target.value)}><option value="">All resources</option>
        {[...new Set(query.data?.map(row=>row.resource))].filter(Boolean).map(value=><option key={value}>{value}</option>)}</select></label>}</div>
    {query.isPending?<Notice/>:query.isError?<Notice error={query.error}/>:<Table headers={config.headers} rows={rows.map(config.cells)}/>}</>;
}
export default function Operations(){
  const {pathname}=useLocation();
  if(pathname==='/orders')return <Orders/>;
  if(pathname.startsWith('/orders/'))return <OrderView/>;
  if(pathname==='/discounts')return <Discounts/>;
  if(pathname==='/reviews')return <Reviews/>;
  if(pathname==='/newsletter')return <><RecordList resource="newsletter"/><section className="panel form-panel"><RecordList resource="notifications" embed/></section><section className="panel form-panel"><RecordList resource="messages" embed/></section></>;
  return <RecordList resource="audit-logs"/>;
}
