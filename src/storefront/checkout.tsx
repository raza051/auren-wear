import { useRef,useState,type FormEvent } from 'react';
import { Link,useLocation,useNavigate,useSearchParams } from 'react-router-dom';
import { useQuery,useQueryClient } from '@tanstack/react-query';
import { ArrowUpRight,Check,LockKeyhole,Package } from 'lucide-react';
import { checkoutInput,money,type Address,type CustomerOrder,type Currency,type Quote } from '../shared/contracts';
import { api,post } from '../services/client';
import { isDemoStore } from '../services/store-mode';
import { useBag,useCurrency,useSettings,useUser,type BagItem } from './data';
import { BagLines } from './App';
import { AddressFields,PageHeader,readAddress,Status,TextLink } from './ui';

function Summary({quote,currency,total}:{quote?:Quote;currency:Currency;total:number}){
  return <dl className="summary"><div><dt>Subtotal</dt><dd>{money(quote?.subtotal??total,currency)}</dd></div><div><dt>Discount</dt><dd>{quote?money(quote.discount,currency):'—'}</dd></div><div><dt>Shipping</dt><dd>{quote?money(quote.shipping,currency):'Calculated at checkout'}</dd></div><div><dt>Tax</dt><dd>{quote?money(quote.tax,currency):'—'}</dd></div><div><dt>Total</dt><dd>{money(quote?.total??total,currency)}</dd></div></dl>;
}
const attemptKey='aw-checkout-attempt-v5';
async function checkoutAttempt(intent:object) {
  const bytes=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify(intent)));
  const fingerprint=Array.from(new Uint8Array(bytes),byte=>byte.toString(16).padStart(2,'0')).join('');
  try {
    const saved=JSON.parse(sessionStorage.getItem(attemptKey) ?? 'null') as { fingerprint:string; id:string } | null;
    if (saved?.fingerprint===fingerprint) return saved.id;
    const id=crypto.randomUUID();
    sessionStorage.setItem(attemptKey,JSON.stringify({fingerprint,id}));
    return id;
  } catch { return crypto.randomUUID(); }
}
function CheckoutForm({rows,currency}:{rows:BagItem[];currency:Currency}){
  const user=useUser(),client=useQueryClient();
  const [country,setCountry]=useState<'PK'|'US'>(currency==='USD'?'US':'PK');
  const [saved,setSaved]=useState('');
  const [coupon,setCoupon]=useState(''),[applied,setApplied]=useState('');
  const [method,setMethod]=useState<'cod'|'stripe'|undefined>();
  const [addressVersion,setAddressVersion]=useState(0);
  const [error,setError]=useState(''),[busy,setBusy]=useState(false);
  const submitting=useRef(false);
  const navigate=useNavigate();
  const settings=useSettings().data;
  const addresses=useQuery({queryKey:['addresses'],queryFn:()=>api<{_id:string;details:Address}[]>('/account/addresses'),enabled:!!user.data});
  const payments=useQuery({queryKey:['payment-methods'],queryFn:()=>api<{cod:boolean;stripe:boolean;configured?:boolean;checkoutEnabled?:boolean}>('/payments')});
  const options=[...(country==='PK'&&payments.data?.cod?['cod' as const]:[]),...(payments.data?.stripe?['stripe' as const]:[])];
  const selected=options.includes(method||'cod')?method||'cod':options[0];
  const items=rows.map(({variantId,quantity})=>({variantId,quantity}));
  const current=addresses.data?.find(a=>a._id===saved)?.details;
  const quote=useQuery({queryKey:['quote',items,currency,country,applied],queryFn:()=>post<Quote>('/checkout/quote',{items,currency,country,coupon:applied||undefined}),
    enabled:payments.data?.checkoutEnabled!==false&&payments.data?.configured!==false&&payments.isSuccess});
  const total=rows.reduce((sum,item)=>sum+(item.price||0)*item.quantity,0);
  async function submit(event:FormEvent<HTMLFormElement>){
    event.preventDefault();if(submitting.current||!selected||!quote.data)return;
    submitting.current=true;setError('');setBusy(true);
    const form=new FormData(event.currentTarget);
    const base={items,currency,address:readAddress(form),email:form.get('email'),method:selected,coupon:applied||undefined,
      shippingMethod:'standard',orderNotes:String(form.get('orderNotes') ?? '')};
    try{
      const requestId=await checkoutAttempt(base);
      const parsed=checkoutInput.safeParse({...base,requestId});
      if(!parsed.success){setError(parsed.error.issues.map(i=>i.message).join('. '));return;}
      const response=await post<{order:CustomerOrder;paymentUrl?:string}>('/checkout',parsed.data);
      client.setQueryData(['order-confirmation',response.order.number],response.order);
      try { sessionStorage.removeItem(attemptKey); } catch { /* The saved receipt remains available. */ }
      await Promise.all(['bag','product','products','orders','wishlist-products'].map(key=>client.invalidateQueries({queryKey:[key]})));
      if(response.paymentUrl){location.assign(response.paymentUrl);return;}
      navigate('/order-success?order='+encodeURIComponent(response.order.number),{replace:true});
    }catch(e){setError((e as Error).message);}finally{submitting.current=false;setBusy(false);}
  }
  return <div className="checkout-grid section-pad">
    <form className="checkout-form" onSubmit={submit} onChange={event=>{
      const target:EventTarget=event.target;if(target instanceof HTMLSelectElement&&target.name==='country')setCountry(target.value as 'PK'|'US');
    }}>
      <h2>Contact</h2><label>Email address<input type="email" name="email" key={user.data?.email||'guest'} defaultValue={user.data?.email} required autoComplete="email"/></label>
      <h2>Shipping address</h2>
      {!!addresses.data?.length&&<label>Use a saved address<select value={saved} onChange={e=>{setSaved(e.target.value);setAddressVersion(addressVersion+1);setCountry(addresses.data?.find(a=>a._id===e.target.value)?.details.country||(currency==='USD'?'US':'PK'));}}><option value="">Enter a new address</option>{addresses.data.map(a=><option key={a._id} value={a._id}>{a.details.line1}, {a.details.city}</option>)}</select></label>}
      <AddressFields key={addressVersion} value={current||{country}}/>
      <h2>Delivery</h2><p className="outlined-note">Standard delivery {country==='PK'&&settings?.deliveryEstimate?' · '+settings.deliveryEstimate:''}</p>
      {!isDemoStore&&<label>Delivery notes <small>(optional)</small><textarea name="orderNotes" maxLength={600}/></label>}
      <h2>Payment</h2>{isDemoStore&&<p className="demo-notice" role="note">Demo checkout. Use sample details. This order will remain in your browser.</p>}
      {payments.isError?<Status error={payments.error} retry={()=>payments.refetch()}/>:payments.isPending?<p>Loading payment methods…</p>:payments.data?.checkoutEnabled===false?<p className="form-error">Online checkout is not accepting orders yet.</p>:payments.data?.configured===false?<p className="form-error">Online checkout is unavailable until secure store services are configured.</p>:!options.length?<p className="form-error">No payment method is available for this destination.</p>:options.map(option=><label className="radio" key={option}><input type="radio" name="payment" checked={selected===option} onChange={()=>setMethod(option)}/> {option==='cod'?'Cash on delivery':'Card test checkout'}</label>)}
      {error&&<p className="form-error" role="alert">{error}</p>}
      <button disabled={busy||quote.isPending||quote.isError||!selected} className="button button-lime"><LockKeyhole size={17}/>{busy?'Placing order…':selected==='stripe'?'Continue to Stripe':isDemoStore?'Place demo order':'Place order'}</button>
    </form>
    <aside className="checkout-aside"><h2>Order summary</h2><ul className="checkout-items">{rows.map(item=><li key={item.variantId}>{item.media&&<img src={item.media} alt="" width="60" height="62"/>}<span>{item.name}<small>{item.color} / {item.size} × {item.quantity}</small></span><strong>{money((item.price||0)*item.quantity,currency)}</strong></li>)}</ul>
    <form className="coupon" onSubmit={event=>{event.preventDefault();setApplied(coupon.trim().toUpperCase());}}>
      <label>Discount code<input value={coupon} maxLength={32} onChange={e=>setCoupon(e.target.value)} placeholder="Enter code"/></label><button className="button button-outline">Apply</button>
    </form>
    {applied&&<p>Code: {applied} <button className="underlined" onClick={()=>{setApplied('');setCoupon('');}}>Remove</button></p>}
    {quote.isError&&<Status error={quote.error} retry={()=>quote.refetch()}/>}
    <Summary quote={quote.data} currency={currency} total={total}/></aside>
  </div>;
}
function Track(){
  const [params]=useSearchParams();
  const [order,setOrder]=useState<Pick<CustomerOrder,'number'|'status'|'tracking'|'paymentStatus'|'history'|'demo'>>(),[error,setError]=useState(''),[busy,setBusy]=useState(false);
  const [sample,setSample]=useState({number:(params.get('number') ?? '').slice(0,28),email:''});
  async function track(e:FormEvent<HTMLFormElement>){
    e.preventDefault();const form=new FormData(e.currentTarget);setBusy(true);setError('');setOrder(undefined);
    try{setOrder(await post('/orders/track',{number:String(form.get('number')).trim().toUpperCase(),email:form.get('email')}));}
    catch(e){setError((e as Error).message);}finally{setBusy(false);}
  }
  return <><PageHeader title="TRACK YOUR ORDER."/><div className="section-pad narrow">
    {isDemoStore&&<button className="button button-outline" type="button" onClick={async()=>{try{setSample(await api('/orders/demo'));}catch(e){setError((e as Error).message);}}}>Use a sample order</button>}<form className="stack-form" onSubmit={track}><label>Order number<input name="number" required placeholder="AW-…" maxLength={28} value={sample.number} onChange={e=>setSample({...sample,number:e.target.value})}/></label><label>Order email<input name="email" required type="email" autoComplete="email" value={sample.email} onChange={e=>setSample({...sample,email:e.target.value})}/></label><button className="button button-lime" disabled={busy}>{busy?'Tracking…':'Track order'} <ArrowUpRight size={17}/></button></form>
    {error&&<p className="form-error" role="alert">{error}</p>}
    {order&&<div className="outlined-note"><h2>{order.number}</h2>{order.demo&&<p className="demo-notice">Simulated order</p>}<p>Fulfillment: {order.status}</p><p>Payment: {order.paymentStatus}</p>{order.tracking&&<p>Tracking number: {order.tracking}</p>}<ul>{order.history.map((entry,i)=><li key={entry.at+i}>{entry.status} · {new Date(entry.at).toLocaleDateString()}</li>)}</ul></div>}
  </div></>;
}
function Success(){
  const [params]=useSearchParams(),number=params.get('order')||'';
  const order=useQuery({queryKey:['order-confirmation',number],queryFn:()=>api<CustomerOrder>('/orders/'+encodeURIComponent(number)),enabled:!!number,refetchInterval:query=>query.state.data?.status==='pending'?4000:false});
  const pending=order.data?.status==='pending',cancelled=order.data?.status==='cancelled';
  const title=cancelled?'ORDER CANCELLED.':isDemoStore?(pending?'PAYMENT PENDING.':'DEMO ORDER RECEIPT.'):order.data?'ORDER CONFIRMED.':'ORDER RECEIPT.';
  return <><PageHeader title={title}/><section className="section-pad narrow">
    {!number?<Status text="Enter your order details to check fulfillment."/>:order.isPending?<Status text="Retrieving your order…"/>:order.isError?<Status error={order.error} retry={()=>order.refetch()}/>:order.data&&<div className="receipt"><div className="receipt-icon">{pending||cancelled?<Package size={26}/>:<Check size={26}/>}</div><h2>{order.data.number}</h2><p>{cancelled?'This order will not ship.':isDemoStore?(pending?'Your demo payment is pending.':'Your simulated order has been saved in this browser. No payment was collected.'):'Your order has been placed. Pay when it arrives.'}</p>
    {!isDemoStore&&!cancelled&&<p>{order.data.emailConfirmation==='queued'?'A confirmation email is queued for '+order.data.email+'.':'Confirmation email is unavailable. Save your order number to track the shipment.'}</p>}
    <p>Payment: {order.data.paymentStatus} · Fulfillment: {order.data.status}</p><Summary quote={order.data} currency={order.data.currency} total={order.data.total}/></div>}
    <TextLink to={'/track-order'+(number?'?number='+encodeURIComponent(number):'')}>Track your order</TextLink><TextLink to="/shop">Continue shopping</TextLink>
  </section></>;
}
export default function Checkout(){
  const {pathname}=useLocation(),currency=useCurrency(),bag=useBag();
  const rows=(bag.data||[]).filter(i=>i.currency===currency);
  if(pathname==='/track-order')return <Track/>;
  if(pathname==='/order-success')return <Success/>;
  if(pathname==='/checkout')return <><meta name="robots" content="noindex,nofollow"/><PageHeader title="CHECKOUT."/>{bag.isError?<Status error={bag.error} retry={()=>bag.refetch()}/>:bag.isPending?<Status text="Loading your bag…"/>:rows.length?<CheckoutForm key={currency} rows={rows} currency={currency}/>:<section className="section-pad"><Status text={'Your bag has no '+currency+' items.'}/><TextLink to="/cart">View your bag</TextLink></section>}</>;
  return <><meta name="robots" content="noindex,nofollow"/><PageHeader title="YOUR BAG."/><section className="section-pad checkout-grid"><BagLines/><aside className="checkout-aside"><h2>Summary</h2><Summary currency={currency} total={rows.reduce((n,i)=>n+(i.price||0)*i.quantity,0)}/>{bag.data?.some(i=>i.currency!==currency)&&<p>Checkout uses {currency}. Switch currency in the footer to purchase the other items in your bag.</p>}{rows.length>0?<Link className="button button-lime" to="/checkout">Checkout <ArrowUpRight size={16}/></Link>:<TextLink to="/shop">Continue shopping</TextLink>}</aside></section></>;
}
