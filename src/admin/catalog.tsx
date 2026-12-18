import { useEffect,useState,type FormEvent } from 'react';
import { useLocation,useNavigate,useParams,Link } from 'react-router-dom';
import { useQuery,useQueryClient } from '@tanstack/react-query';
import { Plus } from 'lucide-react';
import { sizes,type Product,type Variant,type Collection,type Currency } from '../shared/contracts';
import { api,post,remove } from '../services/client';
import { Heading,Modal,Notice,Paging,Table,useList } from './ui';
import { ProductIndex } from './products';
import { Inventory } from './inventory';
import { Collections } from './collections';
import { ImageOrder } from './image-order';

const put=<T,>(path:string,body:unknown)=>api<T>(path,{method:'PUT',body});
const words=(entry:FormDataEntryValue|null)=>String(entry||'').split(/[,\n]/).map(value=>value.trim()).filter(Boolean);
type DraftVariant=Omit<Variant,'_id'>&{_id?:string;expectedStock?:number};
const emptyVariant:DraftVariant={sku:'',size:'M',color:'Obsidian',hex:'#171717',price:0,currency:'PKR',stock:0,media:[],active:true};
function EditorForm({product}:{product?:Product}){
  const [variants,setVariants]=useState<DraftVariant[]>(product?.variants?.map(v=>({...v,expectedStock:v.stock}))||[]);
  const [media,setMedia]=useState(product?.media.join('\n')??'');
  const [draftName,setDraftName]=useState(product?.name??'');
  const [seo,setSeo]=useState({title:product?.seoTitle??'',description:product?.seoDescription??''});
  const [dirty,setDirty]=useState(false),[archive,setArchive]=useState(false);
  const [error,setError]=useState(''),[busy,setBusy]=useState(false);
  const collections=useList<Collection>('collections',1,60),categories=useList<Collection>('categories',1,60);
  const client=useQueryClient(),nav=useNavigate();
  useEffect(()=>{
    if(!dirty)return;
    const unload=(event:BeforeUnloadEvent)=>{event.preventDefault();};
    const follow=(event:MouseEvent)=>{
      if(event.button!==0||event.metaKey||event.ctrlKey||event.shiftKey||event.altKey)return;
      const target=event.target instanceof Element?event.target.closest('a[href]'):null;
      if(target&&!confirm('Leave this product editor with unsaved changes?')){event.preventDefault();event.stopPropagation();}
    };
    window.addEventListener('beforeunload',unload);
    document.addEventListener('click',follow,true);
    return()=>{window.removeEventListener('beforeunload',unload);document.removeEventListener('click',follow,true);};
  },[dirty]);
  function update(index:number,value:Partial<DraftVariant>){setVariants(variants.map((v,i)=>i===index?{...v,...value}:v));}
  async function submit(e:FormEvent<HTMLFormElement>){
    e.preventDefault();setBusy(true);setError('');
    const d=new FormData(e.currentTarget);
    const release=String(d.get('releaseAt')||'');
    const data={...Object.fromEntries(d),media:words(d.get('media')),collections:d.getAll('collection'),collection:undefined,featured:d.has('featured'),releaseAt:release?new Date(release).toISOString():null,variants};
    try{
      if(product)await put('/admin/products/'+product._id,data);else await post('/admin/products',data);
      setDirty(false);await client.invalidateQueries({queryKey:['admin','products']});nav('/products');
    }catch(e){setError((e as Error).message);}finally{setBusy(false);}
  }
  const releaseDefault=product?.releaseAt?new Date(new Date(product.releaseAt).getTime()-new Date(product.releaseAt).getTimezoneOffset()*60000).toISOString().slice(0,16):'';
  return <><Heading title={product?'Edit product':'New product'} detail={product?.name} action={<Link to="/products" className="a-button">All products</Link>}/>
  <div className="section-layout"><form className="admin-form" onSubmit={submit} onChange={()=>setDirty(true)}>
    <section className="panel form-panel"><h2>Product information</h2><div className="admin-fields">
      <label>Product name<input name="name" required value={draftName} onChange={event=>setDraftName(event.target.value)} maxLength={120}/></label>
      <label>Slug<input name="slug" required defaultValue={product?.slug} pattern="[a-z0-9]+(-[a-z0-9]+)*"/></label>
      <label>Category<select aria-label="Category" name="category" required defaultValue={product?.category||''} key={categories.data?.items.length}><option value="">Select category</option>{categories.data?.items.map(c=><option key={c.slug} value={c.slug}>{c.name}</option>)}{product&&!categories.data?.items.some(c=>c.slug===product.category)&&<option value={product.category}>{product.category}</option>}</select></label>
      <label>Status<select name="status" defaultValue={product?.status||'draft'}>{['draft','active','archived'].map(s=><option key={s}>{s}</option>)}</select></label>
      <label>Material<input name="material" required defaultValue={product?.material||'Brushed cotton fleece'}/></label>
      <label>Fabric weight<input name="weight" required defaultValue={product?.weight||'480 GSM'}/></label>
      <label>Fit<input name="fit" required defaultValue={product?.fit||'Oversized'}/></label>
      <label>Release date and time<input type="datetime-local" name="releaseAt" defaultValue={releaseDefault}/></label>
      <label className="check"><input type="checkbox" name="featured" defaultChecked={product?.featured}/> Feature on the storefront</label>
      <fieldset className="a-fieldset"><legend>Collections</legend>{collections.data?.items.map(c=><label className="check" key={c.slug}><input name="collection" value={c.slug} type="checkbox" defaultChecked={product?.collections.includes(c.slug)}/>{c.name}</label>)}</fieldset>
      <label className="wide">Summary<input name="summary" required defaultValue={product?.summary} maxLength={260}/></label>
      <label className="wide">Description<textarea name="description" required defaultValue={product?.description} maxLength={5000}/></label>
      <label className="wide">Care instructions<input name="care" required defaultValue={product?.care} maxLength={1000}/></label>
    </div></section>
    <section className="panel form-panel"><h2>Media</h2><label>Media URLs, one per line<textarea name="media" required value={media} onChange={event=>setMedia(event.target.value)} placeholder="/media/obsidian.webp"/></label>
      <ImageOrder images={words(media)} onChange={images=>{setMedia(images.join('\n'));setDirty(true);}}/></section>
    <section className="panel form-panel"><h2>Search listing</h2><div className="admin-fields">
      <label>SEO title<input name="seoTitle" value={seo.title} onChange={event=>setSeo({...seo,title:event.target.value})} maxLength={70}/></label>
      <label>SEO description<input name="seoDescription" value={seo.description} onChange={event=>setSeo({...seo,description:event.target.value})} maxLength={170}/></label></div>
    </section>
    <section className="panel form-panel"><div className="panel-title"><h2>Pricing and variants</h2><button type="button" className="a-button" onClick={()=>{setVariants([...variants,{...emptyVariant}]);setDirty(true);}}><Plus size={16}/> Add variant</button></div>
      {!variants.length&&<p>No variants. Add a size, color and currency to make the garment purchasable.</p>}
      {variants.map((v,i)=><details className="variant-editor" key={v._id||i} open><summary>{v.sku||'New variant'} · {v.color} / {v.size} · {v.currency}</summary><div className="admin-fields">
        <label>SKU<input required value={v.sku} onChange={e=>update(i,{sku:e.target.value})}/></label>
        <label>Size<select value={v.size} onChange={e=>update(i,{size:e.target.value as Variant['size']})}>{sizes.map(size=><option key={size}>{size}</option>)}</select></label>
        <label>Color label<input required value={v.color} onChange={e=>update(i,{color:e.target.value})}/></label>
        <label>Swatch<input type="color" value={v.hex} onChange={e=>update(i,{hex:e.target.value})}/></label>
        <label>Currency<select value={v.currency} onChange={e=>update(i,{currency:e.target.value as Currency})}><option>PKR</option><option>USD</option></select></label>
        <label>Price, minor units<input type="number" min="1" step="1" required value={v.price} onChange={e=>update(i,{price:Number(e.target.value)})}/></label>
        <label>Compare-at price, minor units<input type="number" min="1" step="1" value={v.compareAt??''} onChange={e=>update(i,{compareAt:e.target.value?Number(e.target.value):undefined})}/></label>
        <label>Available stock<input type="number" min="0" step="1" required value={v.stock} onChange={e=>update(i,{stock:Number(e.target.value)})}/></label>
        <label className="wide">Variant media URLs, one per line<textarea defaultValue={v.media.join('\n')} onChange={e=>update(i,{media:words(e.target.value)})}/></label>
        <label className="check"><input type="checkbox" checked={v.active} onChange={e=>update(i,{active:e.target.checked})}/> Active variant</label>
      </div>{!v._id&&<button type="button" className="a-button" onClick={()=>{setVariants(variants.filter((_,n)=>n!==i));setDirty(true);}}>Remove variant</button>}</details>)}
    </section>
    {error&&<Notice error={error}/>}
    <div className="admin-form-actions"><button className="a-button primary" disabled={busy}>{busy?'Saving…':'Save product'}</button>
    {product&&product.status!=='archived'&&<button type="button" className="a-button danger" disabled={busy} onClick={()=>setArchive(true)}>Archive product</button>}</div>
  </form>
  <aside className="panel form-panel"><h2>Storefront preview</h2><div className="preview-card">
    {words(media)[0]&&<img src={words(media)[0]} alt={draftName||'Product preview'}/>}<h2>{draftName||'Product name'}</h2>
  </div><p><strong>{seo.title||draftName||'Search title'}</strong><br/>{seo.description||'Search description'}</p>
    {dirty&&<p className="demo-note">Unsaved product changes</p>}</aside></div>
  {archive&&product&&<Modal title="Archive this product?" close={()=>setArchive(false)}><p>The style will be removed from public listings.</p>{error&&<Notice error={error}/>}
    <button className="a-button danger" disabled={busy} onClick={async()=>{
      setBusy(true);try{await remove('/admin/products/'+product._id);await client.invalidateQueries({queryKey:['admin','products']});nav('/products');}
      catch(error){setError((error as Error).message);}finally{setBusy(false);}
    }}>Confirm archive</button></Modal>}</>;
}
function Editor(){
  const {id}=useParams(),query=useQuery({queryKey:['admin','products',id],queryFn:()=>api<Product>('/admin/products/'+id),enabled:!!id});
  if(!id)return <EditorForm/>;
  if(query.isPending)return <Notice/>;
  if(query.isError)return <Notice error={query.error} onRetry={()=>query.refetch()}/>;
  return <EditorForm key={query.data._id} product={query.data}/>;
}
function Taxonomy({path}:{path:'categories'|'collections'}){
  const [page,setPage]=useState(1),[edit,setEdit]=useState<Partial<Collection>>(),[error,setError]=useState(''),[busy,setBusy]=useState(false);
  const query=useList<Collection>(path,page),client=useQueryClient();
  const kind=path==='categories'?'Category':'Collection';
  async function submit(e:FormEvent<HTMLFormElement>){
    e.preventDefault();const data=Object.fromEntries(new FormData(e.currentTarget));setBusy(true);setError('');
    try{
      if(edit?._id)await put('/admin/'+path+'/'+edit._id,data);else await post('/admin/'+path,data);
      setEdit(undefined);await client.invalidateQueries({queryKey:['admin',path]});
    }catch(e){setError((e as Error).message);}finally{setBusy(false);}
  }
  return <><Heading title={path[0].toUpperCase()+path.slice(1)} detail="Organize products and storefront navigation." action={<button className="a-button primary" onClick={()=>{setError('');setEdit({});}}><Plus size={17}/> New {kind.toLowerCase()}</button>}/>
    {!edit&&error&&<Notice error={error}/>}
    {query.isPending?<Notice/>:query.isError?<Notice error={query.error} onRetry={()=>query.refetch()}/>:<><Table headers={['Name','Slug','Description','Actions']} rows={query.data.items.map(c=>[c.name,c.slug,c.description,<span className="row-buttons"><button className="a-button" onClick={()=>{setError('');setEdit(c);}}>Edit</button><button className="a-button danger" disabled={busy} onClick={async()=>{
      if(!confirm('Delete '+c.name+'?'))return;setBusy(true);setError('');
      try{await remove('/admin/'+path+'/'+c._id);await client.invalidateQueries({queryKey:['admin',path]});}catch(e){setError((e as Error).message);}finally{setBusy(false);}
    }}>Delete</button></span>])}/><Paging {...query.data} onChange={setPage}/></>}
    {edit&&<Modal title={(edit._id?'Edit ':'New ')+kind.toLowerCase()} close={()=>setEdit(undefined)}><form className="admin-form" onSubmit={submit}>
      <label>Name<input name="name" defaultValue={edit.name} required/></label><label>Slug<input name="slug" defaultValue={edit.slug} required pattern="[a-z0-9]+(-[a-z0-9]+)*"/></label><label>Description<textarea name="description" defaultValue={edit.description} required/></label><label>Image URL<input name="media" defaultValue={edit.media} required placeholder="/media/obsidian.webp"/></label>{error&&<Notice error={error}/>}<button className="a-button primary" disabled={busy}>Save</button>
    </form></Modal>}
  </>;
}
export default function Catalog(){
  const {pathname}=useLocation();
  if(pathname==='/products')return <ProductIndex/>;
  if(pathname.startsWith('/products/'))return <Editor/>;
  if(pathname==='/inventory')return <Inventory/>;
  return pathname==='/collections' ? <Collections/> : <Taxonomy path='categories'/>;
}
