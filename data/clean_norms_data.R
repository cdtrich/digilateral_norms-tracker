# clean_norms_data.R
# Norms tracker data step: the client's workbook (Google Sheet as xlsx) -> norms.csv, entities.csv,
# links.csv, data_version.json and CLEANING_LOG.md.
#
# Usage (from the project folder):
#   Rscript data/clean_norms_data.R <workbook.xlsx> <output folder>
#
# Exit code 0: valid; the three CSVs, data_version.json and CLEANING_LOG.md are written to the output folder.
# Exit code 1: invalid; NOTHING is written to the output folder; the log (naming the offending rows) goes to stdout.
#
# The step reports problems and never fixes content. The only change it makes is trimming leading and
# trailing whitespace (including non-breaking spaces) from every cell, which it logs.
#
# Requires R >= 4.1 and the readxl package (nothing else).
# The script can also be source()d (tests do): it then only defines the functions below.

SHEET_NORMS <- "Norms"
SHEET_LISTS <- "Lists"
SHEET_ITEMS <- "Items"
NORM_TAB_PREFIX <- "Norm "

COLS_NORMS <- c("norm_id", "label", "orientation", "full_text")
COLS_LISTS <- c("type", "topic", "job", "institution", "norm")
COLS_ITEMS <- c("name", "short_name", "aliases")
COLS_TAB <- c("norm", "example", "type", "name", "group1", "group2", "actor1", "actor2",
              "institution1", "institution2")
IGNORED_COLS <- c("check")   # spreadsheet formula column, never read
OPTIONAL_TAB_COLS <- c("size", "version")   # removed from the sheet (2026-12-06); tolerated if present, never read
REQUIRED_FIELDS <- c("norm", "example", "type", "name", "group1", "institution1")
ORIENTATIONS <- c("positive", "prohibitive")

# Sheet column -> allowed values (column of "Lists")
ALLOWED <- list(type = "type", group1 = "topic", group2 = "topic", actor1 = "job", actor2 = "job",
                institution1 = "institution", institution2 = "institution")

# Output columns (names unchanged from v1, plus full_text and institution_*)
OUT_NORMS <- c("norm_id", "title", "label", "orientation", "full_text")
OUT_ENTITIES <- c("entity_id", "name", "short_name", "type", "aliases")
OUT_LINKS <- c("link_id", "norm_id", "operationalization", "entity_id",
               "topic_primary", "topic_secondary", "job_primary", "job_secondary",
               "institution_primary", "institution_secondary")
LINK_MAP <- c(norm_id = NA, operationalization = "example", entity_id = NA,
              topic_primary = "group1", topic_secondary = "group2",
              job_primary = "actor1", job_secondary = "actor2",
              institution_primary = "institution1", institution_secondary = "institution2")

NEAR_DUP_MAX_DIST <- 2      # edit distance on the normalized key
NEAR_DUP_MIN_LENGTH <- 12   # the edit-distance test only applies to keys at least this long

# ---------------------------------------------------------------------------------------------
# Reading

#' Read every sheet of the workbook as text, exactly as stored (no trimming, no type guessing).
#' Each data frame gets an `.row` column: its row number in the spreadsheet (header = row 1).
read_workbook <- function(path) {
  if (!requireNamespace("readxl", quietly = TRUE)) stop("The R package 'readxl' is required.")
  sheets <- readxl::excel_sheets(path)
  out <- lapply(sheets, function(s) {
    d <- suppressMessages(readxl::read_excel(path, sheet = s, col_types = "text", trim_ws = FALSE,
                                             .name_repair = "minimal"))
    d <- as.data.frame(d, stringsAsFactors = FALSE, optional = TRUE)
    d$.row <- seq_len(nrow(d)) + 1L
    d
  })
  names(out) <- sheets
  list(path = path, sheets = out)
}

# ---------------------------------------------------------------------------------------------
# Helpers

blank <- function(x) is.na(x) | x == ""

# Leading/trailing whitespace, including non-breaking and other Unicode spaces.
trim_cell <- function(x) gsub("^[\\s\\p{Z} ﻿]+|[\\s\\p{Z} ﻿]+$", "", x, perl = TRUE)

# Same rule as v1, so item URLs (`?item=`) stay stable.
slug <- function(s) {
  s <- tolower(s)
  s <- gsub("[^a-z0-9]+", "-", s)
  s <- gsub("^-+|-+$", "", s)
  substr(s, 1, 60)
}

near_dup_key <- function(s) gsub("[^[:alnum:]]", "", tolower(s), perl = TRUE)

md_escape <- function(x) gsub("|", "\\|", x, fixed = TRUE)

new_issues <- function() data.frame(sheet = character(), row = integer(), column = character(),
                                     value = character(), problem = character(), stringsAsFactors = FALSE)

# ---------------------------------------------------------------------------------------------
# Building and validating

#' Build the tables from a workbook read by read_workbook() (or one changed in memory by a test).
#' Returns list(ok, errors, warnings, steps, counts, norms, entities, links, run_date, source).
build_tables <- function(wb, run_date = format(Sys.time(), "%Y-%m-%d", tz = "UTC")) {
  errors <- new_issues()
  warnings <- new_issues()
  steps <- character()
  err <- function(sheet, row, column, value, problem)
    errors <<- rbind(errors, data.frame(sheet = sheet, row = as.integer(row), column = column,
                                        value = ifelse(is.na(value), "", value), problem = problem,
                                        stringsAsFactors = FALSE))
  warn <- function(sheet, row, column, value, problem)
    warnings <<- rbind(warnings, data.frame(sheet = sheet, row = as.integer(row), column = column,
                                            value = ifelse(is.na(value), "", value), problem = problem,
                                            stringsAsFactors = FALSE))
  step <- function(...) steps <<- c(steps, paste0(...))
  fail <- function() list(ok = FALSE, errors = errors, warnings = warnings, steps = steps, counts = list(),
                          run_date = run_date, source = basename(wb$path %||% ""))

  sheets <- wb$sheets
  step("Read ", length(sheets), " tabs: ", paste(names(sheets), collapse = ", "), ".")

  # --- structure: tabs and columns --------------------------------------------------------------
  for (s in c(SHEET_NORMS, SHEET_LISTS, SHEET_ITEMS))
    if (is.null(sheets[[s]])) err(s, NA, "", "", "Tab is missing (or was renamed).")
  tabs <- names(sheets)[startsWith(names(sheets), NORM_TAB_PREFIX)]
  if (!length(tabs)) err("", NA, "", "", paste0("No tab whose name starts with \"", NORM_TAB_PREFIX, "\"."))
  check_cols <- function(s, want) {
    have <- setdiff(names(sheets[[s]]), ".row")
    for (cc in setdiff(want, have)) err(s, 1, cc, "", "Column is missing (or was renamed).")
    extra <- setdiff(have, c(want, IGNORED_COLS, OPTIONAL_TAB_COLS))
    extra <- extra[extra != ""]
    for (cc in extra) warn(s, 1, cc, "", "Unexpected column; it is not read.")
    dups <- unique(have[duplicated(have) & have != ""])
    for (cc in dups) err(s, 1, cc, "", "Column name appears more than once.")
  }
  if (!is.null(sheets[[SHEET_NORMS]])) check_cols(SHEET_NORMS, COLS_NORMS)
  if (!is.null(sheets[[SHEET_LISTS]])) check_cols(SHEET_LISTS, COLS_LISTS)
  if (!is.null(sheets[[SHEET_ITEMS]])) check_cols(SHEET_ITEMS, COLS_ITEMS)
  for (s in tabs) check_cols(s, COLS_TAB)
  with_optional <- tabs[vapply(tabs, function(s) any(OPTIONAL_TAB_COLS %in% names(sheets[[s]])), TRUE)]
  if (length(with_optional))
    step("Optional columns `", paste(OPTIONAL_TAB_COLS, collapse = "`, `"), "` present in ", length(with_optional),
         " norm tab", if (length(with_optional) > 1) "s", "; not read.")
  if (nrow(errors)) {
    step("Stopped: the workbook structure (tabs or columns) is not as expected.")
    return(fail())
  }

  # --- drop blank rows, trim whitespace -----------------------------------------------------------
  prep <- function(s, cols) {
    d <- sheets[[s]][, c(cols, ".row"), drop = FALSE]
    trimmed <- 0L
    for (cc in cols) {
      before <- d[[cc]]
      after <- trim_cell(before)
      after[!is.na(after) & after == ""] <- NA
      n <- sum(!is.na(before) & (is.na(after) | before != after))
      if (n > 0) step("Trimmed whitespace in ", n, " cell", if (n > 1) "s", " of \"", s, "\" column `", cc, "`.")
      trimmed <- trimmed + n
      d[[cc]] <- after
    }
    keep <- rowSums(!is.na(d[, cols, drop = FALSE])) > 0
    dropped <- sum(!keep)
    d <- d[keep, , drop = FALSE]
    attr(d, "dropped") <- dropped
    d
  }
  norms_raw <- prep(SHEET_NORMS, COLS_NORMS)
  lists_raw <- prep(SHEET_LISTS, COLS_LISTS)
  items_raw <- prep(SHEET_ITEMS, COLS_ITEMS)
  tab_rows <- lapply(tabs, function(s) { d <- prep(s, COLS_TAB); d$.sheet <- rep(s, nrow(d)); d })
  names(tab_rows) <- tabs
  dropped <- sum(vapply(tab_rows, function(d) attr(d, "dropped"), 0L))
  step("Dropped ", dropped, " empty rows (empty apart from `", paste(IGNORED_COLS, collapse = "`, `"),
       "`) from the ", length(tabs), " norm tabs.")
  d <- do.call(rbind, lapply(tab_rows, function(x) { attr(x, "dropped") <- NULL; x }))
  rownames(d) <- NULL
  step("Kept ", nrow(d), " rows from the norm tabs: ",
       paste(vapply(tabs, function(s) paste0(s, " ", nrow(tab_rows[[s]])), ""), collapse = ", "), ".")

  lists <- lapply(COLS_LISTS, function(cc) unique(lists_raw[[cc]][!is.na(lists_raw[[cc]])]))
  names(lists) <- COLS_LISTS
  step("\"Lists\": ", paste(vapply(COLS_LISTS, function(cc) paste0(length(lists[[cc]]), " ", cc), ""),
                            collapse = ", "), ".")

  # --- Norms tab ----------------------------------------------------------------------------------
  nr <- norms_raw
  for (i in seq_len(nrow(nr))) {
    for (cc in c("norm_id", "label", "orientation"))
      if (is.na(nr[[cc]][i])) err(SHEET_NORMS, nr$.row[i], cc, "", "Required field is empty.")
    if (is.na(nr$full_text[i])) warn(SHEET_NORMS, nr$.row[i], "full_text", "", "Norm has no full text; the pop-up will show a placeholder.")
    if (!is.na(nr$orientation[i]) && !(nr$orientation[i] %in% ORIENTATIONS))
      err(SHEET_NORMS, nr$.row[i], "orientation", nr$orientation[i],
          paste0("Orientation must be ", paste0("\"", ORIENTATIONS, "\"", collapse = " or "), "."))
    if (!is.na(nr$label[i]) && !is.na(nr$norm_id[i])) {
      prefix <- paste0("Norm ", nr$norm_id[i], ": ")
      if (!startsWith(nr$label[i], prefix) || nchar(nr$label[i]) <= nchar(prefix))
        err(SHEET_NORMS, nr$.row[i], "label", nr$label[i], paste0("Label must start with \"", prefix, "\" followed by the title."))
    }
  }
  for (id in unique(nr$norm_id[duplicated(nr$norm_id) & !is.na(nr$norm_id)]))
    err(SHEET_NORMS, nr$.row[which(nr$norm_id == id)[2]], "norm_id", id, "Norm ID appears more than once.")
  for (lab in unique(nr$label[duplicated(nr$label) & !is.na(nr$label)]))
    err(SHEET_NORMS, nr$.row[which(nr$label == lab)[2]], "label", lab, "Norm label appears more than once.")
  tab_ids <- substring(tabs, nchar(NORM_TAB_PREFIX) + 1)
  for (k in seq_along(tabs))
    if (!(tab_ids[k] %in% nr$norm_id)) err(tabs[k], NA, "", "", paste0("No norm \"", tab_ids[k], "\" in the \"Norms\" tab."))
  for (id in setdiff(nr$norm_id[!is.na(nr$norm_id)], tab_ids))
    err(SHEET_NORMS, nr$.row[match(id, nr$norm_id)], "norm_id", id, paste0("No tab \"", NORM_TAB_PREFIX, id, "\" for this norm."))
  step("\"Norms\": ", nrow(nr), " norms.")

  # --- Items tab ----------------------------------------------------------------------------------
  it <- items_raw
  for (i in which(is.na(it$name))) err(SHEET_ITEMS, it$.row[i], "name", "", "Item has a short name or aliases but no name.")
  for (nm in unique(it$name[duplicated(it$name) & !is.na(it$name)]))
    err(SHEET_ITEMS, it$.row[which(it$name == nm)[2]], "name", nm, "Item name appears more than once.")
  it <- it[!is.na(it$name), , drop = FALSE]
  step("\"Items\": ", nrow(it), " items (", sum(!is.na(it$short_name)), " with a short name, ",
       sum(!is.na(it$aliases)), " with aliases).")

  # --- norm tab rows ------------------------------------------------------------------------------
  label_for <- setNames(nr$label, nr$norm_id)
  for (i in seq_len(nrow(d))) {
    s <- d$.sheet[i]; r <- d$.row[i]
    for (cc in REQUIRED_FIELDS)
      if (is.na(d[[cc]][i])) err(s, r, cc, "", "Required field is empty.")
    want <- label_for[substring(s, nchar(NORM_TAB_PREFIX) + 1)]
    if (!is.na(d$norm[i]) && !is.na(want) && d$norm[i] != want)
      err(s, r, "norm", d$norm[i],
          if (d$norm[i] %in% nr$label) paste0("Norm label belongs to another tab; this tab is \"", want, "\".")
          else paste0("Norm label is not in the \"Norms\" tab; this tab is \"", want, "\"."))
    for (cc in names(ALLOWED)) {
      v <- d[[cc]][i]
      if (!is.na(v) && !(v %in% lists[[ALLOWED[[cc]]]]))
        err(s, r, cc, v, paste0("Not in \"Lists\" column `", ALLOWED[[cc]], "` (exact spelling and capitalization)."))
    }
    if (is.na(d$actor1[i])) warn(s, r, "actor1", "", "Job (actor1) is empty; the page shows \"Not specified\".")
  }

  # same item name with two types
  nt <- unique(d[!is.na(d$name) & !is.na(d$type), c("name", "type")])
  for (nm in unique(nt$name[duplicated(nt$name)])) {
    rows <- d[!is.na(d$name) & d$name == nm, ]
    types <- unique(rows$type[!is.na(rows$type)])
    err(paste(unique(rows$.sheet), collapse = ", "), NA, "type", nm,
        paste0("Item has more than one type: ", paste(types, collapse = ", "), " (rows ",
               paste(paste0(rows$.sheet, " row ", rows$.row, " ", rows$type), collapse = "; "), ")."))
  }

  # item names not in Items
  names_data <- unique(d$name[!is.na(d$name)])
  for (nm in setdiff(names_data, it$name)) {
    rows <- d[!is.na(d$name) & d$name == nm, ]
    for (i in seq_len(nrow(rows)))
      warn(rows$.sheet[i], rows$.row[i], "name", nm, "Item name is not in the \"Items\" tab (no short name or aliases).")
  }

  # near-duplicate item names (names in the data, compared with each other and with "Items")
  all_names <- unique(c(names_data, it$name))
  key <- near_dup_key(all_names)
  dist <- utils::adist(key)
  pairs <- which(upper.tri(dist) & (dist == 0 | (dist <= NEAR_DUP_MAX_DIST &
                                                 outer(nchar(key), nchar(key), pmin) >= NEAR_DUP_MIN_LENGTH)),
                 arr.ind = TRUE)
  for (p in seq_len(nrow(pairs))) {
    a <- all_names[pairs[p, 1]]; b <- all_names[pairs[p, 2]]
    if (!(a %in% names_data) && !(b %in% names_data)) next
    where <- function(x) if (x %in% names_data) {
      rr <- d[!is.na(d$name) & d$name == x, ]
      paste(paste0(rr$.sheet, " row ", rr$.row), collapse = "; ")
    } else "\"Items\" only"
    warn("", NA, "name", paste0(a, " / ", b),
         paste0("Near-duplicate item names (", where(a), " vs ", where(b), ")."))
  }

  # duplicate links
  lk <- paste(d$norm, d$example, d$name, sep = "\r")
  for (i in which(duplicated(lk)))
    warn(d$.sheet[i], d$.row[i], "name", d$name[i], paste0("Same norm, example and item as row ", d$.row[match(lk[i], lk)], "."))


  # slugs
  ids <- slug(names_data)
  for (id in unique(ids[duplicated(ids)]))
    err("", NA, "name", paste(names_data[ids == id], collapse = " / "),
        paste0("Different item names give the same entity_id \"", id, "\"."))
  for (k in which(ids == ""))
    err("", NA, "name", names_data[k], "Item name gives an empty entity_id (no letters or digits).")

  if (nrow(errors)) {
    step("Stopped: ", nrow(errors), " error", if (nrow(errors) > 1) "s", ". Nothing is published.")
    return(fail())
  }

  # --- build tables -------------------------------------------------------------------------------
  na2e <- function(x) ifelse(is.na(x), "", x)
  ord_n <- order(nr$norm_id, method = "radix")
  norms <- data.frame(norm_id = nr$norm_id, title = substring(nr$label, nchar(nr$norm_id) + 8),
                      label = nr$label, orientation = nr$orientation, full_text = na2e(nr$full_text),
                      stringsAsFactors = FALSE)[ord_n, OUT_NORMS]

  first <- !duplicated(d$name)
  ent <- data.frame(entity_id = slug(d$name[first]), name = d$name[first], type = d$type[first], stringsAsFactors = FALSE)
  m <- match(ent$name, it$name)
  ent$short_name <- na2e(it$short_name[m])
  ent$aliases <- na2e(it$aliases[m])
  ent <- ent[order(ent$entity_id, method = "radix"), OUT_ENTITIES]

  links <- data.frame(link_id = as.character(seq_len(nrow(d))),
                      norm_id = substring(d$.sheet, nchar(NORM_TAB_PREFIX) + 1),
                      stringsAsFactors = FALSE)
  for (cc in names(LINK_MAP)[!is.na(LINK_MAP)]) links[[cc]] <- na2e(d[[LINK_MAP[[cc]]]])
  links$entity_id <- slug(d$name)
  links <- links[, OUT_LINKS]
  rownames(norms) <- rownames(ent) <- rownames(links) <- NULL

  counts <- list(links = nrow(links), norms = nrow(norms), entities = nrow(ent),
                 types = table(factor(ent$type, levels = lists$type)),
                 links_per_type = table(factor(d$type, levels = lists$type)),
                 links_per_norm = table(links$norm_id))
  step("Built norms.csv (", nrow(norms), " norms), entities.csv (", nrow(ent), " items, entity_id = slug of the name, ",
       sum(ent$short_name != ""), " with a short name from \"Items\") and links.csv (", nrow(links), " links, one per row).")

  list(ok = TRUE, errors = errors, warnings = warnings, steps = steps, counts = counts,
       norms = norms, entities = ent, links = links, run_date = run_date, source = basename(wb$path %||% ""))
}

`%||%` <- function(a, b) if (is.null(a)) b else a

# ---------------------------------------------------------------------------------------------
# Output

#' CSV text: UTF-8, LF line endings, fields quoted only when needed.
csv_text <- function(df) {
  q <- function(x) {
    x <- ifelse(is.na(x), "", as.character(x))
    need <- grepl("[\",\r\n]", x) | grepl("^\\s|\\s$", x, perl = TRUE)
    x[need] <- paste0("\"", gsub("\"", "\"\"", x[need], fixed = TRUE), "\"")
    x
  }
  body <- do.call(paste, c(lapply(df, q), sep = ","))
  paste0(paste(c(paste(q(names(df)), collapse = ","), body), collapse = "\n"), "\n")
}

write_utf8 <- function(text, path) {
  con <- file(path, open = "wb")
  on.exit(close(con))
  writeBin(charToRaw(enc2utf8(text)), con)
}

issue_table <- function(x) {
  if (!nrow(x)) return("None.")
  x <- x[order(x$sheet, x$row, x$column, method = "radix"), ]
  c("| Tab | Row | Column | Value | Problem |", "|---|---|---|---|---|",
    sprintf("| %s | %s | %s | %s | %s |", md_escape(x$sheet), ifelse(is.na(x$row), "", x$row),
            md_escape(x$column), md_escape(x$value), md_escape(x$problem)))
}

format_log <- function(res) {
  status <- if (res$ok) "PASSED: data published" else "FAILED: nothing published, the last good data stays live"
  out <- c("# Cleaning log", "",
           paste0("- Source: ", res$source),
           paste0("- Run date (UTC), used as the data cut-off date: ", res$run_date),
           paste0("- Result: **", status, "**"),
           paste0("- Errors: ", nrow(res$errors), " · Warnings: ", nrow(res$warnings)), "")
  if (res$ok) {
    ct <- res$counts
    out <- c(out, "## Summary",
             paste0("- Links: ", ct$links),
             paste0("- Norms: ", ct$norms),
             paste0("- Items (entities): ", ct$entities),
             paste0("- Items per type: ", paste(names(ct$types), as.integer(ct$types), collapse = ", ")),
             paste0("- Links per type: ", paste(names(ct$links_per_type), as.integer(ct$links_per_type), collapse = ", ")),
             paste0("- Links per norm: ", paste(names(ct$links_per_norm), as.integer(ct$links_per_norm), collapse = ", ")),
             "")
  }
  c(out, "## Steps", paste0("- ", res$steps), "",
    paste0("## Errors (", nrow(res$errors), ")"), "",
    if (nrow(res$errors)) "Any error stops the run. Fix these cells in the Google Sheet; the next nightly run picks them up." else NULL,
    if (nrow(res$errors)) "" else NULL,
    issue_table(res$errors), "",
    paste0("## Warnings (", nrow(res$warnings), ")"), "",
    if (nrow(res$warnings)) "Warnings do not stop the run. Check them; nothing was changed." else NULL,
    if (nrow(res$warnings)) "" else NULL,
    issue_table(res$warnings), "")
}

#' Write the outputs of a successful run. Refuses (and writes nothing) for a failed one.
write_outputs <- function(res, out_dir) {
  stopifnot(isTRUE(res$ok))
  dir.create(out_dir, showWarnings = FALSE, recursive = TRUE)
  write_utf8(csv_text(res$norms), file.path(out_dir, "norms.csv"))
  write_utf8(csv_text(res$entities), file.path(out_dir, "entities.csv"))
  write_utf8(csv_text(res$links), file.path(out_dir, "links.csv"))
  write_utf8(paste0("{\n  \"cutoff_date\": \"", res$run_date, "\",\n  \"links\": ", res$counts$links,
                    ",\n  \"norms\": ", res$counts$norms, ",\n  \"entities\": ", res$counts$entities, "\n}\n"),
             file.path(out_dir, "data_version.json"))
  write_utf8(paste0(paste(format_log(res), collapse = "\n")), file.path(out_dir, "CLEANING_LOG.md"))
  invisible(out_dir)
}

# ---------------------------------------------------------------------------------------------
# Command line

main <- function(args = commandArgs(trailingOnly = TRUE)) {
  if (length(args) < 2) {
    cat("Usage: Rscript data/clean_norms_data.R <workbook.xlsx> <output folder>\n")
    quit(status = 2)
  }
  wb <- tryCatch(read_workbook(args[1]), error = function(e) {
    cat("# Cleaning log\n\n- Result: **FAILED: the workbook could not be read**\n- ", conditionMessage(e), "\n", sep = "")
    quit(status = 1)
  })
  res <- build_tables(wb)
  if (!res$ok) {
    cat(format_log(res), sep = "\n")
    quit(status = 1)
  }
  write_outputs(res, args[2])
  cat(format_log(res), sep = "\n")
  invisible(res)
}

if (sys.nframe() == 0L) main()
