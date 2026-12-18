import { createContext, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useLocation, useNavigationType } from 'react-router-dom';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import Lenis from 'lenis';
import { motion } from 'motion/react';
import { fullMotion, precisePointer, reducedMotion, wipeEase } from './presets';

gsap.registerPlugin(ScrollTrigger);
ScrollTrigger.config({ ignoreMobileResize: true });

let refreshFrame = 0;
export function scheduleScrollRefresh() {
  if (refreshFrame) return;
  refreshFrame = requestAnimationFrame(() => {
    refreshFrame = 0;
    ScrollTrigger.refresh();
  });
}

type ScrollSample = { y: number; velocity: number; direction: -1 | 0 | 1 };
type ScrollState = { lenis: Lenis | null; sample: ScrollSample };
const ScrollContext = createContext<ScrollState>({ lenis: null, sample: { y: 0, velocity: 0, direction: 0 } });
export const useScrollState = () => useContext(ScrollContext);

export function SmoothScrollProvider({ children }: { children: ReactNode }) {
  const state = useMemo<ScrollState>(() => ({ lenis: null, sample: { y: scrollY, velocity: 0, direction: 0 } }), []);
  useEffect(() => {
    let lastY = scrollY;
    let lastTime = performance.now();
    const update = () => {
      const y = scrollY;
      const now = performance.now();
      const delta = y - lastY;
      if (delta !== 0) {
        state.sample = { y, velocity: delta * 1000 / Math.max(12, now - lastTime), direction: delta > 0 ? 1 : -1 };
      }
      lastY = y;
      lastTime = now;
    };
    let idle = 0;
    const record = () => {
      update();
      clearTimeout(idle);
      idle = window.setTimeout(() => { state.sample.velocity = 0; }, 120);
    };
    addEventListener('scroll', record, { passive: true });

    const responsive = gsap.matchMedia();
    responsive.add(precisePointer + ' and ' + fullMotion, () => {
      const lenis = new Lenis({ anchors: true, stopInertiaOnNavigate: true, prevent: node => node instanceof HTMLDialogElement || node.matches('.collection-rail') });
      state.lenis = lenis;
      const off = lenis.on('scroll', ScrollTrigger.update);
      const tick = (seconds: number) => lenis.raf(seconds * 1000);
      gsap.ticker.add(tick);
      return () => {
        state.lenis = null;
        gsap.ticker.remove(tick);
        off();
        lenis.destroy();
      };
    });
    return () => { clearTimeout(idle); removeEventListener('scroll', record); responsive.revert(); };
  }, [state]);

  return <ScrollContext.Provider value={state}>{children}</ScrollContext.Provider>;
}

export function ScrollProgress() {
  const bar = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const update = () => {
      const node = bar.current;
      if (node) node.style.transform = 'scaleX(' + Math.min(1, scrollY / Math.max(1, document.documentElement.scrollHeight - innerHeight)) + ')';
    };
    const resize = new ResizeObserver(update);
    resize.observe(document.body);
    addEventListener('scroll', update, { passive: true });
    update();
    return () => { resize.disconnect(); removeEventListener('scroll', update); };
  }, []);
  return <div ref={bar} className="scroll-progress" aria-hidden/>;
}

function scrollImmediately(state: ScrollState, top: number) {
  if (state.lenis) state.lenis.scrollTo(top, { immediate: true, force: true });
  else window.scrollTo({ top, behavior: 'instant' });
}

export function useBackToTop() {
  const scroll = useScrollState();
  return () => {
    if (scroll.lenis) scroll.lenis.scrollTo(0);
    else window.scrollTo({ top: 0, behavior: matchMedia(reducedMotion).matches ? 'instant' : 'smooth' });
  };
}

export function PageTransition({ children }: { children: ReactNode }) {
  const location = useLocation();
  const navigation = useNavigationType();
  const state = useScrollState();
  const positions = useRef(new Map<string, number>());
  const previous = useRef(location);
  const main = useRef<HTMLElement>(null);
  const moved = previous.current.pathname !== location.pathname;
  const animate = moved && !location.hash && !matchMedia(reducedMotion).matches;

  useEffect(() => {
    const saved = history.scrollRestoration;
    history.scrollRestoration = 'manual';
    return () => { history.scrollRestoration = saved; };
  }, []);

  useLayoutEffect(() => {
    const prior = previous.current;
    previous.current = location;
    const pathChanged = prior.pathname !== location.pathname;
    const restored = navigation === 'POP' ? positions.current.get(location.key) : undefined;
    if (!pathChanged && !location.hash && restored === undefined) return watchPosition(location.key);

    if (pathChanged && !location.hash && navigation !== 'POP') main.current?.focus({ preventScroll: true });
    const start = Date.now();
    let frame = 0;
    let cancelled = false;
    const decodeHash = () => {
      try { return decodeURIComponent(location.hash.slice(1)); }
      catch { return location.hash.slice(1); }
    };
    const id = location.hash ? decodeHash() : '';
    const attempt = () => {
      if (cancelled) return;
      const target = id ? document.getElementById(id) : null;
      const max = document.documentElement.scrollHeight - innerHeight;
      const scrollPadding = parseFloat(getComputedStyle(document.documentElement).scrollPaddingTop) || 0;
      const y = target ? scrollY + target.getBoundingClientRect().top - (id === 'main' ? 0 : scrollPadding) : restored ?? 0;
      if (!id || target) scrollImmediately(state, Math.max(0, y));
      if ((id && !target || restored !== undefined && max + 2 < restored) && Date.now() - start < 1600) {
        frame = requestAnimationFrame(attempt);
      }
    };
    const cancel = () => { cancelled = true; cancelAnimationFrame(frame); };
    attempt();
    const unwatch = watchPosition(location.key);
    addEventListener('wheel', cancel, { passive: true, once: true });
    addEventListener('touchstart', cancel, { passive: true, once: true });
    addEventListener('keydown', cancel, { once: true });
    return () => {
      cancel();
      unwatch();
      removeEventListener('wheel', cancel);
      removeEventListener('touchstart', cancel);
      removeEventListener('keydown', cancel);
    };

    function watchPosition(key: string) {
      const record = () => {
        positions.current.set(key, scrollY);
        if (positions.current.size > 80) {
          const oldest = positions.current.keys().next().value;
          if (oldest !== undefined) positions.current.delete(oldest);
        }
      };
      record();
      addEventListener('scroll', record, { passive: true });
      return () => removeEventListener('scroll', record);
    }
  }, [location, navigation, state]);

  return <main id="main" tabIndex={-1} ref={main} key={location.pathname}>
    {children}
    <RouteCurtain initialPlay={animate}/>
  </main>;
}

function RouteCurtain({ initialPlay }: { initialPlay: boolean }) {
  const [visible, setVisible] = useState(initialPlay);
  if (!visible) return null;
  return <motion.div className="route-curtain" aria-hidden initial={{ clipPath: 'polygon(0 0,100% 0,100% 0,0 100%)' }}
    animate={{ clipPath: 'polygon(0 0,100% 0,100% 0,0 0%)' }} transition={{ duration: .34, ease: wipeEase }}
    onAnimationComplete={() => setVisible(false)}/>;
}
