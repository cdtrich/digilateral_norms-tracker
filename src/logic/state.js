// Single store, mirrored in the URL query string (BUILD_SPEC 9). Pure: no DOM, no history access here.
import { TOPICS, JOBS, INSTITUTIONS, TYPES, ORIENTATIONS, VIEWS, DEFAULT_VIEW } from '../config.js';

export const DEFAULT_STATE = Object.freeze({
  view: DEFAULT_VIEW, // '1' fixed | '2' adaptive (BUILD_SPEC 8)
  tab: 'explore', // explore | methodology
  by: '', // '' (opening, S0) | topic | job | institution
  q: '',
  item: '', // chosen entity_id: a criterion in view 2, a selection (dims the rest) in view 1
  norm: '',
  orientation: '', // positive | prohibitive
  type: '',
  topic: '',
  job: '',
  institution: '', // institution_primary (filled) or institution_secondary (ring)
  block: '', // view 1: focused topic block (S6)
  bnorm: '', // view 1: drill-down inside the focused block
  btype: '',
  all: false, // search: show every item that mentions the query (list mode)
  sec: true, // include secondary matches (sec=0 in the URL when off)
  non: false, // view 2: show non-matching dots (fixed layout, faded)
  table: false, // “View as table”
});

/** URL keys in serialisation order. */
export const URL_KEYS = Object.freeze(Object.keys(DEFAULT_STATE));
/** Criteria that filter dots in both views. `item` is added in view 2 (see `criteriaOf`). */
export const CRITERIA_KEYS = Object.freeze(['q', 'norm', 'orientation', 'type', 'topic', 'job', 'institution']);
const BOOLEAN_KEYS = new Set(['all', 'sec', 'non', 'table']);
const MAX_QUERY = 200;

export const isAdaptive = (state) => state.view === '2';

/**
 * The chosen item is a criterion (it filters and turns dots yellow) in view 2. In view 1 it is a selection
 * that dims the other dots.
 */
export const itemIsCriterion = (state) => isAdaptive(state);

/**
 * Lenses on the topic grid (INSTRUCTIONS v2): every link stays in its topic block and only the highlighting
 * changes. The job and institution paths always; the topic path once a topic is chosen (its block is
 * highlighted, the others dimmed). View 1 is always drawn that way; in view 2 this forces the fixed layout.
 */
export const isLens = (state) => state.by === 'job' || state.by === 'institution' || (state.by === 'topic' && state.topic !== '');

/**
 * “Show non-matching dots” can only act in view 2 on the topic path with no topic chosen and an item, search
 * or filter set: every lens already draws all dots with non-matches pale, and with nothing chosen there is
 * nothing to fade (owner, 2026-12-13). Elsewhere the box is hidden and `non` has no effect.
 */
export const canShowNonMatching = (state) =>
  isAdaptive(state) && state.by === 'topic' && state.topic === '' && (hasCriteria(state) || String(state.item ?? '') !== '');

/** The active criteria of a state as an object (empty strings for inactive ones). */
export function criteriaOf(state) {
  const c = Object.fromEntries(CRITERIA_KEYS.map((k) => [k, state[k]]));
  c.item = itemIsCriterion(state) ? state.item : '';
  return c;
}

/** Allowed values per key, from the model and config. `null` = free text. */
function allowedValues(model) {
  return {
    view: [...VIEWS],
    tab: ['explore', 'methodology'],
    by: ['topic', 'job', 'institution'],
    q: null,
    norm: model.norms.map((n) => n.norm_id),
    orientation: Object.keys(ORIENTATIONS),
    type: [...TYPES],
    topic: [...new Set([...TOPICS.map((t) => t.value), ...model.topics])],
    job: [...new Set([...JOBS.map((j) => j.value), ...model.jobs])],
    institution: [...new Set([...INSTITUTIONS.map((i) => i.value), ...(model.institutions ?? [])])],
    item: model.entities.map((e) => e.entity_id),
    block: [...new Set([...TOPICS.map((t) => t.value), ...model.topics])],
    bnorm: model.norms.map((n) => n.norm_id),
    btype: [...TYPES],
  };
}

/**
 * Parse a query string. Unknown keys and invalid values are ignored and reported, never fatal.
 * @returns {{ state: object, ignored: {key: string, value: string, reason: string}[] }}
 */
export function parseQuery(search, model) {
  const params = new URLSearchParams(search);
  const allowed = allowedValues(model);
  const state = { ...DEFAULT_STATE };
  const ignored = [];
  for (const [key, raw] of params) {
    if (!(key in DEFAULT_STATE)) { ignored.push({ key, value: raw, reason: 'unknown parameter' }); continue; }
    if (BOOLEAN_KEYS.has(key)) {
      if (raw === '1' || raw === 'true') state[key] = true;
      else if (raw === '0' || raw === 'false') state[key] = false;
      else ignored.push({ key, value: raw, reason: 'expected 1 or 0' });
      continue;
    }
    if (key === 'q') { state.q = raw.slice(0, MAX_QUERY); continue; }
    if (allowed[key].includes(raw)) state[key] = raw;
    else ignored.push({ key, value: raw, reason: 'unknown value' });
  }
  return { state: normalizeState(state), ignored };
}

/** Query string for a state (defaults omitted, fixed key order). Returns '' or '?…'. */
export function serializeQuery(state) {
  const params = new URLSearchParams();
  for (const key of URL_KEYS) {
    const v = state[key];
    if (v === DEFAULT_STATE[key] || v == null || (v === '' && !BOOLEAN_KEYS.has(key))) continue;
    params.set(key, BOOLEAN_KEYS.has(key) ? (v ? '1' : '0') : String(v));
  }
  const s = params.toString();
  return s ? `?${s}` : '';
}

export function hasCriteria(state) {
  return CRITERIA_KEYS.some((k) => String(state[k] ?? '').trim() !== '');
}

/** S0: nothing chosen yet. */
export function isOpening(state) {
  return state.tab === 'explore' && state.by === '' && !hasCriteria(state) && !state.item && !state.block;
}

/** Keep the state coherent: drill-down needs its parent (view 1 only); anything chosen leaves the opening. */
export function normalizeState(s) {
  const out = { ...s };
  if (out.view !== '1') out.block = '';
  if (!out.block) { out.bnorm = ''; out.btype = ''; }
  if (!out.bnorm) out.btype = '';
  if (out.q.trim() === '') { out.q = ''; out.all = false; }
  if (out.by === '' && (hasCriteria(out) || out.item || out.block || out.table || out.non)) out.by = 'topic';
  return out;
}

/** “Clear all”: reset every criterion and the selection; keep the layout, tab, starting point and display options. */
export function clearAll(state) {
  return normalizeState({
    ...DEFAULT_STATE, view: state.view, tab: state.tab, by: state.by || 'topic', table: state.table, sec: state.sec, non: state.non,
  });
}

/** One step up in the block drill-down (Escape / breadcrumb). */
export function drillUp(state) {
  if (state.btype) return { ...state, btype: '' };
  if (state.bnorm) return { ...state, bnorm: '' };
  if (state.block) return { ...state, block: '' };
  return state;
}

/** Minimal store. `set` merges a patch (or applies a function), normalizes and notifies. */
export function createStore(initial) {
  let state = normalizeState({ ...DEFAULT_STATE, ...initial });
  const subs = new Set();
  return {
    get: () => state,
    set(patch) {
      const next = typeof patch === 'function' ? patch(state) : { ...state, ...patch };
      if (patch && typeof patch === 'object' && 'q' in patch && !('all' in patch) && patch.q !== state.q) next.all = false;
      const prev = state;
      state = normalizeState(next);
      if (URL_KEYS.some((k) => prev[k] !== state[k])) for (const fn of subs) fn(state, prev);
    },
    subscribe(fn) { subs.add(fn); return () => subs.delete(fn); },
  };
}
