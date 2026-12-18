import { useCallback,useEffect,useRef,useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { ArrowLeft,ArrowRight,ArrowUpRight,Plus } from 'lucide-react';
import { AnimatePresence,motion,useReducedMotion } from 'motion/react';
import { useCollectionRail, useEditorialMotion, useGarmentStory } from './motion/homepage-motion';
import { BlurText, MaskedText, RollingNumber, ScrollTextReveal, SplitTextReveal, TextPressure } from './motion/typography';
import { magneticHandlers } from './motion';

import { campaign,type Content,type Product } from '../shared/contracts';
import { api } from '../services/client';
import { useCollections,useCurrency,useProduct } from './data';
import { Dialog,EmailForm,LookbookGrid,TextLink } from './ui';

import { useCampaignPointer } from './campaign-motion';
import { collectionCampaigns,editorialLookbook,media,studyImage } from './editorial-assets';
import { ReviewEntries,useReviews } from './reviews';

export function GarmentStage({product}:{product:Product}){
  const stage=useRef<HTMLElement>(null);
  const [selected,setColor]=useState('');
  const [active,setActive]=useState(0);
  const manual = useRef(false);
  const [manualSelected, setManualSelected] = useState(false);
  const selectChapter = useCallback((chapter: number) => { if (!manual.current) setActive(chapter); }, []);
  const selectDetail = (chapter: number) => { manual.current = true; setManualSelected(true); setActive(chapter); };
  useGarmentStory(stage, selectChapter);
  const reduced=useReducedMotion();
  const colors=[...new Map(product.variants.map(variant=>[variant.color,variant])).values()];
  const variant=colors.find(item=>item.color===selected)??colors[0];
  const image=studyImage(variant?.media[0]??product.media[0]);
  const details=[
    {name:'Fleece weight',value:product.weight+' · '+product.material,x:44,y:35},
    {name:'Shoulder & fit',value:product.fit+' fit, with a relaxed shoulder.',x:67,y:42},
    {name:'Care',value:product.care,x:41,y:76},
  ];
  useCampaignPointer(stage,'.viewer-tilt',15,6);

  return <div className="viewer-frame"><section className="viewer garment-stage" ref={stage} data-cursor aria-labelledby="study-title">
    <div className="viewer-outline" aria-hidden>{product.weight}</div>
    <div className="viewer-intro">
      <span className="campaign-label"><i/> Garment study / 01</span>
      <h2 id="study-title"><BlurText>{product.name}</BlurText></h2>
      <TextLink to={'/product/'+product.slug}>Explore the hoodie</TextLink>
    </div>
    <div className="viewer-stage-image">
      <div className="viewer-scale"><div className="viewer-tilt">
        <AnimatePresence initial={false}>
          <motion.img className={'viewer-product '+(image.cutout?'is-cutout':'is-packshot')} key={image.src} src={image.src}
            alt={product.name+(variant?' in '+variant.color:'')} loading="lazy" width="720" height="720"
            initial={reduced?false:{opacity:0,scale:1.03}}
            animate={{opacity:1,scale:1}} exit={{opacity:0}} transition={{duration:reduced?0:.32}}/>
        </AnimatePresence>
      </div>
      <div className="viewer-hotspot-plane">{details.map(({name,x,y},i)=><button key={name} className="viewer-pin" style={{left:x+'%',top:y+'%'}} type="button"
          aria-label={name} aria-pressed={active===i} onClick={()=>selectDetail(i)}><Plus size={16}/><span aria-hidden>0{i+1}</span></button>)}</div>
      </div>
    </div>
    <div className="viewer-spec">
      <div className="viewer-finish"><span className="campaign-label">Finish / {variant?.color}</span><div className="swatches" aria-label="Garment study colors">
        {colors.map(color=><button key={color.color} onClick={()=>{manual.current=true;setColor(color.color);}} title={color.color}
          aria-label={color.color} aria-pressed={variant?.color===color.color} style={{'--swatch':color.hex} as React.CSSProperties}/>)}
      </div></div>
      <div className="viewer-panel">
        <div className="viewer-detail-tabs" aria-label="Garment details">{details.map((detail,i)=><button type="button" key={detail.name}
          aria-pressed={active===i} onClick={()=>selectDetail(i)}>0{i+1}<span>{detail.name}</span></button>)}</div>
        <div className="viewer-detail" aria-live={manualSelected ? "polite" : "off"}>
          {details.map(detail=><div className="viewer-detail-measure" key={detail.name} aria-hidden="true">
            <span>{detail.name}</span><p>{detail.value}</p>
          </div>)}
          <motion.div key={active} initial={reduced?false:{opacity:.45,y:5}} animate={{opacity:1,y:0}} transition={{duration:reduced?0:.18}}>
            <h3>{details[active].name}</h3><p>{details[active].value}</p>
          </motion.div>
        </div>
      </div>
    </div>
  </section></div>;
}

export function CollectionJourney(){
  const root=useRef<HTMLElement>(null),rail=useRef<HTMLDivElement>(null);
  const collectionQuery=useCollections();
  const links=collectionCampaigns.filter(take=>collectionQuery.data?.some(c=>c.slug===take.slug));
  const length=links.length;
  useCollectionRail(root, rail, length);
  if(!length)return null;
  return <div className="collection-journey-frame">
    <section className="collection-journey" ref={root} aria-labelledby="collection-journey">
      <div className="editorial-heading"><div><span className="campaign-label"><i/> The collection index</span>
        <h2 id="collection-journey"><MaskedText>Collections.</MaskedText></h2></div><TextLink to="/collections">View all collections</TextLink></div>
      <div id="collection-campaigns" className="collection-rail" ref={rail} role="group" aria-label="Collection campaigns">
        {links.map(({slug,title,image,alt},i)=><Link to={'/collections/'+slug} aria-label={'Explore '+title} key={slug} className={'collection-shot shot-'+i}>
          <div className="collection-shot-image"><img src={media(image)} alt={alt} loading="lazy" width="640" height="640"/>
            <span aria-hidden className="collection-shot-number">0{i+1}</span></div>
          <span className="collection-shot-caption"><strong>{title}</strong><span>Explore <ArrowUpRight size={17}/></span></span>
        </Link>)}
      </div>
      <div className="rail-footer">
        <div className="rail-progress" aria-hidden><i/></div>
        <div className="rail-controls" role="group" aria-label="Browse collection campaigns">
          <button type="button" data-rail-step="previous" aria-label="Previous collection" aria-controls="collection-campaigns"><ArrowLeft size={17}/></button>
          <button type="button" data-rail-step="next" aria-label="Next collection" aria-controls="collection-campaigns"><ArrowRight size={17}/></button>
        </div>
      </div>
    </section>
  </div>;
}

export function Manifesto({data}:{data:Content}){
  const section=useRef<HTMLElement>(null);
  useEditorialMotion(section, "manifesto");
  const main=data.manifestoMedia===campaign.manifestoMedia?media('field-graphic'):data.manifestoMedia;
  return <section className="manifesto-v2" ref={section} aria-labelledby="manifesto-title">
    <div className="manifesto-copy"><span className="campaign-label"><i/> Studio manifesto</span>
      <h2 id="manifesto-title"><ScrollTextReveal>{data.manifesto}</ScrollTextReveal></h2>
      <TextLink to="/about">Inside the studio</TextLink>
    </div>
    <div className="manifesto-photos">
      <div className="manifesto-photo-a" data-cursor><img src={main} alt="AUREN WEAR model in a graphite hoodie" width="640" height="640" loading="lazy"/></div>
      <div className="manifesto-photo-b"><img src={media('field-zip-up')} alt="AUREN WEAR olive hoodie in an industrial corridor" width="640" height="640" loading="lazy"/></div>
      <svg className="manifesto-mark" viewBox="0 0 68 68" aria-hidden><path pathLength="1" d="M34 0v68M0 34h68M10 10l48 48M58 10 10 58" stroke="currentColor" strokeWidth="2" fill="none"/></svg>
    </div>
  </section>;
}

type DropInfo={name:string;releaseAt:string;available:boolean;released:boolean;summary:string;slug:string};

function ReleaseCountdown({ deadline, onElapsed }: { deadline: string; onElapsed: () => void }) {
  const [now, setNow] = useState(Date.now);
  const end = Date.parse(deadline);
  useEffect(() => {
    const timer = window.setInterval(() => {
      const timestamp = Date.now();
      setNow(timestamp);
      if (timestamp >= end) { clearInterval(timer); onElapsed(); }
    }, 1000);
    return () => clearInterval(timer);
  }, [end, onElapsed]);
  const remaining = Math.max(0, Math.ceil((end - now) / 1000));
  const values = [['Days', Math.floor(remaining / 86400)], ['Hours', Math.floor(remaining / 3600) % 24],
    ['Min', Math.floor(remaining / 60) % 60], ['Sec', remaining % 60]] as const;
  return <div className="countdown" aria-label="Time until release">
    {values.map(([label, value]) => <div key={label}>
      <div className="countdown-window"><RollingNumber value={value}/></div><span>{label}</span>
    </div>)}
  </div>;
}

export function LimitedRelease({content}:{content:Content}){
  const currency=useCurrency();
  const section=useRef<HTMLElement>(null);
  const [dialog,setDialog]=useState(false);
  const query=useQuery({queryKey:['drop',content.dropSlug,currency],queryFn:()=>api<DropInfo>('/drops/'+content.dropSlug+'?currency='+currency),refetchInterval:30000});
  const item=query.data,released=item?.released;
  const details=useProduct(item?.released?item.slug:'');
  const refetch=query.refetch;
  const refreshDrop=useCallback(()=>{void refetch();},[refetch]);
  useEditorialMotion(section, 'release', Boolean(item));
  if(!item)return null;
  const photo=content.dropMedia===campaign.dropMedia?media('after-hours'):content.dropMedia;
  const release=new Intl.DateTimeFormat('en-PK',{dateStyle:'long',timeZone:'Asia/Karachi'}).format(new Date(item.releaseAt));
  return <section className="release-v2" aria-labelledby="release-title" ref={section}>
    <div className="release-picture" data-cursor>
      <img src={photo} alt="Graphite hoodie styled for the After Hours capsule" width="640" height="640" loading="lazy"/>
      <span className="release-edition" aria-hidden>01</span>
      <svg className="release-signature" aria-hidden viewBox="0 0 250 54"><path pathLength="1" d="M2 47C68 30 133 31 187 9S246 3 211 19l-65 32"/></svg>
    </div>
    <div className="release-copy">
      <span className="campaign-label"><i/> Limited release{isDemoStore?' · Demo schedule':''}</span>
      <h2 id="release-title"><MaskedText>{item.name + '.'}</MaskedText></h2>
      <p className="release-spec">{details.data?.summary??item.summary}</p>
      <p className="release-date">Scheduled {release} · PKT</p>
      {!released?<><ReleaseCountdown deadline={item.releaseAt} onElapsed={refreshDrop}/>
      <button className="button button-lime magnetic-control" {...magneticHandlers} onClick={()=>setDialog(true)}>Notify me <ArrowUpRight size={16}/></button></>:item.available?
        <Link className="button button-lime" to={'/product/'+item.slug}>Shop the release <ArrowUpRight size={16}/></Link>:<p>Sold out</p>}
    </div>
    {dialog&&<Dialog title="Get release updates" onClose={()=>setDialog(false)}><EmailForm label="Email for release notification" button="Notify me" path={'/drops/'+item.slug+'/notify'}/></Dialog>}
  </section>;
}

export function CampaignLookbook({content}:{content:Content}){
  return <section className="lookbook-section magazine-section" aria-labelledby="lookbook-title">
    <div className="editorial-heading"><div><span className="campaign-label"><i/> Campaign lookbook</span>
      <h2 id="lookbook-title"><SplitTextReveal effect="across">{content.lookbookTitle}</SplitTextReveal></h2></div>
      <TextLink to="/lookbook">View lookbook</TextLink></div>
    <LookbookGrid items={editorialLookbook(content.lookbook)}/>
  </section>;
}

export function Community(){
  const reviews=useReviews();
  return <section className="community-v2" aria-labelledby="community-title">
    <div><span className="campaign-label">AUREN WEAR community</span>
    <h2 id="community-title"><TextPressure>{reviews.data?.total?'In the community.':'Worn your way.'}</TextPressure></h2></div>
    {reviews.data?.total?<ReviewEntries data={reviews.data}/>:<div><p>Have an AUREN WEAR piece? Tell us how you wear it.</p>
      <Link to="/account/orders" className="text-link">Review a purchase <ArrowRight size={17}/></Link></div>}
  </section>;
}
import { isDemoStore } from '../services/store-mode';
