export const reducedMotion = '(prefers-reduced-motion: reduce)';
export const fullMotion = '(prefers-reduced-motion: no-preference)';
export const precisePointer = '(hover: hover) and (pointer: fine)';
export const touchPointer = '(hover: none) and (pointer: coarse)';
export const desktopMotion = '(min-width: 1100px) and (min-height: 700px) and ' + fullMotion;
export const editorialEase = 'power3.out';
export const wipeEase = [0.76, 0, 0.24, 1] as const;

export const curtain = {
  closed: 'polygon(0 0, 100% 0, 100% 100%, 0 100%)',
  open: 'polygon(0 0, 100% 0, 100% 0%, 0 0%)',
  diagonal: 'polygon(0 0, 100% 0, 100% 0%, 0 22%)',
};
