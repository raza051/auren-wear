import { useEffect, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { useQuery,useQueryClient } from '@tanstack/react-query';
import { ArrowUpRight, Plus } from 'lucide-react';
import { campaign, contentInput, mediaUrl, type Content } from '../shared/contracts';
import { api } from '../services/client';
import { isDemoStore,isIsolatedAdminDemo } from '../services/store-mode';
import { usePreference } from './preferences';
import { Modal, Notice } from './ui';

const fields=[['announcement','Announcement'],['edition','Campaign edition'],['heroTop','Hero headline, line one'],['heroBottom','Hero headline, line two'],['heroCopy','Hero supporting copy'],['heroMedia','Hero media URL'],['manifesto','Manifesto headline'],['manifestoMedia','Manifesto media URL'],['dropSlug','Limited-release product slug'],['dropMedia','Limited-release media URL'],['lookbookTitle','Lookbook headline'],['newsletterHeadline','Newsletter headline']] as const;

export function ContentStudio({data}:{data:Content}){
  const [stored,setStored]=usePreference<Content|null>('content-draft',null);
  const [draft,setDraft]=useState(isDemoStore?stored??data:data),[width,setWidth]=useState('Desktop');
  const [status,setStatus]=useState(''),[error,setError]=useState(''),[busy,setBusy]=useState(false);
  const [confirmPublish,setConfirmPublish]=useState(false);
  const client=useQueryClient();
  const [savedRemote,setSavedRemote]=useState<Content>();
  const remote=useQuery({queryKey:['admin','content','draft'],queryFn:()=>api<Content|null>('/admin/content/draft'),enabled:!isDemoStore,refetchOnWindowFocus:false});
  const dirty=JSON.stringify(draft)!==JSON.stringify(isDemoStore?stored??data:savedRemote??data);
  useEffect(()=>{
    if(remote.data){setSavedRemote(remote.data);setDraft(remote.data);}
  },[remote.data]);
  async function saveDraft(){
    setBusy(true);setError('');
    try{
      if(isDemoStore){setStored(draft);setStatus('Draft saved in this browser.');}
      else {
        const saved=await api<Content>('/admin/content/draft',{method:'PUT',body:draft});
        setSavedRemote(saved);setDraft(saved);setStatus('Draft saved.');
      }
    }catch(error){setError((error as Error).message);}finally{setBusy(false);}
  }
  useEffect(()=>{
    if(!dirty)return;
    const guard=(event:BeforeUnloadEvent)=>{event.preventDefault();};
    window.addEventListener('beforeunload',guard);return()=>window.removeEventListener('beforeunload',guard);
  },[dirty]);
  function updateLook(index:number,change: Partial<Content['lookbook'][number]>) {
    setDraft(current=>({...current,lookbook:current.lookbook.map((row,i)=>i===index?{...row,...change}:row)}));
  }
  function requestPublish(event:FormEvent<HTMLFormElement>){
    event.preventDefault();
    const result=contentInput.safeParse(draft);
    if(result.success){setError('');setConfirmPublish(true);}
    else setError(result.error.issues.map(item=>item.path.join(' ')+': '+item.message).join(' · '));
  }
  async function publish(){
    setStatus('');setError('');setBusy(true);
    try{
      const next=await api<Content>('/admin/content',{method:'PUT',body:draft});
      client.setQueryData(['admin','content'],next);setDraft(next);setStored(null);setSavedRemote(next);setConfirmPublish(false);
      setStatus(isIsolatedAdminDemo?'Campaign saved to the admin demo.':isDemoStore?'Campaign published to this browser’s storefront.':'Campaign published to the storefront.');
    }catch(error){setError((error as Error).message);}finally{setBusy(false);}
  }
  const frameClass='preview-device preview-'+width.toLowerCase();
  const originalHero = draft.heroMedia === campaign.heroMedia;
  return <div className="section-layout">
    <form className="admin-form" onSubmit={requestPublish}>
      <section className="panel form-panel"><h2>Campaign and homepage</h2><div className="admin-fields">{fields.map(([key,label])=><label key={key}>{label}<input name={key} value={draft[key]} onChange={event=>setDraft({...draft,[key]:event.target.value})} required/></label>)}</div></section>
      <section className="panel form-panel"><div className="panel-title"><h2>Shoppable lookbook</h2><button type="button" className="a-button" disabled={draft.lookbook.length>=10} onClick={()=>setDraft({...draft,lookbook:[...draft.lookbook,{image:'',alt:'',product:'',x:50,y:50}]})}><Plus size={15}/> Add look</button></div>
      {draft.lookbook.map((item,i)=><details key={i} className="variant-editor" open={i===0}><summary>{item.alt||'New look'}</summary><div className="admin-fields">
        <label>Image URL<input required value={item.image} onChange={event=>updateLook(i,{image:event.target.value})}/></label>
        <label>Image description<input required value={item.alt} onChange={event=>updateLook(i,{alt:event.target.value})}/></label>
        <label>Product slug<input required value={item.product} onChange={event=>updateLook(i,{product:event.target.value})}/></label>
        <label>Horizontal hotspot (%)<input type="number" min={3} max={97} required value={item.x} onChange={event=>updateLook(i,{x:Number(event.target.value)})}/></label>
        <label>Vertical hotspot (%)<input type="number" min={3} max={97} required value={item.y} onChange={event=>updateLook(i,{y:Number(event.target.value)})}/></label>
      </div><button type="button" className="a-button" disabled={draft.lookbook.length===1} onClick={()=>setDraft({...draft,lookbook:draft.lookbook.filter((_,index)=>index!==i)})}>Remove look</button></details>)}</section>
      {error&&!confirmPublish&&<Notice error={error}/>} {status&&<Notice text={status}/>}
      <div className="admin-form-actions">
        <button className="a-button primary">Publish content</button>
        <button type="button" className="a-button" disabled={!dirty||busy} onClick={()=>void saveDraft()}>Save draft</button>
        <button type="button" className="a-button" onClick={()=>{setDraft(structuredClone(campaign));setStatus('Defaults loaded into the preview.');}}>Restore defaults</button>
      </div><small className="demo-note">{dirty?'Unsaved edits':'No unsaved edits'}</small>
    </form>
    <aside className="panel form-panel content-preview"><h2>Storefront preview</h2><div className="tab-strip" aria-label="Preview device">{['Desktop','Tablet','Mobile'].map(device=><button type="button" key={device} className="a-button" aria-pressed={device===width} onClick={()=>setWidth(device)}>{device}</button>)}</div>
      <div className={frameClass}><p className="preview-announcement">{draft.announcement}</p><div className={'preview-hero'+(originalHero?' preview-hero-original':'')}>
        {mediaUrl.safeParse(draft.heroMedia).success&&<img src={originalHero?'/media/v2/hero-stage-960.webp':draft.heroMedia} alt="Campaign"/>}
        <strong className="preview-hero-upper">{draft.heroTop}</strong>
        {originalHero&&<img className="preview-hero-model" src="/media/v2/hero-figure-440.webp" alt=""/>}
        <strong className="preview-hero-lower">{draft.heroBottom}</strong><span>{draft.heroCopy}</span>
      </div><div className="preview-card"><h2>{draft.manifesto}</h2><p>{draft.lookbookTitle}</p><p>{draft.newsletterHeadline}</p></div></div>
      <div className="widget-actions">{!isIsolatedAdminDemo&&<a href="/" target="_blank" rel="noreferrer" className="a-button">Preview published store <ArrowUpRight size={15}/></a>}
      <Link to="/settings" className="a-button">Footer, contact and social links</Link></div>
    </aside>
    {confirmPublish&&<Modal title={isDemoStore?'Publish demo storefront content?':'Publish storefront content?'} close={()=>setConfirmPublish(false)}>
      <p>{isIsolatedAdminDemo?'These changes update the campaign in this admin demo.':isDemoStore?'These fields will update the storefront in this browser.':'These changes become visible to shoppers immediately.'}</p>{error&&<Notice error={error}/>}<button className="a-button primary" disabled={busy} onClick={()=>void publish()}>Confirm publish</button>
    </Modal>}
  </div>;
}
