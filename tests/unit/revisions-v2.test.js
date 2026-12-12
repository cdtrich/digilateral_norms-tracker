// INSTRUCTIONS v2 / hand-off step 5: tile rows, topic / job / institution lenses on the topic grid, matrix on
// the landing view only, the v2 columns (full_text, institution_*). v1 behaviour runs on the frozen v1 fixture
// (tests/fixtures/v1), everything that needs the v2 columns on the v2 fixture (tests/fixtures/v2), never on
// data/. Golden values are independent counts.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseQuery, isLens, criteriaOf, DEFAULT_STATE } from '../../src/logic/state.js';
import { derive, institutionTiles, orderedJobs, countLine } from '../../src/logic/view.js';
import { STATUS, createMatcher } from '../../src/logic/match.js';
import { lensCounts, methodologyFacts, fillTokens } from '../../src/logic/aggregate.js';
import { buildModel } from '../../src/data/model.js';
import { validateDataset } from '../../src/data/validate.js';
import { parseDataset, hasInstitutionColumns } from '../../src/data/load.js';
import { INSTITUTIONS, TOPICS, JOBS, TYPES, JOB_NOT_SPECIFIED } from '../../src/config.js';
import { loadV1FixtureModel, loadV1FixtureRaw, loadFixtureModel, loadFixtureRaw } from './helpers.js';
import { readFileSync } from 'node:fs';

const copy = JSON.parse(readFileSync(new URL('../../src/content/copy.json', import.meta.url), 'utf8'));
const m1 = loadV1FixtureModel();
const m2 = loadFixtureModel();
const S = (patch) => ({ ...DEFAULT_STATE, ...patch });
const count = (v, status) => [...v.statusById.values()].filter((s) => s === status).length;
const ENISA = 'european-union-agency-for-cybersecurity-enisa';
const STAB = 'Stability and security';

// ── data: v2 columns ───────────────────────────────────────────────────────────────────────────────
test('fixture passes validation; v1 data (no institution columns) passes too', () => {
  assert.deepEqual(validateDataset(loadFixtureRaw()), []);
  assert.deepEqual(validateDataset(loadV1FixtureRaw()), []);
  assert.equal(hasInstitutionColumns(loadFixtureRaw()), true);
  assert.equal(hasInstitutionColumns(loadV1FixtureRaw()), false);
  assert.equal(m2.hasInstitutions, true);
  assert.equal(m1.hasInstitutions, false);
  assert.deepEqual(m1.institutions, []);
});

test('golden (fixture = data_v2-2): 192 links, 11 norms, 88 items, 9 institution values, 7 jobs, no Not specified', () => {
  assert.equal(m2.links.length, 192);
  assert.equal(m2.norms.length, 11);
  assert.equal(m2.entities.length, 88);
  assert.deepEqual(m2.institutions, INSTITUTIONS.map((i) => i.value));
  assert.deepEqual(orderedJobs(m2), JOBS.map((j) => j.value).filter((j) => j !== JOB_NOT_SPECIFIED));
  assert.equal(m2.links.filter((l) => l.job_primary === JOB_NOT_SPECIFIED).length, 0);
  assert.ok(m2.norms.every((n) => n.full_text.length > 50));
});

test('golden (fixture): job tile counts (primary · primary or secondary)', () => {
  const c = lensCounts(m2.links, orderedJobs(m2), 'job');
  const got = Object.fromEntries([...c].map(([k, v]) => [k, `${v.primary} · ${v.withSecondary}`]));
  assert.deepEqual(got, {
    'Incident manager': '48 · 81', 'Threat analyst': '40 · 40', 'Critical infrastructure actor': '29 · 46', Diplomat: '36 · 85',
    Military: '8 · 16', 'Criminal justice': '20 · 26', 'Human rights actor': '11 · 13',
  });
});

test('“Not specified” (tile, dropdown, matrix column, copy) appears only when a link has an empty primary job', () => {
  const facts = (m) => methodologyFacts(m, { jobNotSpecified: JOB_NOT_SPECIFIED, types: TYPES, topicsConfigured: TOPICS.map((t) => t.value), jobsConfigured: JOBS.map((j) => j.value) });
  assert.ok(!orderedJobs(m2).includes(JOB_NOT_SPECIFIED));
  assert.equal(facts(m2).hasNotSpecified, false);
  assert.equal(facts(m2).jobsSpecified, '7');
  // the same data with one primary job emptied (in memory, test input only)
  const raw = loadFixtureRaw();
  const blank = buildModel({ ...raw, links: raw.links.map((l) => (String(l.link_id) === '88' ? { ...l, job_primary: '' } : l)) });
  assert.equal(orderedJobs(blank).at(-1), JOB_NOT_SPECIFIED);
  assert.equal(facts(blank).hasNotSpecified, true);
  assert.equal(facts(blank).notSpecifiedNorms, 'Norm E');
  assert.equal(count(derive(blank, S({ by: 'job', job: JOB_NOT_SPECIFIED })), STATUS.FULL), 1);
});

test('validation: unknown institution fails loudly; a lone institution column is a broken file', () => {
  const raw = loadFixtureRaw();
  const csv = readFileSync(new URL('../fixtures/v2/links.csv', import.meta.url), 'utf8');
  const bad = parseDataset({
    norms: readFileSync(new URL('../fixtures/v2/norms.csv', import.meta.url), 'utf8'),
    entities: readFileSync(new URL('../fixtures/v2/entities.csv', import.meta.url), 'utf8'),
    links: csv.replace(',CERT-EU,', ',Council of the EU,'),
  });
  assert.deepEqual(validateDataset({ ...bad, meta: raw.meta }).map((p) => p.code), ['unknown-institution']);
  const lone = parseDataset({
    norms: 'norm_id,title,label,orientation\nA,Alpha,Norm A: Alpha,positive\n',
    entities: 'entity_id,name,short_name,type,aliases\nx,X,,Policies,\n',
    links: 'link_id,norm_id,operationalization,entity_id,topic_primary,topic_secondary,job_primary,job_secondary,institution_primary\n1,A,Op,x,Stability and security,,Diplomat,,EEAS\n',
  });
  assert.ok(validateDataset(lone).some((p) => p.code === 'missing-column'));
});

// ── institution tiles ──────────────────────────────────────────────────────────────────────────────
test('institution tiles: 9, in config order, the Commission included (no Council, Parliament, Court of Justice)', () => {
  const tiles = institutionTiles(m2);
  assert.equal(tiles.length, 9);
  assert.deepEqual(tiles, INSTITUTIONS.map((i) => i.value));
  assert.deepEqual(tiles, ['CERT-EU', 'European Commission', 'EDA', 'EDPS', 'EEAS', 'ENISA', 'eu-LISA', 'Eurojust', 'Europol']);
  for (const not of ['Council of the EU', 'European Parliament', 'Court of Justice of the EU']) assert.ok(!tiles.includes(not));
  assert.deepEqual(institutionTiles(m1), []); // v1 data: no institution columns, no tiles
});

test('golden (fixture): institution tile counts (primary · primary or secondary)', () => {
  const c = lensCounts(m2.links, institutionTiles(m2), 'institution');
  const got = Object.fromEntries([...c].map(([k, v]) => [k, `${v.primary} · ${v.withSecondary}`]));
  assert.deepEqual(got, {
    'CERT-EU': '11 · 13', 'European Commission': '103 · 144', EDA: '5 · 9', EDPS: '2 · 5', EEAS: '39 · 54', ENISA: '25 · 42',
    'eu-LISA': '1 · 1', Eurojust: '1 · 1', Europol: '5 · 6',
  });
});

test('every institution tile lights up exactly its links (both views): filled = first, ring = second', () => {
  for (const inst of institutionTiles(m2)) {
    const primary = new Set(m2.links.filter((l) => l.institution_primary === inst).map((l) => l.link_id));
    const secondary = new Set(m2.links.filter((l) => l.institution_primary !== inst && l.institution_secondary === inst).map((l) => l.link_id));
    for (const view of ['1', '2']) {
      const v = derive(m2, S({ view, by: 'institution', institution: inst }));
      assert.equal(v.layout.fixed, true, `${inst} view ${view}: lens`);
      assert.equal(v.layout.groups.reduce((a, g) => a + g.n, 0), 192);
      for (const l of m2.links) {
        const want = primary.has(l.link_id) ? STATUS.FULL : secondary.has(l.link_id) ? STATUS.PARTIAL : STATUS.NONE;
        assert.equal(v.statusById.get(l.link_id), want, `${inst} view ${view} link ${l.link_id}`);
      }
      assert.deepEqual(v.chips.map((c) => c.key), ['institution']);
      assert.equal(v.showMatrix, false);
    }
    // without secondary matches, rings drop out
    assert.equal(count(derive(m2, S({ by: 'institution', institution: inst, sec: false })), STATUS.PARTIAL), 0);
  }
});

test('every job tile lights up exactly its links (fixture, all 7 jobs)', () => {
  for (const job of orderedJobs(m2)) {
    const v = derive(m2, S({ by: 'job', job }));
    const p = m2.links.filter((l) => l.job_primary === job).length;
    const s = m2.links.filter((l) => l.job_primary !== job && l.job_secondary === job).length;
    assert.equal(count(v, STATUS.FULL), p, job);
    assert.equal(count(v, STATUS.PARTIAL), s, job);
    assert.equal(v.layout.fixed, true);
  }
  assert.equal(count(derive(m2, S({ by: 'job', job: 'Military' })), STATUS.FULL), 8);
  assert.equal(count(derive(m2, S({ by: 'job', job: 'Military' })), STATUS.PARTIAL), 8);
  assert.equal(count(derive(m2, S({ by: 'job', job: 'Human rights actor' })), STATUS.FULL), 11);
  assert.equal(count(derive(m2, S({ by: 'job', job: 'Human rights actor' })), STATUS.PARTIAL), 2);
});

test('URL: institution is a criterion; unknown institutions are ignored and logged', () => {
  const ok = parseQuery('?by=institution&institution=ENISA', m2);
  assert.deepEqual(ok.ignored, []);
  assert.equal(ok.state.institution, 'ENISA');
  const bad = parseQuery('?institution=Council%20of%20the%20EU', m2);
  assert.equal(bad.ignored[0].key, 'institution');
  assert.equal(criteriaOf(S({ institution: 'EEAS' })).institution, 'EEAS');
});

test('institution and item together: an item is no longer the institution path', () => {
  const v = derive(m2, S({ view: '1', by: 'institution', item: ENISA }));
  assert.equal(v.dimmed, true); // view 1 selection dims the rest, as on the other paths
  assert.equal(criteriaOf(S({ view: '1', by: 'institution', item: ENISA })).item, '');
});

test('matcher: institution secondary is a ring, and honours includeSecondary', () => {
  const l = m2.links.find((x) => x.institution_secondary === 'European Commission' && x.institution_primary === 'EEAS');
  assert.equal(createMatcher({ institution: 'European Commission' })(l), STATUS.PARTIAL);
  assert.equal(createMatcher({ institution: 'European Commission' }, { includeSecondary: false })(l), STATUS.NONE);
  assert.equal(createMatcher({ institution: 'EEAS' })(l), STATUS.FULL);
});

// ── topic path ─────────────────────────────────────────────────────────────────────────────────────
test('topic chosen: a lens in both views (topic blocks stay, the topic is highlighted)', () => {
  assert.equal(isLens(S({ by: 'topic' })), false);
  assert.equal(isLens(S({ by: 'topic', topic: STAB })), true);
  for (const [m, n] of [[m1, 196], [m2, 192]]) {
    for (const view of ['1', '2']) {
      const v = derive(m, S({ view, by: 'topic', topic: STAB }));
      assert.equal(v.layout.fixed, true);
      assert.equal(v.layout.groupBy, 'topic');
      assert.equal(v.layout.groups.reduce((a, g) => a + g.n, 0), n);
      assert.equal(v.criteria.topic, STAB);
      // every dot in the chosen block is a primary match
      const block = v.layout.groups.find((g) => g.value === STAB);
      assert.ok(block.links.every((l) => v.statusById.get(l.link_id) === STATUS.FULL));
    }
  }
  assert.match(countLine(derive(m1, S({ by: 'topic', topic: STAB })), copy).text, /All 196 links stay in their topic blocks/);
});

test('no topic chosen: view 2 stays adaptive for items, search, norm and type', () => {
  assert.equal(derive(m1, S({ by: 'topic', item: ENISA })).layout.fixed, false);
  assert.equal(derive(m1, S({ by: 'topic', norm: 'K' })).layout.fixed, false);
});

test('golden (fixture): topic tile counts', () => {
  const topics = TOPICS.map((t) => t.value);
  const c = lensCounts(m2.links, topics, 'topic');
  assert.deepEqual(Object.fromEntries([...c].map(([k, v]) => [k, v.primary])), {
    'Incident response and management': 50, 'Critical infrastructure': 32, 'Stability and security': 37,
    'Supply chain security': 22, 'Cybercrime and terrorism': 20, 'Vulnerability disclosure': 18, 'Human rights and privacy': 13,
  });
});

// ── landing view and methodology facts ─────────────────────────────────────────────────────────────
test('matrix only on the landing view: nothing chosen, nothing drilled into', () => {
  assert.equal(derive(m1, S({ by: 'topic' })).showMatrix, true);
  assert.equal(derive(m1, S({ by: 'job' })).showMatrix, true);
  assert.equal(derive(m1, S({ view: '1', by: 'topic' })).showMatrix, true);
  assert.equal(derive(m1, S({})).showMatrix, false); // S0 opening
  assert.equal(derive(m2, S({ by: 'institution' })).showMatrix, false);
  assert.equal(derive(m1, S({ by: 'topic', topic: STAB })).showMatrix, false);
  assert.equal(derive(m1, S({ by: 'job', job: 'Diplomat' })).showMatrix, false);
  assert.equal(derive(m1, S({ by: 'topic', item: ENISA })).showMatrix, false);
  assert.equal(derive(m1, S({ by: 'topic', q: 'NIS2' })).showMatrix, false);
  assert.equal(derive(m1, S({ view: '1', by: 'topic', block: STAB })).showMatrix, false);
});

test('institution path with nothing chosen: the grid is shown (no waiting state), no matrix', () => {
  const v = derive(m2, S({ by: 'institution' }));
  assert.equal(v.opening, false);
  assert.equal(v.layout.fixed, true);
  assert.equal(count(v, STATUS.DEFAULT), 192);
});


// ── step 6: data generation, downloads, cut-off date, copy variants ───────────────────────────────
import { dataGeneration } from '../../src/data/load.js';
import { downloadsFor } from '../../src/config.js';
import { forData } from '../../src/ui/dom.js';
import { formatIsoDate } from '../../src/ui/methodology.js';

test('data generation: v1 without institution columns, v2 with them; downloads follow it', () => {
  assert.equal(dataGeneration(loadV1FixtureRaw()), 'v1');
  assert.equal(dataGeneration(loadFixtureRaw()), 'v2');
  assert.equal(m1.generation, 'v1');
  assert.equal(m2.generation, 'v2');
  const files = (g) => downloadsFor(g).map((d) => d.file);
  assert.ok(files('v1').includes('norms_tracker_data_v1.xlsx') && !files('v1').includes('norms_tracker_data_v2.xlsx'));
  assert.ok(files('v2').includes('norms_tracker_data_v2.xlsx') && !files('v2').includes('norms_tracker_data_v1.xlsx'));
  for (const g of ['v1', 'v2']) for (const f of ['norms.csv', 'entities.csv', 'links.csv', 'CLEANING_LOG.md', 'clean_norms_data.R']) assert.ok(files(g).includes(f));
});

test('v2 data needs data_version.json with a cut-off date (when supplied, like meta.json)', () => {
  const raw = loadFixtureRaw();
  assert.deepEqual(validateDataset({ ...raw, dataVersion: { cutoff_date: '2026-12-05' } }), []);
  for (const bad of [null, {}, { cutoff_date: '5 Dec 2026' }])
    assert.deepEqual(validateDataset({ ...raw, dataVersion: bad }).map((p) => p.code), ['bad-data-version']);
  assert.deepEqual(validateDataset({ ...loadV1FixtureRaw(), dataVersion: null }), []); // v1: not needed
});

test('the Commission is a valid institution value (URL, matching) with a tile and a dropdown entry', () => {
  assert.ok(m2.institutions.includes('European Commission'));
  assert.ok(institutionTiles(m2).includes('European Commission'));
  assert.deepEqual(parseQuery('?institution=European%20Commission', m2).ignored, []);
});

test('copy variants: strings apply to both, { v1, v2 } picks one, a missing variant is not shown', () => {
  assert.equal(forData('both', 'v1'), 'both');
  assert.equal(forData({ v1: 'a', v2: 'b' }, 'v2'), 'b');
  assert.equal(forData({ v2: 'b' }, 'v1'), null);
  assert.equal(forData(undefined, 'v2'), null);
  // `if` / `unless` name a boolean flag; anything but a boolean hides the copy (no silent default)
  assert.equal(forData({ if: 'hasNotSpecified', v2: 'b' }, 'v2', { hasNotSpecified: true }), 'b');
  assert.equal(forData({ if: 'hasNotSpecified', v2: 'b' }, 'v2', { hasNotSpecified: false }), null);
  assert.equal(forData({ if: 'hasNotSpecified', v2: 'b' }, 'v2'), null);
  assert.equal(forData({ unless: 'hasNotSpecified', v2: 'b' }, 'v2', { hasNotSpecified: false }), 'b');
  assert.equal(forData({ unless: 'hasNotSpecified', v2: 'b' }, 'v2', { hasNotSpecified: true }), null);
  assert.equal(forData({ unless: 'hasNotSpecified', v2: 'b' }, 'v2'), null);
  // every variant pair in copy.json has only v1 / v2 keys and string values, plus an optional known flag
  const FLAGS = ['hasNotSpecified'];
  const walk = (x, path) => {
    if (Array.isArray(x)) return x.forEach((y, i) => walk(y, `${path}[${i}]`));
    if (x && typeof x === 'object') {
      const keys = Object.keys(x);
      if (keys.some((k) => k === 'v1' || k === 'v2')) {
        for (const k of keys.filter((k) => k === 'if' || k === 'unless')) assert.ok(FLAGS.includes(x[k]), `${path}.${k}: unknown flag`);
        const variants = keys.filter((k) => k !== 'if' && k !== 'unless');
        assert.ok(variants.every((k) => k === 'v1' || k === 'v2'), `${path}: mixed keys`);
        for (const k of variants) assert.equal(typeof x[k], 'string', `${path}.${k}`);
        return;
      }
      for (const [k, v] of Object.entries(x)) walk(v, `${path}.${k}`);
    }
  };
  walk(copy, 'copy');
});

test('cut-off date format: ISO to “6 Dec 2026”; anything else is null (placeholder shown)', () => {
  assert.equal(formatIsoDate('2026-12-06'), '6 Dec 2026');
  assert.equal(formatIsoDate('2026-01-15'), '15 Jan 2026');
  assert.equal(formatIsoDate(''), null);
  assert.equal(formatIsoDate(undefined), null);
});

test('methodology copy has no unfilled token for either data generation (“Not specified” sentences need the flag)', () => {
  const conf = { jobNotSpecified: JOB_NOT_SPECIFIED, types: TYPES, topicsConfigured: TOPICS.map((t) => t.value), jobsConfigured: JOBS.map((j) => j.value) };
  for (const m of [m1, m2]) {
    const facts = methodologyFacts(m, conf);
    const texts = [];
    const take = (x) => { const t = forData(x, m.generation, facts); if (t != null) texts.push(t); };
    for (const s of copy.methodology.sections.filter((s) => !s.data || s.data === m.generation)) {
      take(s.heading); take(s.confirm);
      (s.paragraphs ?? []).forEach(take); (s.bullets ?? []).forEach(take);
      (s.fields ?? []).forEach(([, d]) => take(d));
    }
    for (const t of texts) assert.ok(!fillTokens(t.replaceAll('{reportLink}', ''), facts).includes('[?]'), `${m.generation}: ${t}`);
    const jobRows = (copy.methodology.sections.find((s) => s.fields)?.fields ?? []).filter(([f, d]) => f.startsWith('job') && forData(d, m.generation, facts) != null);
    assert.equal(jobRows.length, 1, `${m.generation}: one job row`);
  }
});
