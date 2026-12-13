// Golden values (BUILD_SPEC 2 and 4.5) against the frozen v2 fixture (tests/fixtures/v2 = data_v2-2, the data
// published on 2026-12-08), not data/: a sheet edit must not break them. Tests on data/ check only consistency
// (live-data.test.js). Expected numbers live here and only here; the UI always computes them.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createMatcher, statusOfLinks } from '../../src/logic/match.js';
import { searchEntities } from '../../src/logic/search.js';
import { jobLensCounts, linkSummary, linksPerType, entityPanel } from '../../src/logic/aggregate.js';
import { fixedLayout } from '../../src/logic/layout-fixed.js';
import { loadFixtureModel } from './helpers.js';

const m = loadFixtureModel();
const linksOf = (ids) => m.links.filter((l) => ids.includes(l.entity_id));
const perNormString = (s) => s.norms.map((n) => `${n}${s.perNorm.get(n)}`).join(' ');

test('totals: 192 links, 11 norms, 88 items; links per type', () => {
  assert.equal(m.links.length, 192);
  assert.equal(m.norms.length, 11);
  assert.equal(m.entities.length, 88);
  assert.deepEqual(Object.fromEntries(linksPerType(m.links)), { Legislation: 64, Partnerships: 46, Policies: 43, Institutions: 39 });
});

test('search NIS2: exact short-name hit, 22 links across 9 norms, one other mention', () => {
  const r = searchEntities(m.entities, 'NIS2');
  assert.equal(r.mode, 'single');
  assert.equal(r.exact, true);
  assert.equal(m.entityById.get(r.selected).name, 'NIS2 Directive (Directive 2022/2555)');
  const s = linkSummary(linksOf(r.matches), m.norms);
  assert.equal(s.links, 22);
  assert.deepEqual(s.norms, ['A', 'B', 'C', 'F', 'G', 'H', 'I', 'J', 'K']);
  assert.equal(perNormString(s), 'A1 B3 C2 F1 G4 H1 I3 J5 K2');

  assert.equal(r.others.length, 1);
  const other = m.entityById.get(r.others[0]);
  assert.match(other.name, /^Technical Implementation Guidance on Commission Implementing Regulation 2024\/2690/);
  assert.equal(m.linksByEntity.get(other.entity_id).length, 2);

  const { totals } = statusOfLinks(m.links, createMatcher({ q: 'NIS2' }, { searchMatches: r.matches }));
  assert.deepEqual(totals, { default: 0, full: 22, partial: 0, none: 170 });
  assert.equal(r.commission, false);
});

test('search ENISA: one item, 18 links across 7 norms', () => {
  const r = searchEntities(m.entities, 'ENISA');
  assert.equal(r.mode, 'single');
  assert.equal(r.matches.length, 1);
  assert.deepEqual(r.others, []);
  const s = linkSummary(linksOf(r.matches), m.norms);
  assert.equal(s.links, 18);
  assert.deepEqual(s.norms, ['A', 'B', 'C', 'G', 'H', 'I', 'J']);
  assert.equal(perNormString(s), 'A2 B2 C1 G3 H1 I3 J6');
  const p = entityPanel(m, r.selected);
  assert.equal(p.links, 18);
  assert.equal(p.normCount, 7);
  assert.deepEqual(p.perNorm.slice(0, 3).map((n) => `${n.normId}${n.count}`), ['J6', 'G3', 'I3']);
});

test('search Commission: 4 items in list mode, Commission note shown', () => {
  const r = searchEntities(m.entities, 'Commission');
  assert.equal(r.mode, 'list');
  assert.equal(r.commission, true);
  const rows = r.matches.map((id) => {
    const e = m.entityById.get(id);
    const s = linkSummary(m.linksByEntity.get(id), m.norms);
    return { name: e.name, type: e.type, norms: s.norms.join(''), links: s.links };
  });
  const find = (prefix) => rows.find((x) => x.name.startsWith(prefix));
  assert.equal(rows.length, 4);
  assert.deepEqual(find('European Commission'), { name: 'European Commission', type: 'Institutions', norms: 'I', links: 1 });
  assert.deepEqual({ ...find('Commission Implementing Regulation amending Implementing Regulation 2015/1998'), name: undefined },
    { name: undefined, type: 'Legislation', norms: 'G', links: 1 });
  assert.deepEqual({ ...find('Commission Recommendation on guidelines on the export of cyber-surveillance items'), name: undefined },
    { name: undefined, type: 'Policies', norms: 'E', links: 1 });
  assert.deepEqual({ ...find('Technical Implementation Guidance on Commission Implementing Regulation 2024/2690'), name: undefined },
    { name: undefined, type: 'Policies', norms: 'IJ', links: 2 });
});

test('search “cra” selects CRA and does not hit “democracy”', () => {
  const r = searchEntities(m.entities, 'cra');
  assert.equal(r.mode, 'single');
  assert.equal(m.entityById.get(r.selected).short_name, 'CRA');
  for (const id of [...r.matches, ...r.others]) assert.doesNotMatch(m.entityById.get(id).name, /democracy/i);
});

test('topic blocks (primary): dots per block of the topic grid', () => {
  assert.deepEqual(Object.fromEntries(fixedLayout(m.links, m.norms).groups.map((g) => [g.value, g.n])), {
    'Incident response and management': 50,
    'Critical infrastructure': 32,
    'Stability and security': 37,
    'Supply chain security': 22,
    'Cybercrime and terrorism': 20,
    'Vulnerability disclosure': 18,
    'Human rights and privacy': 13,
  });
});

test('job lens counts, primary / primary+secondary', () => {
  const got = Object.fromEntries([...jobLensCounts(m.links, m.jobs)].map(([j, c]) => [j, `${c.primary}/${c.withSecondary}`]));
  assert.deepEqual(got, {
    'Incident manager': '48/81',
    'Threat analyst': '40/40',
    'Critical infrastructure actor': '29/46',
    Diplomat: '36/85',
    Military: '8/16',
    'Criminal justice': '20/26',
    'Human rights actor': '11/13',
  });
});

test('job lens status totals match the chips (full = primary, partial = secondary only)', () => {
  const { totals } = statusOfLinks(m.links, createMatcher({ job: 'Diplomat' }));
  assert.equal(totals.full, 36);
  assert.equal(totals.full + totals.partial, 85);
});

test('prohibitive norms: C, F, K with 36 of 192 links', () => {
  const prohibitive = m.norms.filter((n) => n.orientation === 'prohibitive').map((n) => n.norm_id);
  assert.deepEqual(prohibitive, ['C', 'F', 'K']);
  const { totals } = statusOfLinks(m.links, createMatcher({ orientation: 'prohibitive' }));
  assert.equal(totals.full, 36);
});
