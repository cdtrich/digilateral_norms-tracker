// The live data in data/: written by the nightly job from the client's sheet, so it changes without a code
// change. These tests check structure and consistency only; no count is typed here. Exact golden values are
// on the frozen fixture (golden.test.js, adaptive.test.js, state-view.test.js, revisions-v2.test.js).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { validateDataset } from '../../src/data/validate.js';
import { dataGeneration } from '../../src/data/load.js';
import { linksPerType, methodologyFacts } from '../../src/logic/aggregate.js';
import { fixedLayout } from '../../src/logic/layout-fixed.js';
import { TOPICS, JOBS, TYPES, JOB_NOT_SPECIFIED } from '../../src/config.js';
import { loadRealRaw, loadRealModel, loadRealDataVersion } from './helpers.js';

const raw = loadRealRaw();
const m = loadRealModel();
const dv = loadRealDataVersion();
const sum = (map) => [...map.values()].reduce((a, n) => a + n, 0);

test('data/ comes from the sheet pipeline: v2 data with a valid data_version.json', () => {
  assert.equal(dataGeneration(raw), 'v2');
  assert.match(dv.cutoff_date, /^\d{4}-\d{2}-\d{2}$/);
  assert.deepEqual(validateDataset({ ...raw, dataVersion: dv }), []);
});

test('the site reads the same totals the data step wrote (data_version.json)', () => {
  assert.equal(m.links.length, dv.links);
  assert.equal(m.norms.length, dv.norms);
  assert.equal(m.entities.length, dv.entities);
});

test('every link is counted once: by type, by norm and by primary topic', () => {
  const n = m.links.length;
  assert.ok(n > 0);
  assert.equal(sum(linksPerType(m.links)), n);
  assert.equal(m.norms.reduce((a, x) => a + (m.linksByNorm.get(x.norm_id)?.length ?? 0), 0), n);
  assert.equal(fixedLayout(m.links, m.norms).groups.reduce((a, g) => a + g.n, 0), n);
  assert.equal(new Set(m.links.map((l) => l.link_id)).size, n);
});

test('every link has a known norm and item, and every item has at least one link', () => {
  for (const l of m.links) {
    assert.ok(m.normById.has(l.norm_id), `link ${l.link_id}: norm ${l.norm_id}`);
    assert.ok(m.entityById.has(l.entity_id), `link ${l.link_id}: item ${l.entity_id}`);
  }
  for (const e of m.entities) assert.ok(m.linksByEntity.get(e.entity_id)?.length > 0, `item ${e.entity_id} has no link`);
});

test('methodology totals are the computed totals', () => {
  const f = methodologyFacts(m, { jobNotSpecified: JOB_NOT_SPECIFIED, types: TYPES, topicsConfigured: TOPICS.map((t) => t.value), jobsConfigured: JOBS.map((j) => j.value) });
  assert.equal(f.links, String(m.links.length));
  assert.equal(f.entities, String(m.entities.length));
});
