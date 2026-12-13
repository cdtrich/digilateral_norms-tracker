// States S0–S7 (BUILD_SPEC 8): behaviour, golden values in the UI, and axe (zero serious/critical). The view 2
// states V1–V8 are in adaptive.spec.js; since view 1 was removed (2026-12-13) both describe the one view.
// Runs on the frozen v2 fixture (tests/fixtures/v2), not data/; tests of the v1 code path switch to the v1 fixture.
import { test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { useFixture, fixtureText, fixtureLinks } from "./fixture.js";
import { SHOW_DRAFT_MARKERS, downloadsFor } from "../../src/config.js";
import { readFileSync } from "node:fs";

const copy = JSON.parse(readFileSync(new URL("../../src/content/copy.json", import.meta.url), "utf8"));
const mf = copy.methodology.metaFields;
// An empty meta.json field: “<Label>: <toBeConfirmed>”, or the label alone when toBeConfirmed is empty.
const emptyField = (k) => (mf.toBeConfirmed ? `${mf[k]}: ${mf.toBeConfirmed}` : mf[k]);

const ready = (page) => page.waitForSelector('#app[data-state="ready"]');

// These states run with motion on (the default for most readers). axe blends text with the opacity of a card
// that is still fading in (0 → 1 over 400 ms after a 100 ms delay), so a check that starts mid-fade reports
// contrast that the settled page does not have (CI, 2026-12-13: 1.4–3.9:1 mid-fade, 11.7:1 settled). Wait
// until every animation and transition has finished, then check the settled page.
async function animationsSettled(page) {
  await page.waitForFunction(() =>
    document.getAnimations().every((a) => a.playState !== "running" && a.playState !== "pending"),
  );
}

async function expectNoSeriousAxe(page, label) {
  await animationsSettled(page);
  const { violations } = await new AxeBuilder({ page }).analyze();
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

test("S0 opening → S1 topic exploration", async ({ page }) => {
  await page.goto("./");
  await ready(page);
  await expect(
    page.getByRole("button", {
      name: /How do the UN norms deal with specific issues/,
    }),
  ).toBeVisible();
  await expect(page.locator(".matrix")).toHaveCount(0);
  await expect(page.locator("#panel")).toBeHidden();
  await expect(page.locator(".view-host")).toHaveAttribute("aria-hidden", "");
  await expectNoSeriousAxe(page, "S0");

  await page.getByRole("button", { name: /Start from topics/ }).click();
  await expect(page).toHaveURL(/\?by=topic$/);
  await expect(
    page.getByRole("heading", { name: "Norms by topic" }),
  ).toBeVisible();
  await expect(page.locator('button.dot[data-status="default"]')).toHaveCount(
    192,
  );
  await expectNoSeriousAxe(page, "S1");
});

test("S1 dots per topic block match the data (no visible count)", async ({
  page,
}) => {
  await page.goto("./?by=topic");
  await ready(page);
  await expect(page.locator(".block .block__count")).toHaveCount(0);
  const counts = await page.locator(".block").evaluateAll((blocks) =>
    Object.fromEntries(
      blocks.map((b) => [
        b.querySelector(".block__title-btn").textContent,
        b.querySelectorAll("button.dot").length,
      ]),
    ),
  );
  expect(counts).toEqual({
    "Incident response and management": 50,
    "Critical infrastructure": 32,
    "Stability and security": 37,
    "Supply chain security": 22,
    "Cybercrime and terrorism": 20,
    "Vulnerability disclosure": 18,
    "Human rights and privacy": 13,
  });
  // DON’T groups carry a tag with text and a dark top edge, not colour alone
  await expect(page.locator(".norm-group--dont .tag--dont").first()).toHaveText(
    "DON’T",
  );
});

test("S2 job lens: chips, full vs ring, matrix by job", async ({ page }) => {
  await page.goto("./");
  await ready(page);
  await page.getByRole("button", { name: /Start from job categories/ }).click();
  await expect(
    page.getByRole("heading", { name: "Norms by job category" }),
  ).toBeVisible();
  const diplomat = page.locator(".tile-row--job .tile", {
    hasText: "Diplomat",
  });
  await expect(diplomat.locator(".tile__count")).toHaveCount(0); // no counts on tiles
  await diplomat.click();
  await expect(diplomat).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator('button.dot[data-status="full"]')).toHaveCount(36);
  await expect(page.locator('button.dot[data-status="partial"]')).toHaveCount(
    49,
  );
  await expect(page.locator("#f-job")).toHaveValue("Diplomat");
  await expect(page.locator("[aria-live]")).toHaveText("85 of 192 links match: job Diplomat.");
  await expectNoSeriousAxe(page, "S2");
});

test("S3 search NIS2: single item, 22 links across 9 norms, other mention", async ({
  page,
}) => {
  await page.goto("./?by=topic");
  await ready(page);
  const find = page.getByRole("combobox", { name: "Find an item" });
  await find.fill("NIS2");
  await find.press("Enter"); // Enter with nothing highlighted applies the text as a search
  await expect(page.locator("#panel-title")).toHaveText(
    "NIS2 Directive (Directive 2022/2555)",
  );
  await expect(page.locator(".panel__summary")).toHaveText(
    "22 links across 9 of the 11 norms",
  );
  await expect(page.locator('button.dot[data-status="full"]')).toHaveCount(22);
  await expect(page.locator(".norm-strip__cell.is-on")).toHaveText([
    "A",
    "B",
    "C",
    "F",
    "G",
    "H",
    "I",
    "J",
    "K",
  ]);
  await expect(page.locator("[aria-live]")).toHaveText(
    "22 of 192 links match: search “NIS2”.",
  );
  await expect(page.locator(".chip")).toContainText("Search: NIS2");
  await expect(page).toHaveURL(/q=NIS2/);
  await expectNoSeriousAxe(page, "S3");

  await page
    .getByRole("button", { name: "1 other item mentions “NIS2”" })
    .click();
  await expect(page.locator(".result-row")).toHaveCount(2);
  await expect(page.locator('button.dot[data-status="full"]')).toHaveCount(24);
});

test("S3 search ENISA and the empty state", async ({ page }) => {
  await page.goto("./?by=topic&q=ENISA");
  await ready(page);
  await expect(page.locator(".panel__summary")).toHaveText(
    "18 links across 7 of the 11 norms",
  );
  const find = page.getByRole("combobox", { name: "Find an item" });
  await find.fill("zzzz");
  await find.press("Enter");
  await expect(page.locator("#panel-title")).toHaveText(
    "No item matches “zzzz”. Try a short name such as NIS2 or ENISA.",
  );
  await expect(page.locator("button.dot")).toHaveCount(0); // nothing matches: no dots, a sentence instead
  await expect(page.locator(".grid-empty")).toBeVisible();
});

test("S4 Commission search: 4 results, no Commission note in list mode", async ({ page }) => {
  await page.goto("./?by=topic&q=Commission");
  await ready(page);
  await expect(page.locator("#panel-title")).toHaveText(
    "4 items match “Commission”",
  );
  await expect(page.locator(".result-row")).toHaveCount(4);
  await expect(page.locator(".panel .commission-note")).toHaveCount(0); // owner, 2026-12-12: note removed from the result list
  await expect(
    page.locator(".result-row", { hasText: "European Commission" }),
  ).toContainText("1 link · Norm I");
  await expectNoSeriousAxe(page, "S4");
  // a result row selects its item
  await page.locator(".result-row").first().click();
  await expect(page).toHaveURL(/item=/);
  await expect(page.locator(".panel__title")).toBeVisible();
});

test("axe checks the settled page, not a card mid-fade (animations slowed tenfold)", async ({ page }) => {
  await page.goto("./?by=topic");
  await ready(page);
  const cdp = await page.context().newCDPSession(page);
  await cdp.send("Animation.enable");
  await cdp.send("Animation.setPlaybackRate", { playbackRate: 0.1 }); // the card fade-in now takes about 4 s
  await page.locator("button.dot").first().click();
  await expect(page.locator("article.card.is-selected")).toHaveCount(1);
  // start the check while the selected card is visibly mid-fade (axe skips it at opacity 0)
  await page.waitForFunction(() => {
    const o = Number(getComputedStyle(document.querySelector("article.card.is-selected")).opacity);
    return o > 0.1 && o < 0.6;
  });
  await expectNoSeriousAxe(page, "selected card after its fade-in");
  await cdp.send("Animation.setPlaybackRate", { playbackRate: 1 });
});

test("S5 select a dot, Escape closes and returns focus", async ({ page }) => {
  await page.goto("./?by=topic");
  await ready(page);
  const dot = page.locator("button.dot").first();
  await dot.click();
  await expect(page.locator("#panel")).toBeVisible();
  await expect(page.locator("#panel-title")).toBeFocused();
  await expect(page).toHaveURL(/item=/);
  await expectNoSeriousAxe(page, "S5");
  await page.keyboard.press("Escape");
  await expect(page.locator("#panel")).toBeHidden();
  await expect(dot).toBeFocused();
});

test("clicked dot gets the black ring; the tooltip and label carry the match state, never colour alone", async ({
  page,
}) => {
  await page.goto("./?by=topic");
  await ready(page);
  const tip = page.locator(".tooltip");
  const ENISA = "european-union-agency-for-cybersecurity-enisa";

  // nothing filtered or selected: no state line, and never “null”
  await page.locator("button.dot").first().hover();
  await expect(tip).toBeVisible();
  await expect(tip.locator(".tooltip__status")).toHaveCount(0);
  await expect(tip).not.toContainText("null");

  // clicking an ENISA dot chooses ENISA: its 18 links stay as dots (more than the card threshold)
  const first = page.locator(`button.dot[data-entity="${ENISA}"]`).nth(3);
  const linkId = await first.getAttribute("data-link");
  await first.click();
  await expect(page).toHaveURL(new RegExp(`item=${ENISA}`));
  const dot = (id) => page.locator(`.dot-grid button.dot[data-link="${id}"]`);
  await expect(page.locator(".dot-grid button.dot")).toHaveCount(18);
  await expect(page.locator("button.dot.is-selected")).toHaveCount(1);
  await expect(dot(linkId)).toHaveClass(/is-selected/);
  await expect(page.locator("button.dot.is-linked")).toHaveCount(0); // the view 1 thin ring is gone
  await dot(linkId).hover();
  await expect(tip.locator(".tooltip__status")).toHaveText("Matches · selected");
  await expect(dot(linkId)).toHaveAttribute("aria-label", /Matches · selected\.$/);
  const other = page.locator(`.dot-grid button.dot:not([data-link="${linkId}"])`).first();
  await other.hover();
  await expect(tip.locator(".tooltip__status")).toHaveText("Matches");
  await expect(other).toHaveAttribute("aria-label", /Matches\.$/);
  await expect(page.locator("[aria-live]")).toHaveText("18 of 192 links match: item ENISA.");

  // clicking another dot of the same item moves the ring (and keeps focus on that dot)
  const otherId = await other.getAttribute("data-link");
  await other.click();
  await expect(dot(otherId)).toHaveClass(/is-selected/);
  await expect(dot(otherId)).toBeFocused();
  await expect(page.locator("button.dot.is-selected")).toHaveCount(1);
});

test("arrow keys move within a norm group", async ({ page }) => {
  await page.goto("./?by=topic");
  await ready(page);
  const group = page.locator(".norm-group").first();
  const dots = group.locator("button.dot");
  await dots.first().focus();
  await page.keyboard.press("ArrowRight");
  await expect(dots.nth(1)).toBeFocused();
  await expect(dots.nth(1)).toHaveAttribute("tabindex", "0");
});

test("matrix on the landing view only: a cell sets norm and topic and the matrix steps aside", async ({
  page,
}) => {
  await page.goto("./?by=topic");
  await ready(page);
  const cell = page.getByRole("button", {
    name: /^Norm A \(do\), Stability and security: 24 links/,
  });
  await cell.click();
  await expect(page).toHaveURL(/norm=A&topic=Stability\+and\+security/);
  await expect(page.locator('button.dot[data-status="full"]')).toHaveCount(24);
  await expect(page.locator(".matrix")).toHaveCount(0);
  await page.getByRole("button", { name: "Clear all" }).click();
  await expect(page.locator(".matrix")).toBeVisible();
});

test("legend across the top, footer link, norm pop-up with the full title", async ({
  page,
}) => {
  await page.goto("./?by=topic");
  await ready(page);
  const legend = page.locator(".main > .legend-bar .legend:visible");
  await expect(legend).toContainText("Norm asks states to refrain");
  const legendBox = await legend.boundingBox();
  const gridBox = await page.locator(".view-host").boundingBox();
  expect(legendBox.y).toBeLessThan(gridBox.y);
  await expect(page.locator(".site-footer a")).toHaveAttribute(
    "href",
    "https://digilateral.eu",
  );

  const title = page.locator(".norm-group__title").first();
  await title.click();
  const pop = page.getByRole("dialog");
  await expect(pop).toBeVisible();
  await expect(pop.locator(".norm-pop__title")).toBeFocused();
  await expect(pop.locator(".norm-pop__text")).toBeVisible(); // the full text from the data (v2-tiles.spec checks it)
  await expect(pop.locator(".norm-pop__text.placeholder")).toHaveCount(0);
  await expectNoSeriousAxe(page, "norm pop-up");
  await page.keyboard.press("Escape");
  await expect(pop).toBeHidden();
  await expect(title).toBeFocused();
  await title.click();
  await pop.getByRole("button", { name: /^Show only Norm / }).click();
  await expect(page).toHaveURL(/norm=/);
});

test("View as table is a real table with the visible links", async ({ page }) => {
  await page.goto("./?by=topic&table=1&q=ENISA");
  await ready(page);
  await expect(page.locator(".link-table tbody tr")).toHaveCount(18); // the matches only, as in the dot grid
  await expect(page.locator(".link-table caption")).toHaveText(
    "Links shown, grouped by topic. The last column shows whether a link matches the current search or filters.",
  ); // OPEN-QUESTIONS 52
  await expect(
    page.locator('.link-table tbody tr[data-status="full"]'),
  ).toHaveCount(18);
  await expectNoSeriousAxe(page, "table");
});

test("URL: unknown values are ignored and logged, state round-trips", async ({
  page,
}) => {
  const warnings = [];
  page.on("console", (m) => {
    if (m.type() === "warning") warnings.push(m.text());
  });
  await page.goto("./?view=1&by=job&job=Astronaut&q=ENISA&bogus=1"); // view= is retired: ignored like bogus
  await ready(page);
  await expect(page.locator(".panel__summary")).toHaveText(
    "18 links across 7 of the 11 norms",
  );
  expect(warnings.join("\n")).toMatch(/job="Astronaut"/);
  expect(warnings.join("\n")).toMatch(/bogus/);
  expect(warnings.join("\n")).toMatch(/view="1"/);
  await expect(page.locator("#data-banner")).toBeHidden();
  await expect(page).toHaveURL(/\?by=job&q=ENISA$/);
});

test("Clear all resets criteria and keeps the starting point", async ({
  page,
}) => {
  await page.goto("./?by=job&job=Diplomat&q=CRA&type=Legislation");
  await ready(page);
  await page.getByRole("button", { name: "Clear all" }).click();
  await expect(page).toHaveURL(/\?by=job$/);
  await expect(page.locator('button.dot[data-status="default"]')).toHaveCount(
    192,
  );
});

// The v1 code path (v1 copy, v1 download, no cut-off date). The v2 methodology: v2-tiles.spec and live-data.spec.
test("Methodology with v1 data: placeholders, computed counts, downloads", async ({
  page,
  request,
}) => {
  await useFixture(page, "v1");
  await page.goto("./?by=topic");
  await ready(page);
  await page.getByRole("link", { name: "Download data" }).click();
  await expect(page).toHaveURL(/tab=methodology.*#download$/);
  await expect(page.locator(".meth-body")).toContainText(
    "The tracker holds 196 links across the 11 norms and 91 items.",
  );
  await expect(page.locator("#do-dont")).toContainText(
    "the three prohibitive norms, C, F and K",
  );
  await expect(page.locator("#version")).toContainText(
    "Version 1.0 · 16 Nov 2026 · Dr Patryk Pawlak | Digilateral",
  );
  await expect(page.locator(".draft-banner")).toHaveCount(
    SHOW_DRAFT_MARKERS ? 1 : 0,
  ); // config switch
  await expect(page.locator("body")).not.toContainText("[?]");
  await expect(page.locator("#institutions")).toContainText(
    "are not listed as institutions",
  );
  await expect(page.locator("#version .cutoff")).toHaveText(
    "Data cut-off: to be confirmed",
  ); // v1: no data_version.json
  await expect(page.locator("#download .meta-field--licence")).toHaveCount(0); // licence and citation not shown (owner, 2026-12-12)
  await expect(
    page.locator("#version .meta-field--source_report_version"),
  ).toHaveText(emptyField("source_report_version"));
  await expect(page.locator("#download")).not.toContainText("[");
  await expect(page.locator("#preparation")).toContainText(
    "name variants of items were merged",
  ); // v1 text
  await expect(page.locator(".downloads a")).toHaveCount(downloadsFor("v1").length);
  for (const href of await page
    .locator(".downloads a")
    .evaluateAll((as) => as.map((a) => a.getAttribute("href")))) {
    expect((await request.get(href)).status(), href).toBe(200);
  }
  await expectNoSeriousAxe(page, "methodology");
});

test.describe("S7 mobile (the list itself: V8 in adaptive.spec)", () => {
  test.use({ viewport: { width: 390, height: 844 } });
  test("filters sit behind a toggle; “Find an item” stays visible", async ({
    page,
  }) => {
    await page.goto("./?by=topic");
    await ready(page);
    await expect(page.getByRole("combobox", { name: "Find an item" })).toBeVisible();
    await expect(page.locator("#f-norm")).toBeHidden();
    await page.getByRole("button", { name: "Filter" }).click();
    await expect(page.locator("#f-norm")).toBeVisible();
  });
});

test("data problems show a banner and the app still renders", async ({
  page,
}) => {
  const body = fixtureText("links.csv").replace(
    "Supply chain security",
    "Quantum security",
  );
  await page.route("**/data/links.csv", (route) =>
    route.fulfill({
      status: 200,
      contentType: "text/csv; charset=utf-8",
      body,
    }),
  );
  await page.goto("./?by=topic");
  await ready(page);
  await expect(page.locator("#data-banner")).toBeVisible();
  await expect(page.locator("#data-banner")).toContainText("Quantum security");
  await expect(page.locator("button.dot")).toHaveCount(fixtureLinks().length);
});
