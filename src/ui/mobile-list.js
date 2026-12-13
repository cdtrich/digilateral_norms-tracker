// Mobile (V8): the adaptive groups as a list; rows open in place, cards for small sets.
import { h, normTag, typeBadge } from './dom.js';
import { STATUS } from '../logic/match.js';
import { cardElement, updateCard } from './cards.js';

/** “3 matches” (filled) and “2 secondary matches” (ring) chips, always with text. */
export function matchChips(links, view, copy) {
  if (!view.active) return null;
  let full = 0, partial = 0;
  for (const l of links) {
    const s = view.statusById.get(l.link_id);
    if (s === STATUS.FULL) full += 1;
    else if (s === STATUS.PARTIAL) partial += 1;
  }
  return h('span', { class: 'mchips' },
    full ? h('span', { class: 'mchip' }, h('span', { class: 'dot dot--static', 'data-status': 'full', 'aria-hidden': 'true' }), ` ${full} ${full === 1 ? copy.mobile.matchOne : copy.mobile.matchMany}`) : null,
    partial ? h('span', { class: 'mchip' }, h('span', { class: 'dot dot--static', 'data-status': 'partial', 'aria-hidden': 'true' }), ` ${partial} ${partial === 1 ? copy.mobile.secondaryOne : copy.mobile.secondaryMany}`) : null);
}

/**
 * Mobile (V8): the adaptive groups as a list. Cards for small sets; otherwise each group
 * row opens in place (sub-groups, then the links as cards). Expanded rows are UI-only (`ctx.ui.mobileOpen`).
 */
export function renderMobileAdaptive(ctx, state, view) {
  const { model, copy, actions, ui } = ctx;
  const L = view.layout;
  const open = ui.mobileOpen;
  const toggle = (key) => { open.has(key) ? open.delete(key) : open.add(key); actions.refresh(); };

  const cardsOf = (links) => h('div', { class: 'cards cards--mobile' }, links.map((l) => {
    const c = cardElement(l, { onSelect: (id, el) => actions.select(id, el) });
    updateCard(c, { status: view.statusById.get(l.link_id), criteria: view.criteria, showItem: !view.criteria.item }, copy);
    c.tabIndex = 0;
    return c;
  }));

  const titleOf = (g) => {
    if (g.kind === 'norm') {
      const n = model.normById.get(g.value);
      return [h('span', { class: 'norm-letter' }, g.value), normTag(n?.orientation), ` ${n?.title ?? ''}`];
    }
    if (g.kind === 'type') return typeBadge(g.value);
    if (g.kind === 'all') return copy.cards.groupAll;
    return g.value;
  };

  const rows = (groups) => h('ul', { class: 'm-list' }, groups.map((g) => {
    const isOpen = open.has(g.key);
    return h('li', {},
      h('button', { type: 'button', class: 'm-row', 'aria-expanded': String(isOpen), onClick: () => toggle(g.key) },
        h('span', { class: 'm-row__title' }, titleOf(g)),
        h('span', { class: 'm-row__count' }, g.countText ?? String(g.n)),
        matchChips(g.links, view, copy)),
      isOpen ? (g.subgroups ? rows(g.subgroups) : cardsOf(g.links)) : null);
  }));

  if (L.groups.length === 0) return h('p', { class: 'grid-empty' }, copy.countLine.empty);
  if (L.mode === 'cards') {
    return h('div', { class: 'm-cards' }, L.groups.map((g) => h('section', { class: 'm-card-group', 'aria-label': `${g.kind === 'norm' ? `Norm ${g.value}` : g.value}, ${g.countText}` },
      h('h3', { class: 'm-card-group__head' }, titleOf(g), h('span', { class: 'group-count' }, ` ${g.countText}`)),
      cardsOf(g.links))));
  }
  return rows(L.groups);
}
