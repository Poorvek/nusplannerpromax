# Compulsory courses and prerequisite data

Research date: 7 December 2026. Admission-cohort curriculum rules and academic-year course rules are different datasets.

- **Compulsory lists:** official NUS faculty/department curricula, dated cohort tables and Bulletins, cited per bundle and under Requirements. Files: `config/course-research/*.json`. Read [CHS](chs-compulsory-modules.md), [Computing/Business](computing-business-compulsory-modules.md), [CDE/SCALE](cde-scale-compulsory-modules.md), and [professional/music](professional-music-compulsory-modules.md).
- **Prerequisites and offerings:** dated NUSMods API snapshots, AY2024/25–AY2026/27, in `config/course-catalogue.json`. [NUS CourseReg explicitly directs students to NUSMods for prerequisites and preclusions](https://nus.edu.sg/coursereg/course_information_undergraduate.html). This is NUS-designated course metadata, rather than a claim that every rule was independently transcribed from a faculty page. Direct departmental prerequisite evidence is retained where researched.
- **Future cohorts/years:** select the latest preceding researched version, with an unverified/datetime warning. No claim is made that unpublished future curricula or offerings are unchanged. Missing course records remain unknown; an older record is labelled dated.

## Bundle fields

Each JSON file is an array of `{programmeId, versions}`. A version contains `fromYear`, `verifiedCohorts`, `sources`, `required`, `includes`, `manual`, `notes`, `prerequisites` and `coverage`. `includes` composes shared curriculum bundles. A programme alias's `courseProgrammeId` supports the explicit CHS bucket and joint provision without duplicating the research.

A required group is `{id,name,codes,choose,units,category,notes?}`. `choose` is the number of distinct alternatives needed; these are not all independently mandatory. `units:null` means no defensible ordinary-unit value was established. Open baskets, qualifications, exemptions and professional subjects without verified codes go under `manual`; they must not be turned into invented compulsory modules. Shared CHS pillar choices are replaced by a programme's prescribed narrower choice.

`coverage:complete` in a research bundle describes transcription of individually prescribed major core only. It never certifies the entire degree. The application always shows remaining manual checks. Compulsory-code progress is separate from unit progress and does not award exemption or double-counted credit.

## Prerequisite interpretation

The offline catalogue contains course code, title, units, listed semesters, published prerequisite/corequisite/preclusion text, parsed prerequisite tree and a dated API source URL. Only researched compulsory choices and their prerequisite dependency closure are bundled. An arbitrary elective outside that set remains unknown.

AND/OR trees retain minimum-grade suffixes such as `CS2040:C`. Earlier completed courses must meet those grades; unconfirmed grades and S/U results that cannot prove a threshold remain manual. Planned earlier passes are assumptions, never verified completion. Qualifications and conditions outside supported course trees, corequisites and preclusions require manual checking. Absence of prerequisite text means none was listed in that snapshot, not guaranteed registration eligibility. Professional progression and faculty allocation rules can apply separately.

## Refreshing metadata

One command rebuilds one academic year from the public NUSMods v2 API:

```sh
npm run data:catalogue -- --year 2026 --cache /path/to/scratch --out /path/to/scratch/course-catalogue.json
```

- It writes the whole catalogue with that year replaced to `--out`; other years are kept.
- It covers the courses already bundled for that year (or the newest earlier one), every compulsory course in `config/`, and their prerequisites.
- About 5 requests run at a time. Rerun with the same `--cache` to resume. Use a new cache folder to fetch fresh data.
- A course NUSMods has no page for in that year is left out and listed at the end.
- `--codes CS2040,MA1521` writes only those courses, to compare a sample with what is committed.
- `manualPrerequisite` is true unless the registry's rule is only lists of exact course codes.

To use the result, copy it to `config/course-catalogue.json`, run `npx prettier --write config/course-catalogue.json`, review the diff, then run `npm test`.

The script runs by hand only, never at build time or app startup.
