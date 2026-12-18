import { createContext, useCallback, useContext, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { useLocation } from 'react-router-dom';
import gsap from 'gsap';
import { media } from '../editorial-assets';
import { curtain, editorialEase, reducedMotion } from './presets';

const sessionKey = 'auren.genesis.v3';
const materialAt = .5;
const typographyAt = 1.33;
const phrases = [
  { text: 'NOT.', duration: .42 },
  { text: 'MADE.', duration: .43 },
  { text: 'TO FIT IN.', duration: .54 },
];
const brandAt = typographyAt + phrases.reduce((duration, phrase) => duration + phrase.duration, 0);
const handoffAt = brandAt + .74;
const readinessAt = handoffAt - .02;
const assetDeadlineMs = 4800;
const IntroContext = createContext({ held: false, reportHero: (_ready: boolean) => {} });
export const useBrandIntro = () => useContext(IntroContext);

function playedThisSession() {
  try { return sessionStorage.getItem(sessionKey) === 'played'; }
  catch { return false; }
}

export function BrandIntroProvider({ children }: { children: ReactNode }) {
  const { pathname, hash } = useLocation();
  const [phase, setPhase] = useState(() =>
    pathname === '/' && !hash && scrollY < 20 && !matchMedia(reducedMotion).matches && !playedThisSession()
      ? 'playing' : 'done',
  );
  const [heroReady, reportHero] = useState(false);
  const handoff = useCallback(() => setPhase('handoff'), []);
  const finish = useCallback(() => {
    try { sessionStorage.setItem(sessionKey, 'played'); } catch { /* Storage can be blocked. */ }
    setPhase('done');
  }, []);
  useLayoutEffect(() => {
    if ((pathname !== '/' || hash) && phase !== 'done') finish();
  }, [finish, hash, pathname, phase]);

  return <IntroContext.Provider value={{ held: phase === 'playing', reportHero }}>
    {children}
    {phase !== 'done' && <BrandPreloader heroReady={heroReady} onHandoff={handoff} onFinish={finish} />}
  </IntroContext.Provider>;
}

export function BrandPreloader({ heroReady, onHandoff, onFinish }: {
  heroReady: boolean;
  onHandoff: () => void;
  onFinish: () => void;
}) {
  const root = useRef<HTMLDialogElement>(null);
  const image = useRef<HTMLImageElement>(null);
  const timeline = useRef<gsap.core.Timeline>(null);
  const [assets, setAssets] = useState({ photo: 'pending', fonts: 'pending' });
  const readyCount = Number(heroReady) + Number(assets.photo !== 'pending') + Number(assets.fonts !== 'pending');
  const ready = useRef(readyCount === 3);

  useLayoutEffect(() => {
    ready.current = readyCount === 3;
    const sequence = timeline.current;
    if (ready.current && sequence?.paused()) sequence.play();
  }, [readyCount]);

  useLayoutEffect(() => {
    const dialog = root.current;
    const photo = image.current;
    if (!dialog || !photo) return;
    dialog.showModal();
    const style = document.documentElement.style;
    const priorOverflow = style.overflow;
    style.overflow = 'hidden';
    let live = true;
    const preference = matchMedia(reducedMotion);
    const skipIfReduced = () => { if (preference.matches) onFinish(); };
    preference.addEventListener('change', skipIfReduced);
    const complete = (key: 'photo' | 'fonts', state: 'ready' | 'failed') => {
      if (live) setAssets(previous => ({ ...previous, [key]: state }));
    };
    void photo.decode().then(() => complete('photo', 'ready'), () => complete('photo', 'failed'));
    void Promise.all([document.fonts.load('900 1em "Barlow Condensed"'), document.fonts.load('700 1em "Space Grotesk Variable"')])
      .then(() => complete('fonts', 'ready'), () => complete('fonts', 'failed'));

    const context = gsap.context(() => {
      const q = gsap.utils.selector(dialog);
      const sequence = gsap.timeline({ defaults: { ease: editorialEase }, onComplete: onFinish });
      timeline.current = sequence;
      sequence
        .set(q('[data-blueprint] path'), { strokeDasharray: 1, strokeDashoffset: 1 })
        .to(q('[data-blueprint] path'), { strokeDashoffset: 0, duration: .4, stagger: .022 }, 0)
        .from(q('[data-weight]'), { yPercent: 12, opacity: 0, duration: .42 }, 0)
        .set(dialog, { attr: { 'data-scene': 'material' } }, materialAt)
        .fromTo(q('[data-hoodie]'), { clipPath: 'inset(100% 0 0 0)', y: 18, scale: .97 },
          { clipPath: 'inset(0% 0 0 0)', y: -9, scale: 1.02, duration: .64 }, materialAt)
        .to(q('[data-blueprint]'), { opacity: .26, duration: .4 }, materialAt + .06)
        .fromTo(q('[data-scan]'), { yPercent: 0, opacity: 1 }, { yPercent: -100, opacity: .3, duration: .62 }, materialAt + .02)
        .from(q('[data-annotation]'), { x: 16, opacity: 0, stagger: .085, duration: .28 }, materialAt + .29)
        .set(dialog, { attr: { 'data-scene': 'type' } }, typographyAt)
        .set(q('[data-blueprint-scene]'), { visibility: 'hidden' }, typographyAt)
        .set(q('[data-kinetic]'), { visibility: 'visible' }, typographyAt);
      let phraseAt = typographyAt;
      q('[data-kinetic-panel]').forEach((panel, i) => {
        const end = phraseAt + phrases[i].duration;
        sequence.set(panel, { visibility: 'visible' }, phraseAt)
          .from(panel.querySelectorAll('[data-letter]'), { yPercent: 107, rotateX: -25, scale: .94, stagger: .012, duration: .21 }, phraseAt)
          .set(panel, { visibility: 'hidden' }, end);
        phraseAt = end;
      });
      sequence
        .set(dialog, { attr: { 'data-scene': 'brand' } }, brandAt)
        .set(q('[data-brand-scene]'), { visibility: 'visible' }, brandAt)
        .from(q('[data-intro-wordmark]'), { yPercent: 110, duration: .4 }, brandAt)
        .from(q('[data-tagline]'), { yPercent: 110, duration: .3 }, brandAt + .18)
        .fromTo(q('[data-signature] path'), { strokeDasharray: 1, strokeDashoffset: 1 },
          { strokeDashoffset: 0, duration: .45 }, brandAt + .12)
        .call(() => {
          if (!ready.current) {
            dialog.dataset.waiting = 'true';
            sequence.pause();
          }
        }, [], readinessAt)
        .set(dialog, { attr: { 'data-scene': 'handoff' } }, handoffAt)
        .call(() => { delete dialog.dataset.waiting; onHandoff(); }, [], handoffAt)
        .to(dialog, { clipPath: curtain.diagonal, duration: .49, ease: 'power3.inOut' }, handoffAt)
        .to(dialog, { clipPath: curtain.open, duration: .08, ease: 'power2.out' });
    }, dialog);
    const failOpen = window.setTimeout(() => {
      const sequence = timeline.current;
      if (sequence?.paused()) sequence.play();
      else if (!sequence || sequence.time() < readinessAt) onFinish();
    }, assetDeadlineMs);

    return () => {
      live = false;
      clearTimeout(failOpen);
      preference.removeEventListener('change', skipIfReduced);
      context.revert();
      timeline.current = null;
      dialog.close();
      style.overflow = priorOverflow;
    };
  }, [onFinish, onHandoff]);

  return <dialog ref={root} className="brand-preloader" aria-label="Garment Genesis — 001" data-lenis-prevent
    data-scene="blueprint" data-ready={readyCount} onCancel={event => { event.preventDefault(); onFinish(); }}>
    <div className="genesis-blueprint" data-blueprint-scene aria-hidden="true">
      <span className="genesis-weight" data-weight>480 GSM</span>
      <div className="genesis-garment">
        <svg data-blueprint viewBox="0 0 400 380" fill="none" aria-hidden="true">
          <path pathLength="1" d="M139 93C146 17 176 12 200 12s54 5 61 81l44 20 39 35 41 159-50 16-38-111v137H103V212L65 323l-50-16 41-159 39-35 44-20Z"/>
          <path pathLength="1" d="M139 93c8 25 31 43 61 44 30-1 53-19 61-44M200 137V16M103 212l-8-99m202 99 8-99M103 333h194"/>
          <path pathLength="1" d="M135 307l16-59h98l16 59H135ZM25 286l45 16m260 0 45-16M128 99l-38 18m182-18 38 18"/>
          <path pathLength="1" className="genesis-guides" d="M200 0v375M2 184h396M0 350h400"/>
        </svg>
        <img ref={image} data-hoodie data-failed={assets.photo === 'failed' || undefined} src={media('study-obsidian')} width="720" height="720" fetchPriority="high" alt=""/>
        <span className="genesis-scan" data-scan/>
      </div>
      <div className="genesis-notes"><span data-annotation>01 / HEAVYWEIGHT FLEECE</span><span data-annotation>02 / RELAXED SHOULDER</span></div>
    </div>
    <div className="genesis-kinetic" data-kinetic aria-hidden="true">
      {phrases.map(({ text }) => <div data-kinetic-panel key={text}>
        <span className="genesis-type-mask">{Array.from(text, (letter, i) =>
          <span data-letter key={i}>{letter === ' ' ? '\u00a0' : letter}</span>,
        )}</span>
      </div>)}
    </div>
    <div className="genesis-brand" data-brand-scene aria-hidden="true">
      <span className="genesis-type-mask"><strong data-intro-wordmark>AUREN WEAR</strong></span>
      <svg data-signature viewBox="0 0 660 105" fill="none"><path pathLength="1" d="M4 73C128 109 361 92 551 35 662 2 657-8 570 21L412 79"/></svg>
      <span className="genesis-type-mask"><span data-tagline>BEYOND ORDINARY.</span></span>
    </div>
    <div className="genesis-meta">
      <span>GARMENT STUDY / 001</span>
      <div role="progressbar" aria-label="Critical assets settled" aria-valuemin={0} aria-valuemax={3} aria-valuenow={readyCount}>
        <span style={{ transform: 'scaleX(' + readyCount / 3 + ')' }}/>
      </div>
      <button type="button" autoFocus onClick={onFinish}>Skip intro</button>
    </div>
  </dialog>;
}
