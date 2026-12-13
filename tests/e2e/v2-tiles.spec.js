// Hand-off step 5 on the v2 fixture: landing tiles, tile rows for topics, jobs and institutions, lenses on the
// topic grid, institution note and dropdown, full norm text. Expected counts come from the fixture CSV.
import { test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { readFileSync } from "node:fs";
import {
  useFixture,
  fixtureLinks,
  fixtureNorms,
  fixtureVersion,
} from "./fixture.js";
import { SHOW_DRAFT_MARKERS } from "../../src/config.js";
import { forData } from "../../src/ui/dom.js";

const copy = JSON.parse(
  readFileSync(new URL("../../src/content/copy.json", import.meta.url), "utf8"),
);

const ready = (page) => page.waitForSelector('#app[data-state="ready"]');
const gridDots = (page, status) =>
  page.locator(
    `.dot-grid button.dot${status ? `[data-status="${status}"]` : ""}`,
  );
const links = fixtureLinks();
const NOT_LISTED = ["Council", "Parliament", "Court of Justice"];
// The 9 institution tiles in config order (src/config.js INSTITUTIONS, alphabetical by label): [tile label, value].
const INSTITUTION_TILES = [
  ["CERT-EU", "CERT-EU"],
  ["Commission", "European Commission"],
  ["EDA", "EDA"],
  ["EDPS", "EDPS"],
  ["EEAS", "EEAS"],
  ["ENISA", "ENISA"],
  ["eu-LISA", "eu-LISA"],
  ["Eurojust", "Eurojust"],
  ["Europol", "Europol"],
];

async function expectNoSeriousAxe(page, label) {
  const { violations } = await new AxeBuilder({ page })
    .exclude(".motion-ghost")
    .analyze();
  const bad = violations.filter(
    (v) => v.impact === "serious" || v.impact === "critical",
  );
  expect(
    bad.map(
      (v) =>
        `${label}: ${v.id} (${v.impact}) ${v.nodes
          .slice(0, 3)
          .map((n) => n.target.join(" "))
          .join(" | ")}`,
    ),
  ).toEqual([]);
}

test.use({ reducedMotion: "reduce" });

test.beforeEach(async ({ page }) => {
  const external = [];
  page.on("request", (r) => {
    if (!r.url().startsWith("http://localhost:8137/")) external.push(r.url());
  });
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.errors = errors;
  page.external = external;
  await useFixture(page);
});

test.afterEach(async ({ page }) => {
  expect(page.external, "no third-party requests").toEqual([]);
  expect(page.errors, "no page errors").toEqual([]);
});

test("landing: three inverted question tiles (white on Electric Blue), no data banner", async ({
  page,
}) => {
  await page.goto("./");
  await ready(page);
  await expect(page.locator("#data-banner")).toBeHidden();
  const tiles = page.locator(".question-card");
  await expect(tiles).toHaveCount(3);
  for (const i of [0, 1, 2]) {
    const style = await tiles.nth(i).evaluate((el) => {
      const s = getComputedStyle(el);
      return [s.backgroundColor, s.color];
    });
    expect(style).toEqual(["rgb(0, 51, 255)", "rgb(255, 255, 255)"]);
  }
  await expectNoSeriousAxe(page, "landing");
});

for (const view of ["1", "2"]) {
  test(`view ${view}: every institution tile lights up exactly its links, the Commission included; no Council, Parliament or Court tile`, async ({
    page,
  }) => {
    await page.goto(`./?view=${view}`);
    await ready(page);
    await page
      .getByRole("button", { name: /How is it relevant to my institution/ })
      .click();
    const row = page.locator(".tile-row--institution");
    await expect(row).toBeVisible();
    const tiles = row.locator(".tile");
    await expect(tiles.locator(".tile__name")).toHaveText(
      INSTITUTION_TILES.map(([label]) => label),
    );
    const names = await tiles.locator(".tile__name").allTextContents();
    for (const n of NOT_LISTED)
      expect(names.some((x) => x.includes(n))).toBe(false);
    await expect(row).not.toContainText("are not listed as institutions"); // owner, 2026-12-13: note removed, the methodology keeps it
    await expect(row.locator(".tile-row__note")).toHaveCount(0);
    await expect(gridDots(page)).toHaveCount(192);
    await expect(page.locator(".matrix")).toHaveCount(0);
    await expectNoSeriousAxe(page, `institution path v${view}`);

    for (const [i, [label, name]] of INSTITUTION_TILES.entries()) {
      const tile = tiles.nth(i);
      await expect(tile.locator(".tile__name")).toHaveText(label);
      await tile.click();
      await expect(tile).toHaveAttribute("aria-pressed", "true");
      const p = links.filter((l) => l.institution_primary === name).length;
      const s = links.filter(
        (l) =>
          l.institution_primary !== name && l.institution_secondary === name,
      ).length;
      await expect(gridDots(page, "full"), name).toHaveCount(p);
      await expect(gridDots(page, "partial"), name).toHaveCount(s);
      await expect(gridDots(page)).toHaveCount(192);
      await expect(tile.locator(".tile__count")).toHaveCount(0); // no counts on tiles
      await expect(page.locator("#f-institution")).toHaveValue(name);
    }
    await expectNoSeriousAxe(page, `institution chosen v${view}`);
    // pressing the chosen tile again clears it
    const last = tiles.last();
    await last.click();
    await expect(last).toHaveAttribute("aria-pressed", "false");
    await expect(page).not.toHaveURL(/institution=/);
  });
}

test("institution dropdown with the filters: the 9 tile institutions, the Commission included", async ({
  page,
}) => {
  await page.goto("./?by=topic");
  await ready(page);
  const select = page.locator("#f-institution");
  await expect(page.getByLabel("Institution", { exact: true })).toBeVisible();
  await expect(select.locator("option")).toHaveText([
    "All institutions",
    ...INSTITUTION_TILES.map(([label]) => label),
  ]);
  expect(
    await select
      .locator("option")
      .evaluateAll((os) => os.slice(1).map((o) => o.value)),
  ).toEqual(INSTITUTION_TILES.map(([, v]) => v));
  await select.selectOption("European Commission");
  await expect(page).toHaveURL(/institution=European\+Commission/);
  await expect(page.locator(".chip")).toHaveText(["Institution: Commission×"]);
  await expect(gridDots(page, "full")).toHaveCount(
    links.filter((l) => l.institution_primary === "European Commission").length,
  );
  await select.selectOption("ENISA");
  await expect(page).toHaveURL(/institution=ENISA/);
  await expect(page.locator(".chip")).toHaveText(["Institution: ENISA×"]);
  await expect(gridDots(page, "full")).toHaveCount(
    links.filter((l) => l.institution_primary === "ENISA").length,
  );
});

// The 7 job categories in config order (src/config.js JOBS). The fixture (data_v2-2) has no empty primary job,
// so there is no dashed “Not specified” tile, column or dropdown entry.
const JOB_ORDER = [
  "Incident manager",
  "Threat analyst",
  "Critical infrastructure actor",
  "Diplomat",
  "Military",
  "Criminal justice",
  "Human rights actor",
];

for (const view of ["1", "2"]) {
  test(`view ${view}: every job tile lights up exactly its links; dots per norm = job matrix cells; no “Not specified”`, async ({
    page,
  }) => {
    expect(
      links.filter((l) => l.job_primary === "").length,
      "fixture has no empty primary job",
    ).toBe(0);
    expect([...new Set(links.map((l) => l.job_primary))].sort()).toEqual(
      [...JOB_ORDER].sort(),
    );
    await page.goto(`./?view=${view}&by=job`);
    await ready(page);

    // landing: the job matrix (primary count, “+n” secondary) with the 7 jobs as columns
    const heads = await page
      .locator(".matrix__table--job thead th")
      .evaluateAll((ths) => ths.map((th) => th.getAttribute("title")));
    expect(heads).toEqual(JOB_ORDER);
    const cells = new Map();
    for (const [norm, job, label] of await page
      .locator(".matrix__table--job tbody tr")
      .evaluateAll((rows) =>
        rows.flatMap((r) => {
          const norm = r.querySelector(".norm-letter").textContent;
          const hs = [...r.closest("table").querySelectorAll("thead th")].map(
            (th) => th.getAttribute("title"),
          );
          return [...r.querySelectorAll("td")].map((td, i) => [
            norm,
            hs[i],
            td.querySelector(".matrix__btn")?.getAttribute("aria-label") ?? "",
          ]);
        }),
      )) {
      const m = /: (\d+) links?(?:, plus (\d+) as secondary)?/.exec(label);
      cells.set(`${norm}|${job}`, {
        p: m ? Number(m[1]) : 0,
        s: m?.[2] ? Number(m[2]) : 0,
      });
    }
    for (const [key, c] of cells) {
      const [norm, job] = key.split("|");
      expect(c.p, `matrix ${key}`).toBe(
        links.filter((l) => l.norm_id === norm && l.job_primary === job).length,
      );
      expect(c.s, `matrix ${key} +n`).toBe(
        links.filter(
          (l) =>
            l.norm_id === norm &&
            l.job_primary !== job &&
            l.job_secondary === job,
        ).length,
      );
    }

    const row = page.locator(".tile-row--job");
    const tiles = row.locator(".tile");
    await expect(tiles.locator(".tile__name")).toHaveText([
      "Incident manager",
      "Threat analyst",
      "Crit. infra. actor",
      "Diplomat",
      "Military",
      "Criminal justice",
      "Human rights actor",
    ]);
    await expect(row.locator(".tile--muted")).toHaveCount(0);
    await expect(row).not.toContainText("Not specified");
    const select = page.locator("#f-job");
    await expect(select.locator("option")).toHaveText([
      "All jobs",
      ...JOB_ORDER,
    ]);
    await expectNoSeriousAxe(page, `job path v${view}`);

    for (const [i, job] of JOB_ORDER.entries()) {
      await tiles.nth(i).click();
      await expect(tiles.nth(i)).toHaveAttribute("aria-pressed", "true");
      await expect(select).toHaveValue(job);
      const p = links.filter((l) => l.job_primary === job).length;
      const s = links.filter(
        (l) => l.job_primary !== job && l.job_secondary === job,
      ).length;
      await expect(gridDots(page, "full"), job).toHaveCount(p);
      await expect(gridDots(page, "partial"), job).toHaveCount(s);
      await expect(gridDots(page)).toHaveCount(192);
      // highlighted dots per norm equal the matrix cell for that norm and job
      const perNorm = await page
        .locator(".dot-grid .norm-group")
        .evaluateAll((gs) =>
          gs.map((g) => [
            g.dataset.gkey.split("norm:")[1],
            g.querySelectorAll('button.dot[data-status="full"]').length,
            g.querySelectorAll('button.dot[data-status="partial"]').length,
          ]),
        );
      const sum = new Map();
      for (const [norm, f, pa] of perNorm) {
        const x = sum.get(norm) ?? { p: 0, s: 0 };
        sum.set(norm, { p: x.p + f, s: x.s + pa });
      }
      for (const norm of "ABCDEFGHIJK") {
        const want = cells.get(`${norm}|${job}`);
        expect(sum.get(norm) ?? { p: 0, s: 0 }, `${job}, norm ${norm}`).toEqual(
          want,
        );
      }
    }
    await expectNoSeriousAxe(page, `job chosen v${view}`);
    await tiles.last().click();
    await expect(page).not.toHaveURL(/job=/);
  });
}

test("topic tile highlights its block and dims the others; all dots stay", async ({
  page,
}) => {
  await page.goto("./?by=topic");
  await ready(page);
  const tiles = page.locator(".tile-row--topic .tile");
  await expect(tiles).toHaveCount(7);
  await tiles.filter({ hasText: "Supply chain" }).click();
  await expect(page).toHaveURL(/topic=Supply\+chain\+security/);
  await expect(page.locator(".block--current")).toHaveCount(1);
  await expect(page.locator(".block--current .block__title-btn")).toHaveText(
    "Supply chain security",
  );
  await expect(
    page.locator(".block--current .block__title-btn"),
  ).toHaveAttribute("aria-current", "true");
  await expect(page.locator(".block--dimmed")).toHaveCount(6);
  await expect(gridDots(page)).toHaveCount(192);
  await expect(gridDots(page, "full")).toHaveCount(
    links.filter((l) => l.topic_primary === "Supply chain security").length,
  );
  await expect(page.locator(".matrix")).toHaveCount(0);
  await expectNoSeriousAxe(page, "topic tile");
  await tiles.filter({ hasText: "Supply chain" }).click();
  await expect(page.locator(".block--current")).toHaveCount(0);
  await expect(page.locator(".matrix")).toBeVisible();
});

test("Commission explanation: no helper line with v2 data, no Commission note in list mode, note without link or “no tile” clause on single and empty results, no Commission methodology section", async ({
  page,
}) => {
  for (const view of ["1", "2"]) {
    await page.goto(`./?view=${view}&by=topic`);
    await ready(page);
    await expect(page.locator(".helper")).toHaveCount(0);
    await expect(page.locator("body")).not.toContainText(
      "of the 192 links but has no tile or filter entry",
    );
  }
  await page.goto("./?tab=methodology");
  await ready(page);
  await expect(page.locator("#commission")).toHaveCount(0); // section removed (owner, 2026-12-12)

  await page.goto("./?by=topic&q=Commission");
  await ready(page);
  await expect(page.locator("#panel-title")).toHaveText("4 items match “Commission”");
  await expect(page.locator(".panel .commission-note")).toHaveCount(0);
  await expectNoSeriousAxe(page, "commission search");

  // single-item and empty results still show the note: no “no tile” clause, no link to a removed section
  for (const q of ["European%20Commission", "commissionzz"]) {
    await page.goto(`./?by=topic&q=${q}`);
    await ready(page);
    const note = page.locator(".panel .commission-note");
    await expect(note, q).toHaveCount(1);
    await expect(note).toContainText(copy.commissionNote.heading.v2);
    await expect(note).toContainText("The European Commission takes part in every stage, from legislation to oversight.");
    await expect(note).not.toContainText("no institution tile");
    await expect(note.getByRole("link")).toHaveCount(0);
    await expect(note.getByRole("button")).toHaveCount(0);
    await expectNoSeriousAxe(page, `commission note (${q})`);
  }
});

test("methodology with v2 data: contents, v2 text, To confirm boxes, downloads, cut-off date", async ({
  page,
}) => {
  await page.goto("./?tab=methodology");
  await ready(page);
  await expect(
    page.getByRole("navigation", { name: "Contents" }),
  ).toBeVisible();
  await expect(page.locator("#topics-jobs h2")).toHaveText(
    "Topics, job categories and institutions",
  );
  await expect(page.locator("#preparation")).toContainText(
    "The script changes nothing in the content.",
  );
  await expect(page.locator("#preparation")).not.toContainText(
    "name variants of items were merged",
  );
  await expect(page.locator("#types")).not.toContainText("combined type");
  // 7 job categories and no empty primary job: no “Not specified” sentences
  await expect(page.locator(".meth-body")).toContainText(
    "The professional group the link matters most for: 7 categories.",
  );
  await expect(page.locator("#topics-jobs")).toContainText(
    "The seven topics, seven job categories and the institutions",
  );
  if (SHOW_DRAFT_MARKERS)
    await expect(page.locator("#topics-jobs .to-confirm")).toContainText(
      "Confirmed as intentional by the client: the job categories, including Military and Human rights actor",
    );
  await expect(page.locator(".meth-body")).not.toContainText("Not specified");
  // one box per v2 methodology section with a “confirm” text in copy.json, none when the draft markers are off
  const confirms = copy.methodology.sections.filter(
    (s) => (!s.data || s.data === "v2") && forData(s.confirm, "v2"),
  ).length;
  await expect(page.locator(".to-confirm")).toHaveCount(
    SHOW_DRAFT_MARKERS ? confirms : 0,
  );
  const files = await page
    .locator(".downloads a")
    .evaluateAll((as) => as.map((a) => a.getAttribute("href")));
  expect(files).toContain("data/norms_tracker_data_v2.xlsx");
  expect(files).not.toContain("data/norms_tracker_data_v1.xlsx");
  const [y, mo, d] = fixtureVersion().cutoff_date.split("-").map(Number);
  const date = `${d} ${["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"][mo - 1]} ${y}`;
  await expect(page.locator("#version .cutoff")).toHaveText(
    `Data cut-off: ${date}`,
  );
  await expect(page.locator("#download .cutoff")).toHaveCount(0); // cut-off shown under “Version and contact” only
  await expect(page.locator("body")).not.toContainText("[?]");
  await expectNoSeriousAxe(page, "methodology v2");
});

test("meta.json fields: an empty one shows its label (and toBeConfirmed if set), no null, undefined, [?] or empty bracket; a filled one shows", async ({
  page,
}) => {
  const mf = copy.methodology.metaFields;
  const emptyField = (k) => (mf.toBeConfirmed ? `${mf[k]}: ${mf.toBeConfirmed}` : mf[k]);
  await page.goto("./?tab=methodology");
  await ready(page);
  // licence and citation are not shown above the downloads (owner, 2026-12-12)
  await expect(page.locator("#download .meta-field--licence")).toHaveCount(0);
  await expect(page.locator("#download .meta-field--citation")).toHaveCount(0);
  await expect(
    page.locator("#version .meta-field--source_report_version"),
  ).toHaveText(emptyField("source_report_version"));
  await expect(page.locator("#download")).not.toContainText("Placeholder");
  for (const id of ["download", "version"]) {
    const text = await page.locator(`#${id}`).innerText();
    expect(text, id).not.toMatch(/\bnull\b|\bundefined\b|\[/); // no placeholder brackets at all here
  }
  const body = await page.locator(".meth-body").innerText();
  expect(body).not.toMatch(/\bnull\b|\bundefined\b|\[\?\]|\[\s*\]/);
  await expectNoSeriousAxe(page, "methodology meta fields");

  // the same page with the fields filled in (test input only; data/meta.json is not touched)
  const meta = JSON.parse(
    readFileSync(new URL("../../data/meta.json", import.meta.url), "utf8"),
  );
  await page.route("**/data/meta.json", (route) =>
    route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        ...meta,
        licence: "LICENCE X",
        citation: "CITATION Y",
        source_report_version: "REPORT Z",
      }),
    }),
  );
  await page.reload();
  await ready(page);
  await expect(
    page.locator("#version .meta-field--source_report_version"),
  ).toHaveText(`${mf.source_report_version}: REPORT Z`);
});

test("norm pop-up shows the full norm text from the data", async ({ page }) => {
  await page.goto("./?by=topic");
  await ready(page);
  const norm = fixtureNorms().find((n) => n.norm_id === "A");
  await page
    .locator('.norm-group[data-gkey$="norm:A"] .norm-title-btn')
    .first()
    .click();
  const pop = page.getByRole("dialog");
  await expect(pop.locator(".norm-pop__title")).toHaveText(norm.label);
  await expect(pop.locator(".norm-pop__text")).toHaveText(norm.full_text);
  await expect(pop.locator(".placeholder")).toHaveCount(0);
  await expectNoSeriousAxe(page, "norm text");
});

test("counts on the page match the CSVs: methodology totals, matrix cells = dots per norm and topic", async ({
  page,
}) => {
  await page.goto("./?view=1&by=topic");
  await ready(page);
  const cells = await page
    .locator(".matrix__table tbody tr")
    .evaluateAll((rows) =>
      rows.flatMap((r) => {
        const norm = r.querySelector(".norm-letter").textContent;
        const heads = [...r.closest("table").querySelectorAll("thead th")].map(
          (th) => th.getAttribute("title"),
        );
        return [...r.querySelectorAll("td")].map((td, i) => [
          norm,
          heads[i],
          Number(td.querySelector(".matrix__btn")?.textContent.trim() || 0),
        ]);
      }),
    );
  for (const [norm, topic, n] of cells)
    expect(n, `${norm} × ${topic}`).toBe(
      links.filter((l) => l.norm_id === norm && l.topic_primary === topic)
        .length,
    );
  const dotsPerCell = await page
    .locator(".dot-grid .block")
    .evaluateAll((blocks) =>
      blocks.flatMap((b) =>
        [...b.querySelectorAll(".norm-group")].map((g) => [
          b.querySelector(".block__title-btn").textContent,
          g.dataset.gkey.split("norm:")[1],
          g.querySelectorAll("button.dot").length,
        ]),
      ),
    );
  for (const [topic, norm, n] of dotsPerCell)
    expect(cells.find((c) => c[0] === norm && c[1] === topic)[2]).toBe(n);
  await page.getByRole("link", { name: "Methodology" }).click();
  await expect(page.locator(".meth-body")).toContainText(
    "The tracker holds 192 links across the 11 norms and 88 items.",
  );
  await expect(page.locator("#institutions")).toContainText(
    "are not listed as institutions",
  );
  await expect(page.locator("#institutions .to-confirm")).toHaveCount(
    SHOW_DRAFT_MARKERS ? 1 : 0,
  );
});

test.describe("mobile", () => {
  test.use({ viewport: { width: 390, height: 844 } });
  test("institution tiles wrap, list fallback shows the matches, no horizontal scroll", async ({
    page,
  }) => {
    await page.goto("./?by=institution&institution=EEAS");
    await ready(page);
    await expect(page.locator(".tile-row--institution .tile")).toHaveCount(
      INSTITUTION_TILES.length,
    );
    const overflow = await page.evaluate(
      () =>
        document.documentElement.scrollWidth -
        document.documentElement.clientWidth,
    );
    expect(overflow).toBeLessThanOrEqual(0);
    await expect(page.locator(".dot-grid button.dot")).toHaveCount(0); // mobile: list, not the dot grid
    await expectNoSeriousAxe(page, "mobile institution");
  });
});
