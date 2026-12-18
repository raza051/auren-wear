import { useEffect,useRef,type PointerEvent as ReactPointerEvent,type ReactNode } from 'react';
import { fullMotion } from './motion/presets';
import { Link } from 'react-router-dom';
import gsap from 'gsap';
import { ScrollVelocityText } from './motion/typography';
import { motion,useMotionValue,useReducedMotion,useSpring } from 'motion/react';


export function TextReveal({children,className,split=false}:{children:ReactNode;className?:string;split?:boolean}){
  const root=useRef<HTMLSpanElement>(null);
  useEffect(()=>{
    if(!root.current)return;
    const context=gsap.matchMedia();
    context.add('(prefers-reduced-motion: no-preference)',()=>{
      const targets=root.current!.querySelectorAll('[data-reveal-piece]');
      gsap.from(targets,{yPercent:105,duration:.85,stagger:split ? .043 : 0,ease:'power4.out',scrollTrigger:{trigger:root.current,start:'top 94%'}});
    });
    return ()=>context.revert();
  },[split]);
  const words=split&&typeof children==='string'?children.trim().split(/\s+/):null;
  return <span className={'reveal '+(className||'')} ref={root}>{words?<><span className="sr-only">{children}</span><span aria-hidden>{words.map((word,i)=><span className="reveal-word" key={i}><span data-reveal-piece>{word}</span>{i<words.length-1?' ':null}</span>)}</span></>:<span data-reveal-piece>{children}</span>}</span>;
}
export const AnimatedText=TextReveal;
export const magneticHandlers = {
  onPointerMove(event: ReactPointerEvent<HTMLElement>) {
    if (event.pointerType !== 'mouse' || !matchMedia(fullMotion).matches) return;
    const element = event.currentTarget;
    const rect = element.getBoundingClientRect();
    element.style.setProperty('--magnet-x', (event.clientX - rect.left - rect.width / 2) * .16 + 'px');
    element.style.setProperty('--magnet-y', (event.clientY - rect.top - rect.height / 2) * .19 + 'px');
  },
  onPointerLeave(event: ReactPointerEvent<HTMLElement>) {
    event.currentTarget.style.removeProperty('--magnet-x');
    event.currentTarget.style.removeProperty('--magnet-y');
  },
};
export function MagneticButton({to,children}:{to:string;children:ReactNode}){
  return <Link to={to} className="button button-lime magnetic-control" {...magneticHandlers}>{children}</Link>;
}
export function Marquee(){
  return <ScrollVelocityText label="No rules. No limits. No ordinary.">
    {[0,1,2].map(copy=><span className="marquee-phrase" key={copy}>
      NO RULES. <b>✦</b> <em>NO LIMITS.</em> <b>✦</b> NO ORDINARY. <b>✦</b>
    </span>)}
  </ScrollVelocityText>;
}
export function GrainOverlay(){return <span aria-hidden className="grain"/>;}
export function SkeletonLoader({count=3}:{count?:number}){return <div className="product-grid skeleton-grid" aria-label="Loading products">{Array.from({length:count},(_,i)=><div className="skeleton" key={i}/>)}</div>;}
export function ImageReveal({src,alt,className}:{src:string;alt:string;className?:string}){
  const reduced=useReducedMotion();
  return <motion.img src={src} alt={alt} loading="lazy" className={className} initial={reduced?false:{clipPath:'inset(0 0 7% 0)'}} whileInView={{clipPath:'inset(0 0 0% 0)'}} viewport={{once:true}} transition={{duration:.8}}/>;
}
export const ParallaxImage=ImageReveal;
 
export function DesktopCursor(){
  const reduced=useReducedMotion(),root=useRef<HTMLSpanElement>(null);
  const x=useMotionValue(-80),y=useMotionValue(-80);
  const smoothX=useSpring(x,{stiffness:460,damping:37,mass:.32});
  const smoothY=useSpring(y,{stiffness:460,damping:37,mass:.32});
  useEffect(()=>{
    if(reduced||!matchMedia('(hover:hover) and (pointer:fine)').matches)return;
    const move=(event:PointerEvent)=>{
      if(event.pointerType!=='mouse')return;
      const target=event.target instanceof Element?event.target:null;
      const show=Boolean(target?.closest('[data-cursor]')&&!target.closest('a, button, input, [role=button]'));
      x.set(event.clientX);y.set(event.clientY);
      root.current?.toggleAttribute('data-visible',show);
    };
    const hide=()=>root.current?.removeAttribute('data-visible');
    window.addEventListener('pointermove',move,{passive:true});
    window.addEventListener('pointerout',hide);
    window.addEventListener('blur',hide);
    return ()=>{
      window.removeEventListener('pointermove',move);
      window.removeEventListener('pointerout',hide);
      window.removeEventListener('blur',hide);
    };
  },[reduced,x,y]);
  if(reduced)return null;
  return <motion.span ref={root} className="campaign-cursor" style={{x:smoothX,y:smoothY}} aria-hidden><i/></motion.span>;
}
