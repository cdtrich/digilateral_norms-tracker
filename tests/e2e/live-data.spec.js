// The page on the live data in data/ (no interception). data/ changes with every nightly sync, so nothing here is
// a typed count: every expected value is read from the CSVs and data_version.json, parsed independently of the
// app. Golden values are in the other specs, on the frozen fixtures.
import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join, dirname } from 'node:path';
import { csvParse } from '../../vendor/d3-dsv@3.0.1/src/index.js';

const dataDir = join(dirname(fileURLToPath(import.meta.url)), '..', '..', 'data');
const read = (f) => readFileSync(join(dataDir, f), 'utf8');
const links = csvParse(read('links.csv'));
const norms = csvParse(read('norms.csv'));
const entities = csvParse(read('entities.csv'));
const version = JSON.parse(read('data_version.json'));
const ready = (page) => page.waitForSelector('#app[data-state="ready"]');

async function expectNoSeriousAxe(page, label) {
  const { violations } = await new AxeBuilder({ page }).exclude('.motion-ghost').analyze();
  const bad = violations.filter((v) => v.impact === 'serious' || v.impact === 'critical');
  expect(bad.map((v) => `${label}: ${v.id} (${v.impact}) ${v.nodes.slice(0, 3).map((n) => n.target.join(' ')).join(' | ')}`)).toEqual([]);
}

test.use({ reducedMotion: 'reduce' });

test.beforeEach(async ({ page }) => {
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.errors = errors;
});

test.afterEach(async ({ page }) => {
  expect(page.errors, 'no page errors').toEqual([]);
});

test('live data: every link is a dot, no data banner, dots per norm and topic = the CSV', async ({ page }) => {
  await page.goto('./?view=1&by=topic');
  await ready(page);
  await expect(page.locator('#data-banner')).toBeHidden();
  await expect(page.locator('.dot-grid button.dot')).toHaveCount(links.length);
  const dotsPerCell = await page.locator('.dot-grid .block').evaluateAll((blocks) => blocks.flatMap((b) =>
    [...b.querySelectorAll('.norm-group')].map((g) => [b.querySelector('.block__title-btn').textContent, g.dataset.gkey.split('norm:')[1], g.querySelectorAll('button.dot').length])));
  for (const [topic, norm, n] of dotsPerCell)
    expect(n, `${norm} × ${topic}`).toBe(links.filter((l) => l.norm_id === norm && l.topic_primary === topic).length);
  expect(dotsPerCell.reduce((a, [, , n]) => a + n, 0)).toBe(links.length);
  await expectNoSeriousAxe(page, 'live data, view 1');

  await page.goto('./?by=topic');
  await ready(page);
  await expect(page.locator('#count-heading')).toHaveText(`${links.length} links`);
  await expectNoSeriousAxe(page, 'live data, view 2');
});

test('live data: methodology totals, cut-off date and downloads come from data/', async ({ page, request }) => {
  await page.goto('./?tab=methodology');
  await ready(page);
  await expect(page.locator('.meth-body')).toContainText(`The tracker holds ${links.length} links across the ${norms.length} norms and ${entities.length} items.`);
  // the data step's own counts agree with the CSVs
  expect([version.links, version.norms, version.entities]).toEqual([links.length, norms.length, entities.length]);
  const [y, mo, d] = version.cutoff_date.split('-').map(Number);
  const date = `${d} ${['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][mo - 1]} ${y}`;
  await expect(page.locator('#version .cutoff')).toHaveText(`Data cut-off: ${date}`);
  await expect(page.locator('body')).not.toContainText('[?]');
  for (const href of await page.locator('.downloads a').evaluateAll((as) => as.map((a) => a.getAttribute('href'))))
    expect((await request.get(href)).status(), href).toBe(200);
  await expectNoSeriousAxe(page, 'live data, methodology');
});
