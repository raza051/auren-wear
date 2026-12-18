import { isDemoStore } from '../services/store-mode';
import { useEffect,useLayoutEffect,useRef,useState,type ReactNode,type FormEvent } from 'react';
import gsap from 'gsap';
import { Link } from 'react-router-dom';
import { ArrowUpRight,ArrowRight,Heart,Plus,X } from 'lucide-react';
import { studioImage } from './editorial-assets';
import { money,type Product,type Variant,type Address } from '../shared/contracts';
import { post } from '../services/client';
import { useCommerce,useWishlist,useUI } from './data';
import { magneticHandlers } from './motion';
import { useCampaignPointer } from './campaign-motion';
import { desktopMotion, editorialEase, fullMotion, precisePointer, touchPointer } from './motion/presets';

export function Dialog({title,children,onClose,className=''}:{title:string;children:ReactNode;onClose:()=>void;className?:string}){
  const ref=useRef<HTMLDialogElement>(null);
  const close=useRef(onClose);
  useEffect(()=>{close.current=onClose;},[onClose]);
  useEffect(()=>{
    const el=ref.current;
    if(!el)return;
    const previous=document.activeElement instanceof HTMLElement?document.activeElement:null;
    el.showModal();
    const style=document.body.style.overflow;document.body.style.overflow='hidden';
    const handle=(e:Event)=>{e.preventDefault();close.current();};
    el.addEventListener('cancel',handle);
    return ()=>{el.removeEventListener('cancel',handle);el.close();document.body.style.overflow=style;previous?.focus();};
  },[]);
  return <dialog ref={ref} className={'dialog '+className} aria-label={title} onClick={event=>{if(event.target===event.currentTarget)onClose();}} data-lenis-prevent><div className="dialog-inner"><div className="dialog-head"><h2>{title}</h2><button className="icon-button" onClick={onClose} aria-label="Close"><X size={23}/></button></div>{children}</div></dialog>;
}
export const AnimatedModal=Dialog;
export function ProductCard({product,campaignNumber}:{product:Product;campaignNumber?:number}){
  const [swatch,setSwatch]=useState<string>(),[quick,setQuick]=useState(false),[busy,setBusy]=useState(false);
  const variants=product.variants||[], colors=[...new Map(variants.map(v=>[v.color,v])).values()];
  const color=swatch||colors[0]?.color;
  const options=variants.filter(v=>v.color===color).sort((a,b)=>['XS','S','M','L','XL','XXL'].indexOf(a.size)-['XS','S','M','L','XL','XXL'].indexOf(b.size));
  const first=options.find(v=>v.stock>0)||options[0];
  const original=first?.media[0]||product.media[0];
  const image=campaignNumber?studioImage(original):original;
  const secondary=first?.media[1]||product.media[1];
  const saved=Boolean(useWishlist().data?.includes(product._id)),commerce=useCommerce();
  const card=useRef<HTMLElement>(null);
  useCampaignPointer(card, '.drop-card .product-media > a', 0, 2.3);
  async function buy(variant:Variant){
    setBusy(true);if(await commerce.add(variant._id))setQuick(false);setBusy(false);
  }
  return <article ref={card} className={'product-card'+(campaignNumber?' drop-card':'')}>
    {campaignNumber&&<div className="drop-card-index"><span>Style / {String(campaignNumber).padStart(2,'0')}</span><span>{product.weight}</span></div>}
    <div className="product-media">
      <Link to={'/product/'+product.slug} aria-label={product.name}>
        <img key={image} className="product-primary" src={image} alt={product.name+' in '+(color||'the studio palette')} width="540" height="480" loading="lazy"/>
        {secondary&&<img src={secondary} alt="" className="product-alternate" width="540" height="480" loading="lazy"/>}
      </Link>
      <div className="product-labels">{first?.compareAt&&first.compareAt>first.price?<span>SALE</span>:product.featured?<span>FEATURED</span>:!options.some(v=>v.stock>0)?<span>SOLD OUT</span>:null}</div>
      <button onClick={()=>void commerce.wish(product._id,saved)} className="icon-button favorite" aria-label={(saved?'Remove from':'Save to')+' wishlist: '+product.name} aria-pressed={saved}><Heart fill={saved?'currentColor':'none'} size={18}/></button>
      <button className="icon-button quick" aria-label={'Quick add '+product.name} onClick={()=>setQuick(true)} disabled={!options.some(v=>v.stock>0)}><Plus size={19}/></button>
    </div>
    <div className="product-title"><Link to={'/product/'+product.slug}>{product.name}</Link>{first&&<span>{money(first.price,first.currency)}{first.compareAt&&first.compareAt>first.price?<del>{money(first.compareAt,first.currency)}</del>:null}</span>}</div>
    <div className="swatches" aria-label={'Colors for '+product.name}>{colors.map(v=><button key={v.color} aria-label={v.color} title={v.color} aria-pressed={color===v.color} onClick={()=>setSwatch(v.color)} style={{'--swatch':v.hex} as React.CSSProperties}/>)}</div>
    {quick&&<Dialog title={'Select a size · '+product.name} className="quick-add-v2" onClose={()=>setQuick(false)}><div className="quick-add-summary"><img src={image} alt="" width="70" height="70"/><div><strong>{product.name}</strong><p>{color}</p></div></div><div className="sizes">{options.map(v=><button key={v._id} disabled={!v.stock||busy} onClick={()=>void buy(v)}>{v.size}</button>)}</div></Dialog>}
  </article>;
}
export function PageHeader({tag,title,children}:{tag?:string;title:string;children?:ReactNode}){
  return <header className="page-heading"><nav aria-label="Breadcrumb"><Link to="/">Home</Link> <span>/</span> {tag||title}</nav><h1>{title}</h1>{children}</header>;
}
export function Status({error,retry,text}:{error?:unknown;retry?:()=>void;text?:string}){
  if(error) return <div className="status-block" role="alert"><p>{error instanceof Error?error.message:'Something went wrong.'}</p>{retry&&<button className="button button-outline" onClick={retry}>Try again</button>}</div>;
  return <div className="status-block"><p>{text||'Loading…'}</p></div>;
}
export function EmailForm({path,button,label}:{path:string;button:string;label:string}){
  const [busy,setBusy]=useState(false),[result,setResult]=useState('');
  const notify=useUI(s=>s.notify);
  async function submit(e:FormEvent<HTMLFormElement>){
    e.preventDefault();setBusy(true);setResult('');
    const form=e.currentTarget;
    const fields=new FormData(form);
    try{await post(path,{email:fields.get('email'),consent:isDemoStore||fields.has('consent')});setResult(isDemoStore?'Signup saved in this demo.':'Thanks for signing up.');form.reset();notify('Signup confirmed.');}
    catch(error){setResult((error as Error).message);}
    finally{setBusy(false);}
  }
  return <form className="email-form" onSubmit={submit}><div><input aria-label={label} placeholder="Email address" name="email" type="email" required maxLength={254}/><button className="button button-lime magnetic-control" {...magneticHandlers} disabled={busy}>{busy?'Submitting…':button}<ArrowUpRight size={15}/></button></div>
    {!isDemoStore&&<label className="email-consent"><input type="checkbox" name="consent" required/> Email me {path==='/newsletter'?'news from AUREN WEAR':'updates about this release'}.</label>}
    <p role="status">{result}</p></form>;
}
export function ProductHotspot({product,x,y}:{product:string;x:number;y:number}){
  return <Link to={'/product/'+product} style={{left:x+'%',top:y+'%'}} className="hotspot" aria-label={'Shop '+product.replaceAll('-',' ')}><Plus size={18}/></Link>;
}
type LookbookItem = { image: string; alt: string; product: string; x: number; y: number };

function LookbookFrame({ item, index }: { item: LookbookItem; index: number }) {
  const figure = useRef<HTMLElement>(null);
  useCampaignPointer(figure, '.magazine-sheet', 0, 3.5);
  useLayoutEffect(() => {
    const node = figure.current;
    if (!node) return;
    const q = gsap.utils.selector(node);
    const mm = gsap.matchMedia();
    mm.add(fullMotion, () => {
      gsap.timeline({ defaults: { ease: editorialEase }, scrollTrigger: { trigger: node, start: 'top 95%', once: true } })
        .from(q('.magazine-sheet'), { clipPath: 'inset(0 0 82% 0)', duration: .68, delay: (index % 3) * .07 }, 0)
        .from(q('figcaption span'), { x: -16, clipPath: 'inset(0 100% 0 0)', duration: .42 }, .36);
    });
    mm.add(desktopMotion + ' and ' + precisePointer, () => {
      const shift = [12, -16, 9][index % 3];
      gsap.fromTo(q('.magazine-sheet'), { '--sheet-shift': -shift + 'px' }, { '--sheet-shift': shift + 'px', ease: 'none',
        scrollTrigger: { trigger: node, start: 'top bottom', end: 'bottom top', scrub: .48 } });
    });
    mm.add(touchPointer + ' and ' + fullMotion, () => {
      const shift = index % 2 ? -5 : 5;
      gsap.fromTo(q('.magazine-sheet'), { '--sheet-shift': -shift + 'px' }, { '--sheet-shift': shift + 'px', ease: 'none',
        scrollTrigger: { trigger: node, start: 'top bottom', end: 'bottom top', scrub: true } });
    });
    return () => mm.revert();
  }, [index]);
  return <figure ref={figure}>
    <div className="magazine-sheet" data-cursor><img src={item.image} alt={item.alt} width="640" height="640" loading="lazy"/><ProductHotspot {...item}/></div>
    <figcaption><Link to={'/product/'+item.product}><span>{String(index+1).padStart(2,'0')} / Shop the look</span><ArrowUpRight size={16}/></Link></figcaption>
  </figure>;
}
export function LookbookGrid({items}:{items:LookbookItem[]}){
  return <div className="lookbook-grid magazine-grid">{items.map((item,i)=><LookbookFrame key={item.image+i} item={item} index={i}/>)}</div>;
}
export function SizeTable(){
  return <><p>Garment measurements in centimeters. Measure your favorite hoodie flat and compare.</p><table><thead><tr><th>Size</th><th>Chest, flat</th><th>Length</th></tr></thead><tbody>{['XS','S','M','L','XL','XXL'].map((size,i)=><tr key={size}><th>{size}</th><td>{54+3*i}</td><td>{64+2*i}</td></tr>)}</tbody></table></>;
}
export function AddressFields({value,prefix=''}:{value?:Partial<Address>;prefix?:string}){
  return <div className="field-grid">
    {([['name','Full name','name'],['line1','Address line 1','address-line1'],['line2','Address line 2 (optional)','address-line2'],['city','City','address-level2'],['region','Province / State','address-level1'],['postalCode','Postal code','postal-code'],['phone','Phone number','tel']] as const).map(([name,label,auto])=><label key={name}>{label}<input autoComplete={auto} name={prefix+name} required={name!=='line2'&&name!=='postalCode'} defaultValue={value?.[name]} type={name==='phone'?'tel':'text'}/></label>)}
    <label>Country<select name={prefix+'country'} defaultValue={value?.country||'PK'}><option value="PK">Pakistan</option><option value="US">United States</option></select></label>
  </div>;
}
export function readAddress(data:FormData):Address{
  return Object.fromEntries(['name','line1','line2','city','region','postalCode','phone','country'].map(key=>[key,String(data.get(key)||'')])) as Address;
}
export function TextLink({to,children}:{to:string;children:ReactNode}){
  return <Link className="text-link" to={to}>{children}<ArrowRight size={17}/></Link>;
}
