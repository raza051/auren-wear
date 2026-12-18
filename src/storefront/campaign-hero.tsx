import { useCallback,useLayoutEffect,useRef,useState } from 'react';
import { ArrowDownRight,ArrowUpRight } from 'lucide-react';
import gsap from 'gsap';
import { campaign,type Content } from '../shared/contracts';
import { MagneticButton } from './motion';
import { useCampaignPointer } from './campaign-motion';
import { media } from './editorial-assets';
import { useBrandIntro } from './motion/BrandPreloader';
import { editorialEase, fullMotion, touchPointer } from './motion/presets';

export function CampaignHero({data}:{data:Content}){
  const root=useRef<HTMLElement>(null);
  const { held, reportHero } = useBrandIntro();
  const [wallReady,setWallReady]=useState(false),[modelReady,setModelReady]=useState(false);
  const defaultMedia=data.heroMedia===campaign.heroMedia;
  const stage=wallReady&&(!defaultMedia||modelReady);
  const scene=defaultMedia?media('hero-stage'):data.heroMedia;
  const decodeWall=useCallback((image:HTMLImageElement|null)=>{
    if(image?.complete)void image.decode().catch(()=>null).then(()=>setWallReady(true));
  },[]);
  const decodeModel=useCallback((image:HTMLImageElement|null)=>{
    if(image?.complete)void image.decode().catch(()=>null).then(()=>setModelReady(true));
  },[]);
  useCampaignPointer(root,'.campaign-figure-drift',17);
  useLayoutEffect(() => { reportHero(stage); return () => reportHero(false); }, [reportHero, stage]);

  useLayoutEffect(() => {
    const frame = root.current;
    if (!stage || held || !frame) return;
    const mm = gsap.matchMedia();
    mm.add({ motion: fullMotion, touch: touchPointer }, ({ conditions }) => {
      if (!conditions?.motion) return;
      const touch = conditions.touch;
      const q = gsap.utils.selector(frame);
      const entrance = gsap.timeline({ defaults: { ease: editorialEase } });
      const alreadyScrolled = frame.getBoundingClientRect().bottom < innerHeight * .35;
      if (!alreadyScrolled) entrance
        .from(q('.campaign-wall'), { clipPath: 'inset(25% 0 27% 0)', scale: 1.055, duration: .52 }, 0)
        .from(q('.campaign-line-behind span'), { yPercent: 116, scaleX: .91, duration: .6 }, .12)
        .from(q('.campaign-figure'), { clipPath: 'inset(100% 0 0 0)', y: 28, scale: 1.06, duration: .62 }, .22)
        .from(q('.campaign-line-front span'), { yPercent: 118, duration: .54 }, .43)
        .fromTo(q('.campaign-stroke path'), { strokeDasharray: 1, strokeDashoffset: 1 }, { strokeDashoffset: 0, duration: .55 }, .52)
        .from(q('[data-campaign-meta]'), { clipPath: 'inset(100% 0 0 0)', opacity: .25, duration: .33, stagger: .055 }, .65);
      gsap.timeline({ defaults: { ease: 'none' },
        scrollTrigger: { trigger: frame, start: 'top top', end: 'bottom top', scrub: touch ? true : .35 } })
        .to(q('.campaign-wall img'), { yPercent: touch ? 8 : 15 }, 0)
        .fromTo(q('.campaign-figure'), { '--hero-drift-scale': 1, '--hero-drift-y': '0%' },
          { '--hero-drift-scale': touch ? 1.06 : 1.09, '--hero-drift-y': touch ? '2%' : '4%' }, 0)
        .fromTo(q('.campaign-line-behind'), { '--hero-heading-x': '0px', '--hero-heading-y': '0px' },
          { '--hero-heading-x': touch ? '0px' : '-20px', '--hero-heading-y': touch ? '-24px' : '-45px' }, 0)
        .fromTo(q('.campaign-line-front'), { '--hero-heading-x': '0px', '--hero-heading-y': '0px' },
          { '--hero-heading-x': touch ? '0px' : '12px', '--hero-heading-y': touch ? '26px' : '49px' }, 0)
        .to(q('.campaign-stroke'), { yPercent: -7, scaleX: 1.07, opacity: .35 }, 0)
        .fromTo(q('.campaign-edition, .campaign-index'), { '--hero-meta-opacity': 1 }, { '--hero-meta-opacity': .16 }, 0);
    });
    return () => mm.revert();
  }, [stage, scene, held]);


  return <section className={'hero campaign-v2'+(defaultMedia?'':' campaign-custom')} data-cursor data-stage={stage?'ready':undefined} data-intro-held={held || undefined} ref={root} aria-labelledby="campaign-title">
    <div className="campaign-wall" aria-hidden>
      <img className="hero-photo" src={scene} srcSet={defaultMedia?media('hero-stage-960')+' 960w, '+scene+' 1800w':undefined} sizes="100vw" width="1800" height="1200" fetchPriority="high"
        alt="" onLoad={event=>decodeWall(event.currentTarget)} onError={()=>setWallReady(true)} ref={decodeWall}/>
    </div>
    <div className="campaign-vignette" aria-hidden/>
    <div className="campaign-grain" aria-hidden/>
    <h1 id="campaign-title" className={stage?'hero-visible':''}>
      <span className="campaign-line campaign-line-behind"><span>{data.heroTop}</span></span>{' '}
      <span className="campaign-line campaign-line-front"><span>{data.heroBottom}</span></span>
    </h1>
    {defaultMedia&&<div className="campaign-figure-drift" aria-hidden><img className="campaign-figure" src={media('hero-figure')} srcSet={media('hero-figure-440')+' 440w, '+media('hero-figure')+' 820w'} sizes="(max-width: 700px) 90vw, 42vw" alt="" width="820" height="1230" fetchPriority="high" onLoad={event=>decodeModel(event.currentTarget)} onError={()=>setModelReady(true)} ref={decodeModel}/></div>}
    <svg className="campaign-stroke" viewBox="0 0 1440 760" preserveAspectRatio="none" aria-hidden>
      <path pathLength="1" vectorEffect="non-scaling-stroke" d="M -60 571 C 244 651 566 641 883 513 C 1151 405 1286 248 1227 222 C 1180 201 1060 295 1052 377 C 1042 481 1248 441 1505 302"/>
    </svg>
    <p className="campaign-edition" data-campaign-meta>{data.edition}</p>
    <a className="campaign-index" href="#latest" data-campaign-meta aria-label="Scroll to the latest drop">
      <ArrowDownRight size={19}/><span>Scroll to explore</span>
    </a>
    <div className="campaign-bottom">
      <p data-campaign-meta>{data.heroCopy}</p>
      <div data-campaign-meta><MagneticButton to="/shop">Shop Collection <ArrowUpRight size={18}/></MagneticButton></div>
    </div>
  </section>;
}
