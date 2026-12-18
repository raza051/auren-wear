import { useState,type FormEvent } from 'react';
import { useLocation } from 'react-router-dom';
import { useQuery,useQueryClient } from '@tanstack/react-query';
import { ContentStudio } from './content-studio';
import { MediaLibrary } from './media';
import { type Content,type Settings } from '../shared/contracts';
import { defaultWorkspaceSettings,type WorkspaceSettings } from '../shared/admin-contracts';
import { api } from '../services/client';
import { isDemoStore } from '../services/store-mode';
import { Heading,Notice } from './ui';

const put=(path:string,body:unknown)=>api(path,{method:'PUT',body});
function SettingsForm({data}:{data:Settings&{workspace?:(WorkspaceSettings&{statusEmails?:boolean;notificationRecipients?:string[]})}}){
  const [status,setStatus]=useState(''),[error,setError]=useState(''),[busy,setBusy]=useState(false);
  const client=useQueryClient();
  async function save(e:FormEvent<HTMLFormElement>){
    e.preventDefault();setBusy(true);setStatus('');setError('');
    const values=new FormData(e.currentTarget);
    const get=(key:string)=>String(values.get(key)||'');
    const amount=(key:string)=>Math.round(Number(get(key))*100);
    const payload={brand:get('brand'),tagline:get('tagline'),contactEmail:get('contactEmail'),instagram:get('instagram'),defaultCurrency:get('defaultCurrency'),enabledCurrencies:values.getAll('currency'),cod:values.has('cod'),stripe:values.has('stripe'),taxBps:amount('tax'),shipping:{PKR:amount('shipPKR'),USD:amount('shipUSD')},freeShipping:{PKR:amount('freePKR'),USD:amount('freeUSD')},deliveryEstimate:get('deliveryEstimate'),policies:{shipping:get('shippingPolicy'),privacy:get('privacyPolicy'),terms:get('termsPolicy')},
      workspace:{businessName:get('businessName'),city:get('businessCity'),notificationEmail:get('notificationEmail'),emailSender:get('emailSender'),orderDigest:values.has('orderDigest'),lowStockDigest:values.has('lowStockDigest'),sessionMinutes:Number(get('sessionMinutes')),requireMfa:values.has('requireMfa'),...(!isDemoStore?{statusEmails:values.has('statusEmails'),notificationRecipients:get('notificationRecipients').split(',').map(value=>value.trim()).filter(Boolean)}:{})}};
    try{await put('/admin/settings',payload);await client.invalidateQueries({queryKey:['admin','settings']});setStatus('Store settings saved.');}
    catch(e){setError((e as Error).message);}finally{setBusy(false);}
  }
  const workspace=data.workspace??{...defaultWorkspaceSettings,statusEmails:false,notificationRecipients:[]};
  return <form className="admin-form" onSubmit={save}><section className="panel form-panel"><h2>Brand and contact</h2><div className="admin-fields">
    <label>Brand name<input name="brand" defaultValue={data.brand} required/></label><label>Tagline<input name="tagline" defaultValue={data.tagline} required/></label><label>Contact email<input type="email" name="contactEmail" defaultValue={data.contactEmail} required/></label><label>Instagram URL<input type="url" name="instagram" defaultValue={data.instagram}/></label>
  </div></section>
    <section className="panel form-panel"><h2>Currency and delivery</h2><div className="admin-fields">
      <label>Default currency<select name="defaultCurrency" defaultValue={data.defaultCurrency}><option>PKR</option><option>USD</option></select></label><fieldset className="a-fieldset"><legend>Enabled currencies</legend>{(['PKR','USD'] as const).map(c=><label className="check" key={c}><input type="checkbox" name="currency" value={c} defaultChecked={data.enabledCurrencies.includes(c)}/> {c}</label>)}</fieldset>
      {(['PKR','USD'] as const).map(c=><div className="admin-fields" key={c}><label>Shipping ({c})<input type="number" step=".01" min="0" name={'ship'+c} defaultValue={data.shipping[c]/100} required/></label><label>Free shipping threshold ({c})<input type="number" step=".01" min=".01" name={'free'+c} defaultValue={data.freeShipping[c]/100} required/></label></div>)}
      <label>Tax (%)<input type="number" step=".01" min="0" max="100" name="tax" defaultValue={data.taxBps/100} required/></label><label>Delivery estimate<input name="deliveryEstimate" defaultValue={data.deliveryEstimate} required/></label>
      <label className="check"><input type="checkbox" name="cod" defaultChecked={data.cod}/> Enable cash on delivery</label><label className="check"><input type="checkbox" name="stripe" defaultChecked={data.stripe}/> Save card payment preference</label>
    </div></section>
    <section className="panel form-panel"><h2>Business and notification preferences</h2><div className="admin-fields">
      <label>Business name<input name="businessName" defaultValue={workspace.businessName} maxLength={120} required/></label>
      <label>Business city<input name="businessCity" defaultValue={workspace.city} maxLength={90} required/></label>
      <label>Notification email<input name="notificationEmail" type="email" defaultValue={workspace.notificationEmail}/></label>
      {!isDemoStore&&<><label>Additional order email recipients<input name="notificationRecipients" defaultValue={workspace.notificationRecipients?.join(', ')} placeholder="Separate addresses with commas"/></label><label className="check"><input type="checkbox" name="statusEmails" defaultChecked={workspace.statusEmails}/> Send customer order status emails</label></>}
      <label>Email sender label<input name="emailSender" maxLength={100} defaultValue={workspace.emailSender}/></label>
      <label className="check"><input name="orderDigest" type="checkbox" defaultChecked={workspace.orderDigest}/> Order digest preference</label>
      <label className="check"><input name="lowStockDigest" type="checkbox" defaultChecked={workspace.lowStockDigest}/> Low-stock digest preference</label>
    </div><p className="demo-note">{isDemoStore?'Email delivery requires a connected service. Preferences are browser-local.':'Transactional email delivery uses the sender configured in Firebase.'}</p></section>
    <section className="panel form-panel"><h2>Account and security preferences</h2><div className="admin-fields">
      <label>Preferred session duration (minutes)<input type="number" name="sessionMinutes" min={15} max={720} step={1} required defaultValue={workspace.sessionMinutes}/></label>
      <label className="check"><input name="requireMfa" type="checkbox" defaultChecked={workspace.requireMfa}/> Require MFA when server access is enabled</label>
    </div><p className="demo-note">These are policy previews for future server enforcement.</p></section>
    <section className="panel form-panel"><h2>Store policies</h2><div className="admin-fields">{([['shipping','Shipping and returns'],['privacy','Privacy policy'],['terms','Terms and conditions']] as const).map(([key,label])=><label className="wide" key={key}>{label}<textarea name={key+'Policy'} defaultValue={data.policies[key]} required maxLength={5000}/></label>)}</div></section>
    {error&&<Notice error={error}/>} {status&&<Notice text={status}/>}<button className="a-button primary" disabled={busy}>{busy?'Saving…':'Save settings'}</button>
  </form>;
}
function Resource({path}:{path:'settings'|'content'}){
  const query=useQuery({queryKey:['admin',path],queryFn:()=>api<Content|Settings>('/admin/'+path)});
  return <><Heading title={path==='content'?'Content':'Settings'} detail={path==='content'?'Edit and publish the storefront campaign and lookbook.':'Configure the brand, payment methods and policies.'}/>
  {query.isPending?<Notice/>:query.isError?<Notice error={query.error} onRetry={()=>query.refetch()}/>:path==='content'?<ContentStudio data={query.data as Content}/>:<SettingsForm data={query.data as Settings}/>}</>;
}
export default function Studio(){
  const {pathname}=useLocation();
  return pathname==='/media'?<MediaLibrary/>:<Resource key={pathname} path={pathname==='/content'?'content':'settings'}/>;
}
