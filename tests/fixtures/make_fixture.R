# make_fixture.R: the development/test fixture for the v2 data.
#
#   Rscript tests/fixtures/make_fixture.R
#
# Reads data/data_v2-2.xlsx (the client's corrected workbook, 2026-12-08), runs the data step unchanged and
# writes tests/fixtures/v2/ (norms.csv, entities.csv, links.csv, data_version.json, CLEANING_LOG.md).
# It never writes to data/.
#
# The pipeline tests also use the earlier export data/data_v2-1.xlsx (FIXTURE_V2_1): as is, it must fail;
# with the 19 corrections in tests/fixtures/fixture_changes.csv (12 topics, 7 item names; each change checks
# the old value first) it must pass. Those corrections were a stand-in for the client's own fixes, not a
# decision about the data. There is no corrected xlsx: writing one would need an extra R package.

source("data/clean_norms_data.R")

FIXTURE_SOURCE <- "data/data_v2-2.xlsx"
FIXTURE_V2_1 <- "data/data_v2-1.xlsx"
FIXTURE_CHANGES <- "tests/fixtures/fixture_changes.csv"
FIXTURE_DIR <- "tests/fixtures/v2"
FIXTURE_DATE <- "2026-12-08"   # fixed, so regenerating gives identical files

#' Apply the listed changes to a workbook read by read_workbook(). Stops if a cell does not hold `from`.
apply_fixture_changes <- function(wb, changes_path = FIXTURE_CHANGES) {
  ch <- utils::read.csv(changes_path, stringsAsFactors = FALSE, encoding = "UTF-8", fileEncoding = "UTF-8")
  for (i in seq_len(nrow(ch))) {
    d <- wb$sheets[[ch$sheet[i]]]
    k <- which(d$.row == ch$row[i])
    if (length(k) != 1 || !identical(d[[ch$column[i]]][k], ch$from[i]))
      stop(sprintf("Fixture change %d: %s row %d `%s` is not \"%s\".", i, ch$sheet[i], ch$row[i], ch$column[i], ch$from[i]))
    wb$sheets[[ch$sheet[i]]][[ch$column[i]]][k] <- ch$to[i]
  }
  attr(wb, "changes") <- nrow(ch)
  wb
}

make_fixture <- function(out_dir = FIXTURE_DIR) {
  wb <- read_workbook(FIXTURE_SOURCE)
  res <- build_tables(wb, run_date = FIXTURE_DATE)
  if (!res$ok) {
    cat(format_log(res), sep = "\n")
    stop("The fixture does not pass the data step.")
  }
  write_outputs(res, out_dir)
  res
}

if (sys.nframe() == 0L) {
  res <- make_fixture()
  cat(sprintf("Fixture written to %s: %d links, %d norms, %d items, %d warnings.\n",
              FIXTURE_DIR, res$counts$links, res$counts$norms, res$counts$entities, nrow(res$warnings)))
}
