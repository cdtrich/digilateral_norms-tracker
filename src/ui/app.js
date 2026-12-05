// App shell: builds the layout, wires the store, URL, keyboard and focus. Components only render state.
import { BREAKPOINTS, TOPICS, JOBS, TYPES, JOB_NOT_SPECIFIED, PUBLISHER_URL } from '../config.js';
import { createStore, parseQuery, serializeQuery, clearAll, drillUp } from '../logic/state.js';
import { derive, shortTopic, countLine } from '../logic/view.js';
import { methodologyFacts } from '../logic/aggregate.js';
import { h, setChildren } from './dom.js';
import { createHeader } from './header.js';
import { createLeftPanel } from './left-panel.js';
import { createDotGrid } from './dot-grid.js';
import { renderBlockFocus } from './block-focus.js';
import { createJobPicker } from './job-picker.js';
import { renderMatrix } from './matrix.js';
import { createPanel } from './detail-panel.js';
import { renderMobileList, renderMobileAdaptive } from './mobile-list.js';
import { renderLinkTable } from './link-table.js';
import { createMethodology } from './methodology.js';
import { createTooltip } from './tooltip.js';
import { renderLegend, createLegendV2 } from './legend.js';
import { createNormPopover } from './norm-popover.js';

export function mountApp({ root, model, copy }) {
  const { state: initial, ignored } = parseQuery(location.search, model);
  for (const i of ignored) console.warn(`Ignored URL parameter ${i.key}=${JSON.stringify(i.value)} (${i.reason})`);

  const store = createStore(initial);
  const facts = methodologyFacts(model, {
    jobNotSpecified: JOB_NOT_SPECIFIED, types: TYPES,
    topicsConfigured: TOPICS.map((t) => t.value), jobsConfigured: JOBS.map((j) => j.value),
  });
  const mobileQuery = window.matchMedia(`(max-width: ${BREAKPOINTS.mobile - 0.02}px)`);

  let lastTrigger = null;
  // The clicked dot (link_id). UI-only: the URL holds the selected item, not which of its dots was clicked.
  const ui = { selectedLink: null };
  let pendingFocus = null; // 'panel' | 'trigger' | 'block' | {methodology: id}

  const actions = {
    select(entityId, trigger) {
      lastTrigger = trigger ?? document.activeElement;
      ui.selectedLink = trigger?.matches?.('button.dot') ? Number(trigger.dataset.link) : null;
      if (store.get().item === entityId) {
        // Another dot of the item already selected: the store does not change, so redraw to move the
        // black ring. Focus stays on the dot (the panel shows the same item).
        render();
        return;
      }
      pendingFocus = 'panel';
      store.set({ item: entityId });
    },
    /** Institution list: choosing lights up its links; focus stays on the list (Escape returns to it). */
    chooseInstitution(entityId, trigger) {
      lastTrigger = trigger ?? document.activeElement;
      ui.selectedLink = null;
      store.set({ item: entityId });
    },
    openNorm(normId, trigger) { normPop.open(normId, trigger); },
    /** View 2 topic block title: choose that topic (the grid's focus handling keeps focus in place). */
    chooseTopic(topic) { store.set({ topic }); },
    closePanel() {
      const s = store.get();
      pendingFocus = 'trigger';
      if (s.item) store.set({ item: '' });
      else store.set({ q: '' });
    },
    focusBlock(topic) {
      pendingFocus = 'block';
      store.set({ block: topic, bnorm: '', btype: '' });
    },
    drill(patch) {
      pendingFocus = 'block';
      store.set(patch);
    },
    goMethodology(sectionId = '') {
      pendingFocus = { methodology: sectionId };
      store.set({ tab: 'methodology' });
      if (store.get().tab === 'methodology' && pendingFocus) applyFocus(); // already on the tab: no re-render
    },
    refresh() { render(); },
    searchEnter() {
      const v = derive(model, store.get());
      if (v.panel?.mode === 'list' && v.panel.ids.length) actions.select(v.panel.ids[0], document.getElementById('search'));
    },
  };

  const ctx = { model, copy, store, actions, facts, ui };
  ui.focusGridHeading = () => countHeading.focus({ preventScroll: true });
  ui.mobileOpen = new Set(); // view 2 mobile: expanded groups (UI-only)
  const tooltip = createTooltip();
  const header = createHeader(ctx);
  const left = createLeftPanel(ctx);
  const grid = createDotGrid(ctx);
  const jobPicker = createJobPicker(ctx);
  const panel = createPanel(ctx);
  const methodology = createMethodology(ctx);
  const normPop = createNormPopover(ctx);

  // Main column
  const hintText = h('span', {});
  const hint = h('p', { class: 'opening-hint' }, h('span', { class: 'dot dot--static', 'data-status': 'default', 'aria-hidden': 'true' }), hintText);
  // Legend across the top of the main column, visible at first glance (both views).
  const legend1 = renderLegend(copy);
  const legend2 = createLegendV2(copy);
  const legendBar = h('div', { class: 'legend-bar' }, legend1, legend2.el);
  const crumbs = h('nav', { class: 'crumbs', 'aria-label': 'Breadcrumb' });
  const chipsEl = h('div', { class: 'chips', 'aria-label': 'Active filters', role: 'group' });
  const tableToggle = h('button', { type: 'button', class: 'btn btn--small', 'aria-pressed': 'false', onClick: () => store.set({ table: !store.get().table }) });
  const topbar = h('div', { class: 'topbar' }, crumbs, h('div', { class: 'topbar__right' }, chipsEl, tableToggle));
  // View 2 count line (BUILD_SPEC 5.6): “k of 196 links” and what the view shows.
  const countHeading = h('h2', { class: 'count-line__heading', id: 'count-heading', tabindex: '-1' });
  const countText = h('p', { class: 'count-line__text' });
  const countEl = h('div', { class: 'count-line' }, countHeading, countText);
  const viewHost = h('div', { class: 'view-host' });
  const matrixHost = h('div', { class: 'matrix-host' });
  const main = h('main', { class: 'main', id: 'main' },
    h('h1', { class: 'visually-hidden' }, `${copy.title}: ${copy.tabs.explore}`),
    legendBar, hint, topbar, countEl, jobPicker.el, viewHost, matrixHost);
  const live = h('div', { class: 'visually-hidden', 'aria-live': 'polite', role: 'status' });
  const explore = h('div', { class: 'layout' }, left.el, main, panel.el);

  const footer = h('footer', { class: 'site-footer' }, h('a', { href: PUBLISHER_URL, target: '_blank', rel: 'noopener' }, copy.footer.linkText));
  root.replaceChildren(header.el, explore, methodology.el, footer, live, normPop.el);

  function renderCrumbs(s) {
    if (!s.block) { setChildren(crumbs, h('p', { class: 'crumbs__caption' }, copy.grid.caption)); return; }
    const levels = [
      { label: copy.grid.allTopics, patch: { block: '', bnorm: '', btype: '' } },
      { label: shortTopic(s.block), patch: { bnorm: '', btype: '' } },
      s.bnorm ? { label: `Norm ${s.bnorm}`, patch: { btype: '' } } : null,
      s.btype ? { label: s.btype, patch: {} } : null,
    ].filter(Boolean);
    setChildren(crumbs, h('ol', {}, levels.map((l, i) => h('li', {},
      i === levels.length - 1
        ? h('span', { 'aria-current': 'location' }, l.label)
        : h('button', { type: 'button', class: 'linklike', onClick: () => actions.drill(l.patch) }, l.label)))));
  }

  function renderChips(s, v) {
    const items = v.chips.map((c) => h('span', { class: 'chip' }, c.label,
      h('button', { type: 'button', class: 'chip__x', 'aria-label': `Remove ${c.label}`, onClick: () => store.set({ [c.key]: '' }) }, '×')));
    if (v.chips.length || s.item || s.block) items.push(h('button', { type: 'button', class: 'linklike clear-all', onClick: () => { pendingFocus = null; store.set(clearAll); } }, copy.controls.clearAll));
    setChildren(chipsEl, items);
  }

  let lastLive = '';
  function render() {
    const s = store.get();
    const v = derive(model, s);
    if (ui.selectedLink !== null && model.links.find((l) => l.link_id === ui.selectedLink)?.entity_id !== v.selectedEntity) ui.selectedLink = null;
    const mobile = mobileQuery.matches;
    const exploring = s.tab === 'explore';
    const v2 = v.adaptive;

    document.body.dataset.view = s.tab;
    document.body.dataset.layout = v2 ? 'adaptive' : 'fixed';
    explore.hidden = !exploring;
    header.update(s);
    methodology.update(s);
    left.update(s, v);
    panel.update(s, v);
    explore.classList.toggle('has-panel', !panel.el.hidden);
    const waiting = v.opening || v.awaiting; // S0, or exploring by institution with none chosen
    explore.classList.toggle('is-opening', waiting);
    legend1.hidden = v2;
    legend2.el.hidden = !v2;
    legend2.update(s, v);

    hint.hidden = !waiting;
    hintText.textContent = ` ${v.awaiting ? copy.institutions.hint : copy.opening.hint}`;
    topbar.hidden = waiting;
    jobPicker.el.hidden = v.opening || s.by !== 'job';
    jobPicker.update(s);
    crumbs.hidden = v2;
    if (!v2) renderCrumbs(s);
    countEl.hidden = !v2 || waiting;
    if (v2 && !waiting) {
      const line = countLine(v, copy);
      countHeading.textContent = line.heading;
      countText.textContent = line.text;
    }
    renderChips(s, v);
    tableToggle.textContent = s.table ? copy.grid.viewAsGrid : copy.grid.viewAsTable;
    tableToggle.setAttribute('aria-pressed', String(s.table));

    // Main view: opening grid (faded, inert) · table · mobile list · block focus · dot grid
    grid.update(s, v);
    let content;
    if (waiting) content = grid.el;
    else if (s.table) content = renderLinkTable(ctx, s, v);
    else if (mobile) content = v2 ? renderMobileAdaptive(ctx, s, v) : renderMobileList(ctx, s, v);
    else if (s.block) content = renderBlockFocus(ctx, s, v);
    else content = grid.el;
    if (viewHost.firstChild !== content || content !== grid.el) {
      viewHost.replaceChildren(content);
      if (v2 && mobile) grid.fade(content);
    }
    viewHost.classList.toggle('is-faded', waiting);
    viewHost.inert = waiting;
    viewHost.toggleAttribute('aria-hidden', waiting);

    matrixHost.hidden = !v.showMatrix;
    if (v.showMatrix) setChildren(matrixHost, renderMatrix(ctx, s, v));
    else matrixHost.replaceChildren();

    if (v.announce !== lastLive) { live.textContent = v.announce; lastLive = v.announce; }
    syncUrl(s);
    applyFocus();
    tooltip.refresh(); // a tooltip already open over a dot shows its new state line
  }

  function applyFocus() {
    const f = pendingFocus;
    pendingFocus = null;
    if (!f) return;
    if (f === 'panel') { if (!panel.el.hidden) panel.focusTitle(); return; }
    if (f === 'block') { (viewHost.querySelector('.block-focus__title') ?? viewHost.querySelector('.m-row') ?? crumbs.querySelector('button'))?.focus(); return; }
    if (f === 'trigger') {
      if (lastTrigger?.isConnected && !lastTrigger.closest('[hidden]')) { lastTrigger.focus(); return; }
      const id = lastTrigger?.dataset?.entity;
      const again = id && document.querySelector(`.panel [data-entity="${CSS.escape(id)}"], .main [data-entity="${CSS.escape(id)}"]`);
      (again || left.input).focus();
      return;
    }
    if (f.methodology !== undefined) { history.replaceState(null, '', `${serializeQuery(store.get())}${f.methodology ? `#${f.methodology}` : ''}`); methodology.scrollTo(f.methodology); }
  }

  function syncUrl(s) {
    const qs = serializeQuery(s);
    const hash = s.tab === 'methodology' ? location.hash : '';
    const url = `${qs || location.pathname}${hash}`;
    if (url !== `${location.search || location.pathname}${location.hash}`) history.replaceState(null, '', url);
  }

  // Escape: close tooltip › clear search (handled in the input) › close panel › go up one level › clear search
  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape' || e.defaultPrevented) return;
    if (normPop.isOpen()) { normPop.close(); return; }
    if (tooltip.isVisible()) {
      tooltip.hide();
      if (document.activeElement?.matches('button.dot')) return; // dismiss the tooltip first (WCAG 1.4.13)
    }
    const s = store.get();
    if (s.tab !== 'explore') return;
    const v = derive(model, s);
    if (v.panel && !v.opening) { actions.closePanel(); return; }
    if (s.block) { pendingFocus = 'block'; store.set(drillUp(s)); return; }
    if (s.q) store.set({ q: '' });
  });

  store.subscribe(render);
  mobileQuery.addEventListener('change', render);
  render();
  if (store.get().tab === 'methodology' && location.hash) methodology.scrollTo(location.hash.slice(1));
  return { store };
}
