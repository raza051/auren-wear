import { useLayoutEffect, useRef, useState, type PointerEvent, type ReactNode } from 'react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { Pause, Play } from 'lucide-react';
import { editorialEase, fullMotion, touchPointer } from './presets';
import { useScrollState } from './scroll';

type SplitMode = 'characters' | 'words' | 'lines';
type TextProps = { children: string; className?: string };

const segmenter = typeof Intl.Segmenter === 'function' ? new Intl.Segmenter(undefined, { granularity: 'grapheme' }) : null;
const splitCharacters = (text: string) => segmenter ? Array.from(segmenter.segment(text), item => item.segment) : Array.from(text);

export function TextPieces({ children, mode = 'words' }: { children: string; mode?: SplitMode }) {
  const parts = children.split(mode === 'lines' ? /\n/ : /(\s+)/);
  return <>
    <span className="sr-only">{children}</span>
    <span className="kinetic-visual" aria-hidden>
      {parts.map((part, i) => {
        if (mode !== 'lines' && /^\s+$/.test(part)) return part;
        return <span className={mode === 'lines' ? 'kinetic-line' : 'kinetic-word'} key={i}>
          {mode === 'characters'
            ? splitCharacters(part).map((segment, j) => <span data-text-piece key={j}>{segment}</span>)
            : <span data-text-piece>{part}</span>}
        </span>;
      })}
    </span>
  </>;
}

export function SplitTextReveal({ children, className, mode = 'words', effect = 'up' }: TextProps & {
  mode?: SplitMode; effect?: 'up' | 'across' | 'blur' | 'depth';
}) {
  const ref = useRef<HTMLSpanElement>(null);
  useLayoutEffect(() => {
    const element = ref.current;
    if (!element) return;
    const mm = gsap.matchMedia();
    mm.add({ motion: fullMotion, touch: touchPointer }, ({ conditions }) => {
      if (!conditions?.motion) return;
      const from = {
        up: { yPercent: 105 },
        across: { xPercent: -105 },
        blur: { yPercent: 38, opacity: .45, ...(conditions.touch ? {} : { filter: 'blur(3px)' }) },
        depth: { yPercent: 100, rotateX: -45, scale: .95 },
      }[effect];
      gsap.from(element.querySelectorAll('[data-text-piece]'), {
        ...from, duration: .56, stagger: mode === 'characters' ? .018 : .055,
        ease: editorialEase, scrollTrigger: { trigger: element, start: 'top 96%', once: true },
      });
    });
    return () => mm.revert();
  }, [children, effect, mode]);

  return <span ref={ref} className={['kinetic-text', className].filter(Boolean).join(' ')}>
    <TextPieces mode={mode}>{children}</TextPieces>
  </span>;
}

export function MaskedText({ children, className }: TextProps) {
  return <SplitTextReveal mode="lines" className={className}>{children}</SplitTextReveal>;
}

export function BlurText({ children, className }: TextProps) {
  return <SplitTextReveal effect="blur" className={className}>{children}</SplitTextReveal>;
}

export function KineticHeading({ children, className, as: Tag = 'h2', id }: TextProps & {
  as?: 'h1' | 'h2' | 'h3'; id?: string;
}) {
  return <Tag className={className} id={id}><SplitTextReveal effect="depth">{children}</SplitTextReveal></Tag>;
}

export function StaggeredText({ children, className }: TextProps) {
  return <SplitTextReveal effect="across" mode="characters" className={className}>{children}</SplitTextReveal>;
}

export function ScrollTextReveal({ children, className }: TextProps) {
  const ref = useRef<HTMLSpanElement>(null);
  useLayoutEffect(() => {
    const element = ref.current;
    if (!element) return;
    const mm = gsap.matchMedia();
    mm.add(fullMotion, () => {
      const words = Array.from(element.querySelectorAll<HTMLElement>('[data-text-piece]'));
      const timeline = gsap.timeline({ scrollTrigger: { trigger: element, start: 'top 88%', end: 'bottom 38%', scrub: .32 } });
      timeline.from(words, { color: '#827e73', y: 8, stagger: .11, ease: 'none', duration: .34 });
      timeline.from(words.filter((_, i) => i % 6 === 2), { skewX: -9, transformOrigin: 'left bottom', stagger: .2, duration: .5 }, .08);
    });
    return () => mm.revert();
  }, [children]);

  return <span ref={ref} className={className || 'scroll-words'}><TextPieces>{children}</TextPieces></span>;
}

export function DecryptedText({ children, className }: TextProps) {
  const ref = useRef<HTMLSpanElement>(null);
  useLayoutEffect(() => {
    const node = ref.current;
    if (!node) return;
    const mm = gsap.matchMedia();
    mm.add(fullMotion, () => {
      const characters = splitCharacters(children);
      const counter = { step: 0 };
      const update = () => {
        const step = Math.floor(counter.step);
        node.textContent = characters.map((letter, i) => i < step || /\s/.test(letter) ? letter : '01—/'[(i + step) % 4]).join('');
      };
      gsap.to(counter, { step: characters.length, duration: .34, onStart: update, onUpdate: update, ease: 'none',
        scrollTrigger: { trigger: node, start: 'top 93%', once: true } });
      return () => { node.textContent = children; };
    });
    return () => mm.revert();
  }, [children]);
  return <span className={className}><span className="sr-only">{children}</span><span ref={ref} aria-hidden>{children}</span></span>;
}

export function VariableProximityText({ children, className, pressure = false }: TextProps & { pressure?: boolean }) {
  const ref = useRef<HTMLSpanElement>(null);
  useLayoutEffect(() => {
    const wordmark = ref.current;
    if (!pressure || !wordmark) return;
    const mm = gsap.matchMedia();
    mm.add(touchPointer + ' and ' + fullMotion, () => {
      const pieces = wordmark.querySelectorAll('[data-text-piece]');
      gsap.fromTo(pieces, { scaleY: .88, transformOrigin: 'bottom center' }, {
        scaleY: 1, duration: .38, stagger: { amount: .24, from: 'center' }, ease: editorialEase,
        scrollTrigger: { trigger: wordmark, start: 'top 92%', once: true },
      });
    });
    return () => mm.revert();
  }, [children, pressure]);
  function shift(event: PointerEvent<HTMLSpanElement>) {
    if (event.pointerType !== 'mouse' || !matchMedia(fullMotion).matches) return;
    ref.current?.querySelectorAll<HTMLElement>('[data-text-piece]').forEach(piece => {
      const rect = piece.getBoundingClientRect();
      const proximity = Math.max(0, 1 - Math.abs(event.clientX - rect.left - rect.width / 2) / 105);
      piece.style.setProperty('--kinetic-near', String(proximity));
    });
  }
  return <span className={['kinetic-proximity', pressure && 'kinetic-pressure', className].filter(Boolean).join(' ')} ref={ref}
    onPointerMove={shift} onPointerLeave={() => ref.current?.querySelectorAll<HTMLElement>('[data-text-piece]').forEach(piece => piece.style.removeProperty('--kinetic-near'))}>
    <TextPieces mode="characters">{children}</TextPieces>
  </span>;
}

export function TextPressure(props: TextProps) {
  return <VariableProximityText {...props} pressure/>;
}

export function OutlineToSolidText({ children, className }: TextProps) {
  const ref = useRef<HTMLSpanElement>(null);
  useLayoutEffect(() => {
    const element = ref.current;
    if (!element) return;
    const mm = gsap.matchMedia();
    mm.add(fullMotion, () => {
      gsap.fromTo(element, { '--wordmark-fill': '0%' }, { '--wordmark-fill': '100%', ease: 'none',
        scrollTrigger: { trigger: element, start: 'top 99%', end: 'clamp(bottom 96%)', scrub: .33 } });
    });
    return () => mm.revert();
  }, [children]);
  return <span ref={ref} className={['kinetic-outline', className].filter(Boolean).join(' ')}>{children}<span aria-hidden>{children}</span></span>;
}

export function AnimatedWordmark(props: TextProps) {
  return <OutlineToSolidText {...props}/>;
}

export function RollingNumber({ value, digits = 2 }: { value: number; digits?: number }) {
  const reduced = useReducedMotion();
  const display = String(value).padStart(digits, '0');
  return <><span className="sr-only">{display}</span><AnimatePresence initial={false}>
    <motion.strong key={display} aria-hidden initial={reduced ? false : { y: '105%', opacity: 0 }}
      animate={{ y: 0, opacity: 1 }} exit={{ y: reduced ? 0 : '-100%', opacity: 0 }}
      transition={{ duration: reduced ? 0 : .23 }}>{display}</motion.strong>
  </AnimatePresence></>;
}

export function ScrollVelocityText({ children, label }: { children: ReactNode; label: string }) {
  const root = useRef<HTMLDivElement>(null);
  const track = useRef<HTMLDivElement>(null);
  const scroll = useScrollState();
  const paused = useRef(false);
  const [isPaused, setPaused] = useState(false);
  useLayoutEffect(() => {
    const region = root.current;
    const line = track.current;
    const group = line?.firstElementChild;
    if (!region || !line || !group) return;
    const mm = gsap.matchMedia();
    mm.add(fullMotion, () => {
      line.dataset.driven = 'true';
      const move = gsap.quickSetter(line, 'x', 'px');
      let distance = 0;
      let position = 0;
      let speed = 38;
      let hover = false;
      const resize = new ResizeObserver(() => { distance = group.getBoundingClientRect().width; });
      resize.observe(group);
      const tick = (_time: number, delta: number) => {
        if (!distance || hover || paused.current) return;
        const { velocity, direction } = scroll.sample;
        const target = (direction || 1) * (38 + Math.min(80, Math.abs(velocity) * .035));
        const dt = Math.min(delta / 1000, .04);
        speed += (target - speed) * (1 - Math.exp(-dt * 5));
        position = (position + speed * dt) % distance;
        move(position > 0 ? -position : -distance - position);
      };
      const setActive = (active: boolean) => {
        region.toggleAttribute('data-marquee-active', active);
        if (active) gsap.ticker.add(tick);
        else gsap.ticker.remove(tick);
      };
      const trigger = ScrollTrigger.create({ trigger: region, start: 'top bottom', end: 'bottom top',
        onToggle: self => setActive(self.isActive) });
      setActive(trigger.isActive);
      const pause = (event: globalThis.PointerEvent) => { if (event.pointerType === 'mouse') hover = true; };
      const play = () => { hover = false; };
      region.addEventListener('pointerenter', pause);
      region.addEventListener('pointerleave', play);
      return () => {
        trigger.kill(); setActive(false); resize.disconnect(); delete line.dataset.driven;
        line.style.removeProperty('transform');
        region.removeEventListener('pointerenter', pause);
        region.removeEventListener('pointerleave', play);
      };
    });
    return () => mm.revert();
  }, [scroll]);
  return <div className="marquee" ref={root} aria-label={label} data-marquee-paused={isPaused || undefined}>
    <div ref={track} aria-hidden>{[0, 1].map(copy => <div className="marquee-group" key={copy}>{children}</div>)}</div>
    <button type="button" className="marquee-pause" onClick={() => { paused.current = !paused.current; setPaused(paused.current); }}>
      {isPaused ? <Play size={15} aria-hidden/> : <Pause size={15} aria-hidden/>}
      <span>{isPaused ? 'Play marquee' : 'Pause marquee'}</span>
    </button>
  </div>;
}
