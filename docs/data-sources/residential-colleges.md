# Residential college course coverage

Verified on 30 December 2026 against NUS programme pages and the NUSMods API.

## Bundled courses

`config/course-catalogue.json` now includes the published `UTC`, `UTS`, `UTW`, `RVC`, `RVN`, `RVX` and `RVSS` offerings for AY2024/25, AY2025/26 and AY2026/27. Titles, units, semester offerings and prerequisite/preclusion facts come from each academic year's NUSMods module detail endpoint, linked on each record. The update adds 113, 134 and 138 previously absent records respectively, preserving existing course facts. Acacia offerings start in AY2025/26.

This makes the courses available to the bundled course lookup and the course picker's offline fallback, in addition to the full live NUSMods search. Course selection and existing-course details now show college eligibility and a link to NUS's programme rules. A plan containing these courses also surfaces mapping checks on Degree.

Refresh only residential offerings without dropping the rest of the catalogue:

```sh
node scripts/build-course-catalogue.mjs --year 2026 --residential --cache /tmp/planner-rc-cache --out config/course-catalogue.json
```

## Verified mapping rules

- [NUS UTCP Bulletin AY2026/27](https://www.nus.edu.sg/nusbulletin/ay202627/programmes/residential-college-programmes/university-town-college-programme/): the four-course block (Junior Seminar, Ideas & Exposition, two Senior Seminars) fulfils Cultures and Connections, Critique and Expression, Singapore Studies, and Communities and Engagement. Data/Digital Literacy remains a separate course, taken according to college and degree requirements. Do not award all four pillars for an individual UTC/UTS/UTW course or an incomplete block. Exit mappings require approval.
- [NUS UTCP Bulletin AY2025/26](https://www.nus.edu.sg/nusbulletin/ay202526/programmes/residential-college-programmes/university-town-college-programme/): also describes the fifth Data/Digital Literacy course. It is not a new requirement exclusive to AY2026/27.
- [RVRC courses](https://rvrc.nus.edu.sg/rvrc-programme/rvrc-courses/) and [programme](https://rvrc.nus.edu.sg/rvrc-programme/): RVRC students take one course from each of the RVC, RVN, RVX and RVSS groups. These map respectively to Cultures and Connections, Communities and Engagement, Critique and Expression, and Singapore Studies. Suggestions and GE requirement filters now recognise them when the degree has that GE category. The SoC RVX exemption from ES2660 begins with the AY2026 cohort; earlier SoC plans keep their communication requirement.
- [Registrar GE approved courses](https://www.nus.edu.sg/registrar/academic-information-policies/undergraduate-students/general-education/list-of-courses-approved-under-the-ge-pillars): college eligibility still applies. Acacia's UTC2851 and UTC2852 are Digital Literacy courses. UTC2851 equivalences for selected majors require checking the degree and intake; the app does not remove compulsory programming courses automatically.
- [Tembusu curriculum](https://tembusu.nus.edu.sg/education/), [CAPT UTCP](https://capt.nus.edu.sg/current-students/utcp), [RC4 curriculum](https://rc4.nus.edu.sg/academic-programme/), and [Acacia curriculum FAQ](https://acacia.nus.edu.sg/curriculum-faq/): check college-specific Singapore Studies, community engagement and fifth-course requirements.

## Scope and remaining manual checks

This adds course coverage and the unambiguous RVRC pillar suggestions, rather than a new residential-programme selection or an automatic faculty curriculum rewrite. UTCP block completion, CHS Writing/Interdisciplinary substitutions, CDE IE2141/ES2631/CDE2501 arrangements, Acacia programming equivalences, co-curricular requirements, and bespoke professional-degree pathways remain approval checks. They are explained when choosing/opening a residential course and on Degree; courses are never silently awarded these exemptions. Saved allocations stay as the student chose them.

NUS College is a separate programme and continues to use `config/nus-college.json`.
