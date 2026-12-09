# AY2023/24 preset coverage

Added 8 December2026 from official NUS cohort pages, archived Bulletins and explicitly cohort-labelled department documents. Choose **AY2023/24 → faculty/school → degree/major** in setup; custom JSON is optional.

## What is included

The existing catalogue now exposes122 historical selector entries across the11 undergraduate providers and the combinedCHS bucket. This count includes aliases and music majors, not122distinct awards. Every available entry resolves to an explicit2023 faculty version and a historical course bundle or documented manual checklist. Newer programme identities remain at their documented introduction years.

| Area | Evidence and distinctions |
|---|---|
| CHS, FASS and Science | [CHS research](ay2023-chs.md): separate historical major rules, BES44/92/24, DSE40/96/24, CNM60/60/40 and SocialWork60/60/40; ordinaryCHS52/60/48. Pharmacy remains outsideCHS. |
| Computing and Business | [Computing/Business research](ay2023-computing-business.md): 2023InformationSystems, InformationSecurity84/36 programme/UE, originalBBA, Accountancy and BScRealEstate. Current nine-major BBA identities are not backdated. |
| Engineering | [CDE/SCALE integration](ay2023-cde-scale.md) and [programme checklists](ay2023-cde-courses.md): cohort2023 technical-course amendments, ISE56/60/44 and standardCEG. |
| Architecture, IndustrialDesign and LandscapeArchitecture | [Architecture integration](ay2023-cde-scale.md) and [design research](ay2023-cde-design.md): explicit older-cohort rules and optional pathways. |
| Dentistry, Law, Medicine, Nursing, Pharmacy and Music | [Professional research](ay2023-professional.md): professional subjects, historical law grading, correct dated codes/credits and visible source inconsistencies. |
| SCALE | [SCALE boundaries](ay2023-cde-scale.md): threeComputing and sixEngineering BTech routes; BIT remains2024. HistoricalEngineering details missing from public evidence remain unknown/manual. |

## Limits shown in the app

Coded compulsory lists are partial audits. GE and elective choices, level minima, placements, prerequisites, preclusions, optional tracks, NUSC/UTCP/RVRC combinations, APCs, approved sharing and individual exceptions need review. Sources maintained by NUS can include later approved replacements for older cohorts; this does not establish current semester availability.

SCALEEngineering2023 is selectable, but its exact per-programme historical target is not supplied by the archived shared range. Its target remains unknown rather than copying2026 numbers. Students can enter approved courses and target through Planner and Settings, without JSON. MBBS/BDS similarly avoid invented modular totals for professional curricula. Documented discrepancies in source totals are retained as visible checks.

## Preservation and validation

Existing2024+ faculty and course-version JSON objects were compared against the previous commit and retained unchanged. Historical programme overrides are bounded by2024 reset versions. No state schema or browser-storage key changes were introduced. The personal installation changes the bundled catalogue and related setup/selector text while retaining the personal default, original-source archive, notes, calculations and saved-data compatibility.

`tests/cohort2023.cjs` validates and renders all122available entries across offline tabs, checks known cohort differences and exclusions, and completes normal2023 setup with no custom rules followed by a state-validation round trip. The full regression suite and private preservation checks also run before publication.
