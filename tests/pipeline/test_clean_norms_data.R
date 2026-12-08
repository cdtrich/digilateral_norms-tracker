# Tests for data/clean_norms_data.R (base R only; run from the project folder):
#   Rscript tests/pipeline/test_clean_norms_data.R      (npm run test:pipeline)
# Exit code 1 if any test fails.

source("data/clean_norms_data.R")
source("tests/fixtures/make_fixture.R")

failures <- 0L
test <- function(name, code) {
  ok <- tryCatch({ force(code); TRUE }, error = function(e) { cat("  ✗", name, "\n    ", conditionMessage(e), "\n"); FALSE })
  if (ok) cat("  ✓", name, "\n") else failures <<- failures + 1L
}
expect <- function(cond, msg) if (!isTRUE(cond)) stop(msg, call. = FALSE)
eq <- function(a, b, what) expect(identical(a, b), sprintf("%s: expected %s, got %s", what,
                                                         paste(deparse(b), collapse = ""), paste(deparse(a), collapse = "")))

tmp <- function() { p <- tempfile("norms-"); p }
run_cli <- function(xlsx, out) {
  status <- suppressWarnings(system2(file.path(R.home("bin"), "Rscript"), c("data/clean_norms_data.R", shQuote(xlsx), shQuote(out)),
                    stdout = TRUE, stderr = TRUE))
  list(status = attr(status, "status") %||% 0L, output = status)
}

wb0 <- read_workbook(FIXTURE_V2_1)
real <- build_tables(wb0)
fixed_wb <- apply_fixture_changes(wb0)
fixed <- build_tables(fixed_wb)
rows_of <- function(res, pattern) res$errors[grepl(pattern, res$errors$problem), ]
warn_of <- function(res, pattern) res$warnings[grepl(pattern, res$warnings$problem), ]

cat("Current workbook (data/data_v2-1.xlsx)\n")
test("fails", expect(!real$ok, "expected the run to fail"))
test("12 topic errors, all \"Critical infrastructure protection\" in group2", {
  e <- rows_of(real, "Lists")
  eq(nrow(e), 12L, "topic errors")
  eq(unique(e$column), "group2", "column")
  eq(unique(e$value), "Critical infrastructure protection", "value")
  eq(sort(paste(e$sheet, e$row)), sort(c("Norm A 4", paste("Norm I", c(2, 5, 9, 12, 13, 14, 15, 16, 17, 18, 23)))), "rows")
})
test("2 entity_id collisions from case/bracket variants (EU-CyCLONE, Network Code)", {
  e <- rows_of(real, "same entity_id")
  eq(nrow(e), 2L, "collisions")
  expect(any(grepl("EU-CyCLONE", e$value)) && any(grepl("\\(\\(Delegated", e$value)), "wrong pair")
})
test("no other errors", eq(nrow(real$errors), 14L, "errors in total"))
test("7 item names not in Items, the known variants", {
  w <- warn_of(real, "not in the \"Items\" tab")
  eq(sort(w$value), sort(c("EU-CyCLONE", "EU-OSCE cooperaiton", "EDA", "Digital Operational Resilience Act",
                           "Network Code on sector-specific rules for cybersecurity aspects of cross-border electricity flows ((Delegated Regulation 2024/1366)",
                           "Risk assessment report on cyber resilience on EU's telecommunications and electricity sectors", "J-CAT")), "names")
})
test("near-duplicates: CyCLONe, Network Code, cooperaiton, apostrophe", {
  w <- warn_of(real, "Near-duplicate")
  eq(nrow(w), 4L, "near-duplicate pairs")
  for (p in c("CyCLONE", "\\(\\(Delegated", "cooperaiton", "EU's")) expect(any(grepl(p, w$value)), paste("missing pair", p))
})
test("7 empty actor1 warnings, all Norm E", {
  w <- warn_of(real, "actor1")
  eq(nrow(w), 7L, "empty actor1"); eq(unique(w$sheet), "Norm E", "tab")
})
test("192 rows, 11 norms, 93 distinct names, 5297 blank rows dropped", {
  expect(any(grepl("^Kept 192 rows", real$steps)), "kept rows")
  expect(any(grepl("^Dropped 5297 empty rows", real$steps)), "dropped rows")
  expect(any(grepl("^\"Norms\": 11 norms", real$steps)), "norms")
  d <- do.call(rbind, lapply(wb0$sheets[grep("^Norm ", names(wb0$sheets))], function(x) x[, "name", drop = FALSE]))
  eq(length(unique(trim_cell(d$name[!is.na(d$name)]))), 93L, "distinct names")
})
test("command line: exit 1, writes nothing, log names the rows", {
  out <- tmp(); r <- run_cli(FIXTURE_V2_1, out)
  eq(as.integer(r$status), 1L, "exit status")
  expect(!dir.exists(out), "output folder was created")
  expect(any(grepl("| Norm I | 23 | group2 |", r$output, fixed = TRUE)), "log does not name Norm I row 23")
})

cat("data/data_v2-1.xlsx with the 19 changes in fixture_changes.csv\n")
test("passes with 192 links, 11 norms, 88 items", {
  expect(fixed$ok, paste(fixed$errors$problem, collapse = "; "))
  eq(nrow(fixed$links), 192L, "links"); eq(nrow(fixed$norms), 11L, "norms"); eq(nrow(fixed$entities), 88L, "items")
})
test("only warnings: the 7 empty actor1", eq(nrow(fixed$warnings), 7L, "warnings"))
test("links per type: Legislation 64, Policies 43, Institutions 39, Partnerships 46", {
  eq(as.integer(fixed$counts$links_per_type), c(64L, 43L, 39L, 46L), "links per type")
})
test("output columns", {
  eq(names(fixed$norms), OUT_NORMS, "norms"); eq(names(fixed$entities), OUT_ENTITIES, "entities"); eq(names(fixed$links), OUT_LINKS, "links")
})
test("norm titles from labels; orientation C, F, K prohibitive; full text present", {
  eq(fixed$norms$title[fixed$norms$norm_id == "A"], "Interstate cooperation on security", "title A")
  eq(fixed$norms$norm_id[fixed$norms$orientation == "prohibitive"], c("C", "F", "K"), "prohibitive")
  expect(all(nchar(fixed$norms$full_text) > 50), "full text missing")
})
test("short names and aliases joined from Items", {
  e <- fixed$entities
  eq(e$short_name[e$name == "NIS2 Directive (Directive 2022/2555)"], "NIS2", "NIS2")
  eq(e$aliases[e$entity_id == "eu-cyclone"], "EU-CyCLONE", "aliases")
  eq(e$short_name[e$name == "5G Cybersecurity Toolbox"], "", "no short name")
})
test("every link points to an entity; link ids 1..192 in tab order", {
  expect(all(fixed$links$entity_id %in% fixed$entities$entity_id), "dangling entity_id")
  eq(fixed$links$link_id, as.character(1:192), "link ids")
  expect(!is.unsorted(fixed$links$norm_id), "norm order")
})
test("empty secondary fields and empty actor1 stay empty (no \"Not specified\" in the data)", {
  expect(!any(fixed$links$job_primary == "Not specified"), "Not specified written into the data")
  eq(sum(fixed$links$job_primary == ""), 7L, "empty job_primary")
})
cat("Client workbook data/data_v2-2.xlsx (source of the fixture)\n")
v22 <- build_tables(read_workbook(FIXTURE_SOURCE))
test("passes with no errors and no warnings: 192 links, 11 norms, 88 items", {
  expect(v22$ok, paste(v22$errors$problem, collapse = "; "))
  eq(nrow(v22$errors), 0L, "errors"); eq(nrow(v22$warnings), 0L, "warnings")
  eq(nrow(v22$links), 192L, "links"); eq(nrow(v22$norms), 11L, "norms"); eq(nrow(v22$entities), 88L, "items")
  eq(as.integer(v22$counts$links_per_type), c(64L, 43L, 39L, 46L), "links per type")
})
test("7 job categories (Human rights actor new); no empty actor1", {
  eq(sum(v22$links$job_primary == ""), 0L, "empty job_primary")
  got <- table(v22$links$job_primary)
  want <- c("Incident manager" = 48L, "Threat analyst" = 40L, "Diplomat" = 36L, "Critical infrastructure actor" = 29L,
            "Criminal justice" = 20L, "Human rights actor" = 11L, "Military" = 8L)
  eq(as.integer(got[names(want)]), unname(want), "job_primary counts")
  eq(length(got), 7L, "distinct job_primary")
  expect(any(grepl("^\"Lists\": 4 type, 7 topic, 7 job, 9 institution, 11 norm", v22$steps)), "Lists counts")
})
test("committed fixture files match a fresh run", {
  out <- tmp(); make_fixture(out)
  for (f in c("norms.csv", "entities.csv", "links.csv", "data_version.json", "CLEANING_LOG.md"))
    expect(identical(readBin(file.path(out, f), "raw", 1e7), readBin(file.path(FIXTURE_DIR, f), "raw", 1e7)),
           paste(f, "differs: run Rscript tests/fixtures/make_fixture.R"))
})
test("CSV output: UTF-8, LF only, quotes where needed, round-trips", {
  txt <- readBin(file.path(FIXTURE_DIR, "links.csv"), "raw", 1e7)
  expect(!any(txt == as.raw(13)), "CR in output")
  back <- utils::read.csv(file.path(FIXTURE_DIR, "links.csv"), colClasses = "character", encoding = "UTF-8", na.strings = character())
  eq(back$operationalization, fixed$links$operationalization, "round trip")
  ents <- utils::read.csv(file.path(FIXTURE_DIR, "entities.csv"), colClasses = "character", encoding = "UTF-8", na.strings = character())
  expect(any(grepl("’", ents$name)), "typographic apostrophe lost")
})

cat("Rules on edited workbooks\n")
change <- function(wb, sheet, row, column, value) {
  k <- which(wb$sheets[[sheet]]$.row == row); wb$sheets[[sheet]][[column]][k] <- value; wb
}
errs <- function(wb) { r <- build_tables(wb); expect(!r$ok, "expected failure"); r$errors }
test("missing tab", {
  wb <- fixed_wb; wb$sheets[["Items"]] <- NULL
  expect(any(grepl("Tab is missing", errs(wb)$problem)), "no error")
})
test("renamed column", {
  wb <- fixed_wb; names(wb$sheets[["Norm C"]])[names(wb$sheets[["Norm C"]]) == "group1"] <- "topic1"
  e <- errs(wb); expect(any(e$sheet == "Norm C" & e$column == "group1" & grepl("missing", e$problem)), "no error")
})
test("size and version are optional: absent is fine, present is not read and not warned", {
  wb <- fixed_wb
  for (s in grep("^Norm ", names(wb$sheets), value = TRUE)) { wb$sheets[[s]]$size <- NULL; wb$sheets[[s]]$version <- NULL }
  r <- build_tables(wb)
  expect(r$ok, "failed without size/version"); eq(nrow(r$links), 192L, "links")
  expect(!any(grepl("Optional columns", r$steps)), "optional columns logged although absent")
  expect(!any(r$warnings$column %in% c("size", "version")), "warned about size/version")
  wb2 <- fixed_wb
  for (s in c("Norm A", "Norm B")) { wb2$sheets[[s]]$size <- "1"; wb2$sheets[[s]]$version <- "1" }
  r2 <- build_tables(wb2)
  expect(r2$ok, "failed with size/version")
  expect(any(grepl("Optional columns `size`, `version` present in 2 norm tabs", r2$steps)), "presence not logged")
  expect(!any(r2$warnings$column %in% c("size", "version")), "warned about size/version")
  expect(identical(r$links, r2$links), "output differs with and without size/version")
})
test("missing check column is fine", {
  wb <- fixed_wb; wb$sheets[["Norm C"]]$check <- NULL
  expect(build_tables(wb)$ok, "failed")
})
test("each required field empty", {
  for (cc in REQUIRED_FIELDS) {
    e <- errs(change(fixed_wb, "Norm B", 3, cc, NA))
    expect(any(e$sheet == "Norm B" & e$row == 3 & e$column == cc & grepl("empty", e$problem)), paste("no error for", cc))
  }
})
test("norm empty but other cells filled", {
  e <- errs(change(fixed_wb, "Norm D", 4, "norm", "  "))
  expect(any(e$row == 4 & e$column == "norm"), "no error")
})
test("norm label of another tab, and unknown label", {
  e <- errs(change(fixed_wb, "Norm D", 4, "norm", "Norm A: Interstate cooperation on security"))
  expect(any(grepl("another tab", e$problem)), "other tab")
  e <- errs(change(fixed_wb, "Norm D", 4, "norm", "Norm D: Cooperation"))
  expect(any(grepl("not in the \"Norms\" tab", e$problem)), "unknown")
})
test("unknown type, topic, job, institution (exact match, case matters)", {
  for (x in list(c("type", "Legislations"), c("group1", "critical infrastructure"), c("actor2", "Diplomats"),
                 c("institution2", "Council of the EU"))) {
    e <- errs(change(fixed_wb, "Norm J", 2, x[1], x[2]))
    expect(any(e$column == x[1] & grepl("Lists", e$problem)), paste("no error for", x[1]))
  }
})
test("same item name with two types", {
  d <- fixed_wb$sheets[["Norm A"]]; nm <- d$name[d$.row == 2]; ty <- d$type[d$.row == 2]
  other <- setdiff(c("Policies", "Legislation"), ty)[1]
  d2 <- fixed_wb$sheets[["Norm B"]]
  wb <- change(change(fixed_wb, "Norm B", 2, "name", nm), "Norm B", 2, "type", other)
  expect(any(grepl("more than one type", errs(wb)$problem)), "no error")
})
test("label without the \"Norm X: \" prefix", {
  wb <- fixed_wb; k <- which(wb$sheets$Norms$norm_id == "E")
  wb$sheets$Norms$label[k] <- "Respecting human rights and privacy"
  e <- errs(wb); expect(any(e$sheet == "Norms" & e$column == "label"), "no error")
})
test("bad orientation", {
  wb <- fixed_wb; wb$sheets$Norms$orientation[1] <- "do"
  expect(any(grepl("Orientation", errs(wb)$problem)), "no error")
})
test("norm tab without a norm, norm without a tab", {
  wb <- fixed_wb; wb$sheets[["Norm L"]] <- wb$sheets[["Norm K"]]
  expect(any(grepl("No norm \"L\"", errs(wb)$problem)), "tab without norm")
  wb <- fixed_wb; wb$sheets[["Norm K"]] <- NULL
  expect(any(grepl("No tab \"Norm K\"", errs(wb)$problem)), "norm without tab")
})
test("whitespace (incl. non-breaking) trimmed and logged; inner text untouched", {
  wb <- change(fixed_wb, "Norm A", 2, "group1", " Stability and security ")
  r <- build_tables(wb)
  expect(r$ok, "failed"); eq(r$links$topic_primary[1], "Stability and security", "trimmed value")
  expect(any(grepl("Trimmed whitespace in 1 cell of \"Norm A\" column `group1`", r$steps)), "not logged")
})
test("rows empty apart from check are dropped and counted", {
  wb <- fixed_wb; d <- wb$sheets[["Norm K"]]
  extra <- d[nrow(d), ]; extra[, setdiff(names(d), ".row")] <- NA; extra$check <- "x"; extra$.row <- max(d$.row) + 1L
  wb$sheets[["Norm K"]] <- rbind(d, extra)
  r <- build_tables(wb); expect(r$ok, "failed"); eq(nrow(r$links), 192L, "links")
  expect(any(grepl("^Dropped 5298 empty rows", r$steps)), "not counted")
})
test("item name not in Items is a warning, not an error", {
  wb <- change(fixed_wb, "Norm A", 2, "name", "Brand new item")
  r <- build_tables(wb); expect(r$ok, "failed")
  expect(any(grepl("not in the \"Items\" tab", r$warnings$problem) & r$warnings$value == "Brand new item"), "no warning")
})
test("near-duplicate by edit distance (typo) is a warning", {
  wb <- change(fixed_wb, "Norm A", 2, "name", "EU Cybersecurity Stratgey")
  r <- build_tables(wb); expect(r$ok, "failed")
  expect(any(grepl("Near-duplicate", r$warnings$problem) & grepl("Stratgey", r$warnings$value)), "no warning")
})
test("write_outputs refuses a failed run", {
  expect(inherits(try(write_outputs(real, tmp()), silent = TRUE), "try-error"), "wrote a failed run")
})

cat(if (failures) sprintf("\n%d test(s) failed\n", failures) else "\nAll pipeline tests passed\n")
quit(status = if (failures) 1L else 0L)
