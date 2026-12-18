import { useEffect,useLayoutEffect,useRef,useState,type FormEvent } from 'react';
import gsap from 'gsap';
import { isDemoStore } from '../services/store-mode';
import { Link,NavLink,useLocation,useNavigate } from 'react-router-dom';
import { ArrowRight,ArrowUp,ArrowUpRight,Heart,Instagram,Menu,Moon,Search,ShoppingBag,Sun,UserRound } from 'lucide-react';
import { campaign,defaults,money,type Currency } from '../shared/contracts';
import { useBag,useCollections,useContent,useCurrency,usePreferences,useProducts,useSettings,useUI } from './data';
import { collectionCampaigns,media,studioImage } from './editorial-assets';
import { Dialog,EmailForm,Status } from './ui';
import { magneticHandlers } from './motion';
import { AnimatedWordmark, MaskedText, StaggeredText } from './motion/typography';
import { scheduleScrollRefresh, useBackToTop } from './motion/scroll';
import { fullMotion, editorialEase } from './motion/presets';
import { readStoreTheme, saveStoreTheme } from './theme';

const nav=[['Shop','/shop'],['Collections','/collections'],['Lookbook','/lookbook'],['About','/about']] as const;

const magnet = magneticHandlers;

export function SiteHeader(){
  const settings=useSettings().data??defaults,content=useContent().data;
  const open=useUI(s=>s.open),shown=useUI(s=>s.drawer),items=useBag().data??[];
  const {pathname}=useLocation();
  const [theme,setTheme]=useState(readStoreTheme);
  const nextTheme=theme==='dark'?'light':'dark';
  const [scrolled,setScrolled]=useState(()=>scrollY>60);
  useEffect(()=>{
    const update=()=>setScrolled(scrollY>60);
    update();
    window.addEventListener('scroll',update,{passive:true});
    return ()=>window.removeEventListener('scroll',update);
  },[]);
  const count=items.reduce((total,item)=>total+item.quantity,0);
  return <>
    <a className="skip" href="#main">Skip to content</a>
    <header className={'floating-header'+(pathname==='/'?' floating-header-campaign':'')+(scrolled?' is-scrolled':'')}>
      <div className="floating-bar">
        <div className="nav-brand">
          <button type="button" aria-label="Open menu" aria-expanded={shown==='menu'} aria-haspopup="dialog" className="icon-button editorial-menu-trigger" onClick={()=>open('menu')} {...magnet}><Menu size={22}/></button>
          <Link to="/" className="wordmark" aria-label={settings.brand+' home'}>{settings.brand}</Link>
        </div>
        <nav className="primary-nav" aria-label="Main navigation">{nav.map(([label,to])=><NavLink key={to} to={to}>{label}</NavLink>)}</nav>
        <div className="nav-tools">
          <button type="button" className="icon-button theme-toggle" aria-label={'Switch to '+nextTheme+' mode'} title={'Switch to '+nextTheme+' mode'}
            onClick={()=>{saveStoreTheme(nextTheme);setTheme(nextTheme);}} {...magnet}>
            {theme==='dark'?<Sun size={19}/>:<Moon size={19}/>}
          </button>
          <button type="button" aria-label="Search" aria-expanded={shown==='search'} aria-haspopup="dialog" className="icon-button nav-search" onClick={()=>open('search')} {...magnet}><Search size={19}/></button>
          <Link aria-label="Account" className="icon-button desktop-tool" to="/account" {...magnet}><UserRound size={19}/></Link>
          <Link aria-label="Wishlist" className="icon-button desktop-tool" to="/wishlist" {...magnet}><Heart size={19}/></Link>
          <button type="button" aria-label={'Open bag ('+count+')'} aria-expanded={shown==='bag'} aria-haspopup="dialog" className="icon-button bag-icon" onClick={()=>open('bag')} {...magnet}><ShoppingBag size={19}/>{count>0&&<span key={count} className="bag-count" aria-hidden>{count}</span>}</button>
        </div>
      </div>
      {content?.announcement&&<p className="floating-announcement">{content.announcement}</p>}
    </header>
  </>;
}

export function EditorialMenu({close}:{close:()=>void}){
  const available=useCollections().data;
  const shots=collectionCampaigns.filter(shot=>available?.some(c=>c.slug===shot.slug));
  const [index,setIndex]=useState(0);
  const selected=shots[index%Math.max(1,shots.length)];
  return <Dialog title="Navigation" className="editorial-menu" onClose={close}>
    <div className="editorial-menu-content">
      <div className="editorial-menu-main">
        <nav aria-label="Explore AUREN WEAR" className="editorial-menu-links">
          {nav.map(([label,to],i)=><Link to={to} key={to} onClick={close} onFocus={()=>setIndex(i)} onMouseEnter={()=>setIndex(i)} style={{ animationDelay: (i * .045) + 's' }}><span className="menu-index" aria-hidden>0{i+1}</span><StaggeredText>{label}</StaggeredText><ArrowUpRight size={27}/></Link>)}
        </nav>
        <nav className="editorial-menu-utility" aria-label="Customer shortcuts">{[['Account','/account'],['Wishlist','/wishlist'],['Track order','/track-order']].map(([label,to])=><Link onClick={close} to={to} key={to}>{label}<ArrowRight size={14}/></Link>)}</nav>
      </div>
      {selected&&<div className="editorial-menu-visual">
        <Link key={selected.slug} to={'/collections/'+selected.slug} onClick={close} className="editorial-menu-feature">
          <img src={media(selected.image)} alt={selected.alt} width="640" height="640"/>
          <span>{selected.title} <ArrowUpRight size={20}/></span>
        </Link>
        <div className="menu-previews" aria-label="Collection previews">{shots.map((shot,i)=><button type="button" key={shot.slug} onClick={()=>setIndex(i)} aria-pressed={selected.slug===shot.slug} aria-label={'Preview '+shot.title}>
          <img src={media(shot.image)} alt="" width="64" height="64"/>
        </button>)}</div>
      </div>}
    </div>
  </Dialog>;
}

export function SearchOverlay({close}:{close:()=>void}){
  const [term,setTerm]=useState(''),[debounced,setDebounced]=useState('');
  const navigate=useNavigate();
  useEffect(()=>{
    const delay=setTimeout(()=>setDebounced(term.trim()),180);
    return ()=>clearTimeout(delay);
  },[term]);
  const query=useProducts('limit=5&q='+encodeURIComponent(debounced),Boolean(debounced));
  const popular=useProducts('limit=3&featured=1',!debounced);
  const suggestions=debounced?query.data?.items:popular.data?.items;
  const currency=useCurrency();
  function search(e:FormEvent){
    e.preventDefault();
    if(!term.trim())return;
    close();
    navigate('/search?q='+encodeURIComponent(term.trim()));
  }
  return <Dialog title="Search the store" onClose={close} className="search-dialog search-v2">
    <form className="search-box" onSubmit={search}>
      <input autoFocus aria-label="Search products" value={term} onChange={event=>setTerm(event.target.value)} maxLength={100} placeholder="Search by style, color, or fit…"/>
      <button type="submit" className="icon-button" aria-label="Submit search"><ArrowUpRight size={23}/></button>
    </form>
    <div aria-live="polite" className="search-results">
      <span className="campaign-label">{debounced?'Matching styles':'From the latest drop'}</span>
      {debounced&&query.isError?<Status error={query.error} retry={()=>query.refetch()}/>:debounced&&query.isPending?<p>Searching…</p>:suggestions?.length?
        <ul className="suggestions">{suggestions.map(product=><li key={product._id} className="search-suggestion"><Link to={'/product/'+product.slug} onClick={close} aria-label={product.name} aria-describedby={'result-detail-'+product._id}>
          <img src={studioImage(product.media[0])} alt="" width="68" height="68"/><span>{product.name}<small id={'result-detail-'+product._id}>{product.variants[0]?money(product.variants[0].price,currency):product.fit}</small></span><ArrowUpRight size={16}/>
        </Link></li>)}</ul>:debounced?<p>No matching products.</p>:null}
    </div>
    <div className="search-shortcuts"><Link onClick={close} to="/shop">Browse the shop <ArrowUpRight size={16}/></Link>
      <Link onClick={close} to="/collections">Explore collections <ArrowUpRight size={16}/></Link></div>
  </Dialog>;
}

export function SiteFooter(){
  const settings=useSettings().data??defaults,content=useContent().data;
  const { pathname } = useLocation();
  const currency=useCurrency(),setCurrency=usePreferences(s=>s.setCurrency);
  const top = useBackToTop();
  const footer = useRef<HTMLElement>(null);
  useLayoutEffect(() => {
    const main = document.getElementById('main');
    if (!main) return;
    const refresh = new ResizeObserver(scheduleScrollRefresh);
    refresh.observe(main);
    return () => refresh.disconnect();
  }, [pathname]);
  useLayoutEffect(() => {
    const element = footer.current;
    if (!element) return;
    const mm = gsap.matchMedia();
    mm.add(fullMotion, () => {
      gsap.from(element.querySelectorAll('.footer-links > div'), { y: 15, clipPath: 'inset(0 0 34% 0)', stagger: .075,
        duration: .48, ease: editorialEase, scrollTrigger: { trigger: element.querySelector('.footer-links'), start: 'top 93%', once: true } });
      gsap.from(element.querySelectorAll('.footer-legal span'), { x: index => index ? 14 : -14, opacity: .55,
        scrollTrigger: { trigger: element.querySelector('.footer-mark'), start: 'top bottom', end: 'bottom 95%', scrub: .4 } });
    });
    return () => mm.revert();
  }, []);
  return <footer ref={footer} className="site-footer footer-v2">
    <div className="footer-news"><div><span className="campaign-label"><i/> Newsletter</span><h2><MaskedText>{content?.newsletterHeadline ?? campaign.newsletterHeadline}</MaskedText></h2>
      <p>New collections and dispatches from the studio.</p></div><EmailForm path="/newsletter" label="Newsletter email address" button="Subscribe"/></div>
    <div className="footer-links">
      <div><strong>Explore</strong>{nav.map(([label,to])=><Link key={to} to={to}>{label}</Link>)}</div>
      <div><strong>Client services</strong><Link to="/contact">Contact</Link><Link to="/track-order">Track your order</Link><Link to="/shipping-returns">Shipping & returns</Link><Link to="/size-guide">Size guide</Link><Link to="/faq">FAQ</Link></div>
      <div><strong>Information</strong><Link to="/privacy">Privacy</Link><Link to="/terms">Terms of service</Link><a href="/admin/">{isDemoStore?'Demo store operations':'Store operations'}</a>
        <label className="currency">Currency<select value={currency} onChange={event=>setCurrency(event.target.value as Currency)}>{settings.enabledCurrencies.map(c=><option key={c}>{c}</option>)}</select></label></div>
      <div className="footer-social">{settings.instagram&&<a href={settings.instagram} aria-label="Instagram" rel="noopener noreferrer"><Instagram size={20}/></a>}
        <button type="button" className="back-top" onClick={top}>Back to top <ArrowUp size={16}/></button></div>
    </div>
    <div className="footer-mark" aria-hidden><AnimatedWordmark key={pathname}>{settings.brand}</AnimatedWordmark></div>
    <div className="footer-legal"><span>© {new Date().getFullYear()} {settings.brand}</span><span>{isDemoStore?'Store demo · ':''}{settings.tagline}</span></div>
  </footer>;
}
