// Norm pop-up (REVISIONS v2): the full norm title and text, opened from a norm title on the grid.
// Non-modal dialog next to its trigger; Escape, the close button or a click outside closes it and focus
// returns to the trigger. The norm text is the `full_text` column of norms.csv (the "Norms" tab of the
// sheet); data without it (v1) shows a visible placeholder (nothing is typed in here).
import { h, fmt, normTag, setChildren } from './dom.js';

const MARGIN = 12;

export function createNormPopover(ctx) {
  const { model, copy, store } = ctx;
  const t = copy.normPopup;
  const el = h('div', { class: 'norm-pop', role: 'dialog', 'aria-labelledby': 'norm-pop-title', hidden: true });
  let trigger = null;
  let normId = '';

  function place() {
    if (!trigger?.isConnected) return;
    const r = trigger.getBoundingClientRect();
    const w = el.offsetWidth;
    const hgt = el.offsetHeight;
    const left = Math.max(MARGIN, Math.min(r.left, window.innerWidth - w - MARGIN));
    const below = r.bottom + 8;
    const top = below + hgt > window.innerHeight - MARGIN && r.top - hgt - 8 > MARGIN ? r.top - hgt - 8 : below;
    el.style.left = `${left}px`;
    el.style.top = `${Math.max(MARGIN, top)}px`;
  }

  function render() {
    const norm = model.normById.get(normId);
    if (!norm) return;
    const text = typeof norm.full_text === 'string' ? norm.full_text.trim() : '';
    const filtered = store.get().norm === normId;
    setChildren(el,
      h('div', { class: 'norm-pop__head' },
        h('span', { class: 'norm-letter' }, norm.norm_id), normTag(norm.orientation),
        h('button', { type: 'button', class: 'norm-pop__close', 'aria-label': t.close, onClick: () => close() }, '×')),
      h('h2', { class: 'norm-pop__title', id: 'norm-pop-title', tabindex: '-1' }, norm.label || `Norm ${norm.norm_id}: ${norm.title}`),
      text ? h('p', { class: 'norm-pop__text' }, text) : h('p', { class: 'norm-pop__text placeholder' }, t.text),
      h('button', {
        type: 'button', class: 'btn btn--small',
        onClick: () => { store.set({ norm: filtered ? '' : normId }); close({ returnFocus: false }); },
      }, filtered ? t.unfilter : fmt(t.filter, { id: normId })));
  }

  function open(id, from) {
    trigger = from ?? document.activeElement;
    normId = id;
    render();
    el.hidden = false;
    place();
    el.querySelector('.norm-pop__title').focus({ preventScroll: true });
  }

  function close({ returnFocus = true } = {}) {
    if (el.hidden) return;
    el.hidden = true;
    if (returnFocus && trigger?.isConnected) trigger.focus({ preventScroll: true });
    trigger = null;
  }

  document.addEventListener('pointerdown', (e) => {
    if (!el.hidden && !el.contains(e.target) && e.target !== trigger) close({ returnFocus: false });
  });
  el.addEventListener('focusout', (e) => {
    if (e.relatedTarget && !el.contains(e.relatedTarget)) close({ returnFocus: false });
  });
  window.addEventListener('resize', () => close({ returnFocus: false }));
  window.addEventListener('scroll', () => place(), { passive: true, capture: true });

  return { el, open, close, isOpen: () => !el.hidden };
}
