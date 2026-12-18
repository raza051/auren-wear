import { useLayoutEffect,type RefObject } from 'react';
import gsap from 'gsap';

export function useCampaignPointer(root: RefObject<HTMLElement|null>, selector: string, distance=14, tilt=0) {
  useLayoutEffect(()=>{
    const surface=root.current, target=surface?.querySelector<HTMLElement>(selector);
    if(!surface||!target)return;
    const media=gsap.matchMedia();
    media.add('(hover: hover) and (pointer: fine) and (prefers-reduced-motion: no-preference)',()=>{
      const x=gsap.quickTo(target,'x',{duration:.6,ease:'power3.out'});
      const y=gsap.quickTo(target,'y',{duration:.6,ease:'power3.out'});
      const rotateY=gsap.quickTo(target,'rotationY',{duration:.65});
      const rotateX=gsap.quickTo(target,'rotationX',{duration:.65});
      const move=(event:PointerEvent)=>{
        const box=surface.getBoundingClientRect();
        const horizontal=2*(event.clientX-box.left)/box.width-1;
        const vertical=2*(event.clientY-box.top)/box.height-1;
        x(horizontal*distance);
        y(vertical*distance*.65);
        if(tilt){rotateY(horizontal*tilt);rotateX(-vertical*tilt);}
      };
      const reset=()=>{x(0);y(0);rotateX(0);rotateY(0);};
      surface.addEventListener('pointermove',move,{passive:true});
      surface.addEventListener('pointerleave',reset);
      return ()=>{
        surface.removeEventListener('pointermove',move);
        surface.removeEventListener('pointerleave',reset);
        gsap.killTweensOf(target);
      };
    });
    return ()=>media.revert();
  },[root,selector,distance,tilt]);
}
