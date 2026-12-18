import { useEffect,useState,type FormEvent } from 'react';
import { Link,Navigate,useLocation,useNavigate,useParams,useSearchParams } from 'react-router-dom';
import { useQuery,useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { ArrowUpRight } from 'lucide-react';
import { loginInput,money,type Address,type CustomerOrder,type User } from '../shared/contracts';
import { api,patch,post,remove } from '../services/client';
import { isDemoStore,isConnectedStore } from '../services/store-mode';
import { useCommerce,useUser } from './data';
import { AddressFields,Dialog,PageHeader,readAddress,Status,TextLink } from './ui';

const titles:Record<string,string>={'/login':'SIGN IN.','/register':'CREATE ACCOUNT.','/forgot-password':'FORGOT PASSWORD.','/reset-password':'RESET PASSWORD.'};
function Identity(){
  const {pathname}=useLocation(),[params]=useSearchParams();
  const [message,setMessage]=useState(''),[error,setError]=useState(''),[busy,setBusy]=useState(false);
  const form=useForm<{email:string;password:string}>({resolver:zodResolver(loginInput)});
  const navigate=useNavigate(),commerce=useCommerce(),verify=params.get('verify')||(params.get('mode')==='verifyEmail'?params.get('oobCode'):null);
  useEffect(()=>{
    if(pathname!=='/login'||!verify)return;
    post('/auth/verify-email',{token:verify}).then(()=>setMessage('Email verified. You can sign in.'),e=>setError(e.message));
    history.replaceState(null,'','/login');
  },[pathname,verify]);
  async function run(data:unknown){
    setBusy(true);setError('');setMessage('');
    try{
      const page=pathname.slice(1);
      if(page==='login'||page==='register'){
        const user=await post<User>('/auth/'+page,data);
        await commerce.refreshIdentity(user);navigate('/account',{replace:true});
        return;
      }
      await post('/auth/'+page,data);
      setMessage(page==='forgot-password'?'If the account exists, a reset link has been requested.':'Password changed. You can sign in.');
    }catch(e){setError((e as Error).message);}
    finally{setBusy(false);}
  }
  return <><PageHeader title={titles[pathname]}/><section className="section-pad narrow">
    {pathname==='/login'?<form className="stack-form" onSubmit={form.handleSubmit(data=>run(data))}>
    <label>Email<input type="email" autoComplete="email" required {...form.register('email')}/>{form.formState.errors.email&&<small className="form-error">{form.formState.errors.email.message}</small>}</label>
    <label>Password<input type="password" autoComplete="current-password" required {...form.register('password')}/></label><button disabled={busy} className="button button-lime">{busy?'Signing in…':'Sign in'} <ArrowUpRight size={17}/></button>
    </form>:<form className="stack-form" onSubmit={e=>{
      e.preventDefault();const d=Object.fromEntries(new FormData(e.currentTarget));
      void run(pathname==='/reset-password'?{password:d.password,token:params.get('token')||params.get('oobCode')}:d);
    }}>
      {pathname==='/register'&&<label>Full name<input name="name" required minLength={2} maxLength={100} autoComplete="name"/></label>}
      {pathname!=='/reset-password'&&<label>Email<input type="email" name="email" required autoComplete="email"/></label>}
      {pathname!=='/forgot-password'&&<label>New password<input type="password" name="password" required minLength={10} maxLength={72} autoComplete="new-password"/></label>}
      <button disabled={busy} className="button button-lime">{busy?'Please wait…':pathname==='/register'?'Create account':pathname==='/forgot-password'?'Send reset link':'Reset password'} <ArrowUpRight size={17}/></button>
    </form>}
    {error&&<p className="form-error" role="alert">{error}</p>}{message&&<p className="outlined-note" role="status">{message}</p>}
    {isDemoStore&&<p className="demo-notice">Demo account. Use sample details and a password you use only here.</p>}<div className="account-links">{pathname==='/login'?<><TextLink to="/register">Create an account</TextLink><TextLink to="/forgot-password">Forgot password?</TextLink>{isDemoStore&&<button className="button button-outline" disabled={busy} onClick={async()=>{try{const user=await post<User>('/auth/demo-login',{role:'customer'});await commerce.refreshIdentity(user);navigate('/account');}catch(e){setError((e as Error).message);}}}>Use demo account</button>}</>:<TextLink to="/login">Back to sign in</TextLink>}</div>
  </section></>;
}
function Orders(){
  const [page,setPage]=useState(1);
  const query=useQuery({queryKey:['orders',page],queryFn:()=>api<CustomerOrder[]>('/orders?limit=12&page='+page)});
  if(query.isPending)return <Status text="Loading your orders…"/>;
  if(query.isError)return <Status error={query.error} retry={()=>query.refetch()}/>;
  return <><h2>Order history</h2>{isDemoStore&&<p className="demo-notice">Orders and fulfillment shown here are simulated.</p>}{!query.data.length?<p>No orders on this page.</p>:<div className="order-list">{query.data.map(o=><Link to={'/account/orders/'+o.number} key={o._id}><strong>{o.number}</strong><span>{new Date(o.createdAt).toLocaleDateString()}</span><span>{o.status}</span><strong>{money(o.total,o.currency)}</strong><ArrowUpRight size={16}/></Link>)}</div>}{(page>1||query.data.length===12)&&<div className="pagination"><button className="button button-outline" disabled={page===1} onClick={()=>setPage(page-1)}>Previous</button><button className="button button-outline" disabled={query.data.length<12} onClick={()=>setPage(page+1)}>Next</button></div>}</>;
}
function OrderDetail(){
  const {number=''}=useParams();
  const query=useQuery({queryKey:['order',number],queryFn:()=>api<CustomerOrder>('/orders/'+encodeURIComponent(number))});
  const [product,setProduct]=useState<{productId:string;name:string}>(),[error,setError]=useState(''),[message,setMessage]=useState(''),[busy,setBusy]=useState(false);
  if(query.isPending)return <Status/>;
  if(query.isError)return <Status error={query.error} retry={()=>query.refetch()}/>;
  const order=query.data;
  return <><TextLink to="/account/orders">All orders</TextLink><h2>{order.number}</h2>{order.demo&&<p className="demo-notice">Simulated order</p>}<p>{order.status} · Payment {order.paymentStatus}</p>{order.tracking&&<p>Tracking: {order.tracking}</p>}<div className="order-list">{order.lines.map(line=><div key={line.sku}><strong>{line.name}</strong><span>{line.color} / {line.size} × {line.quantity}</span><strong>{money(line.total,order.currency)}</strong>{order.status==='delivered'&&<button className="button button-outline" onClick={()=>{setError('');setProduct(line);}}>Write review</button>}</div>)}</div><p>Total: {money(order.total,order.currency)}</p>{message&&<p role="status">{message}</p>}
    {product&&<Dialog title={'Review '+product.name} onClose={()=>setProduct(undefined)}><form className="stack-form" onSubmit={async e=>{
      e.preventDefault();setBusy(true);const form=new FormData(e.currentTarget);
      try{await post('/reviews',{productId:product.productId,rating:Number(form.get('rating')),title:form.get('title'),body:form.get('body')});setProduct(undefined);setMessage(isDemoStore?'Demo review saved for moderation.':'Review submitted for moderation.');}catch(e){setError((e as Error).message);}finally{setBusy(false);}
    }}><label>Rating<select name="rating">{[5,4,3,2,1].map(n=><option key={n}>{n}</option>)}</select></label><label>Title<input name="title" required maxLength={80}/></label><label>Review<textarea name="body" required maxLength={1600}/></label>{error&&<p className="form-error" role="alert">{error}</p>}<button className="button button-lime" disabled={busy}>Submit review</button></form></Dialog>}</>;
}
function Addresses(){
  const client=useQueryClient(),[editing,setEditing]=useState<{_id?:string;details?:Address}>(),[error,setError]=useState(''),[busy,setBusy]=useState(false);
  const query=useQuery({queryKey:['addresses'],queryFn:()=>api<{_id:string;details:Address}[]>('/account/addresses')});
  async function save(e:FormEvent<HTMLFormElement>){
    e.preventDefault();setError('');setBusy(true);const value=readAddress(new FormData(e.currentTarget));
    try{
      if(editing?._id) await patch('/account/addresses/'+editing._id,value);else await post('/account/addresses',value);
      setEditing(undefined);await client.invalidateQueries({queryKey:['addresses']});
    }catch(e){setError((e as Error).message);}finally{setBusy(false);}
  }
  return <><h2>Saved addresses</h2>{query.isPending?<Status/>:query.isError?<Status error={query.error} retry={()=>query.refetch()}/>:query.data.length?<div className="address-grid">{query.data.map(({_id,details})=><article className="outlined-note" key={_id}><h3>{details.name}</h3><p>{details.line1}{details.line2&&', '+details.line2}<br/>{details.city}, {details.region} {details.postalCode}<br/>{details.country}</p><button className="button button-outline" disabled={busy} onClick={()=>{setError('');setEditing({_id,details});}}>Edit</button> <button className="underlined" disabled={busy} onClick={async()=>{
    if(!confirm('Remove this saved address?'))return;
    setBusy(true);try{await remove('/account/addresses/'+_id);await client.invalidateQueries({queryKey:['addresses']});}catch(e){setError((e as Error).message);}finally{setBusy(false);}
  }}>Remove</button></article>)}</div>:<p>No saved addresses.</p>}
  {!editing&&error&&<p className="form-error" role="alert">{error}</p>}<button className="button button-lime" onClick={()=>{setError('');setEditing({});}}>Add an address</button>
  {editing&&<Dialog title={editing._id?'Edit address':'Add an address'} onClose={()=>setEditing(undefined)}><form onSubmit={save}><AddressFields value={editing.details}/>{error&&<p className="form-error" role="alert">{error}</p>}<button className="button button-lime" disabled={busy}>Save address</button></form></Dialog>}</>;
}
function Profile({user}:{user:User}){
  const [message,setMessage]=useState(''),[busy,setBusy]=useState(false);
  const client=useQueryClient(),navigate=useNavigate(),commerce=useCommerce();
  async function accountAction(path:string,confirmation:string) {
    setBusy(true);setMessage('');
    try { await post(path);await client.invalidateQueries({queryKey:['user']});setMessage(confirmation); }
    catch(error){setMessage((error as Error).message);}finally{setBusy(false);}
  }
  async function submit(e:FormEvent<HTMLFormElement>,password=false){
    e.preventDefault();setMessage('');setBusy(true);
    const data=Object.fromEntries(new FormData(e.currentTarget));
    try{
      if(password){await post('/account/password',data);await commerce.refreshIdentity();navigate('/login');}
      else{await patch('/account',data);await client.invalidateQueries({queryKey:['user']});setMessage('Profile saved.');}
    }catch(e){setMessage((e as Error).message);}finally{setBusy(false);}
  }
  return <><h2>Your profile</h2><p>{user.email} · {user.verified?'Verified email':'Email verification pending'}</p>
    {isConnectedStore&&!user.verified&&<div className="account-links"><button className="button button-outline" disabled={busy} onClick={()=>void accountAction('/auth/resend-verification','Verification email requested.')}>Resend verification email</button><button className="button button-outline" disabled={busy} onClick={()=>void accountAction('/auth/refresh-verification','Verification status refreshed.')}>Refresh verification</button></div>}
    <form className="stack-form" onSubmit={submit}><label>Name<input name="name" required defaultValue={user.name}/></label><button className="button button-outline" disabled={busy}>Save profile</button></form>
    <h2>Change password</h2><form className="stack-form" onSubmit={e=>void submit(e,true)}><label>Current password<input type="password" name="current" required autoComplete="current-password"/></label><label>New password<input type="password" name="password" required minLength={10} autoComplete="new-password"/></label><button disabled={busy} className="button button-outline">Update password</button></form>
    {isConnectedStore&&user.role==='customer'&&<><h2>Account preferences</h2><button className="button button-outline" disabled={busy||!user.verified} onClick={()=>void accountAction('/newsletter/unsubscribe','You are unsubscribed from the newsletter.')}>Unsubscribe from newsletter</button>
      <details><summary>Delete account</summary><form className="stack-form" onSubmit={async event=>{
        event.preventDefault();const body=Object.fromEntries(new FormData(event.currentTarget));setBusy(true);
        try { await api('/account',{method:'DELETE',body});await commerce.refreshIdentity();navigate('/login'); }
        catch(error){setMessage((error as Error).message);}finally{setBusy(false);}
      }}><label>Current password<input name="current" type="password" autoComplete="current-password" required/></label><button className="button button-outline" disabled={busy}>Permanently delete account</button></form></details></>}
    {message&&<p role="status">{message}</p>}{user.role==='admin'&&<p><a href="/admin/">Store operations <ArrowUpRight size={16}/></a></p>}</>;
}
function Dashboard(){
  const user=useUser(),{pathname}=useLocation(),{number}=useParams(),navigate=useNavigate(),commerce=useCommerce(),[error,setError]=useState('');
  if(user.isPending)return <Status text="Loading your account…"/>;
  if(user.isError){
    if('status' in user.error&&user.error.status===401)return <Navigate to="/login" replace/>;
    return <Status error={user.error} retry={()=>user.refetch()}/>;
  }
  return <><meta name="robots" content="noindex,nofollow"/><PageHeader title="YOUR ACCOUNT."/><section className="section-pad account-grid">
    <nav aria-label="Account navigation"><TextLink to="/account">Profile</TextLink><TextLink to="/account/orders">Orders</TextLink><TextLink to="/account/addresses">Saved addresses</TextLink><TextLink to="/wishlist">Wishlist</TextLink><button className="button button-outline" onClick={async()=>{try{await post('/auth/logout');await commerce.refreshIdentity();navigate('/login');}catch(e){setError((e as Error).message);}}}>Sign out</button>{error&&<p className="form-error">{error}</p>}</nav>
    <div>{number?<OrderDetail/>:pathname.endsWith('/orders')?<Orders/>:pathname.endsWith('/addresses')?<Addresses/>:<Profile user={user.data}/>}</div>
  </section></>;
}
export default function Account(){const {pathname}=useLocation();return <><meta name="robots" content="noindex,nofollow"/>{titles[pathname]?<Identity/>:<Dashboard/>}</>;}
