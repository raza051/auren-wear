import { useState, type FormEvent } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { ArrowDown, ArrowUp, ArrowUpRight, Plus } from 'lucide-react';
import type { Collection, Product } from '../shared/contracts';
import { api, patch, remove } from '../services/client';
import { Badge, date, Heading, Modal, Notice } from './ui';
import { localTime, useAllRecords } from './records';

export function Collections(){
  const query=useAllRecords<Collection>('collections'),products=useAllRecords<Product>('products');
  const client=useQueryClient();
  const [edit,setEdit]=useState<Partial<Collection>>(),[deleted,setDeleted]=useState<Collection>();
  const [busy,setBusy]=useState(false),[error,setError]=useState('');
  const rows=query.data??[];
  const refresh=()=>Promise.all([client.invalidateQueries({queryKey:['admin','collections']}),client.invalidateQueries({queryKey:['admin','products']})]);
  async function save(event:FormEvent<HTMLFormElement>){
    event.preventDefault();setBusy(true);setError('');
    const values=new FormData(event.currentTarget),release=String(values.get('releaseAt')??'');
    try{
      await api('/admin/collections'+(edit?._id?'/'+edit._id:''),{method:edit?._id?'PUT':'POST',body:{
        name:values.get('name'), slug:values.get('slug'), description:values.get('description'), media:values.get('media'),
        releaseAt:release?new Date(release).toISOString():null, featured:values.has('featured'),products:values.getAll('products'),
      }});
      await refresh();setEdit(undefined);
    }catch (error){setError((error as Error).message);}finally{setBusy(false);}
  }
  async function reorder(index:number,delta:number){
    const updated=[...rows],target=index+delta;
    if(target<0||target>=updated.length)return;
    [updated[index],updated[target]]=[updated[target],updated[index]];
    setError('');setBusy(true);
    try{await patch('/admin/collections/arrange',updated.map(row=>row._id));await refresh();}
    catch(error){setError((error as Error).message);}finally{setBusy(false);}
  }
  return <><Heading title="Collections" detail="Arrange storefront collections, photography, and product assignments."
    action={<button className="a-button primary" onClick={()=>{setError('');setEdit({});}}><Plus size={16}/> New collection</button>}/>
    {error&&!edit&&!deleted&&<Notice error={error}/>}
    {query.isPending?<Notice/>:query.isError?<Notice error={query.error}/>:<div className="admin-cards">
      {rows.map((row,index)=><article className="panel" key={row._id}><img src={row.media} alt={row.name} loading="lazy"/><div className="admin-card-copy">
        <h2>{row.name}</h2><p>{row.description}</p><p>{products.data?.filter(product=>product.collections.includes(row.slug)).length??0} products {row.releaseAt?' · Preview release '+date(row.releaseAt):''}</p>
        {row.featured&&<Badge>Featured</Badge>}
        <div className="widget-actions"><button className="a-button" onClick={()=>{setError('');setEdit(row);}}>Edit</button>
          <a className="a-icon" aria-label={'Preview '+row.name} href={'/collections/'+row.slug}><ArrowUpRight size={16}/></a>
          <button className="a-icon" aria-label={'Move '+row.name+' up'} disabled={index===0||busy} onClick={()=>void reorder(index,-1)}><ArrowUp size={16}/></button>
          <button className="a-icon" aria-label={'Move '+row.name+' down'} disabled={index===rows.length-1||busy} onClick={()=>void reorder(index,1)}><ArrowDown size={16}/></button>
          <button className="a-button danger" onClick={()=>{setError('');setDeleted(row);}}>Delete</button></div>
      </div></article>)}
    </div>}
    {edit&&<Modal title={edit._id?'Edit collection':'New collection'} close={()=>setEdit(undefined)}><form className="admin-form" onSubmit={save}>
      <div className="admin-fields"><label>Name<input name="name" required defaultValue={edit.name}/></label><label>Slug<input name="slug" required defaultValue={edit.slug} pattern="[a-z0-9]+(-[a-z0-9]+)*"/></label>
      <label>Image reference<input name="media" required defaultValue={edit.media} placeholder="/media/obsidian.webp"/></label>
      <label>Preview release schedule<input name="releaseAt" type="datetime-local" defaultValue={localTime(edit.releaseAt??'')}/></label></div>
      <label>Description<textarea name="description" required defaultValue={edit.description}/></label>
      <label className="check"><input name="featured" type="checkbox" defaultChecked={edit.featured}/> Mark featured</label>
      <fieldset className="a-fieldset collection-assignment"><legend>Assigned products</legend>{products.data?.map(product=><label key={product._id} className="check"><input name="products" type="checkbox" value={product._id} defaultChecked={Boolean(edit.slug&&product.collections.includes(edit.slug))}/>{product.name}</label>)}</fieldset>
      {error&&<Notice error={error}/>}<button className="a-button primary" disabled={busy||!products.data}>Save collection</button>
    </form></Modal>}
    {deleted&&<Modal title="Delete collection?" close={()=>setDeleted(undefined)}><p>{deleted.name} can be removed after its products are unassigned.</p>
      {error&&<Notice error={error}/>}<button className="a-button danger" disabled={busy} onClick={async()=>{setBusy(true);try{await remove('/admin/collections/'+deleted._id);setDeleted(undefined);await refresh();}catch(error){setError((error as Error).message);}finally{setBusy(false);}}}>Confirm delete</button></Modal>}
  </>;
}
