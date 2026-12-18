import { useEffect,useState,type FormEvent } from 'react';
import { Link,useLocation,useParams,useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { ArrowUpRight,Search,SlidersHorizontal } from 'lucide-react';
import { sizes,type Product } from '../shared/contracts';
import { api } from '../services/client';
import { useCollections,useCurrency,useProducts } from './data';
import { Dialog,PageHeader,ProductCard,Status } from './ui';
import { SkeletonLoader } from './motion';
import { collectionCover } from './editorial-assets';

const sorts=[['featured','Featured'],['newest','Newest'],['popular','Most popular'],['price-asc','Price · low to high'],['price-desc','Price · high to low']];
type Facets={colors:string[];fits:string[];fabrics:string[]};
function Wishlist(){
  const currency=useCurrency();
  const saved=useQuery({queryKey:['wishlist-products',currency],queryFn:()=>api<Product[]>('/wishlist/products?currency='+currency)});
  return <><PageHeader title="WISHLIST."/><section className="section-pad">
    {saved.isError?<Status error={saved.error} retry={()=>saved.refetch()}/>:saved.isPending?<SkeletonLoader/>:saved.data.length?<div className="product-grid">{saved.data.map(p=><ProductCard key={p._id} product={p}/>)}</div>:<><Status text="Your wishlist is empty."/><Link className="button button-lime" to="/shop">Explore the shop <ArrowUpRight size={16}/></Link></>}
  </section></>;
}
function CollectionIndex(){
  const query=useCollections();
  return <><PageHeader title="COLLECTIONS."><p>Explore the studio’s heavyweight silhouettes.</p></PageHeader><section className="section-pad">
    {query.isPending?<SkeletonLoader/>:query.isError?<Status error={query.error} retry={()=>query.refetch()}/>:<div className="collection-index">{query.data.map(c=><Link to={'/collections/'+c.slug} key={c._id}><img src={collectionCover(c)} alt="" width="640" height="540" loading="lazy"/><div><h2>{c.name}</h2><ArrowUpRight size={23}/></div><p>{c.description}</p></Link>)}</div>}
  </section></>;
}
function Listing(){
  const {pathname}=useLocation(),{slug}=useParams();
  const [params,setParams]=useSearchParams(),[drawer,setDrawer]=useState(false);
  const collectionQuery=useCollections();
  const facets=useQuery({queryKey:['facets'],queryFn:()=>api<Facets>('/facets')});
  const collection=collectionQuery.data?.find(c=>c.slug===slug);
  const apiParams=new URLSearchParams(params);
  if(slug)apiParams.set('collection',slug);apiParams.set('limit','12');
  const products=useProducts(apiParams.toString());
  const title=slug?(collection?.name.toUpperCase()||slug.replaceAll('-',' ').toUpperCase())+'.':pathname==='/search'?'SEARCH.':'SHOP ALL.';
  useEffect(()=>{document.title=title+' — AUREN WEAR';},[title]);
  const get=(key:string,fallback='')=>params.get(key)||fallback;
  function update(key:string,value:string){
    const next=new URLSearchParams(params);
    if(value)next.set(key,value);else next.delete(key);
    if(key!=='page')next.delete('page');
    setParams(next);
  }
  function search(e:FormEvent<HTMLFormElement>){
    e.preventDefault();update('q',String(new FormData(e.currentTarget).get('q')||'').trim());
  }
  function apply(e:FormEvent<HTMLFormElement>){
    e.preventDefault();
    const next=new URLSearchParams(params);
    for(const [key,value] of new FormData(e.currentTarget)){
      if(value)next.set(key,String(value));else next.delete(key);
    }
    next.delete('page');setParams(next);setDrawer(false);
  }
  function filters(){
    return <form className="filters" onSubmit={apply} key={params.toString()}>
      {!slug&&<label>Collection<select aria-label="Collection" name="collection" defaultValue={get('collection')}><option value="">All collections</option>{collectionQuery.data?.map(c=><option key={c.slug} value={c.slug}>{c.name}</option>)}</select></label>}
      <label>Size<select aria-label="Size" name="size" defaultValue={get('size')}><option value="">Any size</option>{sizes.map(s=><option key={s}>{s}</option>)}</select></label>
      <label>Color<select aria-label="Color" name="color" defaultValue={get('color')}><option value="">Any color</option>{facets.data?.colors.map(s=><option key={s}>{s}</option>)}</select></label>
      <div className="amount-range"><label>Min price<input name="min" type="number" min="0" defaultValue={get('min')} placeholder="0"/></label><label>Max price<input name="max" type="number" min="0" defaultValue={get('max')} placeholder="Any"/></label></div>
      <label>Availability<select aria-label="Availability" name="inStock" defaultValue={get('inStock')}><option value="">All availability</option><option value="1">In stock</option><option value="0">Sold out</option></select></label>
      <label>Fit<select aria-label="Fit" name="fit" defaultValue={get('fit')}><option value="">Any fit</option>{facets.data?.fits.map(s=><option key={s}>{s}</option>)}</select></label>
      <label>Fabric<select aria-label="Fabric" name="fabric" defaultValue={get('fabric')}><option value="">All fabrics</option>{facets.data?.fabrics.map(s=><option key={s}>{s}</option>)}</select></label>
      <button className="button button-dark">Apply filters</button><button type="button" className="button button-outline" onClick={()=>{setParams(get('q')?{q:get('q')}:{});setDrawer(false);}}>Clear filters</button>
    </form>;
  }
  if(slug&&collectionQuery.isSuccess&&!collection)return <><PageHeader title="COLLECTION UNAVAILABLE."/><div className="section-pad"><Link to="/collections" className="button button-lime">View collections <ArrowUpRight size={16}/></Link></div></>;
  return <><PageHeader title={title}>{collection?<p>{collection.description}</p>:pathname==='/shop'?<p>Heavyweight hoodies. Cut with intent.</p>:null}</PageHeader>
    <section className="catalog section-pad">
      <div className="catalog-toolbar"><form className="search-box" onSubmit={search} key={get('q')}><input name="q" aria-label="Search the catalog" defaultValue={get('q')} placeholder="Search the collection" maxLength={100}/><button className="icon-button" aria-label="Search catalog"><Search size={21}/></button></form><div><button className="button button-outline mobile-filters" onClick={()=>setDrawer(true)}><SlidersHorizontal size={16}/> Filters</button><label className="sort"><span>Sort by</span><select aria-label="Sort by" value={get('sort','featured')} onChange={e=>update('sort',e.target.value)}>{sorts.map(([value,label])=><option key={value} value={value}>{label}</option>)}</select></label></div></div>
      <div className="catalog-content"><aside><h2>Filter</h2>{filters()}</aside><div>
        {products.isPending?<SkeletonLoader count={6}/>:products.isError?<Status error={products.error} retry={()=>products.refetch()}/>:<>
          <p className="catalog-results" aria-live="polite">{products.data.total} {products.data.total===1?'style':'styles'}{get('q')?' for “'+get('q')+'”':''}</p>
          {products.data.items.length?<div className="product-grid">{products.data.items.map(p=><ProductCard key={p._id} product={p}/>)}</div>:<Status text="No products match your search. Try a different term or filter."/>}
          {products.data.total>products.data.limit&&<nav className="pagination" aria-label="Product pages"><button className="button button-outline" disabled={products.data.page===1} onClick={()=>update('page',String(products.data!.page-1))}>Previous</button><span>{products.data.page} / {Math.ceil(products.data.total/products.data.limit)}</span><button className="button button-outline" disabled={products.data.page*products.data.limit>=products.data.total} onClick={()=>update('page',String(products.data!.page+1))}>Next</button></nav>}
        </>}
      </div></div>
    </section>{drawer&&<Dialog title="Filters" onClose={()=>setDrawer(false)} className="drawer">{filters()}</Dialog>}</>;
}
export default function Catalog(){
  const {pathname}=useLocation();
  if(pathname==='/wishlist')return <Wishlist/>;
  if(pathname==='/collections')return <CollectionIndex/>;
  return <Listing/>;
}
