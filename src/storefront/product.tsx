import { useEffect,useState,type MouseEvent } from 'react';
import { useParams,Link,useNavigate } from 'react-router-dom';
import { ArrowUpRight,Expand,Heart,Minus,Plus,Truck } from 'lucide-react';
import { money,sizes,type Product as CatalogProduct,type Variant } from '../shared/contracts';
import { useCommerce,usePreferences,useProduct,useProducts,useSettings,useWishlist } from './data';
import { Dialog,ProductCard,SizeTable,Status,TextLink } from './ui';
import { ReviewList } from './reviews';
import { SkeletonLoader } from './motion';

export function ProductGallery({images,name}:{images:string[];name:string}){
  const [index,setIndex]=useState(0),[open,setOpen]=useState(false),[zoom,setZoom]=useState(false);
  const src=images[index]||images[0];
  const video=src?.endsWith('.mp4');
  function track(event:MouseEvent<HTMLButtonElement>){
    const box=event.currentTarget.getBoundingClientRect();
    event.currentTarget.style.setProperty('--zoom-origin',((event.clientX-box.x)/box.width*100)+'% '+((event.clientY-box.y)/box.height*100)+'%');
  }
  return <div className="gallery">
    <div className="gallery-thumbs" aria-label="Product images">{images.map((image,i)=><button key={image+i} aria-label={'Show product view '+(i+1)} aria-pressed={src===image} onClick={()=>{setIndex(i);setZoom(false);}}>{image.endsWith('.mp4')?<span>Video</span>:<img src={image} alt="" width="74" height="74"/>}</button>)}</div>
    <div className="gallery-main">
      {video?<video controls src={src} preload="metadata"/>:<button type="button" aria-label={zoom?'Zoom out product image':'Magnify product image'} className={'gallery-image '+(zoom?'zoomed':'')} onClick={()=>setZoom(!zoom)} onMouseMove={track}><img key={src} className="gallery-current" src={src} alt={name+' · view '+(index+1)} width="900" height="900"/></button>}
      <button className="icon-button expand" aria-label="Open fullscreen gallery" onClick={()=>setOpen(true)}><Expand size={19}/></button>
    </div>
    {open&&<Dialog title={name+' gallery'} onClose={()=>setOpen(false)} className="gallery-dialog">{video?<video controls src={src}/>:<img src={src} alt={name+' · view '+(index+1)}/>}<div className="pagination"><button className="button button-outline" disabled={index===0} onClick={()=>setIndex(index-1)}>Previous</button><span>{index+1} / {images.length}</span><button className="button button-outline" disabled={index>=images.length-1} onClick={()=>setIndex(index+1)}>Next</button></div></Dialog>}
  </div>;
}
function RecentlyViewedCard({slug}:{slug:string}){const product=useProduct(slug).data;return product?<ProductCard product={product}/>:null;}
function ProductDetails({product}:{product:CatalogProduct}){
  const [chosenColor,setColor]=useState(''),[chosenSize,setSize]=useState(''),[quantity,setQuantity]=useState(1),[busy,setBusy]=useState(false),[guide,setGuide]=useState(false);
  const navigate=useNavigate(),commerce=useCommerce(),settings=useSettings().data,view=usePreferences(s=>s.view),recent=usePreferences(s=>s.recent);
  const liked=Boolean(useWishlist().data?.includes(product._id)),related=useProducts('limit=4&collection='+(product.collections[0]||''));
  const colors=[...new Map(product.variants.map(v=>[v.color,v])).values()];
  const color=colors.find(v=>v.color===chosenColor)||colors[0];
  const options=product.variants.filter(v=>v.color===color?.color);
  const variant=options.find(v=>v.size===chosenSize);
  const display=variant||options.find(v=>v.stock)||options[0];
  const images=[...new Set([...(display?.media||[]),...product.media])];
  useEffect(()=>{view(product.slug);},[product.slug,view]);
  useEffect(()=>{document.title=product.seoTitle||product.name+' — AUREN WEAR';},[product]);
  async function add(next:'bag'|'checkout'){
    if(!variant)return;
    setBusy(true);
    if(await commerce.add(variant._id,quantity,next)&&next==='checkout')navigate('/checkout');
    setBusy(false);
  }
  const swatch=(v:Variant)=>{setColor(v.color);if(!product.variants.some(item=>item.color===v.color&&item.size===chosenSize&&item.stock))setSize('');setQuantity(1);};
  return <><section className="product-page section-pad"><nav className="crumbs" aria-label="Breadcrumb"><Link to="/">Home</Link><span>/</span><Link to="/shop">Shop</Link><span>/</span>{product.name}</nav>
  <div className="product-view"><ProductGallery key={color?.color||'main'} images={images} name={product.name}/><section className="product-info">
    <p className="eyebrow"><span className="signal"/> {product.fit} fit</p><h1>{product.name}</h1>
    {display?<p className="product-price">{money(display.price,display.currency)} {display.compareAt&&display.compareAt>display.price?<del>{money(display.compareAt,display.currency)}</del>:null}</p>:<p className="muted">Unavailable in the selected currency.</p>}
    <p>{product.summary}</p>
    {colors.length>0&&<><p className="selection-label">Color · {color?.color}</p><div className="swatches">{colors.map(v=><button key={v.color} aria-label={v.color} aria-pressed={v.color===color?.color} style={{'--swatch':v.hex} as React.CSSProperties} onClick={()=>swatch(v)}/>)}</div></>}
    <div className="size-heading"><p className="selection-label">Size {chosenSize&&'· '+chosenSize}</p><button className="underlined" onClick={()=>setGuide(true)}>Size guide</button></div>
    <div className="sizes">{sizes.filter(s=>options.some(v=>v.size===s)).map(size=>{const option=options.find(v=>v.size===size)!;return <button key={size} aria-pressed={size===chosenSize} disabled={!option.stock} onClick={()=>{setSize(size);setQuantity(1);}}>{size}</button>;})}</div>
    {variant&&<p className="muted" aria-live="polite">{variant.sku} · {variant.stock?variant.stock+' available':'Sold out'}</p>}
    <div className="purchase-row"><div className="quantity"><button aria-label="Decrease quantity" onClick={()=>setQuantity(quantity-1)} disabled={quantity<=1}><Minus size={16}/></button><span>{quantity}</span><button aria-label="Increase quantity" onClick={()=>setQuantity(quantity+1)} disabled={!variant||quantity>=Math.min(variant.stock,10)}><Plus size={16}/></button></div><button className="button button-lime" disabled={!variant?.stock||busy} onClick={()=>void add('bag')}>{busy?'Adding…':variant?'Add to bag':'Select a size'} <ArrowUpRight size={17}/></button><button className="button button-outline icon-button" aria-label={liked?'Remove from wishlist':'Save to wishlist'} aria-pressed={liked} onClick={()=>void commerce.wish(product._id,liked)}><Heart fill={liked?'currentColor':'none'} size={20}/></button></div>
    <button className="button button-outline buy-now" onClick={()=>void add('checkout')} disabled={!variant?.stock||busy}>Buy now</button>
    <p className="delivery"><Truck size={17}/> {settings?.deliveryEstimate||'Shipping calculated at checkout'}</p>
    <div className="product-specs"><details open><summary>Garment details</summary><p>{product.description}</p><p>{product.weight} · {product.material} · {product.fit} fit</p></details><details><summary>Care instructions</summary><p>{product.care}</p></details><details><summary>Shipping and returns</summary><p>{settings?.policies.shipping}</p><TextLink to="/shipping-returns">Delivery and returns</TextLink></details></div>
  </section></div></section>
  <section className="section-pad product-tidbits"><h2>VERIFIED REVIEWS.</h2><ReviewList product={product.slug}/></section>
  {Boolean(related.data?.items.some(p=>p.slug!==product.slug))&&<section className="section-pad product-tidbits"><h2>MORE FROM THE COLLECTION.</h2><div className="product-grid">{related.data?.items.filter(p=>p.slug!==product.slug).slice(0,3).map(p=><ProductCard key={p._id} product={p}/>)}</div></section>}
  {recent.some(slug=>slug!==product.slug)&&<section className="section-pad product-tidbits"><h2>RECENTLY VIEWED.</h2><div className="product-grid">{recent.filter(slug=>slug!==product.slug).map(slug=><RecentlyViewedCard key={slug} slug={slug}/>)}</div></section>}
  {guide&&<Dialog title="Size guide" onClose={()=>setGuide(false)}><SizeTable/></Dialog>}
  </>;
}
export default function Product(){
  const {slug=''}=useParams(), query=useProduct(slug);
  if(query.isPending)return <div className="section-pad"><SkeletonLoader count={2}/></div>;
  if(query.isError)return <div className="section-pad"><Status error={query.error} retry={()=>query.refetch()}/><TextLink to="/shop">Back to shop</TextLink></div>;
  const p=query.data,variant=p.variants.filter(v=>v.stock).sort((a,b)=>a.price-b.price)[0]||p.variants[0];
  const structured={ '@context':'https://schema.org','@type':'Product',name:p.name,description:p.seoDescription||p.summary,image:p.media.map(src=>new URL(src,location.origin).href),...(variant?{sku:variant.sku,offers:{'@type':'Offer',price:variant.price/100,priceCurrency:variant.currency,availability:variant.stock?'https://schema.org/InStock':'https://schema.org/OutOfStock',url:location.href}}:{})};
  return <><meta name="description" content={p.seoDescription||p.summary}/><meta property="og:title" content={p.name+' — AUREN WEAR'}/><meta property="og:image" content={new URL(p.media[0],location.origin).href}/><link rel="canonical" href={location.origin+'/product/'+p.slug}/><script type="application/ld+json">{JSON.stringify(structured).replace(/</g,'\\u003c')}</script><ProductDetails key={p._id} product={p}/></>;
}
