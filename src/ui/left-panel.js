// Left column: intro, opening cards (S0), then controls (S1+) or the institution list (explore by institution).
import { TYPES, ORIENTATIONS, SEARCH_DEBOUNCE_MS } from '../config.js';
import { h, fmt, plural } from './dom.js';
import { orderedTopics, orderedJobs, institutionList } from '../logic/view.js';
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
  const search = h('div', { class: 'field field--search' },
    h('label', { class: 'field__label', for: 'search' }, c.searchLabel),
    input,
    h('p', { class: 'small helper' }, `${c.commissionHelper} `,
      h('a', { href: '?tab=methodology#commission', onClick: (e) => { e.preventDefault(); actions.goMethodology('commission'); } }, c.commissionHelperLink)));

  // View 2: “Find an item” combobox (replaces the search box) with the same helper line.
  const combo = createCombobox(ctx);
  combo.el.append(h('p', { class: 'small helper' }, `${c.commissionHelper} `,
    h('a', { href: '?tab=methodology#commission', onClick: (e) => { e.preventDefault(); actions.goMethodology('commission'); } }, c.commissionHelperLink)));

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
    select('type', c.typeLabel, c.allTypes, TYPES.map((t) => [t, t])),
  ];

  // Mobile: filters collapse behind a toggle; search stays visible.
  const filtersId = 'filters';
  const filterToggle = h('button', { type: 'button', class: 'btn filter-toggle', 'aria-expanded': 'false', 'aria-controls': filtersId }, c.filterToggle);
  // Checkboxes: secondary matches (both views), non-matching dots (view 2 only).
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

  // Explore by institution: the list of institutions in the data replaces search and filters.
  const t = copy.institutions;
  const instButtons = new Map();
  const institutions = h('section', { class: 'institutions', 'aria-labelledby': 'institutions-h' },
    h('h2', { class: 'institutions__heading', id: 'institutions-h' }, t.heading),
    h('ul', { class: 'institutions__list' }, institutionList(model).map((it) => {
      const b = h('button', {
        type: 'button', class: 'inst-btn', 'aria-pressed': 'false', 'data-entity': it.id,
        onClick: () => { const on = store.get().item === it.id; actions.chooseInstitution(on ? '' : it.id, b); },
      },
        h('span', { class: 'inst-btn__name' }, it.name),
        h('span', { class: 'inst-btn__count' }, fmt(t.linksSuffix, { n: it.links, linksNoun: plural(it.links, 'link', 'links') })));
      instButtons.set(it.id, b);
      return h('li', {}, b);
    })),
    h('p', { class: 'small' }, t.note));

  const controls = h('div', { class: 'controls' }, exploreBy, search, combo.el, filterToggle, filters, institutions);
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
      checks[1].el.hidden = !view2;
      for (const x of checks) x.input.checked = state[x.key];
      opening.hidden = !view.opening;
      controls.hidden = view.opening;
      BY.forEach((by, i) => byBtns[i].setAttribute('aria-pressed', String(state.by === by)));
      const byInst = state.by === 'institution';
      institutions.hidden = !byInst;
      for (const x of [filterToggle, filters]) x.hidden = byInst;
      if (byInst) { search.hidden = true; combo.el.hidden = true; }
      for (const [id, b] of instButtons) b.setAttribute('aria-pressed', String(state.item === id));
      if (document.activeElement !== input && timer === null && input.value !== state.q) input.value = state.q;
      for (const s of selects) if (s.input.value !== state[s.key]) s.input.value = state[s.key];
    },
  };
}
