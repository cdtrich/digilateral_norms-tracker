// Left column: intro, opening question tiles (S0), then the controls (S1+): explore by, search, filters.
import { TYPES, ORIENTATIONS, SEARCH_DEBOUNCE_MS } from '../config.js';
import { h, fmt, forData, append } from './dom.js';
import { orderedTopics, orderedJobs, institutionTiles, shortInstitution } from '../logic/view.js';
import { createCombobox } from './combobox.js';

export function createLeftPanel(ctx) {
  const { model, copy, store, actions } = ctx;
  const c = copy.controls;

  // Opening (S0)
  const opening = h('div', { class: 'opening' },
    h('h2', { class: 'opening__heading' }, copy.opening.heading),
    copy.opening.cards.map((card) =>
      h('button', { type: 'button', class: 'question-card', onClick: () => store.set({ by: card.by }) },
        h('span', { class: 'question-card__q' }, card.question),
        h('span', { class: 'question-card__a' }, card.action))),
    h('p', { class: 'small' }, copy.opening.switchNote),
  );

  // Explore by
  const BY = ['topic', 'job', 'institution'];
  const byBtns = BY.map((by) =>
    h('button', { type: 'button', class: 'seg__btn', 'aria-pressed': 'false', onClick: () => store.set({ by }) }, c[by]));
  const exploreBy = h('div', { class: 'field' },
    h('span', { class: 'field__label', id: 'explore-by-label' }, c.exploreBy),
    h('div', { class: 'seg', role: 'group', 'aria-labelledby': 'explore-by-label' }, byBtns));

  // Search
  const input = h('input', { type: 'search', id: 'search', class: 'input', autocomplete: 'off', spellcheck: 'false', placeholder: c.searchPlaceholder });
  let timer = null;
  const flush = () => { clearTimeout(timer); timer = null; store.set({ q: input.value }); };
  input.addEventListener('input', () => { clearTimeout(timer); timer = setTimeout(flush, SEARCH_DEBOUNCE_MS); });
  input.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') { e.preventDefault(); flush(); actions.searchEnter(); }
    if (e.key === 'Escape' && input.value) { e.preventDefault(); e.stopPropagation(); input.value = ''; flush(); }
  });
  // The Commission explanation near the search (v1: not coded per norm). None with v2 data: the Commission has a
  // tile and a filter entry (owner, 2026-12-12), so copy.json has no v2 variant and no helper line is shown.
  const helperText = forData(c.commissionHelper, model.generation);
  const helper = () => helperText == null ? null : h('p', { class: 'small helper' }, `${fmt(helperText, ctx.facts)} `,
    h('a', { href: '?tab=methodology#commission', onClick: (e) => { e.preventDefault(); actions.goMethodology('commission'); } }, c.commissionHelperLink));
  const search = h('div', { class: 'field field--search' },
    h('label', { class: 'field__label', for: 'search' }, c.searchLabel),
    input,
    helper());

  // View 2: “Find an item” combobox (replaces the search box) with the same helper line.
  const combo = createCombobox(ctx);
  append(combo.el, [helper()]);

  // Dropdowns
  const select = (key, label, allLabel, options) => {
    const id = `f-${key}`;
    const s = h('select', { id, class: 'input select' },
      h('option', { value: '' }, allLabel),
      options.map(([value, text]) => h('option', { value }, text)));
    s.addEventListener('change', () => store.set({ [key]: s.value }));
    return { key, el: h('div', { class: 'field' }, h('label', { class: 'field__label', for: id }, label), s), input: s };
  };
  const selects = [
    select('norm', c.norm, c.allNorms, model.norms.map((n) => [n.norm_id, `${n.norm_id} · ${n.title}`])),
    select('orientation', c.normType, c.allNormTypes, Object.keys(ORIENTATIONS).map((o) => [o, c.normTypeOptions[o] ?? o])),
    select('topic', c.topicLabel, c.allTopics, orderedTopics(model).map((t) => [t, t])),
    select('job', c.jobLabel, c.allJobs, orderedJobs(model).map((j) => [j, j])),
    // Institution dropdown with the filters (v2 data only): the same institutions as the tiles.
    institutionTiles(model).length ? select('institution', c.institutionLabel, c.allInstitutions, institutionTiles(model).map((i) => [i, shortInstitution(i)])) : null,
    select('type', c.typeLabel, c.allTypes, TYPES.map((t) => [t, t])),
  ].filter(Boolean);

  // Mobile: filters collapse behind a toggle; search stays visible.
  const filtersId = 'filters';
  const filterToggle = h('button', { type: 'button', class: 'btn filter-toggle', 'aria-expanded': 'false', 'aria-controls': filtersId }, c.filterToggle);
  // Checkboxes: secondary matches (both views), non-matching dots (only where it can act: canShowNonMatching).
  const checkbox = (key, label) => {
    const input = h('input', { type: 'checkbox', id: `f-${key}`, class: 'check__input' });
    input.addEventListener('change', () => store.set({ [key]: input.checked }));
    return { key, input, el: h('div', { class: 'check' }, input, h('label', { for: `f-${key}` }, label)) };
  };
  const checks = [checkbox('sec', c.includeSecondary), checkbox('non', c.showNonMatching)];
  const filters = h('div', { class: 'filters', id: filtersId }, selects.map((s) => s.el), h('div', { class: 'checks' }, checks.map((x) => x.el)));
  filterToggle.addEventListener('click', () => {
    const open = filterToggle.getAttribute('aria-expanded') !== 'true';
    filterToggle.setAttribute('aria-expanded', String(open));
    filters.classList.toggle('is-open', open);
  });

  const controls = h('div', { class: 'controls' }, exploreBy, search, combo.el, filterToggle, filters);
  const el = h('aside', { class: 'left', 'aria-label': 'Explore controls' },
    h('p', { class: 'intro placeholder' }, copy.intro),
    opening,
    controls);

  let view2 = false;
  return {
    el,
    get input() { return view2 ? combo.input : input; },
    update(state, view) {
      view2 = view.adaptive;
      search.hidden = view2;
      combo.el.hidden = !view2;
      combo.update(state);
      checks[1].el.hidden = !view.nonMatchingToggle;
      for (const x of checks) x.input.checked = state[x.key];
      opening.hidden = !view.opening;
      controls.hidden = view.opening;
      BY.forEach((by, i) => byBtns[i].setAttribute('aria-pressed', String(state.by === by)));
      if (document.activeElement !== input && timer === null && input.value !== state.q) input.value = state.q;
      for (const s of selects) if (s.input.value !== state[s.key]) s.input.value = state[s.key];
    },
  };
}
