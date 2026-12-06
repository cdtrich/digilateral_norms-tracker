// Serve the v2 fixture (tests/fixtures/v2) instead of data/*.csv, for the features the v1 data in data/
// cannot show yet (institutions, full norm text, Military). Nothing in the site changes: the requests are
// intercepted. meta.json and the downloads still come from data/.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join, dirname } from 'node:path';
import { csvParse } from '../../vendor/d3-dsv@3.0.1/src/index.js';

const dir = join(dirname(fileURLToPath(import.meta.url)), '..', 'fixtures', 'v2');
const read = (f) => readFileSync(join(dir, f), 'utf8');

export async function useFixture(page) {
  for (const f of ['norms.csv', 'entities.csv', 'links.csv'])
    await page.route(`**/data/${f}`, (route) => route.fulfill({ status: 200, contentType: 'text/csv; charset=utf-8', body: read(f) }));
  await page.route('**/data/data_version.json', (route) => route.fulfill({ status: 200, contentType: 'application/json', body: read('data_version.json') }));
}

/** Fixture rows, parsed independently of the app, for expected counts. */
export const fixtureLinks = () => csvParse(read('links.csv'));
export const fixtureNorms = () => csvParse(read('norms.csv'));
export const fixtureVersion = () => JSON.parse(read('data_version.json'));
