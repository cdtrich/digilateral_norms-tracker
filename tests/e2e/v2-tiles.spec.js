// Hand-off step 5 on the v2 fixture: landing tiles, tile rows for topics, jobs and institutions, lenses on the
// topic grid, institution note and dropdown, full norm text. Expected counts come from the fixture CSV.
import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { useFixture, fixtureLinks, fixtureNorms, fixtureVersion } from './fixture.js';

const ready = (page) => page.waitForSelector('#app[data-state="ready"]');
const gridDots = (page, status) => page.locator(`.dot-grid button.dot${status ? `[data-status="${status}"]` : ''}`);
const links = fixtureLinks();
const NOT_LISTED = ['European Commission', 'Commission', 'Council', 'Parliament', 'Court of Justice'];

async function expectNoSeriousAxe(page, label) {
  const { violations } = await new AxeBuilder({ page }).exclude('.motion-ghost').analyze();
  const bad = violations.filter((v) => v.impact === 'serious' || v.impact === 'critical');
  expect(bad.map((v) => `${label}: ${v.id} (${v.impact}) ${v.nodes.slice(0, 3).map((n) => n.target.join(' ')).join(' | ')}`)).toEqual([]);
}

test.use({ reducedMotion: 'reduce' });

test.beforeEach(async ({ page }) => {
  const external = [];
  page.on('request', (r) => { if (!r.url().startsWith('http://localhost:8137/')) external.push(r.url()); });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.errors = errors;
  page.external = external;
  await useFixture(page);
});

test.afterEach(async ({ page }) => {
  expect(page.external, 'no third-party requests').toEqual([]);
  expect(page.errors, 'no page errors').toEqual([]);
});

test('landing: three inverted question tiles (white on Electric Blue), no data banner', async ({ page }) => {
  await page.goto('./');
  await ready(page);
  await expect(page.locator('#data-banner')).toBeHidden();
  const tiles = page.locator('.question-card');
  await expect(tiles).toHaveCount(3);
  for (const i of [0, 1, 2]) {
    const style = await tiles.nth(i).evaluate((el) => { const s = getComputedStyle(el); return [s.backgroundColor, s.color]; });
    expect(style).toEqual(['rgb(0, 51, 255)', 'rgb(255, 255, 255)']);
  }
  await expectNoSeriousAxe(page, 'landing');
});

for (const view of ['1', '2']) {
  test(`view ${view}: every institution tile lights up exactly its links; no Commission, Council, Parliament or Court tile`, async ({ page }) => {
    await page.goto(`./?view=${view}`);
    await ready(page);
    await page.getByRole('button', { name: /How is it relevant to my institution/ }).click();
    const row = page.locator('.tile-row--institution');
    await expect(row).toBeVisible();
    const tiles = row.locator('.tile');
    await expect(tiles).toHaveCount(8);
    const names = await tiles.locator('.tile__name').allTextContents();
    for (const n of NOT_LISTED) expect(names.some((x) => x.includes(n))).toBe(false);
    await expect(row).toContainText('The Council of the EU, the European Parliament, the Court of Justice of the EU and the European Commission are not listed as institutions.');
    await expect(gridDots(page)).toHaveCount(192);
    await expect(page.locator('.matrix')).toHaveCount(0);
    await expectNoSeriousAxe(page, `institution path v${view}`);

    for (const name of names) {
      const tile = tiles.filter({ has: page.locator('.tile__name', { hasText: new RegExp(`^${name}$`) }) });
      await tile.click();
      await expect(tile).toHaveAttribute('aria-pressed', 'true');
      const p = links.filter((l) => l.institution_primary === name).length;
      const s = links.filter((l) => l.institution_primary !== name && l.institution_secondary === name).length;
      await expect(gridDots(page, 'full'), name).toHaveCount(p);
      await expect(gridDots(page, 'partial'), name).toHaveCount(s);
      await expect(gridDots(page)).toHaveCount(192);
      await expect(tile.locator('.tile__count')).toHaveCount(0); // no counts on tiles
      await expect(page.locator('#f-institution')).toHaveValue(name);
    }
    await expectNoSeriousAxe(page, `institution chosen v${view}`);
    // pressing the chosen tile again clears it
    const last = tiles.last();
    await last.click();
    await expect(last).toHaveAttribute('aria-pressed', 'false');
    await expect(page).not.toHaveURL(/institution=/);
  });
}

test('institution dropdown with the filters: the 8 tile institutions plus the Commission', async ({ page }) => {
  await page.goto('./?by=topic');
  await ready(page);
  const select = page.locator('#f-institution');
  await expect(page.getByLabel('Institution', { exact: true })).toBeVisible();
  await expect(select.locator('option')).toHaveCount(10); // “All institutions” + 9
  await expect(select.locator('option', { hasText: 'Commission' })).toHaveCount(1);
  await expect(page.locator('.tile-row--institution .tile', { hasText: 'Commission' })).toHaveCount(0);
  await select.selectOption('ENISA');
  await expect(page).toHaveURL(/institution=ENISA/);
  await expect(page.locator('.chip')).toHaveText(['Institution: ENISA×']);
  await expect(gridDots(page, 'full')).toHaveCount(links.filter((l) => l.institution_primary === 'ENISA').length);
});

test('every job tile lights up exactly its links, Military included', async ({ page }) => {
  await page.goto('./?by=job');
  await ready(page);
  const tiles = page.locator('.tile-row--job .tile');
  await expect(tiles).toHaveCount(7); // 6 job categories + Not specified
  for (const job of ['Military', 'Diplomat', 'Not specified']) {
    await tiles.filter({ hasText: job }).click();
    const value = job;
    const p = links.filter((l) => (l.job_primary || 'Not specified') === value).length;
    const s = links.filter((l) => (l.job_primary || 'Not specified') !== value && l.job_secondary === value).length;
    await expect(gridDots(page, 'full'), job).toHaveCount(p);
    await expect(gridDots(page, 'partial'), job).toHaveCount(s);
  }
  await expectNoSeriousAxe(page, 'job tiles');
});

test('topic tile highlights its block and dims the others; all dots stay', async ({ page }) => {
  await page.goto('./?by=topic');
  await ready(page);
  const tiles = page.locator('.tile-row--topic .tile');
  await expect(tiles).toHaveCount(7);
  await tiles.filter({ hasText: 'Supply chain' }).click();
  await expect(page).toHaveURL(/topic=Supply\+chain\+security/);
  await expect(page.locator('.block--current')).toHaveCount(1);
  await expect(page.locator('.block--current .block__title-btn')).toHaveText('Supply chain security');
  await expect(page.locator('.block--current .block__title-btn')).toHaveAttribute('aria-current', 'true');
  await expect(page.locator('.block--dimmed')).toHaveCount(6);
  await expect(gridDots(page)).toHaveCount(192);
  await expect(gridDots(page, 'full')).toHaveCount(links.filter((l) => l.topic_primary === 'Supply chain security').length);
  await expect(page.locator('.matrix')).toHaveCount(0);
  await expectNoSeriousAxe(page, 'topic tile');
  await tiles.filter({ hasText: 'Supply chain' }).click();
  await expect(page.locator('.block--current')).toHaveCount(0);
  await expect(page.locator('.matrix')).toBeVisible();
});

test('Commission explanation near the search: helper line, note with a button to its institution links', async ({ page }) => {
  await page.goto('./?by=topic');
  await ready(page);
  const n = links.filter((l) => l.institution_primary === 'European Commission' || l.institution_secondary === 'European Commission').length;
  const helper = page.locator('.combo .helper');
  await expect(helper).toContainText(`The European Commission is an institution on ${n} of the 192 links but has no tile.`);
  await helper.getByRole('link', { name: 'Why?' }).click();
  await expect(page).toHaveURL(/tab=methodology.*#commission$/);
  await expect(page.locator('#commission')).toContainText(`it is an institution on ${n} of the 192 links`);

  await page.goto('./?by=topic&q=Commission');
  await ready(page);
  const note = page.locator('.panel .commission-note');
  await expect(note).toContainText('Where is the European Commission?');
  await expectNoSeriousAxe(page, 'commission note');
  await note.getByRole('button', { name: 'Show the links where the Commission is an institution' }).click();
  await expect(page).toHaveURL(/institution=European\+Commission/);
  await expect(page).not.toHaveURL(/q=/);
  await expect(gridDots(page, 'full')).toHaveCount(links.filter((l) => l.institution_primary === 'European Commission').length);
});

test('methodology with v2 data: contents, v2 text, To confirm boxes, downloads, cut-off date', async ({ page }) => {
  await page.goto('./?tab=methodology');
  await ready(page);
  await expect(page.getByRole('navigation', { name: 'Contents' })).toBeVisible();
  await expect(page.locator('#topics-jobs h2')).toHaveText('Topics, job categories and institutions');
  await expect(page.locator('#preparation')).toContainText('The script changes nothing in the content.');
  await expect(page.locator('#preparation')).not.toContainText('name variants of items were merged');
  await expect(page.locator('#types')).not.toContainText('combined type');
  // open points 1–8 of INSTRUCTIONS v2 (source, do-dont, topics-jobs, counts, types, institutions, limits, preparation) + the Commission
  await expect(page.locator('.to-confirm')).toHaveCount(9);
  const files = await page.locator('.downloads a').evaluateAll((as) => as.map((a) => a.getAttribute('href')));
  expect(files).toContain('data/norms_tracker_data_v2.xlsx');
  expect(files).not.toContain('data/norms_tracker_data_v1.xlsx');
  const [y, mo, d] = fixtureVersion().cutoff_date.split('-').map(Number);
  const date = `${d} ${['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][mo - 1]} ${y}`;
  await expect(page.locator('#version .cutoff')).toHaveText(`Data cut-off: ${date}`);
  await expect(page.locator('#download .cutoff')).toHaveText(`Data cut-off: ${date}`);
  await expect(page.locator('body')).not.toContainText('[?]');
  await expectNoSeriousAxe(page, 'methodology v2');
});

test('norm pop-up shows the full norm text from the data', async ({ page }) => {
  await page.goto('./?by=topic');
  await ready(page);
  const norm = fixtureNorms().find((n) => n.norm_id === 'A');
  await page.locator('.norm-group[data-gkey$="norm:A"] .norm-title-btn').first().click();
  const pop = page.getByRole('dialog');
  await expect(pop.locator('.norm-pop__title')).toHaveText(norm.label);
  await expect(pop.locator('.norm-pop__text')).toHaveText(norm.full_text);
  await expect(pop.locator('.placeholder')).toHaveCount(0);
  await expectNoSeriousAxe(page, 'norm text');
});

test('counts on the page match the CSVs: methodology totals, matrix cells = dots per norm and topic', async ({ page }) => {
  await page.goto('./?view=1&by=topic');
  await ready(page);
  const cells = await page.locator('.matrix__table tbody tr').evaluateAll((rows) => rows.flatMap((r) => {
    const norm = r.querySelector('.norm-letter').textContent;
    const heads = [...r.closest('table').querySelectorAll('thead th')].map((th) => th.getAttribute('title'));
    return [...r.querySelectorAll('td')].map((td, i) => [norm, heads[i], Number(td.querySelector('.matrix__btn')?.textContent.trim() || 0)]);
  }));
  for (const [norm, topic, n] of cells)
    expect(n, `${norm} × ${topic}`).toBe(links.filter((l) => l.norm_id === norm && l.topic_primary === topic).length);
  const dotsPerCell = await page.locator('.dot-grid .block').evaluateAll((blocks) => blocks.flatMap((b) =>
    [...b.querySelectorAll('.norm-group')].map((g) => [b.querySelector('.block__title-btn').textContent, g.dataset.gkey.split('norm:')[1], g.querySelectorAll('button.dot').length])));
  for (const [topic, norm, n] of dotsPerCell) expect(cells.find((c) => c[0] === norm && c[1] === topic)[2]).toBe(n);
  await page.getByRole('link', { name: 'Methodology' }).click();
  await expect(page.locator('.meth-body')).toContainText('The tracker holds 192 links across the 11 norms and 88 items.');
  await expect(page.locator('#institutions')).toContainText('are not listed as institutions');
  await expect(page.locator('#institutions .to-confirm')).toBeVisible();
});

test.describe('mobile', () => {
  test.use({ viewport: { width: 390, height: 844 } });
  test('institution tiles wrap, list fallback shows the matches, no horizontal scroll', async ({ page }) => {
    await page.goto('./?by=institution&institution=EEAS');
    await ready(page);
    await expect(page.locator('.tile-row--institution .tile')).toHaveCount(8);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(overflow).toBeLessThanOrEqual(0);
    await expect(page.locator('.dot-grid button.dot')).toHaveCount(0); // mobile: list, not the dot grid
    await expectNoSeriousAxe(page, 'mobile institution');
  });
});
