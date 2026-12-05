// REVISIONS v2: explore by institution, job and institution as lenses on the topic grid, matrix on the
// landing view only. Run against the real data (counts are computed, never typed into the UI).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseQuery, isAwaitingInstitution, isLens, criteriaOf, DEFAULT_STATE } from '../../src/logic/state.js';
import { derive, institutionList } from '../../src/logic/view.js';
import { STATUS } from '../../src/logic/match.js';
import { INSTITUTION_TYPE } from '../../src/config.js';
import { loadRealModel } from './helpers.js';

const m = loadRealModel();
const S = (patch) => ({ ...DEFAULT_STATE, ...patch });
const ENISA = 'european-union-agency-for-cybersecurity-enisa';
const count = (v, status) => [...v.statusById.values()].filter((s) => s === status).length;

test('institution list: every entity of the institution type, by name, with its link count', () => {
  const list = institutionList(m);
  const expected = m.entities.filter((e) => e.type === INSTITUTION_TYPE);
  assert.equal(list.length, expected.length);
  assert.equal(list.length, 15); // golden (entities.csv)
  assert.deepEqual(list.map((x) => x.name), [...list.map((x) => x.name)].sort((a, b) => a.localeCompare(b, 'en')));
  assert.equal(list.find((x) => x.id === ENISA).links, 18);
  assert.equal(list.reduce((a, x) => a + x.links, 0), 43); // links per type: Institutions 43
});

test('URL: by=institution is accepted', () => {
  const { state, ignored } = parseQuery(`?by=institution&item=${ENISA}`, m);
  assert.deepEqual(ignored, []);
  assert.equal(state.by, 'institution');
  assert.equal(state.item, ENISA);
});

test('awaiting: exploring by institution with none chosen dims the grid; no matrix', () => {
  const s = S({ by: 'institution' });
  assert.equal(isAwaitingInstitution(s), true);
  for (const view of ['1', '2']) {
    const v = derive(m, { ...s, view });
    assert.equal(v.awaiting, true);
    assert.equal(v.opening, false);
    assert.equal(v.showMatrix, false);
  }
  assert.equal(isAwaitingInstitution(S({ by: 'institution', item: ENISA })), false);
});

test('institution chosen: a lens on the topic grid in both views (all links stay, its links yellow)', () => {
  for (const view of ['1', '2']) {
    const v = derive(m, S({ view, by: 'institution', item: ENISA }));
    assert.equal(criteriaOf(S({ view, by: 'institution', item: ENISA })).item, ENISA);
    assert.equal(v.layout.groupBy, 'topic');
    assert.equal(v.layout.groups.reduce((a, g) => a + g.n, 0), 196);
    assert.equal(count(v, STATUS.FULL), 18);
    assert.equal(count(v, STATUS.NONE), 178);
    assert.equal(v.dimmed, false); // yellow = matches; not the view 1 dim-the-rest selection
    assert.deepEqual(v.chips.map((c) => c.key), ['item']);
    assert.equal(v.showMatrix, false);
  }
});

test('job chosen in view 2: lens on the topic grid, not regrouped by norm', () => {
  const v = derive(m, S({ by: 'job', job: 'Diplomat' }));
  assert.equal(isLens(S({ by: 'job' })), true);
  assert.equal(v.lens, true);
  assert.equal(v.layout.fixed, true);
  assert.equal(v.layout.groupBy, 'topic');
  assert.equal(v.layout.groups.reduce((a, g) => a + g.n, 0), 196);
  assert.equal(count(v, STATUS.FULL), 30);
  assert.equal(count(v, STATUS.PARTIAL), 63);
});

test('topic exploration in view 2 stays adaptive (dots leave, regroup by norm)', () => {
  const v = derive(m, S({ by: 'topic', topic: 'Stability and security' }));
  assert.equal(v.lens, false);
  assert.equal(v.layout.groupBy, 'norm');
  assert.equal(v.layout.visible, 95);
});

test('matrix only on the landing view: nothing chosen, nothing drilled into', () => {
  assert.equal(derive(m, S({ by: 'topic' })).showMatrix, true);
  assert.equal(derive(m, S({ by: 'job' })).showMatrix, true);
  assert.equal(derive(m, S({ view: '1', by: 'topic' })).showMatrix, true);
  assert.equal(derive(m, S({})).showMatrix, false); // S0 opening: grid faded, no matrix
  assert.equal(derive(m, S({ by: 'topic', topic: 'Stability and security' })).showMatrix, false);
  assert.equal(derive(m, S({ by: 'job', job: 'Diplomat' })).showMatrix, false);
  assert.equal(derive(m, S({ by: 'topic', item: ENISA })).showMatrix, false);
  assert.equal(derive(m, S({ by: 'topic', q: 'NIS2' })).showMatrix, false);
  assert.equal(derive(m, S({ view: '1', by: 'topic', block: 'Stability and security' })).showMatrix, false);
  assert.equal(derive(m, S({ view: '1', by: 'topic', item: ENISA })).showMatrix, false);
});
