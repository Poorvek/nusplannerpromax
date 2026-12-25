# Yearly data refresh

NUS publishes each academic year's rules in the NUS Bulletin around June–July.
Refresh the planner's data once it is out.

## What to check

- **GE pillars and common curriculum:** `config/faculties/*.json` and the overrides in `config/catalogue.json`.
- **Major core and electives:** `config/course-research/*.json`.
  - Each bundle version holds `required`, `electives` (an empty list means none) and, where known, `majorRules` (level minimums, minimum and maximum units from a set).
- **Second majors, minors, specialisations:** `config/additional-programmes.json`.
  - `primaryProgrammeIds` limits a specialisation to its degree.
  - `countsIn: "ue"` puts a specialisation's spaces in unrestricted electives.

## How

1. For each faculty, read the new Bulletin page and the department pages it links to.
2. Write the changes as research JSON, one file per faculty, in the format at the top of `scripts/merge-electives.py`.
   - Add a new entry with the new `fromYear` only where the rules changed; earlier cohorts keep theirs.
   - Mark `confidence` high only when the page names the cohort.
3. Merge them, format, then test:

```bash
python3 scripts/merge-electives.py research/*.json
npx prettier --write config/course-research/*.json
npm run typecheck && npm test
```

4. Add the new year to `verifiedCohorts` for anything checked against an official page.

## Course catalogue

Rebuild the new academic year once NUSMods publishes it. See [course data](course-data.md).

## What warns you

The weekly **Data check** workflow (`.github/workflows/data-check.yml`) writes to its job summary. It never edits data or opens issues.

- Dates, moving festivals, the catalogue's years or the researched intake about to run out.
- Compulsory courses in `config/` that NUSMods no longer offers, or lists with different units.

Run both locally with `npm run data:check`.

## Dates

Enter only dates an official page has published, with its link in `config/academic-calendar.json`.

Last checked 25 December 2026:

- Added: Semester 2 AY2026/27 results (1 June 2027) and S/U window (1 to 3 June 2027, by 6pm), from the FASS list of important events dated 19 October 2026.
- Not yet published:
  - 2028 public holidays, for `apps/web/src/features/festive/festivals.ts`: the [MOM public holidays page](https://www.mom.gov.sg/employment-practices/public-holidays) lists up to 2027.
  - AY2027/28 CourseReg schedules: the [CourseReg schedule](https://nus.edu.sg/coursereg/docs/UGCPE_CourseRegSchedule.pdf), usually by end May for Semester 1.
  - AY2027/28 results and S/U dates: the FASS lists of important events, linked from the FASS academic calendar page.
