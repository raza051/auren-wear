import { isDemoStore } from '../services/store-mode';
import { useState, type FormEvent } from 'react';
import { Link, useLocation, useParams } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowUpRight, Download, Plus } from 'lucide-react';
import { approvedAppearance, appearanceInput, staffRoles, type AdminCampaign, type AdminCustomer, type AppearanceDraft, type CustomerSummary, type DemoStaff } from '../shared/admin-contracts';
import { money, type Collection, type Currency } from '../shared/contracts';
import { api, patch } from '../services/client';
import { Badge, Heading, Modal, Notice, Table, date } from './ui';
import { downloadCsv, localTime, matchesTerm, useAllRecords } from './records';

const moneyList = (spending: CustomerSummary['spending'], divide = 1) => Object.entries(spending)
  .map(([currency, value]) => money(Math.round(value / Math.max(divide, 1)), currency as Currency)).join(' · ') || '—';

function Customers() {
  const records = useAllRecords<CustomerSummary>('customers');
  const [search, setSearch] = useState('');
  const [segment, setSegment] = useState('');
  const rows = (records.data ?? []).filter(row => matchesTerm(search,row.name,row.email) && (!segment || row.segment === segment));
  const headers = ['Customer','Email','Account','Joined','Orders','Total spending','Last purchase','Segment'];
  return <><Heading title="Customers" detail="Purchase history, customer activation, and store relationships."
    action={<button className="a-button" onClick={()=>downloadCsv('auren-customers',[headers,...rows.map(row=>[row.name,row.email,row.verified?'Verified':'Pending',row.createdAt,row.orders,moneyList(row.spending),row.lastPurchase,row.segment])])}><Download size={16}/> Export CSV</button>}/>
    <div className="admin-controls"><label>Search customers<input type="search" value={search} onChange={event=>setSearch(event.target.value)}/></label>
      <label>Segment<select value={segment} onChange={event=>setSegment(event.target.value)}><option value="">All customers</option><option>New</option><option>Buyer</option><option>Returning</option></select></label></div>
    {records.isPending ? <Notice/> : records.isError ? <Notice error={records.error} onRetry={()=>records.refetch()}/> :
      <Table headers={headers} rows={rows.map(row=>[<Link className="table-link" to={'/customers/'+row._id}>{row.name}</Link>,row.email,<Badge>{row.verified?'Verified':'Pending'}</Badge>,date(row.createdAt),row.orders,moneyList(row.spending),date(row.lastPurchase),<Badge>{row.segment}</Badge>])}/>}
  </>;
}

function CustomerProfile() {
  const { id } = useParams();
  const query = useQuery({queryKey:['admin','customers',id],queryFn:()=>api<AdminCustomer>('/admin/customers/'+id)});
  const client = useQueryClient();
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  if (!query.data) return query.isPending ? <Notice/> : <Notice error={query.error} onRetry={()=>query.refetch()}/>;
  const person=query.data;
  async function addNote(event:FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form=event.currentTarget;
    setBusy(true);setError('');
    try {
      const next=await patch<AdminCustomer>('/admin/customers/'+id,{body:new FormData(form).get('note')});
      client.setQueryData(['admin','customers',id],next);form.reset();
    } catch(error){setError((error as Error).message);} finally {setBusy(false);}
  }
  return <>
    <Heading title={person.name} detail={person.email+(isDemoStore?' · Local demo customer':'')} action={<Link className="a-button" to="/customers">All customers</Link>}/>
    <div className="metrics">
      <article><div>Orders</div><strong>{person.orders}</strong></article><article><div>Total spending</div><strong>{moneyList(person.spending)}</strong></article>
      <article><div>Average paid order</div><strong>{Object.entries(person.spending).map(([currency, amount])=>{
        const paid=person.purchases.filter(order=>order.currency===currency&&order.paymentStatus==='paid'&&!['cancelled','refunded'].includes(order.status));
        return money(Math.round(amount/Math.max(paid.length,1)),currency as Currency);
      }).join(' · ')||'—'}</strong></article>
      <article><div>Last purchase</div><strong>{date(person.lastPurchase)}</strong></article>
    </div>
    <div className="section-layout"><section className="panel"><div className="panel-title"><h2>Purchase history</h2><Badge>{person.segment}</Badge></div>
      <Table headers={['Order','Date','Total','Status']} rows={person.purchases.map(order=>[<Link to={'/orders/'+order._id}>{order.number}</Link>,date(order.createdAt),money(order.total,order.currency),<Badge>{order.status}</Badge>])}/></section>
      <section className="panel form-panel"><h2>Customer activity</h2><ul className="order-timeline"><li>Account created<span>{date(person.createdAt)}</span></li>{person.purchases.slice(0,4).map(order=><li key={order._id}>Order {order.number}<span>{date(order.createdAt)}</span></li>)}</ul>
        <h2>Saved addresses</h2>{person.addresses.length?person.addresses.map((address,i)=><p key={i}>{address.line1}<br/>{address.city}, {address.country}</p>):<p>None saved.</p>}
        <h2>Wishlist</h2>{person.wishlist.length?<ul>{person.wishlist.map(item=><li key={item.slug}><a href={'/product/'+item.slug}>{item.name}</a></li>)}</ul>:<p>None saved.</p>}</section></div>
    <section className="panel form-panel"><h2>Internal notes</h2><ul className="activity-list">{person.notes.map((note,i)=><li key={i}><span>{note.body}<small>{note.actor} · {date(note.at)}</small></span></li>)}</ul>
      <form className="admin-form" onSubmit={addNote}><label>New note<textarea name="note" required maxLength={1000}/></label>{error&&<Notice error={error}/>}<button className="a-button primary" disabled={busy}>Save note</button></form></section>
  </>;
}

function Marketing() {
  const query=useQuery({queryKey:['admin','marketing'],queryFn:()=>api<{items:AdminCampaign[];subscribers:number;releaseSignups:number}>('/admin/marketing')});
  const client=useQueryClient();
  const [editing,setEditing]=useState<Partial<AdminCampaign>>();
  const [error,setError]=useState('');
  const [busy,setBusy]=useState(false);
  async function save(event:FormEvent<HTMLFormElement>){
    event.preventDefault();
    const {name,kind,copy,scheduledAt}=Object.fromEntries(new FormData(event.currentTarget));
    setError('');setBusy(true);
    try{
      await api('/admin/marketing'+(editing?._id?'/'+editing._id:''),{method:editing?._id?'PUT':'POST',body:{name,kind,copy,scheduledAt:scheduledAt?new Date(String(scheduledAt)).toISOString():null}});
      await client.invalidateQueries({queryKey:['admin','marketing']});setEditing(undefined);
    }catch(error){setError((error as Error).message);}finally{setBusy(false);}
  }
  return <><Heading title="Marketing" detail="Prepare and save campaign drafts." action={<button className="a-button primary" onClick={()=>{setError('');setEditing({});}}><Plus size={16}/> New campaign</button>}/>
    <p className="demo-note">{isDemoStore?'Campaign scheduling is simulated. Messages stay in this browser.':'Campaign scheduling records the proposed send time. Marketing delivery is unavailable.'}</p>
    {query.isPending?<Notice/>:query.isError?<Notice error={query.error}/>:<>
      <div className="metrics"><article><div>Campaigns</div><strong>{query.data.items.length}</strong></article><article><div>Newsletter subscribers</div><strong>{query.data.subscribers}</strong></article><article><div>Release signups</div><strong>{query.data.releaseSignups}</strong></article></div>
      <div className="admin-cards">{query.data.items.map(row=><article key={row._id} className="panel admin-card-copy"><Badge>{row.scheduledAt?(Date.parse(row.scheduledAt)>Date.now()?'Scheduled':(isDemoStore?'Ready for demo':'Ready for review')):'Draft'}</Badge><h2>{row.name}</h2><p>{row.kind} · {row.scheduledAt?date(row.scheduledAt):'Unscheduled'}</p><p>{row.copy}</p><button className="a-button" onClick={()=>{setError('');setEditing(row);}}>Edit campaign</button></article>)}</div>{!query.data.items.length&&<Notice text="Create a campaign to preview its schedule."/>}</>}
    {editing&&<Modal title={editing._id?'Edit campaign':'New campaign'} close={()=>setEditing(undefined)}><form className="admin-form" onSubmit={save}>
      <label>Name<input name="name" required maxLength={120} defaultValue={editing.name}/></label>
      <label>Campaign type<select name="kind" defaultValue={editing.kind}><option>Seasonal</option><option>Limited drop</option><option>Newsletter</option><option>Announcement</option></select></label>
      <label>Campaign copy<textarea name="copy" required maxLength={500} defaultValue={editing.copy}/></label>
      <label>Schedule (local time)<input name="scheduledAt" type="datetime-local" defaultValue={localTime(editing.scheduledAt??'')}/></label>
      {error&&<Notice error={error}/>}<button className="a-button primary" disabled={busy}>Save campaign</button></form></Modal>}
  </>;
}

function AppearanceForm({initial}:{initial:AppearanceDraft}) {
  const [draft,setDraft]=useState(initial),[saved,setSaved]=useState(initial),[pending,setPending]=useState<AppearanceDraft>();
  const [error,setError]=useState(''),[busy,setBusy]=useState(false),[published,setPublished]=useState(false),[confirmCopy,setConfirmCopy]=useState(false);
  const collections=useAllRecords<Collection>('collections');
  const change=<T extends keyof AppearanceDraft>(key:T,value:AppearanceDraft[T])=>setDraft(current=>({...current,[key]:value}));
  const dirty=JSON.stringify(saved)!==JSON.stringify(draft);
  async function save(){
    if(!pending)return;
    setError('');setBusy(true);
    try{
      const next=await api<AppearanceDraft>('/admin/appearance',{method:'PUT',body:pending});
      setDraft(next);setSaved(next);setPending(undefined);
    }catch(error){setError((error as Error).message);}finally{setBusy(false);}
  }
  async function publishCopy(){
    setBusy(true);setError('');
    try {
      await api('/admin/appearance/publish',{method:'POST',body:{wordmark:draft.wordmark,announcement:draft.announcement}});
      setPublished(true);setConfirmCopy(false);
    } catch(error){setError((error as Error).message);} finally {setBusy(false);}
  }
  return <div className="section-layout"><form className="admin-form panel form-panel" onSubmit={event=>{event.preventDefault();const result=appearanceInput.safeParse(draft);if(result.success){setError('');setPending(result.data);}else setError(result.error.issues[0].message);}}>
    <h2>Theme preview settings</h2>
    <div className="admin-fields">{(['background','foreground','accent'] as const).map(field=><label key={field}>{field[0].toUpperCase()+field.slice(1)}<input type="color" value={draft[field]} onChange={event=>change(field,event.target.value)}/></label>)}
      <label>Wordmark<input value={draft.wordmark} required maxLength={60} onChange={event=>change('wordmark',event.target.value)}/></label>
      <label>Logo asset reference<input value={draft.logo} onChange={event=>change('logo',event.target.value)}/></label>
      <label>Heading style<select value={draft.type} onChange={event=>change('type',event.target.value as AppearanceDraft['type'])}><option>Editorial</option><option>Studio</option></select></label>
      <label>Announcement<input value={draft.announcement} required onChange={event=>change('announcement',event.target.value)}/></label>
      <label>Featured collection<select value={draft.featuredCollection} onChange={event=>change('featuredCollection',event.target.value)}><option value="">Use current selection</option>{collections.data?.map(row=><option key={row.slug} value={row.slug}>{row.name}</option>)}</select></label>
      <label>Motion preference<select value={draft.motion} onChange={event=>change('motion',event.target.value as AppearanceDraft['motion'])}><option>Full</option><option>Reduced</option></select></label>
      {([['showAnnouncement','Show announcement'],['showFeatured','Show featured collection'],['preloader','Show preloader']] as const).map(([key,label])=><label key={key} className="check"><input type="checkbox" checked={draft[key]} onChange={event=>change(key,event.target.checked)}/>{label}</label>)}
    </div>
    {error&&!pending&&<Notice error={error}/>}
    <div className="admin-form-actions"><button className="a-button primary" disabled={!dirty}>Save preview settings</button><button type="button" className="a-button" onClick={()=>setDraft({...approvedAppearance})}>Reset to approved defaults</button></div>
    <p className="demo-note">{dirty?'Unsaved preview changes.':'Preview settings saved in this browser.'}</p>
  </form>
  <section className="panel form-panel"><h2>Appearance preview</h2><div className="preview-card" style={{background:draft.background,color:draft.foreground}}>
    {draft.showAnnouncement&&<small>{draft.announcement}</small>}
    {draft.logo&&/^\/media\/|^data:image\/(?:jpeg|png|webp);base64,|^https:\/\/res\.cloudinary\.com\//.test(draft.logo)&&<img src={draft.logo} alt="Logo preview"/>}
    <h2 style={{fontFamily:draft.type==='Editorial'?'Georgia, serif':'var(--body)'}}>{draft.wordmark}</h2>
    {draft.showFeatured&&<span style={{display:'inline-block',padding:'.45rem .6rem',background:draft.accent,color:'#111'}}>{collections.data?.find(row=>row.slug===draft.featuredCollection)?.name??'Featured collection'}</span>}
    <div className="widget-actions"><span>{draft.preloader?'Intro enabled':'Intro disabled'}</span><span>{draft.motion} motion</span></div>
  </div><p className="demo-note">Color, logo, layout, and motion controls apply to this preview. You can publish the wordmark and announcement explicitly.</p>
    <div className="widget-actions"><button type="button" className="a-button" onClick={()=>{setError('');setPublished(false);setConfirmCopy(true);}}>Publish wordmark and announcement</button><a className="table-link" href="/">Open storefront <ArrowUpRight size={16}/></a></div>
    {published&&<Notice text="Wordmark and announcement published in this browser."/>}</section>
  {pending&&<Modal title="Save appearance preview?" close={()=>setPending(undefined)}><p>This stores the configuration for this demo preview.</p>{error&&<Notice error={error}/>}<button className="a-button primary" onClick={()=>void save()} disabled={busy}>Confirm save</button></Modal>}
  {confirmCopy&&<Modal title="Publish storefront copy?" close={()=>setConfirmCopy(false)}><p>The storefront wordmark and announcement bar will update in this browser.</p>
    {error&&<Notice error={error}/>}<button className="a-button primary" onClick={()=>void publishCopy()} disabled={busy}>Confirm publish</button></Modal>}
  </div>;
}

function Appearance(){
  const query=useQuery({queryKey:['admin','appearance'],queryFn:()=>api<AppearanceDraft>('/admin/appearance')});
  return <><Heading title="Appearance" detail="Preview controlled brand, typography, and motion settings."/>
    {query.isPending?<Notice/>:query.isError?<Notice error={query.error}/>:<AppearanceForm initial={query.data}/>}</>;
}

const permissionPreview:Record<(typeof staffRoles)[number],string> = {
  'Super Admin':'Workspace administration, settings, and staff',
  'Store Manager':'Commerce, growth, and storefront operations',
  'Product Manager':'Products, collections, media, and inventory',
  'Order Manager':'Orders, fulfillment, and inventory',
  'Marketing Manager':'Campaigns, discounts, and content',
  'Customer Support':'Customers, messages, orders, and reviews',
};

function Staff(){
  const query=useQuery({queryKey:['admin','staff'],queryFn:()=>api<(DemoStaff&{owner?:boolean;status?:string})[]>('/admin/staff')});
  const activity=useAllRecords<{resource:string;action:string;target:string;createdAt:string}>('audit-logs');
  const client=useQueryClient();
  const [editing,setEditing]=useState<Partial<DemoStaff>>();
  const [error,setError]=useState(''),[busy,setBusy]=useState(false);
  async function save(event:FormEvent<HTMLFormElement>){
    event.preventDefault();setBusy(true);setError('');
    try{
      await api('/admin/staff'+(editing?._id?'/'+editing._id:''),{method:editing?._id?'PUT':'POST',body:Object.fromEntries(new FormData(event.currentTarget))});
      await Promise.all([client.invalidateQueries({queryKey:['admin','staff']}),client.invalidateQueries({queryKey:['admin','audit-logs']})]);setEditing(undefined);
    }catch(error){setError((error as Error).message);}finally{setBusy(false);}
  }
  return <><Heading title="Staff" detail={isDemoStore?'Preview team invitations and permission assignments.':'Invite and manage authorized staff.'} action={<button className="a-button primary" onClick={()=>{setEditing({role:'Store Manager'});setError('');}}><Plus size={16}/> {isDemoStore?'Invite demo staff':'Invite staff'}</button>}/>
    {isDemoStore&&<p className="demo-note">Role previews are illustrative. Invitations stay in this browser.</p>}
    {query.isPending?<Notice/>:query.isError?<Notice error={query.error}/>:<Table headers={['Staff member','Role','Permission preview','Status','Actions']} rows={query.data.map(person=>[
      <span><strong>{person.name}</strong><br/>{person.email}</span>,person.role,permissionPreview[person.role],<Badge>{person.status??(person.owner?'Demo operator':'Demo invitation')}</Badge>,
      person.owner?'—':isDemoStore?<button className="a-button" onClick={()=>{setEditing(person);setError('');}}>Change role</button>:person.status==='Active'?<button className="a-button" disabled={busy} onClick={async()=>{
        if(!window.confirm('Revoke this administrator’s access?'))return;
        try { await api('/admin/staff/'+person._id,{method:'DELETE'});await query.refetch(); }
        catch(error){setError((error as Error).message);}
      }}>Revoke access</button>:'—',
    ])}/>}
    <section className="form-panel panel"><h2>Staff activity</h2><ul className="activity-list">{(activity.data??[]).filter(row=>row.resource==='staff').slice(0,6).map((row,i)=><li key={i}><strong>{row.action} · {row.target}</strong><span>{date(row.createdAt)}</span></li>)}</ul>{!activity.data?.some(row=>row.resource==='staff')&&<p>Staff changes appear here.</p>}</section>
    {editing&&<Modal title={isDemoStore?(editing._id?'Change demo role':'Invite demo staff'):'Invite staff'} close={()=>setEditing(undefined)}><form className="admin-form" onSubmit={save}>
      <label>Name<input name="name" defaultValue={editing.name} required/></label><label>Email<input name="email" type="email" defaultValue={editing.email} placeholder="name@aurenwear.example" required/></label>
      <label>Role<select name="role" value={editing.role} onChange={event=>setEditing({...editing,role:event.target.value as DemoStaff['role']})}>{staffRoles.filter(role=>isDemoStore||role!=='Super Admin').map(role=><option key={role}>{role}</option>)}</select></label>
      {editing.role&&<p>{permissionPreview[editing.role]}</p>}{error&&<Notice error={error}/>}<button className="a-button primary" disabled={busy}>{isDemoStore?'Save demo assignment':'Send invitation'}</button></form></Modal>}
  </>;
}

export default function Workspaces(){
  const {pathname}=useLocation();
  if(pathname==='/customers')return <Customers/>;
  if(pathname.startsWith('/customers/'))return <CustomerProfile/>;
  if(pathname==='/marketing')return <Marketing/>;
  if(pathname==='/appearance')return <Appearance/>;
  return <Staff/>;
}
