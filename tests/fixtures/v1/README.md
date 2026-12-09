# v1 fixture (frozen)

`norms.csv`, `entities.csv` and `links.csv` are byte-for-byte copies of `data/` at commit `9e33c1c~1`, the
last v1 data before the nightly job published the v2 sheet (196 links, 11 norms, 91 items, no institution
columns, no `full_text`, no `data_version.json`). Test input only: never edit.

The site still supports v1 data (`dataGeneration()`, the `{ v1, v2 }` copy pairs, `OPTIONAL_COLUMNS`), so the
tests of that path run on this fixture. Delete it together with the v1 code path (OPEN-QUESTIONS 30).
