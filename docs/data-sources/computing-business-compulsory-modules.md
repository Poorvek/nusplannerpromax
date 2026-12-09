# Compulsory course research: Computing and Business

Researched 7 December 2026. The companion `config/course-research/computing-business.json` records exact compulsory courses, approved code alternatives, source links and cohort versions. Prerequisite objects are intentionally empty here: the main integration separately collects the CourseReg-designated NUSMods catalogue, preserves raw eligibility text and distinguishes parsed prerequisites from unknown conditions.

`coverage: partial` means the course list is useful but is not a complete graduation audit. GE baskets, elective-level constraints, industrial routes, double degrees, residential curricula and conditional prior-course substitutions are kept as explicit manual checks. Elective-pool members are not all inserted as compulsory modules. Course substitutions depending on when a student completed a course remain qualified in notes.

## Computing evidence

| Programme | Cohorts directly checked | Official sources |
| --- | --- | --- |
| Computer Science |2024,2025,2026|[2024](https://www.comp.nus.edu.sg/cug/per-cohort/cs/cs-24-25/),[2025](https://www.comp.nus.edu.sg/cug/per-cohort/cs/cs-25-26/),[2026](https://www.comp.nus.edu.sg/cug/per-cohort/cs/cs-26-27/)|
| Information Security |2024,2025,2026|[2024](https://www.comp.nus.edu.sg/cug/per-cohort/isc/isc-24-25/),[2025](https://www.comp.nus.edu.sg/cug/per-cohort/isc/isc-25-26/),[2026](https://www.comp.nus.edu.sg/cug/per-cohort/isc/isc-26-27/)|
| Business Analytics |2024,2025,2026|[2024](https://www.comp.nus.edu.sg/cug/per-cohort/ba/ba-24-25/),[2025](https://www.comp.nus.edu.sg/cug/per-cohort/ba/ba-25-26/),[2026](https://www.comp.nus.edu.sg/cug/per-cohort/ba/ba-26-27/)|
| Information Systems |2024 legacy pathway|[2024](https://www.comp.nus.edu.sg/cug/per-cohort/is/is-24-25/)|
| Business Artificial Intelligence Systems |2024 opt-in,2025,2026|[2024 opt-in](https://www.comp.nus.edu.sg/cug/per-cohort/bais/bais-24-25/),[2025](https://www.comp.nus.edu.sg/cug/per-cohort/bais/bais-25-26/),[2026](https://www.comp.nus.edu.sg/cug/per-cohort/bais/bais-26-27/)|
| Artificial Intelligence |2025,2026|[2025](https://www.comp.nus.edu.sg/cug/per-cohort/ai/ai-25-26/),[2026](https://www.comp.nus.edu.sg/cug/per-cohort/ai/ai-26-27/)|

Computer Engineering is researched by the Design and Engineering workstream; `soc-ceg` should reuse that bundle. It does not inherit the ordinary40-unit SoC common curriculum.

The `soc-common` pseudo-programme contains only the exact ethics course shared by these non-CEG programmes. Their programming and communication requirements differ and are therefore recorded under the individual programmes. The remaining GE pillars and ID/CD requirements are choices, rather than a made-up universal course list.

Notable differences that must survive integration:

- The2024 IS and opt-in BAIS plans are distinct. IS retains requirements-analysis and second software-engineering courses; BAIS instead has its AI-focused core. The opt-in page explicitly qualifies previously completed programming/calculus equivalents. [IS](https://www.comp.nus.edu.sg/cug/per-cohort/is/is-24-25/),[BAIS opt-in](https://www.comp.nus.edu.sg/cug/per-cohort/bais/bais-24-25/)
- AI 2025 permits a systems/software-engineering choice and names a communication-course equivalent;2026 requires the twinned communication/software-engineering pair. Repeated AI-foundation bullets on the source pages are deduplicated, rather than requiring the same module twice. [AI 2025](https://www.comp.nus.edu.sg/cug/per-cohort/ai/ai-25-26/),[AI 2026](https://www.comp.nus.edu.sg/cug/per-cohort/ai/ai-26-27/)
- InfoSec's capstone/practice requirement contains compound paths.2026 adds a practice-course route and states that IFS4205 will be discontinued from AY 2027/28. The data therefore keeps a manual pathway check instead of a false independent choose-one list. [InfoSec 2026](https://www.comp.nus.edu.sg/cug/per-cohort/isc/isc-26-27/)
- A dissertation or internship is conditional or one of several routes. No single internship module is compulsory for every student. The data lists the route condition, rather than adding every internship choice to the plan. [CS2026](https://www.comp.nus.edu.sg/cug/per-cohort/cs/cs-26-27/),[BZA2026](https://www.comp.nus.edu.sg/cug/per-cohort/ba/ba-26-27/)

## Business evidence

The official BBA site separately publishes [the 2024/25–2025/26 curriculum](https://bba.nus.edu.sg/curriculum-ay2023-2024-for-students-who-switched-ay2024-2025-and-ay2025-2026/) and [the 2026/27 onward curriculum](https://bba.nus.edu.sg/curriculum-ay2026-2027-onwards/). Both identify common Business Environment and Function courses and clearly label compulsory courses separately from elective pools for all nine majors. The JSON has distinct versions for 2024,2025 and2026, plus `biz-common` for shared courses. The undecided-major option imports only that shared set and requires subsequent primary-major selection.

The2026 page changes the two short environment courses to their new four-unit versions, with the spreadsheet course classified under GE Digital Literacy. The earlier page identifies two-unit predecessors and explains the extra-UE treatment when the spreadsheet course meets GEI. These versions must not be mixed by assuming all faculty-common courses are unchanged across cohorts. [2024/25–2025/26](https://bba.nus.edu.sg/curriculum-ay2023-2024-for-students-who-switched-ay2024-2025-and-ay2025-2026/),[2026/27 onward](https://bba.nus.edu.sg/curriculum-ay2026-2027-onwards/)

The shared field-service course is FSP4003, 8 units. The Work Experience and Global Experience Milestones are separately retained as non-course/manual checks. [FSP4003](https://bba.nus.edu.sg/field-service-project-fsp4003/)

Accountancy has a joint/date-sensitive transition: completing both former systems/assurance courses by AY 2025/26 Semester1 exempts the new pair. The JSON uses the current compulsory pair and expressly flags that joint historical exception, rather than accepting independent substitutions without checking the completion date. The incoming2024 Accountancy page directs students to the new Accountancy major structure. [2024 Accountancy entry page](https://bba.nus.edu.sg/incoming-cohort-bbaacc-curriculum-ay2024-2025/),[current compulsory-course table](https://bba.nus.edu.sg/curriculum-ay2026-2027-onwards/)

The standard strategy capstone and leadership course are required across seven business majors; Accountancy and Real Estate have their own compulsory sets and capstones. Consequently those two generic courses are not incorrectly made universal in `biz-common`. Innovation and Entrepreneurship has an approved venture-course alternative with NOC/grading conditions; the conditions remain attached to that requirement. [BBA major tables](https://bba.nus.edu.sg/curriculum-ay2026-2027-onwards/)

## Coverage and future cohorts

Exact programme IDs match `config/catalogue.json`. Each version names the specific matriculation year that was directly verified. A future student can view the latest known rules as a planning reference, but a 2027+ curriculum is not falsely marked verified. Nothing in this dataset claims to certify admissions rights, substitutions, major declaration, experiential milestones or graduation approval.

The required-course lists are for standard single-degree routes. An explicit `manual` record remains visible wherever the one-course-or-code-alternative schema cannot faithfully represent a compound route, an approved elective basket, a temporal exception or a non-course requirement. These records must not be discarded by the UI.

## Computer Engineering update: AY2025/26 and AY2026/27

The standard [CEG programme-requirements page](https://ceg.nus.edu.sg/curriculum/requirements/) explicitly applies to AY2025/26 and later. It supplies the complete prescribed common-course list and the80-unit major list. The companion JSON now adds `cde-computer-engineering` versions2025 and2026, separate from the CDE workstream's2024 data. These versions deliberately do not include `cde-common`: their exact common courses and approved alternatives are already represented. Two GE pillars remain approved-choice checks.

Unlike the older degree structure, the discipline core now explicitly includes the machine-learning, architecture and security courses. The standard source also specifies internship and capstone/FYP alternatives; those are choice rows, with eligibility and actual-credit differences retained in notes. The [industrial attachment page](https://ceg.nus.edu.sg/ia/) confirms that the major requires10 internship units, while CP3880 itself awards12; the excess is not silently counted twice. It also describes approved shorter/combined routes and internship caps.

Arithmetic check for each new version:32 exact common-course units +8 GE-choice units +80 major units +40 UE units =160. Both versions retain partial-audit coverage because approved substitutions and individual route eligibility remain manual.

The official [legacy2021–2024 CEG page](https://ceg.nus.edu.sg/curriculum/progreqay21/) also provides a better standard-degree source than the earlier iDP PDF transcription. It names CG1111A (not CG1111), explicitly allows capstone/FYP and internship alternatives, and describes additional technical-course requirements for in-flight cohorts. The root integration was notified to use this source for the2024 correction.
