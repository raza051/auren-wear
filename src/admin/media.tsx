import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Copy, Grid2X2, List, Upload } from 'lucide-react';
import type { LocalMedia } from '../shared/admin-contracts';
import { api, patch, post, remove } from '../services/client';
import { date, Heading, Modal, Notice, Table } from './ui';
import { matchesTerm } from './records';
import { isDemoStore } from '../services/store-mode';

const accepted=['image/jpeg','image/png','image/webp'];

export function MediaLibrary(){
  const query=useQuery({queryKey:['admin','media'],queryFn:()=>api<{assets:LocalMedia[]}>('/admin/media')});
  const client=useQueryClient();
  const [search,setSearch]=useState(''),[type,setType]=useState(''),[category,setCategory]=useState(''),[grid,setGrid]=useState(true);
  const [preview,setPreview]=useState<LocalMedia>(),[deleting,setDeleting]=useState<LocalMedia>();
  const [message,setMessage]=useState(''),[error,setError]=useState(''),[busy,setBusy]=useState(false);
  const [progress,setProgress]=useState(0);
  const assets=query.data?.assets??[];
  const rows=assets.filter(asset=>matchesTerm(search,asset.name,asset.alt)&&(!type||asset.type.startsWith(type))&&(!category||asset.category===category));
  const refresh=()=>client.invalidateQueries({queryKey:['admin','media']});
  async function upload(file:File|undefined){
    if(!file)return;
    setMessage('');setError('');
    if(!accepted.includes(file.type)||!file.size||file.size>(isDemoStore?440000:8000000)){setError('Choose a JPEG, PNG, or WebP image up to '+(isDemoStore?'440 KB.':'8 MB.'));return;}
    setBusy(true);setProgress(0);
    try{
      const bitmap=await createImageBitmap(file);
      const {width,height}=bitmap; bitmap.close();
      if(isDemoStore){
        const url=await new Promise<string>((resolve,reject)=>{
          const reader=new FileReader();reader.onload=()=>resolve(String(reader.result));reader.onerror=reject;reader.readAsDataURL(file);
        });
        await post('/admin/media',{url,name:file.name,bytes:file.size,type:file.type,width,height});
      } else {
        if ([width,height].some(value=>value<320||value>6000)) throw new Error('Image dimensions must be between 320 and 6000 pixels.');
        const [{ref,uploadBytesResumable,getDownloadURL},{storage,storageReady}]=await Promise.all([import('firebase/storage'),import('../services/firebase-platform')]);
        if (!storageReady) throw new Error('Configure Firebase Storage before uploading images.');
        const filename=crypto.randomUUID()+'.'+file.type.split('/')[1];
        const reference=ref(storage,'catalog/'+filename);
        const task=uploadBytesResumable(reference,file,{contentType:file.type});
        await new Promise<void>((resolve,reject)=>{task.on('state_changed',snapshot=>setProgress(Math.floor(snapshot.bytesTransferred*100/snapshot.totalBytes)),reject,resolve);});
        await post('/admin/media',{storagePath:reference.fullPath,url:await getDownloadURL(reference),name:file.name,width,height});
      }
      await refresh();setMessage(isDemoStore?'Image saved in the demo library.':'Image saved.');
    }catch(error){setError((error as Error).message||'The image could not be opened.');}finally{setBusy(false);}
  }
  async function copy(asset:LocalMedia){
    try{await navigator.clipboard.writeText(asset.url);setMessage('Image reference copied.');setError('');}
    catch{setError('Clipboard access is blocked. Select the reference in the media details to copy it.');}
  }
  const options=(asset:LocalMedia)=><span className="row-buttons"><button className="a-button" onClick={()=>{setPreview(asset);setError('');}}>Details</button>
    <button className="a-icon" aria-label={'Copy reference for '+asset.name} onClick={()=>void copy(asset)}><Copy size={16}/></button></span>;
  const weight=(asset:LocalMedia)=>asset.bytes?Math.ceil(asset.bytes/1024)+' KB':'Bundled';
  return <><Heading title="Media" detail="Manage campaign and product imagery."
    action={<button className="a-button" onClick={()=>setGrid(!grid)}>{grid?<List size={16}/>:<Grid2X2 size={16}/>} {grid?'List view':'Grid view'}</button>}/>
    <label className="media-drop" onDragOver={event=>event.preventDefault()} onDrop={event=>{event.preventDefault();if(!busy)void upload(event.dataTransfer.files[0]);}}>
      <Upload size={19}/><span><strong>{busy?(progress?'Uploading '+progress+'%':'Saving image…'):'Drop an image or choose a file'}</strong><small>JPEG, PNG, or WebP · up to {isDemoStore?'440 KB':'8 MB'}</small></span>
      <input type="file" disabled={busy} accept={accepted.join(',')} onChange={event=>{const file=event.currentTarget.files?.[0];event.currentTarget.value='';void upload(file);}}/></label>
    <div className="admin-controls"><label>Search media<input type="search" value={search} onChange={event=>setSearch(event.target.value)}/></label>
      <label>File type<select value={type} onChange={event=>setType(event.target.value)}><option value="">All types</option><option value="image">Images</option><option value="video">Video</option></select></label>
      <label>Category<select value={category} onChange={event=>setCategory(event.target.value)}><option value="">All categories</option>{[...new Set(assets.map(asset=>asset.category))].map(value=><option key={value}>{value}</option>)}</select></label></div>
    {error&&!preview&&!deleting&&<Notice error={error}/>} {message&&<Notice text={message}/>}
    {query.isPending?<Notice/>:query.isError?<Notice error={query.error}/>:!rows.length?<Notice text="No files match these filters."/>:grid?
      <div className="admin-cards">{rows.map(asset=><article key={asset._id} className="panel">{asset.type.startsWith('image')?<img src={asset.url} alt={asset.alt} loading="lazy"/>:<div className="admin-card-copy">Campaign video</div>}
        <div className="admin-card-copy"><h2>{asset.name}</h2><p>{asset.category} · {weight(asset)}</p>{options(asset)}</div></article>)}</div>:
      <Table headers={['Filename','Type','Category','Size','Dimensions','Uploaded','Actions']} rows={rows.map(asset=>[
        asset.name,asset.type,asset.category,weight(asset),asset.width?asset.width+' × '+asset.height:'—',date(asset.createdAt),options(asset),
      ])}/>}
    {preview&&<Modal title="Media details" close={()=>setPreview(undefined)}><form className="admin-form" onSubmit={async event=>{
      event.preventDefault();setError('');setBusy(true);
      const values=new FormData(event.currentTarget);
      try{await patch('/admin/media',{url:preview.url,...Object.fromEntries(values)});await refresh();setPreview(undefined);setMessage('Media details saved.');}
      catch(error){setError((error as Error).message);}finally{setBusy(false);}
    }}>
      {preview.type.startsWith('image')&&<img className="modal-media" src={preview.url} alt={preview.alt}/>}
      <p>{preview.width?preview.width+' × '+preview.height+' · ':''}{weight(preview)}</p>
      <label>Asset reference<input value={preview.url} readOnly onFocus={event=>event.target.select()}/></label>
      <label>Alternative text<input name="alt" maxLength={200} defaultValue={preview.alt}/></label><label>Category<input name="category" maxLength={50} required defaultValue={preview.category}/></label>
      {error&&<Notice error={error}/>}<div className="admin-form-actions"><button className="a-button primary" disabled={busy}>Save metadata</button>
        <button type="button" className="a-button" onClick={()=>void copy(preview)}>Copy reference</button>
        {!preview.bundled&&<button type="button" className="a-button danger" onClick={()=>{setDeleting(preview);setPreview(undefined);setError('');}}>Delete upload</button>}</div>
    </form></Modal>}
    {deleting&&<Modal title="Delete local upload?" close={()=>setDeleting(undefined)}><p>{deleting.name} will be removed from the media library.</p>{error&&<Notice error={error}/>}
      <button className="a-button danger" disabled={busy} onClick={async()=>{setError('');setBusy(true);try{await remove('/admin/media/'+deleting._id);await refresh();setDeleting(undefined);}
        catch(error){setError((error as Error).message);}finally{setBusy(false);}}}>Confirm deletion</button></Modal>}
  </>;
}
