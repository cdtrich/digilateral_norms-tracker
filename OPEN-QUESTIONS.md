# Open questions for the client

## From the planning chat (BUILD_SPEC section 14)

1. Activity count: dataset has 63 norm-specific descriptions (59 distinct wordings); the report says 55. Four descriptions recur under different wording across norms (cyber-defence posture in A and F; international-law position in A and F; criminalization in C and D; critical infrastructure designation in F and G); merging them would give 55. Is that the rule, and can an activity ID per row be added?
2. Norm A: the report lists 7 example activities but discusses the first two together; the dataset has 6. Which count is intended?
3. Topic and job coding: primary job is fully determined by primary topic on all 196 links. Who coded them and when? Were jobs derived from topics?
4. Is “Stability and security” meant as a catch-all secondary topic (65 of 118 secondary-coded links)? It makes Diplomat relevant to 93 of 196 links.
5. ~~Norm E has no job category (intentional or missing?); links 103 and 104 have a secondary topic but no secondary job.~~ Resolved by the client in data_v2-2 (2026-12-08): every link has a primary job; norm E uses the new category “Human rights actor”. The 7 empty-`actor1` warnings are gone.
6. Sign-off on the cleaning steps in CLEANING_LOG.md.
7. Four types, or merge institutions and partnerships as in the report?
8. Should the single Commission link (Norm I) stay?
9. Report version the data follows; data cut-off date.
10. Licence, citation, contact; intro text and item descriptions (placeholders in the UI). (2026-12-14: licence and citation are not shown anywhere since the download section was removed; contact is filled in. Intro text and item descriptions stay open.)

## Raised during setup (2026-11-11)

11. ~~**Two items share the short name “CSA”.**~~ Resolved (owner, 2026-11-11): listing both is fine. Cyber Solidarity Act has `short_name` “CSA (Solidarity)” and the Cybersecurity Act has “CSA (Certification)”. A search for “CSA” therefore lists both (list mode) and selects neither. Is that intended, or should one of them carry “CSA” as an alias?
12. **Aliases include pre-cleaning misspellings** (owner raises with the client; data stays as is) (e.g. “EU-OSCE cooperaiton”, “Network Code … ((Delegated Regulation 2024/1366)”), matching the merges in CLEANING_LOG.md. They are searchable, which is harmless. Confirm they are meant to stay as aliases.
13. **`meta.json`:** version, date and contact filled in (owner, 2026-11-13); `source_report_version`, `licence` and `citation` are still open. (2026-12-14: `licence` and `citation` are no longer shown on the page, which has no download section any more; they stay as null keys in `meta.json`, which check-data still requires. Fill them in only if they are to be shown again.) Was: **`meta.json` is new** (stays null; the client fills it in) (`data/meta.json`, all values null). Who fills in version, date, report version, licence, citation and contact?
14. **Methodology, “What it shows”** still says “Dots are grouped by topic or by job category, depending on the starting point.” Since BUILD_SPEC 12.1 the dots are always grouped by topic and the job path is a lens. Proposed wording for the authors: “Dots are always grouped by topic; choosing a job category highlights the links that matter for it.”
15. ~~**Report URL**~~ Resolved (owner, 2026-11-13): https://www.interface-eu.org/publications/how-the-eu-implements-the-un-cyber-norms, in `copy.header.reportUrl`.
16. **UI microcopy to review** (functional labels written during the build, all in `copy.json`): legend lines (“Link (no search or filter)”, “Matches through a secondary topic or job”), job picker heading and count explanation, matrix “+n” explanation, “View as table”, “Escape” hint, mobile match labels, panel “Show less / Show fewer norms”.

## Raised while building view 2 (2026-11-12)

17. **Fresh load in view 2:** keep the opening question (S0, as the spec says), or start straight from all dots (wireframe board 1, “v2 start all dots”)?
18. **Matrix:** cells whose links match only through a secondary topic show a ring (as view 1 did; view 1 was removed on 2026-12-13, so the comparison is moot but the question stands). Wireframe 3 shows them grey, so only the chosen column is highlighted. Which reading is intended?
19. **Item chip:** “Item: ENISA” (short name, as the spec says) or the full name (wireframe 5)?
20. **New microcopy to review** (all in `copy.json`): the count line sentences (`countLine`), card labels and chips (`cards`), the combobox texts (`controls.find*`), the view 2 legend (`legendV2`), and the two checkbox labels.
21. **Card threshold:** 12 links or fewer become cards (`CARD_THRESHOLD` in `config.js`). Check by eye once the client has tried it.

## Raised with revision list v2 (2026-11-22)

22. **Full norm text for the pop-up.** The data holds only the short norm titles. Where should the full text come from (UN GGE 2015 report wording?), and can it be a `text` column in the norms data (in the Google Sheet once the pipeline is set up)? Until then the pop-up shows a placeholder.
23. **Matrix “on the landing page”:** implemented as the first view after choosing topic or job, with nothing chosen. At S0 (the opening question) the grid is faded and the matrix stays hidden. Is that the intended reading?
24. **New microcopy to review:** third opening card (“How is it relevant to my institution?” / “Start from institutions”), “Institution” in Explore by, the institution list heading, note and hint (`institutions`), the norm pop-up texts (`normPopup`), the lens legend line (`legendV2.noneLens`), and the footer link text.
25. **Clicking a dot of a non-institution in institution mode** chooses that item (the list then shows nothing pressed). Fine, or should dots in institution mode be inert?

## Raised with the data step (2026-12-05)

26. **Sheet link for the Action.** The sheet is not published to the web (`…/pub?output=xlsx` gives 401). The sharing link works: `https://docs.google.com/spreadsheets/d/<id>/export?format=xlsx` downloads the whole workbook (same 15 tabs and 192 rows as `data_v2-1.xlsx`). Use that, or publish to the web and use the `…/d/e/…/pub?output=xlsx` link? Either way it goes in the repository variable `SHEET_XLSX_URL`.
27. ~~**Golden values vs nightly data.**~~ Resolved 2026-12-09 (see DECISIONS, “Tests after the first nightly data sync”): golden values run on the frozen fixtures, `data/` gets consistency checks only. Was: The unit tests check golden values against `data/`. Once the nightly job changes the data, those tests break on the next code push, while CLAUDE.md says data updates need no code change. Proposal for step 5: golden tests run against `tests/fixtures/v2/`; tests on `data/` check only consistency (counts on the page = counts in the CSVs).
28. **Failure emails.** GitHub sends failure notices for scheduled runs to the person who last changed the cron line of the workflow, if their notification settings (Settings > Notifications > Actions) allow it. Check that this is cd_trich after merging. Also check that branch protection on `main` (if any) lets `github-actions[bot]` push.
29. **Three v1 items are not in the v2 data:** Council of the EU with HWPCI, PSC and RELEX; Court of Justice of the European Union; European Court of Human Rights. Listed for the client in `Claude/DATA_V2_CHECK.md` section 3, with the other v1 differences and the institution mappings (section 2). (2026-12-08: the client confirmed that removing the European Court of Human Rights from norm E is deliberate; no note on the page.)

## Raised with the page changes (2026-12-06)

30. **Make the v2 columns required** (`full_text`, `institution_primary`, `institution_secondary`) once the v2 data is live in `data/`: move them from `OPTIONAL_COLUMNS` to `REQUIRED_COLUMNS` in `src/data/load.js` and drop the “no institution columns yet” note.
31. **Topic in view 2:** “clicking a topic tile highlights its card and dims the others” is implemented as a lens in both views, so view 2 no longer regroups by norm when a topic is chosen (it still adapts to items, search, norm and type). Intended, or should view 2 keep its adaptive topic behaviour (and the highlight apply to view 1 only)? (Accepted 2026-12-06; with view 1 removed on 2026-12-13 the alternative no longer exists.)
32. ~~**European Commission:** no tile and no dropdown entry, so its 144 links can only be seen through a search for the item “European Commission” or as other institutions’ secondary links. Fine, or should the dropdown offer it?~~ Answered differently 2026-12-12 (see DECISIONS): the Commission gets a tile and a dropdown entry, second in label order.
33. **Tile counts:** each tile shows “primary · primary or secondary” (as the job chips did). Keep, or drop the counts like on the cards?
34. **“Not specified” as a seventh job tile** (dashed, with its note). Keep, or show only the six categories? (2026-12-08: with data_v2-2 no link has an empty job, so the tile is not shown; it reappears only if an empty `actor1` comes back.)
35. **New microcopy to review** (`copy.json`): `tiles` (headings, count explanations, accessible label), `controls.institutionsHelper`, `blockTitle.choose` (“Highlight this topic”), the institution card labels and `countLine.splitInstitution`, and the methodology field and section on institutions.

**Answered 2026-12-06 (see DECISIONS):** 30 (required once v2 is live; still open as a task), 31 (accepted), 32 (Commission in neither the tiles nor the dropdown; reversed 2026-12-12: tile and dropdown entry), 33 (no counts on tiles), 34 (keep “Not specified” tile).

## Raised with step 6 (2026-12-06)

36. **Sheet README tab** still describes `size` and `version` and says the Commission is not listed “for now”. Suggested replacement text is in the step 6 hand-back (the README tab is not read by the pipeline, so this is for the authors only).
37. **New microcopy to review:** the v2 variants in `copy.json` (`controls.commissionHelper`, `commissionNote`, `tiles.*.explain`, the methodology sections what-it-shows, coding, topics-jobs, types, commission; preparation and download removed 2026-12-14) and `methodology.contents`, `cutoffLabel`, `cutoffPlaceholder`.

## Raised with data v2-2 (2026-12-08)

38. ~~**“Human rights actor”:** placed last among the job categories (after Criminal justice, matching the topic order) with the full name as its tile label. Confirm the order and label.~~ Resolved (2026-12-08): the client confirmed the 7 job categories (Military and Human rights actor new compared with v1) and the recoding of links to Military as intentional. Order and tile label stay as implemented.
39. ~~**Tests on `data/` still hold the v1 values**~~ Resolved 2026-12-09 (same entry): it happened with the sync of 2026-12-08, as predicted (23 unit tests, 28 e2e tests). Was: (196 links, 91 items, v1 search results). Once the nightly job publishes the v2 data, 23 of the 96 unit tests and the e2e specs `states.spec.js` and `adaptive.spec.js` fail, so the `check` job in `deploy.yml` fails on every later push or pull request to `main`. The nightly job's own deploy does not run the tests, so publishing the data is not blocked. This is the open part of question 27: move those values to the fixture and keep only consistency checks on `data/`. To be done together with or before question 30.
40. **Institution coding changed in v2-2 besides the jobs** (client's edits, kept as supplied): link 89 (norm E) first institution EEAS → European Commission, second Commission → EEAS; link 160 (norm I) first ENISA → European Commission, second Commission → empty; link 161 (norm I) second Commission → empty; second institution added on links 88 and 93 (EDPS), 90 and 97 (EEAS), 96 (Europol). For information only; the page computes every count.

**Answered 2026-12-08 (see DECISIONS):** the Military recode and the 7 job categories are intentional (38; the “recoded rows” of the data check, as far as they concern Military); removing the European Court of Human Rights row from norm E is deliberate, with no note (29, that item). Everything else in the data check (labels, other recoded rows, institution mappings) stays open.

## Raised with the homepage design tokens (2026-12-09)

41. **Body weight:** the homepage sets body text in Roboto 400, the tracker in Roboto Light 300 (CLAUDE.md, BUILD_SPEC). Kept at 300. Switch to 400 to match the homepage? That needs the 400 woff2 files in `fonts/`.
42. **Homepage details not verified:** whether the homepage honours `prefers-reduced-motion`, its pointer script and the `land` keyframe. The tracker's fill handler was written from the CSS hooks alone. Check against the homepage source repository if it is available.

## Raised with the first nightly data sync (2026-12-09)

45. **Make the v2 columns required now** (30): `data/` is v2 since 2026-12-08, so the condition of question 30 is met. That removes the v1 code path, its copy variants and `tests/fixtures/v1`. It changes app behaviour, so it is not part of the test fix.
46. **Optional extra gate in the nightly job:** `node --test tests/unit/live-data.test.js` needs no `npm install` and could run next to `check-data` before the commit (parsed totals = the data step's counts, every link counted once). Not applied.

## Raised with the Commission tile (2026-12-12)

47. ~~**Commission text that still says it has no tile or is not listed** (kept as is until the owner decides; only the helper sentence under the search box was removed): in `copy.json`: `institutions.notListed` and `tiles.institution.note` (the note under the institution tiles: “…the Court of Justice of the EU and the European Commission are not listed as institutions…”); `commissionNote` v2 heading (“Where is the European Commission?”) and body (“…so it has no institution tile or filter entry…”); the methodology field “institution (primary, secondary)” (“…coded but has no tile or filter entry…”); the methodology section “The European Commission” v2 (“…it has neither an institution tile nor an entry in the institution filter…”); the “To confirm” box of “Institutions not listed” (“…whether the European Commission should stay out of the institution tiles and the institution filter”, hidden while `SHOW_DRAFT_MARKERS` is off). The “Institutions not listed” paragraph itself no longer names the Commission (owner's edit). Also: the “Why?” link label now belongs to the v1 helper only; BUILD_SPEC section 13 (“European Commission not coded per norm”, from the report) and a code comment in `detail-panel.js` (“v2: why it has no tile”). New wording for each?~~ Answered 2026-12-13 (see DECISIONS): “and the European Commission” removed from the note under the tiles, `institutions.notListed` and the “Institutions not listed” box; BUILD_SPEC section 13 and the `detail-panel.js` comment updated. The rest of that list was already settled by 4faafa2.
48. ~~**Commission note still shows in two cases** (after 4faafa2 removed it from the result list): a search that resolves to one item (e.g. “European Commission”, `itemView`) and a search with no results (`emptyView`). Both show the v2 note “Where is the European Commission?” (“…so it has no institution tile or filter entry…”) and its link “Read more in the methodology” goes to `#commission`, a section that no longer exists (the methodology opens without scrolling to anything). The v1 helper “Why?” link has the same target. Remove the note there too, or retarget the link?~~ Answered 2026-12-13 (see DECISIONS): the note stays in both cases, without the “no tile or filter entry” clause and without the link. The v1 helper’s “Why?” link still points to `#commission` (v1 data only).
49. **Credit line in a meta field:** the design credit is the label of `source_report_version`. While that field is null it shows the credit alone; if the client fills `source_report_version` in `meta.json`, it would read “Data visualization and web design by Christian Dietrich (cdtrich.eu): <report version>”. A separate copy key for the credit would avoid that.

## Raised with the institution note (2026-12-13)

50. ~~**“Show non-matching dots” has no effect on most paths** (see DECISIONS, 2026-12-13). It only changes the dots in view 2 on the topic path with no topic chosen and an item, search, norm or type filter; on every lens (a chosen topic, the job path, the institution path) all dots are already drawn with non-matches pale. Proposed: show the box only where it can act (view 2, topic path, no topic chosen, at least one filter or search) and hide it elsewhere, as view 1 already does; rewrite e2e V7 to start from such a state (e.g. `by=topic&norm=C`) so it fails if the box breaks. Alternative: keep it visible but disabled with a hint (“All dots are already shown”). Hide, disable, or something else?~~ Answered 2026-12-13 (see DECISIONS): hide it wherever it has no effect; shown only in view 2, topic path, no topic chosen, with an item, search or filter. V7 rewritten to start from `by=topic&norm=C`.

## Raised with removing view 1 (2026-12-13)

51. ~~**What view 1 offered that the one view does differently** (see DECISIONS, 2026-12-13). Is any of this worth bringing back? (a) The block drill-down topic › norm › type › item, with a breadcrumb, Escape to go up and item rows with link counts per type. Now a norm plus a type lists the items as cards when there are 12 links or fewer; with a topic chosen as well, the topic lens keeps every dot and only highlights the matches. (b) In the old search box, Enter picked the first of several results; now a result row is clicked, or a suggestion is chosen with ArrowDown and Enter in “Find an item”. (c) The view 1 live-region sentence also gave the number of norms and of secondary matches (“85 links match the filters across 8 norms, 49 of them through a secondary…”); the one view says “85 of 192 links match: job Diplomat.”~~ Answered 2026-12-13 (owner): accepted as is, no code change.
52. ~~**Table caption** (`grid.tableCaption`): “All links, grouped by topic…”, but the table lists the visible links only (all of them on a lens or with “Show non-matching dots”). It was already so in view 2; now it is the only behaviour. Reword, e.g. “The links shown, grouped by topic…”? (Copy not changed.)~~ Answered 2026-12-13 (owner): the caption now starts “Links shown, grouped by topic.”; the rest is unchanged.

## Raised with removing the data download (2026-12-14)

53. ~~**Copy that still mentions downloads** `methodology` section “Data preparation” in `copy.json`: v1 “Every change is listed in the cleaning log below, and the R script that makes them is available for download.” and v2 “The cleaning log below lists every step and warning of the last run, and the R script is available for download.” Neither the cleaning log nor the R script is linked from the page (the cleaning log was not shown “below” before either). And `index.html` `<noscript>`: “The data can be downloaded from the data/ folder.” Reword or drop these sentences? For example, end the v2 sentence list without the last item, and make the noscript line “The Cyber norms tracker needs JavaScript.”~~ Answered 2026-12-14 (owner): all three deleted (see DECISIONS, “Data download removed”).
