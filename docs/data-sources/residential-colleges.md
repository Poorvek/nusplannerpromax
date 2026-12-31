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

## Automated UTCP pathways (added in PR #10)

Setup and Settings now distinguish college residence from **full UTCP enrolment**. Tembusu, CAPT and RC4 are offered from the supported AY2023 intake; Acacia starts at AY2025. The selection, full/residence route, Acacia APC route and engagement confirmation persist in plans, backups, sharing and device sync.

The following published ordinary single-degree pathways are automated: Computing, CHS, CDE Engineering, and Business/Accountancy/Real Estate (the AY2023 aggregate GE block and AY2024+ separate GE targets). A 16-unit UTCP block replaces the four home pillars or the applicable common-curriculum courses. The degree total stays unchanged; credits already waived by XDPs are balanced through UE, never counted twice.

| Rule | Automation |
| --- | --- |
| All four colleges | One college-specific Junior Seminar, one UTW1001 Ideas & Exposition course, two distinct college-specific Senior Seminars including a UTS Singapore Studies seminar. Advanced level-3000 college courses do not substitute for this block. |
| Fifth course | An approved home-faculty Data/Digital Literacy course. Arbitrary courses manually tagged with that category do not clear it. |
| CAPT | Co-curricular Community Engagement must be confirmed complete in Settings; course grades alone cannot prove it. |
| Tembusu / Acacia | Confirm the required C&E Senior Seminar component in Settings. The course code alone does not establish its approved C&E designation for every offering. |
| CHS | Replace Writing, Communities & Engagement and the existing Interdisciplinary I/II group. Other common requirements remain. PPE's Singapore Studies mapping is accounted for separately; pre-existing XDP waivers are not awarded twice. |
| CDE Engineering | Replace ES2631 and CDE2501 through the UTCP block. Where the home framework still prescribes IE2141, RC4 replaces it and restores 4 UE units. The current in-flight CDE frameworks already use the additional-technical-course requirement instead, so they retain those technical units and receive no second IE2141 waiver. |
| Computing | The published one-UTW ES2660 waiver applies from AY2026/27. Earlier cohorts retain ES2660 pending an individual faculty-approved substitution. |
| Acacia | Add a fifth Digital Literacy requirement. UTC2851 replaces prescribed programming through the published equivalence; where the programme permits the non-programming list, UTC2852 is also offered. Business retains compulsory DAO1704. Approved programming-APC students select the APC route and use home-faculty Data Literacy as their fifth course instead. |

Completion is shown separately from planned units on Degree and in the compulsory-requirements list. Failed courses, duplicate codes, courses from another college, missing fifth courses and unconfirmed engagement cannot complete the UTCP block. Programme switches re-file courses and regenerate spaces while retaining results and semesters, with normal Undo support.

### Reduced, residence-only and tailored programmes

Residence alone, partial/short stays, professional degrees (Law, Medicine, Dentistry, Nursing, Pharmacy, Music), Architecture/Industrial Design/Landscape Architecture and double degrees do not receive the ordinary full-block overlay. Their official arrangements can be enrichment, UE or individually tailored mappings. The UI explicitly labels this route and does not silently grant exemptions. Exit mappings after leaving UTCP still require faculty approval; changing the selection back restores the home curriculum.

### Additional sources checked for this implementation

- [CAPT UTCP curriculum](https://capt.nus.edu.sg/current-students/utcp): exact 4+1 structure and the co-curricular CE condition.
- [Tembusu Senior Seminars](https://tembusu.nus.edu.sg/education/senior-seminars/): at least one C&E-designated Senior Seminar, applicable from AY2023/24.
- [Acacia FAQ](https://acacia.nus.edu.sg/curriculum-faq/): fifth-course/APC routes, programming equivalence, CHS five-course mapping and CDE/SoC writing substitutions.
- [Registrar approved GE list](https://www.nus.edu.sg/registrar/academic-information-policies/undergraduate-students/general-education/list-of-courses-approved-under-the-ge-pillars): UTC2851 equivalence from AY2025/26; UTC2851/2852 and CHS List A/B restrictions.
- [CHS pre-allocation and special-programme exemptions](https://fass.nus.edu.sg/current-students/academic-matters/chs-common-curriculum/): preserve the non-exempt common curriculum and distinguish XDP waivers.
- [PPE UTCP requirements](https://chs.nus.edu.sg/wp-content/uploads/2021/07/PPE-XDP-Spec-Prog-Grad-Requirements-210723-1.pdf): PPE already waives Interdisciplinary I/II; the UTCP mapping covers Writing, C&E and Singapore Studies.
- [CDE E-Scholars schedules](https://cde.nus.edu.sg/descholars/academics/recommended-schedules-for-e-scholars/), [CDE AY2025 common curriculum](https://nus.atlassian.net/wiki/spaces/CDE/pages/630653320/AY2025%2B26%2BCohort%2Bonwards%2B-%2BCDE%2BCommon%2BCurriculum) and [official AY2024 MSE schedule with updated UTCP substitutions](https://cde.nus.edu.sg/edic/wp-content/uploads/sites/37/2025/07/MSE-with-iDP-second-major-cohort-2024-updated-July-2025.pdf): ES2631/CDE2501 replacement and older RC4 IE2141/UE distinction.

NUS College is a separate programme and continues to use `config/nus-college.json`.
