// Page chrome from the digilateral homepage (Claude/DESIGN_TOKENS_from_homepage.md). Presentation only.
// 1. Cursor-origin fill: sets --x/--y on the hovered button so its ::before circle grows from the pointer.
//    Touch and keyboard focus keep the CSS default (centre). Reduced motion: the CSS drops the transition.
// 2. --header-h on <html>: the sticky header's height, so the sticky panel and methodology nav sit below it.
const FILL = '.btn, .tile, .question-card';

export function initChrome(root = document) {
  const setOrigin = (e) => {
    if (e.pointerType === 'touch') return;
    const el = e.target instanceof Element ? e.target.closest(FILL) : null;
    if (!el) return;
    const r = el.getBoundingClientRect();
    el.style.setProperty('--x', `${e.clientX - r.left}px`);
    el.style.setProperty('--y', `${e.clientY - r.top}px`);
  };
  root.addEventListener('pointerover', setOrigin);
  root.addEventListener('pointermove', setOrigin, { passive: true });
  // Keyboard focus: start from the centre, not from where the mouse last was.
  root.addEventListener('focusin', (e) => {
    const el = e.target instanceof Element ? e.target.closest(FILL) : null;
    if (el && !el.matches(':hover')) { el.style.removeProperty('--x'); el.style.removeProperty('--y'); }
  });

  const header = document.querySelector('.site-header');
  if (header && 'ResizeObserver' in window) {
    const setHeight = () => {
      const sticky = getComputedStyle(header).position === 'sticky';
      document.documentElement.style.setProperty('--header-h', sticky ? `${header.offsetHeight}px` : '0px');
    };
    new ResizeObserver(setHeight).observe(header);
    window.addEventListener('resize', setHeight);
  }
}
