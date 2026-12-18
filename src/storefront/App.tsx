import { lazy,Suspense,useEffect,useState } from 'react';
import { Link,useLocation,Route,Routes } from 'react-router-dom';
import { ArrowUpRight,Minus,Plus,Trash2 } from 'lucide-react';
import { money } from '../shared/contracts';
import { useBag,useCommerce,useCurrency,useUI } from './data';
import { Dialog,Status } from './ui';
import { EditorialMenu,SearchOverlay,SiteFooter,SiteHeader } from './navigation-v2';
import { DesktopCursor } from './motion';
import { BrandIntroProvider } from './motion/BrandPreloader';
import { SmoothScrollProvider, PageTransition, ScrollProgress } from './motion/scroll';

const Home=lazy(()=>import('./home'));
const Catalog=lazy(()=>import('./catalog'));
const Product=lazy(()=>import('./product'));
const Checkout=lazy(()=>import('./checkout'));
const Account=lazy(()=>import('./account'));
const Editorial=lazy(()=>import('./editorial'));
export function BagLines({compact=false}:{compact?:boolean}){
  const query=useBag(), commerce=useCommerce(),[busy,setBusy]=useState(false);
  const items=query.data||[];
  if(query.isError)return <Status error={query.error} retry={()=>query.refetch()}/>;
  if(query.isPending)return <Status text="Loading your bag…"/>;
  if(!items.length)return <Status text="Your bag is empty."/>;

  async function set(id:string,quantity:number){
    setBusy(true);
    const next=items.map(i=>i.variantId===id?{...i,quantity}:i).filter(i=>i.quantity);
    await commerce.setBag(next);setBusy(false);
  }
  return <ul className={'bag-lines '+(compact?'compact':'')}>{items.map(i=><li key={i.variantId}>
    {i.media&&<img src={i.media} alt="" width="96" height="96"/>}
    <div>{i.slug?<Link to={'/product/'+i.slug}>{i.name}</Link>:<strong>{i.name}</strong>}<p>{i.color} · {i.size}</p>{i.price!==undefined&&<p>{money(i.price*i.quantity,i.currency)}</p>}{i.stock<i.quantity&&<p className="form-error">Only {i.stock} available</p>}
      <div className="quantity"><button aria-label={'Decrease '+i.name+' quantity'} disabled={busy||i.quantity===1} onClick={()=>void set(i.variantId,i.quantity-1)}><Minus size={14}/></button><span>{i.quantity}</span><button aria-label={'Increase '+i.name+' quantity'} disabled={busy||i.quantity>=Math.min(10,i.stock)} onClick={()=>void set(i.variantId,i.quantity+1)}><Plus size={14}/></button></div>
    </div><button disabled={busy} className="icon-button remove-row" aria-label={'Remove '+i.name} onClick={()=>void set(i.variantId,0)}><Trash2 size={17}/></button>
  </li>)}</ul>;
}
function Drawers(){
  const drawer=useUI(s=>s.drawer),open=useUI(s=>s.open);
  const {pathname}=useLocation();
  const close=()=>open(null);
  const items=useBag().data||[];
  const currency=useCurrency(), total=items.filter(i=>i.currency===currency).reduce((sum,i)=>sum+(i.price||0)*i.quantity,0);
  useEffect(()=>{open(null);},[pathname,open]);
  if(drawer==='search')return <SearchOverlay close={close}/>;
  if(drawer==='menu')return <EditorialMenu close={close}/>;
  if(drawer==='bag')return <Dialog title="Your bag" className="drawer" onClose={close}>
    <BagLines compact/>{items.length>0?<div className="drawer-actions"><div><strong>Subtotal</strong><strong>{money(total,currency)}</strong></div><Link onClick={close} className="button button-lime" to="/checkout">Checkout <ArrowUpRight size={16}/></Link><Link onClick={close} className="button button-outline" to="/cart">View bag</Link></div>:<Link onClick={close} className="button button-lime" to="/shop">Explore the collection <ArrowUpRight size={16}/></Link>}
  </Dialog>;
  return null;
}
export function App(){
  const toast=useUI(s=>s.toast);
  return <SmoothScrollProvider><BrandIntroProvider><SiteHeader/><ScrollProgress/><DesktopCursor/><PageTransition><Suspense fallback={<Status text="Loading AUREN WEAR…"/>}><Routes>
    <Route index element={<Home/>}/>
    {['shop','search','wishlist','collections','collections/:slug'].map(path=><Route key={path} path={path} element={<Catalog/>}/>)}
    <Route path="product/:slug" element={<Product/>}/>
    {['cart','checkout','order-success','track-order'].map(path=><Route key={path} path={path} element={<Checkout/>}/>)}
    {['login','register','forgot-password','reset-password','account','account/orders','account/orders/:number','account/addresses'].map(path=><Route key={path} path={path} element={<Account/>}/>)}
    <Route path="*" element={<Editorial/>}/>
  </Routes></Suspense></PageTransition><SiteFooter/><Drawers/><div className={'toast '+(toast?'active':'')} role="status" aria-live="polite">{toast}</div></BrandIntroProvider></SmoothScrollProvider>;
}
