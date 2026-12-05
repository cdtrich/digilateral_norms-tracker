# Cleaning log

- Source: data_v2-1.xlsx with the 19 changes in fixture_changes.csv
- Run date (UTC), used as the data cut-off date: 2026-12-05
- Result: **PASSED: data published**
- Errors: 0 · Warnings: 7

## Summary
- Links: 192
- Norms: 11
- Items (entities): 88
- Items per type: Legislation 24, Policies 26, Institutions 12, Partnerships 26
- Links per type: Legislation 64, Policies 43, Institutions 39, Partnerships 46
- Links per norm: A 28, B 25, C 17, D 17, E 13, F 14, G 23, H 10, I 22, J 18, K 5

## Steps
- Read 15 tabs: README, Norms, Lists, Items, Norm A, Norm B, Norm C, Norm D, Norm E, Norm F, Norm G, Norm H, Norm I, Norm J, Norm K.
- Dropped 5297 empty rows (empty apart from `check`) from the 11 norm tabs.
- Kept 192 rows from the norm tabs: Norm A 28, Norm B 25, Norm C 17, Norm D 17, Norm E 13, Norm F 14, Norm G 23, Norm H 10, Norm I 22, Norm J 18, Norm K 5.
- "Lists": 4 type, 7 topic, 6 job, 9 institution, 11 norm.
- "Norms": 11 norms.
- "Items": 88 items (13 with a short name, 9 with aliases).
- Column `size` (not used on the page): "1" on 192 rows.
- Column `version` (not used on the page): "1" on 192 rows.
- Built norms.csv (11 norms), entities.csv (88 items, entity_id = slug of the name, 13 with a short name from "Items") and links.csv (192 links, one per row).

## Errors (0)

None.

## Warnings (7)

Warnings do not stop the run. Check them; nothing was changed.

| Tab | Row | Column | Value | Problem |
|---|---|---|---|---|
| Norm E | 2 | actor1 |  | Job (actor1) is empty; the page shows "Not specified". |
| Norm E | 7 | actor1 |  | Job (actor1) is empty; the page shows "Not specified". |
| Norm E | 8 | actor1 |  | Job (actor1) is empty; the page shows "Not specified". |
| Norm E | 9 | actor1 |  | Job (actor1) is empty; the page shows "Not specified". |
| Norm E | 10 | actor1 |  | Job (actor1) is empty; the page shows "Not specified". |
| Norm E | 11 | actor1 |  | Job (actor1) is empty; the page shows "Not specified". |
| Norm E | 14 | actor1 |  | Job (actor1) is empty; the page shows "Not specified". |
