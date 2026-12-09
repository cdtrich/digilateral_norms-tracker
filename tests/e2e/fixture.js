// Serve a frozen fixture instead of data/*.csv, so golden values in the e2e specs do not move when the nightly
// job publishes a sheet edit. v2 (default): tests/fixtures/v2 (data_v2-2). v1: tests/fixtures/v1 (data/ before
// the first sync), for the v1 code path the site still supports. Nothing in the site changes: the requests
// are intercepted. meta.json and the downloads still come from data/. live-data.spec.js runs on data/ itself.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join, dirname } from 'node:path';
import { csvParse } from '../../vendor/d3-dsv@3.0.1/src/index.js';

const fixturesDir = join(dirname(fileURLToPath(import.meta.url)), '..', 'fixtures');
const read = (f, generation = 'v2') => readFileSync(join(fixturesDir, generation, f), 'utf8');

/** Register the routes. A later call replaces an earlier one (Playwright runs the newest matching route). */
export async function useFixture(page, generation = 'v2') {
  for (const f of ['norms.csv', 'entities.csv', 'links.csv'])
    await page.route(`**/data/${f}`, (route) => route.fulfill({ status: 200, contentType: 'text/csv; charset=utf-8', body: read(f, generation) }));
  await page.route('**/data/data_version.json', (route) => (generation === 'v2'
    ? route.fulfill({ status: 200, contentType: 'application/json', body: read('data_version.json') })
    : route.fulfill({ status: 404, body: '' }))); // v1 data has none
}

/** Fixture text and rows, parsed independently of the app, for expected counts. */
export const fixtureText = (f, generation = 'v2') => read(f, generation);
export const fixtureLinks = () => csvParse(read('links.csv'));
export const fixtureNorms = () => csvParse(read('norms.csv'));
export const fixtureVersion = () => JSON.parse(read('data_version.json'));
