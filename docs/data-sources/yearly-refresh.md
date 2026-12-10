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
