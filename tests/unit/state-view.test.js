// state.js (store + URL), view.js (derived screen state), topic-grid order and methodology facts. Expected counts are
// for the frozen v2 fixture (tests/fixtures/v2), not data/.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseQuery, serializeQuery, createStore, clearAll, isOpening, DEFAULT_STATE } from '../../src/logic/state.js';
import { derive } from '../../src/logic/view.js';
import { resolveSearch } from '../../src/logic/search.js';
import { methodologyFacts, fillTokens, matrixCells } from '../../src/logic/aggregate.js';
import { createMatcher } from '../../src/logic/match.js';
import { TOPICS, JOBS, TYPES, JOB_NOT_SPECIFIED } from '../../src/config.js';
import { loadFixtureModel } from './helpers.js';

const m = loadFixtureModel();
const S = (patch) => ({ ...DEFAULT_STATE, ...patch });

test('URL parse/serialise round-trip', () => {
  const qs = '?tab=methodology&by=job&q=NIS2&norm=C&orientation=prohibitive&type=Legislation&topic=Critical+infrastructure&job=Diplomat&item=european-commission&all=1';
  const { state, ignored } = parseQuery(qs, m);
  assert.deepEqual(ignored, []);
  assert.equal(state.job, 'Diplomat');
  assert.equal(state.all, true);
  const again = parseQuery(serializeQuery(state), m).state;
  assert.deepEqual(again, state);
  assert.equal(serializeQuery(DEFAULT_STATE), '');
  assert.equal(serializeQuery(S({ by: 'topic', q: 'ENISA' })), '?by=topic&q=ENISA');
  assert.equal(serializeQuery({ ...DEFAULT_STATE, by: 'topic', sec: false, non: true }), '?by=topic&sec=0&non=1');
});

test('URL: unknown keys and values are ignored and reported, never fatal', () => {
  const { state, ignored } = parseQuery('?by=sideways&job=Astronaut&norm=Z&item=nope&table=maybe&foo=1&q=ok', m);
  assert.equal(state.by, 'topic'); // q present → leaves the opening
  assert.equal(state.job, '');
  assert.equal(state.q, 'ok');
  assert.deepEqual(ignored.map((i) => i.key).sort(), ['by', 'foo', 'item', 'job', 'norm', 'table']);
});

test('state normalisation: criteria leave the opening', () => {
  assert.equal(parseQuery('?norm=A', m).state.by, 'topic');
  assert.equal(parseQuery('?bnorm=A&btype=Policies', m).state.by, ''); // old drill-down keys are ignored
  assert.ok(isOpening(DEFAULT_STATE));
  assert.ok(!isOpening(S({ by: 'job' })));
});

test('store: changing q resets “all”; clearAll keeps the starting point', () => {
  const store = createStore({ by: 'job', q: 'NIS2', all: true });
  let calls = 0;
  store.subscribe(() => { calls += 1; });
  store.set({ q: 'ENISA' });
  assert.equal(store.get().all, false);
  store.set({ q: 'ENISA' }); // no change → no notification
  assert.equal(calls, 1);
  const cleared = clearAll(S({ by: 'job', q: 'x', norm: 'A', item: 'european-commission' }));
  assert.deepEqual(cleared, S({ by: 'job' }));
});

test('resolveSearch “all”: exact hit plus other mentions in list mode', () => {
  const r = resolveSearch(m.entities, 'NIS2', { all: true });
  assert.equal(r.mode, 'list');
  assert.equal(r.matches.length, 2);
  assert.equal(resolveSearch(m.entities, 'ENISA', { all: true }).mode, 'single'); // no other mentions
});

test('derive: panel modes, chips, announcement', () => {
  const nis2 = derive(m, S({ by: 'topic', q: 'NIS2' }));
  assert.equal(nis2.panel.mode, 'item');
  assert.equal(nis2.panel.fromSearch, true);
  assert.equal(nis2.panel.others.length, 1);
  assert.equal(nis2.announce, '22 of 192 links match: search “NIS2”.');
  assert.deepEqual(nis2.chips.map((c) => c.label), ['Search: NIS2']);

  const comm = derive(m, S({ by: 'topic', q: 'commission' }));
  assert.equal(comm.panel.mode, 'list');
  assert.equal(comm.panel.ids.length, 4);
  assert.equal(comm.search.commission, true);

  const picked = derive(m, S({ by: 'topic', q: 'commission', item: 'european-commission' }));
  assert.equal(picked.panel.mode, 'item');
  assert.equal(picked.selectedEntity, 'european-commission');

  assert.equal(derive(m, S({ by: 'topic', q: 'zzzz' })).panel.mode, 'empty');
  assert.equal(derive(m, S({ by: 'topic' })).panel, null);

  const job = derive(m, S({ by: 'job', job: 'Diplomat' }));
  assert.equal(job.announce, '85 of 192 links match: job Diplomat.');
  assert.equal(derive(m, S({ by: 'topic', q: 'zzzz' })).announce, 'No links match: search “zzzz”.');
});

test('topic grid: norm groups in norm order inside each block, dots in type order (config) then item name', () => {
  const L = derive(m, S({ by: 'topic' })).layout;
  const block = L.groups.find((g) => g.value === 'Incident response and management');
  assert.equal(block.n, 50);
  assert.equal(block.subgroups.find((s) => s.value === 'B').n, 21);
  const normOrder = m.norms.map((n) => n.norm_id);
  for (const g of L.groups) {
    const ids = g.subgroups.map((s) => s.value);
    assert.deepEqual(ids, [...ids].sort((a, b) => normOrder.indexOf(a) - normOrder.indexOf(b)), g.value);
    for (const s of g.subgroups) {
      const t = s.links.map((l) => TYPES.indexOf(l.entity.type));
      assert.deepEqual(t, [...t].sort((a, b) => a - b), `${g.value} › ${s.value}`);
    }
  }
});

test('matrix hitLevel: full beats partial', () => {
  const cells = matrixCells(m.links, m.norms, ['Diplomat'], 'job', createMatcher({ job: 'Diplomat' }));
  // A and F: primary and secondary-only Diplomat links (full wins); G: secondary only; I: no Diplomat link
  assert.equal(cells.get('A').get('Diplomat').hitLevel, 'full');
  assert.equal(cells.get('F').get('Diplomat').hitLevel, 'full');
  assert.equal(cells.get('G').get('Diplomat').hitLevel, 'partial');
  assert.equal(cells.get('I').get('Diplomat').hitLevel, null);
});

test('methodology facts are computed from the data', () => {
  const f = methodologyFacts(m, { jobNotSpecified: JOB_NOT_SPECIFIED, types: TYPES, topicsConfigured: TOPICS.map((t) => t.value), jobsConfigured: JOBS.map((j) => j.value) });
  assert.equal(f.links, '192');
  assert.equal(f.entities, '88');
  assert.equal(f.normRange, 'A–K');
  assert.equal(f.prohibitiveList, 'C, F and K');
  assert.equal(f.prohibitiveWord, 'three');
  assert.equal(f.positiveWord, 'eight');
  assert.equal(f.topicsWord, 'seven');
  assert.equal(f.jobsWord, 'seven');
  assert.equal(f.distinctOperationalizations, '59');
  assert.equal(f.normOperationalizations, '63');
  assert.equal(f.commissionLinksWordCap, 'One');
  assert.equal(f.commissionNorms, 'Norm I');
  assert.equal(f.commissionOthersWord, 'three');
  assert.equal(f.hasNotSpecified, false); // no empty primary job in v2-2 (the Not specified case: revisions-v2)
  assert.equal(fillTokens('{links} and {nope}', f), '192 and [?]');
});

