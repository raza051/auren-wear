import { useEffect,useLayoutEffect,useRef } from 'react';
import { Link } from 'react-router-dom';
import { ArrowUpRight } from 'lucide-react';
import { campaign } from '../shared/contracts';
import { useContent,useProducts } from './data';
import { Marquee,SkeletonLoader } from './motion';
import { KineticHeading, DecryptedText } from './motion/typography';
import { useLatestDrop } from './motion/homepage-motion';
import { scheduleScrollRefresh } from './motion/scroll';
import { ProductCard,Status } from './ui';
import { CampaignHero } from './campaign-hero';
import { CampaignLookbook,CollectionJourney,Community,GarmentStage,LimitedRelease,Manifesto } from './campaign-sections';

export default function Home(){
  const content=useContent().data??campaign,featured=useProducts('featured=1&limit=3');
  const products=featured.data?.items??[];
  const layout=useRef<HTMLDivElement>(null);
  const latest=useRef<HTMLElement>(null);
  useLatestDrop(latest, products.length);
  useLayoutEffect(()=>{
    const element=layout.current;
    if(!element)return;
    const observer=new ResizeObserver(scheduleScrollRefresh);
    observer.observe(element);
    return ()=>observer.disconnect();
  },[]);
  useEffect(()=>{document.title='AUREN WEAR — Beyond Ordinary.';},[]);
  return <div className="campaign-home" ref={layout}>
    <CampaignHero data={content}/>
    <Marquee/>
    <section className="featured drop-editorial" id="latest" aria-labelledby="latest-heading" ref={latest}>
      <div className="editorial-heading">
        <div><span className="campaign-label"><i/> <DecryptedText>The first edition</DecryptedText></span><KineticHeading id="latest-heading">LATEST DROP.</KineticHeading></div>
        <Link className="text-link" to="/shop">View all <ArrowUpRight size={17}/></Link>
      </div>
      {featured.isPending?<SkeletonLoader/>:featured.isError?<Status error={featured.error} retry={()=>featured.refetch()}/>:products.length?
        <div className="drop-grid">{products.map((product,i)=><ProductCard key={product._id} product={product} campaignNumber={i+1}/>)}</div>:
        <Status text="The next collection is being prepared."/>}
    </section>
    {products[0]&&<GarmentStage product={products[0]}/>}
    <CollectionJourney/>
    <Manifesto data={content}/>
    <LimitedRelease content={content}/>
    <CampaignLookbook content={content}/>
    <Community/>
  </div>;
}
