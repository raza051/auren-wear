import { useLayoutEffect, type RefObject } from 'react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { desktopMotion, editorialEase, fullMotion, precisePointer, touchPointer } from './presets';

const garmentPin = '(min-width: 960px) and (min-height: 700px) and ' + precisePointer;

export function useLatestDrop(root: RefObject<HTMLElement | null>, count: number) {
  useLayoutEffect(() => {
    const section = root.current;
    if (!section || !count) return;
    const mm = gsap.matchMedia();
    mm.add(fullMotion, () => {
      section.querySelectorAll<HTMLElement>('.drop-card').forEach((card, i) => {
        const q = gsap.utils.selector(card);
        gsap.timeline({ defaults: { ease: editorialEase }, scrollTrigger: { trigger: card, start: 'top 94%', once: true } })
          .from(q('.drop-card-index span'), { yPercent: 35, opacity: .3, duration: .3, stagger: .05, delay: .06 * i }, 0)
          .from(q('.product-media'), { clipPath: 'inset(0% 0 76% 0)', duration: .64, delay: .06 * i }, 0)
          .from(q('.product-title a'), { y: 12, clipPath: 'inset(0 0 100% 0)', duration: .42 }, .32)
          .from(q('.product-title > span, .swatches'), { x: 9, opacity: .35, duration: .29, stagger: .075 }, .47);
      });
    });
    const parallax = (touch: boolean) => {
      section.querySelectorAll('.product-media').forEach((media, i) => {
        gsap.fromTo(media.querySelectorAll('img'), { '--drop-image-shift': touch ? '-2%' : '-3%' }, {
          '--drop-image-shift': touch ? '2%' : (3 + i) + '%', ease: 'none',
          scrollTrigger: { trigger: media, start: 'top bottom', end: 'bottom top', scrub: touch ? true : .4 },
        });
      });
    };
    mm.add(desktopMotion + ' and ' + precisePointer, () => parallax(false));
    mm.add(touchPointer + ' and ' + fullMotion, () => parallax(true));
    return () => mm.revert();
  }, [count, root]);
}

export function useGarmentStory(root: RefObject<HTMLElement | null>, select: (chapter: number) => void) {
  useLayoutEffect(() => {
    const section = root.current;
    if (!section) return;
    const mm = gsap.matchMedia();
    const q = gsap.utils.selector(section);
    const visibility = new IntersectionObserver(([entry]) => section.toggleAttribute('data-garment-visible', entry.isIntersecting));
    visibility.observe(section.querySelector('.viewer-stage-image') ?? section);
    mm.add({ motion: fullMotion, pin: garmentPin, touch: touchPointer }, ({ conditions }) => {
      if (!conditions?.motion) return;
      const pin = conditions.pin;
      let chapter = -1;
      const updateChapter = ({ progress }: ScrollTrigger) => {
        const next = progress < .37 ? 0 : progress < .68 ? 1 : 2;
        if (next === chapter) return;
        chapter = next;
        select(next);
      };
      const story = gsap.timeline({
        defaults: { ease: 'none' },
        scrollTrigger: {
          id: 'garment-study', trigger: section, pin,
          start: pin ? () => 'top ' + getComputedStyle(document.documentElement).scrollPaddingTop : 'top 72%',
          end: pin ? () => '+=' + Math.round(innerHeight * 2.1) : 'bottom 46%',
          refreshPriority: pin ? 2 : 0, scrub: pin ? .35 : conditions.touch ? true : .22,
          onUpdate: updateChapter, onRefresh: updateChapter,
        },
      });
      story
        .fromTo(q('.viewer-tilt'), { clipPath: 'inset(0 0 48% 0)' }, { clipPath: 'inset(0 0 0% 0)', duration: .28 }, 0)
        .fromTo(q('.viewer-outline'), { scale: .81, y: 36, opacity: .38 }, { scale: 1.06, y: 0, opacity: 1, duration: .43 }, 0)
        .fromTo(q('.viewer-scale'), { scale: .9, y: 22 }, { scale: 1.06, y: -18, duration: .69 }, 0)
        .fromTo(q('.viewer-spec'), { '--study-accent': '0%' }, { '--study-accent': '100%', duration: 1 }, 0)
        .to(q('.viewer-scale'), { scale: 1, y: 0, duration: .31 }, .69)
        .to(q('.viewer-outline'), { y: -20, opacity: .7, duration: .21 }, .79);
      if (conditions.touch) story
        .fromTo(q('.viewer-tilt'), { rotation: -1.6 }, { rotation: 1.25, duration: .67 }, 0)
        .to(q('.viewer-tilt'), { rotation: 0, duration: .33 }, .67);
    });
    return () => { visibility.disconnect(); mm.revert(); };
  }, [root, select]);
}

function bindNativeRail(section: HTMLElement, track: HTMLDivElement, cards: HTMLAnchorElement[]) {
  const bar = section.querySelector<HTMLElement>('.rail-progress');
  const controls = Array.from(section.querySelectorAll<HTMLButtonElement>('[data-rail-step]'));
  const motion = matchMedia(touchPointer + ' and ' + fullMotion);
  let frame = 0;
  let width = 0;
  let distance = 0;
  let metrics: { card: HTMLAnchorElement; start: number; width: number }[] = [];
  const clearMotion = () => cards.forEach(card => {
    card.style.removeProperty('--native-rail-image-x');
    card.style.removeProperty('--native-rail-caption-y');
  });
  const render = () => {
    frame = 0;
    if (track.dataset.pinned) return;
    const offset = track.scrollLeft;
    bar?.style.setProperty('--rail-progress', String(Math.max(0, Math.min(1, offset / Math.max(1, distance)))));
    controls[0]?.setAttribute('aria-disabled', String(offset < 2));
    controls[1]?.setAttribute('aria-disabled', String(offset > distance - 2));
    if (!motion.matches || !width) return;
    const center = offset + width / 2;
    for (const entry of metrics) {
      if (entry.start + entry.width < offset || entry.start > offset + width) continue;
      const focus = gsap.utils.clamp(-1, 1, (entry.start + entry.width / 2 - center) / (width * .65));
      entry.card.style.setProperty('--native-rail-image-x', (focus * -2.8).toFixed(2) + '%');
      entry.card.style.setProperty('--native-rail-caption-y', (Math.abs(focus) * 5).toFixed(2) + 'px');
    }
  };
  const queue = () => { if (!frame) frame = requestAnimationFrame(render); };
  const resize = () => {
    width = track.clientWidth;
    distance = Math.max(0, track.scrollWidth - width);
    metrics = cards.map(card => ({ card, start: card.offsetLeft, width: card.offsetWidth }));
    section.toggleAttribute('data-rail-overflow', distance > 1);
    queue();
  };
  const updatePreference = () => { if (!motion.matches) clearMotion(); queue(); };
  const step = (event: MouseEvent) => {
    const button = event.currentTarget as HTMLButtonElement;
    if (button.getAttribute('aria-disabled') === 'true') return;
    const current = track.scrollLeft;
    const first = metrics[0].start;
    const positions = metrics.map(({ start }) => Math.min(distance, start - first));
    const left = button.dataset.railStep === 'next'
      ? positions.find(position => position > current + 2) ?? distance
      : positions.findLast(position => position < current - 2) ?? 0;
    track.scrollTo({ left, behavior: motion.matches ? 'smooth' : 'instant' });
  };
  const observer = new ResizeObserver(resize);
  observer.observe(track);
  resize();
  track.addEventListener('scroll', queue, { passive: true });
  motion.addEventListener('change', updatePreference);
  controls.forEach(control => control.addEventListener('click', step));
  return () => {
    cancelAnimationFrame(frame);
    observer.disconnect();
    track.removeEventListener('scroll', queue);
    motion.removeEventListener('change', updatePreference);
    controls.forEach(control => control.removeEventListener('click', step));
    section.removeAttribute('data-rail-overflow');
    clearMotion();
  };
}

export function useCollectionRail(root: RefObject<HTMLElement | null>, rail: RefObject<HTMLDivElement | null>, count: number) {
  useLayoutEffect(() => {
    const section = root.current;
    const track = rail.current;
    if (!section || !track || count < 2) return;
    const cards = Array.from(track.querySelectorAll<HTMLAnchorElement>('.collection-shot'));
    const mm = gsap.matchMedia();
    mm.add(desktopMotion + ' and ' + precisePointer, () => {
      if (track.scrollWidth - track.clientWidth < 2) return;
      track.dataset.pinned = 'true';
      track.scrollLeft = 0;
      const bar = section.querySelector<HTMLElement>('.rail-progress');
      const distance = () => Math.max(1, track.scrollWidth - track.clientWidth);
      const positionBar = (progress: number) => { if (bar) bar.style.setProperty('--rail-progress', String(progress)); };
      const animation = gsap.timeline({
        defaults: { ease: 'none' },
        onUpdate: function (this: gsap.core.Timeline) { positionBar(this.progress()); },
        scrollTrigger: {
          id: 'collections-rail', trigger: section, pin: true, start: 'top top', end: () => '+=' + distance(),
          refreshPriority: 1, scrub: .58, invalidateOnRefresh: true,
        },
      });
      animation.to(cards, { x: () => -distance(), duration: 1 }, 0);
      cards.forEach((card, i) => {
        const start = Math.min(.75, Math.max(0, (i - 1) / cards.length));
        animation
          .fromTo(card.querySelector('img'), { '--rail-image-shift': '3%' }, { '--rail-image-shift': '-3%', duration: .25 }, start)
          .from(card.querySelector('.collection-shot-caption strong'), { clipPath: 'inset(0 0 85% 0)', y: 8, duration: .13 }, start)
          .from(card.querySelector('.collection-shot-number'), { y: 12, opacity: .45, duration: .18 }, start);
      });

      const moveToFocused = (event: FocusEvent) => {
        const card = event.target;
        const trigger = animation.scrollTrigger;
        if (!(card instanceof HTMLAnchorElement) || !trigger) return;
        const bounds = card.getBoundingClientRect();
        const viewport = track.getBoundingClientRect();
        if (bounds.left >= viewport.left && bounds.right <= viewport.right) return;
        const progress = Math.min(1, Math.max(0, (card.offsetLeft - cards[0].offsetLeft) / distance()));
        trigger.scroll(trigger.start + (trigger.end - trigger.start) * progress);
        trigger.update();
        trigger.getTween()?.progress(1);
      };
      track.addEventListener('focusin', moveToFocused);
      const refresh = () => ScrollTrigger.refresh(true);
      track.addEventListener('load', refresh, true);
      let active = true;
      void document.fonts.ready.then(() => { if (active) refresh(); });

      return () => {
        active = false;
        track.removeEventListener('focusin', moveToFocused);
        track.removeEventListener('load', refresh, true);
        delete track.dataset.pinned;
        bar?.style.removeProperty('--rail-progress');
      };
    });
    const unbind = bindNativeRail(section, track, cards);
    return () => { unbind(); mm.revert(); };
  }, [count, rail, root]);
}

export function useEditorialMotion(root: RefObject<HTMLElement | null>, variant: 'manifesto' | 'release', ready = true) {
  useLayoutEffect(() => {
    const section = root.current;
    if (!section || !ready) return;
    const mm = gsap.matchMedia();
    const q = gsap.utils.selector(section);
    mm.add({ motion: fullMotion, touch: touchPointer }, ({ conditions }) => {
      if (!conditions?.motion) return;
      const touch = conditions.touch;
      if (variant === 'manifesto') {
        gsap.timeline({ scrollTrigger: { trigger: touch ? q('.manifesto-photos')[0] : section,
          start: touch ? 'top 94%' : 'top 80%', end: touch ? 'center 48%' : 'bottom 46%', scrub: touch ? true : .5 } })
          .fromTo(q('.manifesto-photo-a img'), { scale: touch ? 1.08 : 1.13, yPercent: touch ? -2 : -4 },
            { scale: touch ? 1.04 : 1.08, yPercent: touch ? 1.5 : 3, duration: 1 }, 0)
          .fromTo(q('.manifesto-photo-b'), { clipPath: 'inset(80% 0 0 0)', yPercent: 12 }, { clipPath: 'inset(0% 0 0 0)', yPercent: -6, duration: .85 }, .12)
          .fromTo(q('.manifesto-mark path'), { strokeDasharray: 1, strokeDashoffset: 1 }, { strokeDashoffset: 0, duration: .51 }, .3);
      } else {
        gsap.timeline({ defaults: { ease: editorialEase }, scrollTrigger: { trigger: section, start: 'top 86%', once: true } })
          .from(q('.release-picture'), { clipPath: 'inset(0 12% 71% 0)', duration: .72 }, 0)
          .from(q('.release-edition'), { yPercent: 32, clipPath: 'inset(100% 0 0 0)', duration: .65 }, .12)
          .from(q('.release-copy .campaign-label, .release-spec, .release-date'), { x: 12, opacity: .36, duration: .4, stagger: .11 }, .25)
          .fromTo(q('.release-signature path'), { strokeDasharray: 1, strokeDashoffset: 1 }, { strokeDashoffset: 0, duration: .67 }, .35);
        gsap.fromTo(q('.release-picture img'), { '--release-parallax': touch ? '-2%' : '-3%' },
          { '--release-parallax': touch ? '2%' : '3%', ease: 'none',
            scrollTrigger: { trigger: touch ? q('.release-picture')[0] : section, start: 'top bottom', end: 'bottom top', scrub: touch ? true : .45 } });
      }
    });
    return () => mm.revert();
  }, [ready, root, variant]);
}
