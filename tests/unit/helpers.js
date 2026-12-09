import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join, dirname } from 'node:path';
import { parseDataset } from '../../src/data/load.js';
import { buildModel } from '../../src/data/model.js';

const testsDir = join(dirname(fileURLToPath(import.meta.url)), '..');
const dataDir = join(testsDir, '..', 'data');
const readJson = (path) => JSON.parse(readFileSync(path, 'utf8'));

function loadRaw(dir) {
  const read = (f) => readFileSync(join(dir, f), 'utf8');
  return {
    ...parseDataset({ norms: read('norms.csv'), entities: read('entities.csv'), links: read('links.csv') }),
    meta: readJson(join(dataDir, 'meta.json')),
  };
}

/**
 * The live dataset in data/ (read-only). It changes whenever the nightly job publishes the client’s sheet,
 * so tests on it check only structure and consistency, never a typed count (DECISIONS, 2026-12-09).
 */
export function loadRealRaw() {
  return loadRaw(dataDir);
}

export function loadRealModel() {
  return buildModel(loadRealRaw());
}

/** data/data_version.json: the counts the data step wrote, independent of the site’s parser. */
export function loadRealDataVersion() {
  return readJson(join(dataDir, 'data_version.json'));
}

/**
 * The frozen v2 fixture (tests/fixtures/v2: the client’s workbook data_v2-2.xlsx through the data step), with
 * the real meta.json. Golden values (exact counts) are checked here, so a sheet edit cannot break them.
 */
export function loadFixtureRaw() {
  return loadRaw(join(testsDir, 'fixtures', 'v2'));
}

export function loadFixtureModel() {
  return buildModel(loadFixtureRaw());
}

/**
 * The frozen v1 fixture (tests/fixtures/v1: data/ before the first nightly sync; no institution columns),
 * for the v1 code path that the site still supports (OPEN-QUESTIONS 30).
 */
export function loadV1FixtureRaw() {
  return loadRaw(join(testsDir, 'fixtures', 'v1'));
}

export function loadV1FixtureModel() {
  return buildModel(loadV1FixtureRaw());
}

/** Small in-memory fixture, CSV text in the same shape as the real files. */
export const FIXTURE = {
  norms: `norm_id,title,label,orientation
A,Alpha,Norm A: Alpha,positive
C,Gamma,Norm C: Gamma,prohibitive
`,
  entities: `entity_id,name,short_name,type,aliases
cra,Cyber Resilience Act (Regulation 2024/2847),CRA,Legislation,
dem,European Democracy Action Plan,,Policies,
cafe,Café Cooperation Network,,Partnerships,Cafe Net; CCN
`,
  links: `link_id,norm_id,operationalization,entity_id,topic_primary,topic_secondary,job_primary,job_secondary
1,A,Op one,cra,Incident response and management,Stability and security,Incident manager,Diplomat
2,A,Op two,dem,Stability and security,,Diplomat,
3,C,Op three,cafe,Critical infrastructure,Incident response and management,Critical infrastructure actor,Incident manager
4,C,Op three,cra,Supply chain security,,Threat analyst,
`,
};

export function fixtureRaw(overrides = {}) {
  return { ...parseDataset({ ...FIXTURE, ...overrides }), meta: { version: null, date: null, source_report_version: null, licence: null, citation: null, contact: null } };
}
