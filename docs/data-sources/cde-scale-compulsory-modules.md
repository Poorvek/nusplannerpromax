# CDE and SCALE compulsory-course research

Checked 7 December 2026. Machine-readable companion: `config/course-research/cde-scale.json`.

## Scope and interpretation

The data records actual named compulsory courses and explicit alternatives from official NUS curriculum tables. It is a partial checklist, not a certified full graduation audit. No complete elective basket is asserted to be compulsory. All versions retain `coverage: "partial"` because exemptions, cohort substitutions, track requirements and credit-allocation rules still need review.

`verifiedCohorts` identifies admission cohorts supported by dated or explicitly applicable official curriculum evidence. A version may remain a planning baseline after its verified cohorts; that does not verify future requirements. Empty verified cohorts means the exact admission cohort is not established.

CDE common named engineering pillars are included through `includes: ["cde-common"]`. Architecture, Industrial Design and Landscape Architecture have their own named common requirements. CEG 2025/26 records may be supplied separately in the Computing research bundle.

## Cohort-sensitive findings

- CDE changed common/major units from 60/60 to 40/80 for 2025 entrants. The 2024 BEng cohort also has extra technical-course requirements. The official [CDE curriculum notice](https://cde.nus.edu.sg/undergraduate/curriculum-structure/) specifies three extra courses for the four-year 2024 route and two for the three-year route; ISE retains IE2141 with its own reduced extra-course count. Design degrees are exempt from this BEng change.
- Historical iDP second-major schedules preserve primary-major course tables. Only those primary-major courses were used; optional iDP replacement projects were excluded. Where available, minor schedules independently establish the ordinary integrated project. An iDP substitution must not become a universal requirement.
- Chemical Engineering 2024 uses CN2106/CN3103; the dated 2025 and 2026 tables use CN2109/CN2110/CN2111/CN3105/CN3106.
- Electrical Engineering 2024 requires EE2026 **or** EE2028; from 2025 both courses and EE3033 appear in the compulsory major table.
- Mechanical Engineering changes gateways from ME1102/ME2104 to ME1103/ME2105 in 2025. ME2116 and ME3123 apply to 2025+ entrants and are offered from AY2026/27.
- MSE has separate 2024, 2025 and 2026 department PDFs; the 2026 table changes MLE3103 to MLE4103 and replaces MLE3111A/MLE3112 with MLE4112.
- BME 2026 explicitly permits BN3101A/BN3101B in the primary-major design requirement.
- Architecture Year 4 specialisation and internship are optional pathways. The data does not force those courses on students taking the non-specialisation unrestricted-elective route. Landscape Architecture likewise has Year 4 track choices.

## Evidence and coverage by programme

### cde-biomedical-engineering

- Baseline 2024: 18 named compulsory groups; verified admission cohorts: 2024/25.
  - [Official 2024 BME primary-major course table](https://cde.nus.edu.sg/edic/wp-content/uploads/sites/37/2025/07/BME-with-iDP-second-major-cohort-2024-updated-July-2025.pdf)
  - [Official 2024 standard integrated project in iDP minor table](https://cde.nus.edu.sg/edic/wp-content/uploads/sites/37/2025/07/BME-with-iDP-minor-cohort-2024-updated-July-2025.pdf)
- Baseline 2025: 22 named compulsory groups; verified admission cohorts: 2025/26.
  - [BME requirements AY2025/26 onward](https://cde.nus.edu.sg/bme/wp-content/uploads/sites/8/2025/05/BME-requirements-2025-2026.pdf)
- Baseline 2026: 22 named compulsory groups; verified admission cohorts: 2026/27.
  - [Official 2026 BME primary-major table and design-project equivalence](https://cde.nus.edu.sg/edic/wp-content/uploads/sites/37/2026/10/BME-with-iDP-minor-cohort-2026-updated-Oct-2026.pdf)

### cde-chemical-engineering

- Baseline 2024: 21 named compulsory groups; verified admission cohorts: 2024/25.
  - [Official 2024 CHE primary-major course table](https://cde.nus.edu.sg/edic/wp-content/uploads/sites/37/2025/07/CHE-with-iDP-second-major-cohort-2024-updated-July-2025.pdf)
  - [Official 2024 standard integrated project in iDP minor table](https://cde.nus.edu.sg/edic/wp-content/uploads/sites/37/2025/07/CHE-with-iDP-minor-cohort-2024-updated-July-2025.pdf)
- Baseline 2025: 24 named compulsory groups; verified admission cohorts: 2025/26.
  - [ChE official 2025 primary-major curriculum in minor schedule](https://cde.nus.edu.sg/edic/wp-content/uploads/sites/37/2025/07/CHE-with-iDP-minor-cohort-2025.pdf)
- Baseline 2026: 24 named compulsory groups; verified admission cohorts: 2026/27.
  - [ChE official AY2026/27 direct-entry curriculum](https://cde.nus.edu.sg/chbe/wp-content/uploads/sites/5/2026/07/Direct-Entry-Students_AY2026-2027-Cohort.pdf)

### cde-civil-engineering

- Baseline 2024: 22 named compulsory groups; verified admission cohorts: 2024/25.
  - [Official 2024 CVE primary-major course table](https://cde.nus.edu.sg/edic/wp-content/uploads/sites/37/2025/07/CVE-with-iDP-second-major-cohort-2024-updated-July-2025.pdf)
  - [Official 2024 standard integrated project in minor schedule](https://cde.nus.edu.sg/edic/wp-content/uploads/sites/37/2025/07/CVE-with-iDP-minor-cohort-2024-updated-July-2025.pdf)
- Baseline 2025: 25 named compulsory groups; verified admission cohorts: 2025/26, 2026/27.
  - [Civil Engineering requirements from cohort AY2025/26](https://cde.nus.edu.sg/cee/undergraduate/beng-civil/courses/)

### cde-computer-engineering

- Baseline 2024: 21 named compulsory groups; verified admission cohorts: 2024/25.
  - [Official CEG 2024 cohort primary-major course table (iDP schedule)](https://cde.nus.edu.sg/edic/wp-content/uploads/sites/37/2025/07/CEG-with-iDP-second-major-cohort-2024-updated-July-2025.pdf)
  - [Standard integrated project in official minor schedule](https://cde.nus.edu.sg/edic/wp-content/uploads/sites/37/2025/07/CEG-with-iDP-minor-cohort-2024-updated-July-2025.pdf)

### cde-electrical-engineering

- Baseline 2024: 18 named compulsory groups; verified admission cohorts: 2024/25.
  - [Official EE 2024 cohort primary-major course table (iDP schedule)](https://cde.nus.edu.sg/edic/wp-content/uploads/sites/37/2025/07/EE-with-iDP-second-major-cohort-2024-updated-July-2025.pdf)
  - [Standard integrated project in official minor schedule](https://cde.nus.edu.sg/edic/wp-content/uploads/sites/37/2025/07/EE-with-iDP-minor-cohort-2024-updated-July-2025.pdf)
- Baseline 2025: 20 named compulsory groups; verified admission cohorts: 2025/26, 2026/27.
  - [EE official 2025/26 onwards curriculum](https://cde.nus.edu.sg/ece/undergraduate/electrical-engineering/ee-curriculum-structure-ay2025-26/)

### cde-engineering-science

- Baseline 2024: 20 named compulsory groups; verified admission cohorts: 2024/25.
  - [ESP published 2021–2024 cohort curriculum](https://cde.nus.edu.sg/esp/undergraduate/b-eng-engineering-science/curriculum-structure/)
- Baseline 2025: 23 named compulsory groups; verified admission cohorts: 2025/26, 2026/27.
  - [ESP published 2025 cohort onwards curriculum](https://cde.nus.edu.sg/esp/undergraduate/b-eng-engineering-science/curriculum-structure/)

### cde-environmental-sustainability-engineering

- Baseline 2024: 19 named compulsory groups; verified admission cohorts: 2024/25.
  - [Official ESE 2024 cohort primary-major course table (iDP schedule)](https://cde.nus.edu.sg/edic/wp-content/uploads/sites/37/2025/07/ESE-with-iDP-second-major-cohort-2024-updated-July-2025.pdf)
  - [Official 2024 standard integrated project in minor schedule](https://cde.nus.edu.sg/edic/wp-content/uploads/sites/37/2025/07/ESE-with-iDP-minor-cohort-2024-updated-July-2025.pdf)
- Baseline 2025: 22 named compulsory groups; verified admission cohorts: 2025/26, 2026/27.
  - [ESE official new degree requirements 2025 onwards](https://cde.nus.edu.sg/cee/wp-content/uploads/sites/7/2025/03/ESEDegreeRequirementsAY2025_26-Feb.pdf)
  - [ESE 2025 primary-major table](https://cde.nus.edu.sg/edic/wp-content/uploads/sites/37/2025/07/ESE-with-iDP-minor-cohort-2025.pdf)

### cde-industrial-systems-engineering

- Baseline 2024: 18 named compulsory groups; verified admission cohorts: 2024/25.
  - [Official 2024 ISE primary-major course table](https://cde.nus.edu.sg/edic/wp-content/uploads/sites/37/2025/07/ISE-with-iDP-second-major-cohort-2024-updated-July-2025.pdf)
  - [Official 2024 standard integrated project in minor schedule](https://cde.nus.edu.sg/edic/wp-content/uploads/sites/37/2025/07/ISE-with-iDP-minor-cohort-2024-updated-July-2025.pdf)
- Baseline 2025: 18 named compulsory groups; verified admission cohorts: 2025/26.
  - [ISE cohort requirements](https://cde.nus.edu.sg/isem/wp-content/uploads/sites/12/2025/02/AY2025-26-ISE-Curriculum-_Nov2026.pdf)
- Baseline 2026: 18 named compulsory groups; verified admission cohorts: 2026/27.
  - [ISE cohort requirements](https://cde.nus.edu.sg/isem/wp-content/uploads/sites/12/2026/06/AY2026-27-ISE-Curriculum_v3.pdf)

### cde-infrastructure-project-management

- Baseline 2024: 21 named compulsory groups; verified admission cohorts: 2024/25.
  - [Official IPM 2024 cohort primary-major course table (iDP schedule)](https://cde.nus.edu.sg/edic/wp-content/uploads/sites/37/2025/07/IPM-with-iDP-second-major-cohort-2024-updated-July-2025.pdf)
  - [IPM official 2024 curriculum and in-flight substitutions](https://cde.nus.edu.sg/dbe/wp-content/uploads/sites/26/2025/06/Curriculum-Structure_AY2024-25_VJune2025_2.pdf)
- Baseline 2025: 24 named compulsory groups; verified admission cohorts: 2025/26, 2026/27.
  - [IPM 2025 intake and after official requirements](https://cde.nus.edu.sg/dbe/wp-content/uploads/sites/26/2026/07/ProgrammeStructure_AY2025_VJul2026.pdf)

### cde-materials-science-engineering

- Baseline 2024: 21 named compulsory groups; verified admission cohorts: 2024/25.
  - [MSE official cohort requirements](https://cde.nus.edu.sg/mse/wp-content/uploads/sites/4/2026/08/Matriculated_fm_AY2122.pdf)
- Baseline 2025: 24 named compulsory groups; verified admission cohorts: 2025/26.
  - [MSE official cohort requirements](https://cde.nus.edu.sg/mse/wp-content/uploads/sites/4/2026/08/Matriculated_fm_AY2526.pdf)
- Baseline 2026: 23 named compulsory groups; verified admission cohorts: 2026/27.
  - [MSE official cohort requirements](https://cde.nus.edu.sg/mse/wp-content/uploads/sites/4/2026/08/Matriculated_fm_AY2627.pdf)

### cde-mechanical-engineering

- Baseline 2024: 19 named compulsory groups; verified admission cohorts: 2024/25.
  - [Official ME 2024 cohort primary-major course table (iDP schedule)](https://cde.nus.edu.sg/edic/wp-content/uploads/sites/37/2025/07/ME-with-iDP-second-major-cohort-2024-updated-July-2025.pdf)
  - [Official standard capstone in minor schedule](https://cde.nus.edu.sg/edic/wp-content/uploads/sites/37/2025/07/ME-with-iDP-minor-cohort-2024-updated-July-2025.pdf)
- Baseline 2025: 20 named compulsory groups; verified admission cohorts: 2025/26, 2026/27.
  - [ME official 2025 major course table](https://cde.nus.edu.sg/edic/wp-content/uploads/sites/37/2025/07/ME-with-iDP-minor-cohort-2025.pdf)
  - [ME department course list and cohort-specific renaming](https://cde.nus.edu.sg/me/undergraduate/beng-me/courses/)
  - [ME official standard sample schedule 2025 onwards](https://cde.nus.edu.sg/me/wp-content/uploads/sites/11/2026/03/Sample-Schedule-for-Mechanical-Engineering-Students-from-AY2025-26-Onwards.pdf)

### cde-rmi

- Baseline 2025: 20 named compulsory groups; verified admission cohorts: 2025/26, 2026/27.
  - [RMI official major requirements](https://cde.nus.edu.sg/me/undergraduate/beng-rmi/courses/)
  - [Official RB core course prerequisite details (2 July 2026)](https://cde.nus.edu.sg/me/wp-content/uploads/sites/11/2026/07/RB-Courses-Details-Core-20260702.pdf)

### cde-architecture

- Baseline 2024: 21 named compulsory groups; verified admission cohorts: 2024/25.
  - [Architecture official cohort curriculum](https://cde.nus.edu.sg/arch/programmes/bachelor-of-arts-in-architecture/curriculum/)
- Baseline 2025: 21 named compulsory groups; verified admission cohorts: 2025/26.
  - [Architecture official cohort curriculum](https://cde.nus.edu.sg/arch/programmes/bachelor-of-arts-in-architecture/curriculum/)
- Baseline 2026: 21 named compulsory groups; verified admission cohorts: 2026/27.
  - [Architecture official cohort curriculum](https://cde.nus.edu.sg/arch/programmes/bachelor-of-arts-in-architecture/curriculum/)

### cde-industrial-design

- Baseline 2024: 30 named compulsory groups; verified admission cohorts: 2024/25.
  - [DID official AY2024/25 curriculum](https://cde.nus.edu.sg/did/wp-content/uploads/sites/27/2024/06/DID-Curriculum-AY2425.pdf)
- Baseline 2025: 30 named compulsory groups; verified admission cohorts: 2025/26, 2026/27.
  - [Official 2025 ID primary-major table in minor schedule](https://cde.nus.edu.sg/edic/wp-content/uploads/sites/37/2025/07/IDS-with-iDP-minor-cohort-2025.pdf)
  - [Department curriculum selector explicitly applies AY2025 onwards to AY2026 freshmen](https://cde.nus.edu.sg/dd/undergraduate/curriculum-and-programme-structure/)
  - [Official AY2025 onwards ID curriculum sheet](https://cde.nus.edu.sg/did/wp-content/uploads/sites/27/2026/05/AY2526-DID-Curriculum-Structure.pdf)

### cde-landscape-architecture

- Baseline 2024: 18 named compulsory groups; verified admission cohorts: 2024/25.
  - [BLA official 2024/25 and before curriculum](https://cde.nus.edu.sg/arch/programmes/bachelor-of-landscape-architecture/curriculum/)
- Baseline 2025: 20 named compulsory groups; verified admission cohorts: 2025/26, 2026/27.
  - [BLA official 2025/26 onwards curriculum](https://cde.nus.edu.sg/arch/programmes/bachelor-of-landscape-architecture/curriculum/)

### scale-bit

- Baseline 2024: 14 named compulsory groups; verified admission cohorts: 2024/25.
  - [NUS Bulletin AY202425 SCALE undergraduate curriculum](https://www.nus.edu.sg/nusbulletin/ay202425/programmes/school-of-continuing-lifelong-education/undergraduate-education/)
- Baseline 2025: 14 named compulsory groups; verified admission cohorts: 2025/26.
  - [NUS Bulletin AY202526 SCALE undergraduate curriculum](https://www.nus.edu.sg/nusbulletin/ay202526/programmes/school-of-continuing-lifelong-education/undergraduate-education/)
- Baseline 2026: 14 named compulsory groups; verified admission cohorts: 2026/27.
  - [SCALE Bulletin AY2026/27](https://www.nus.edu.sg/nusbulletin/ay202627/programmes/school-of-continuing-lifelong-education/undergraduate-education/)

### scale-btech-chemical-engineering

- Baseline 2024: 0 named compulsory groups; verified admission cohorts: not cohort-verified.
  - [NUS Bulletin AY2024/25 SCALE engineering structure](https://www.nus.edu.sg/nusbulletin/ay202425/programmes/school-of-continuing-lifelong-education/undergraduate-education/)
  - [SCALE current chemical-engineering degree requirements (page updated October 2026; cohort not specified)](https://scale.nus.edu.sg/programmes/undergraduate-programmes/btech-engineering/btech-chemical-engineering)
- Baseline 2026: 18 named compulsory groups; verified admission cohorts: not cohort-verified.
  - [SCALE current chemical-engineering degree requirements (page updated October 2026; cohort not specified)](https://scale.nus.edu.sg/programmes/undergraduate-programmes/btech-engineering/btech-chemical-engineering)

### scale-btech-civil-engineering

- Baseline 2024: 0 named compulsory groups; verified admission cohorts: not cohort-verified.
  - [NUS Bulletin AY2024/25 SCALE engineering structure](https://www.nus.edu.sg/nusbulletin/ay202425/programmes/school-of-continuing-lifelong-education/undergraduate-education/)
  - [SCALE current civil-engineering degree requirements (page updated October 2026; cohort not specified)](https://scale.nus.edu.sg/programmes/undergraduate-programmes/btech-engineering/btech-civil-engineering)
- Baseline 2026: 20 named compulsory groups; verified admission cohorts: not cohort-verified.
  - [SCALE current civil-engineering degree requirements (page updated October 2026; cohort not specified)](https://scale.nus.edu.sg/programmes/undergraduate-programmes/btech-engineering/btech-civil-engineering)

### scale-btech-electronics-engineering

- Baseline 2024: 0 named compulsory groups; verified admission cohorts: not cohort-verified.
  - [NUS Bulletin AY2024/25 SCALE engineering structure](https://www.nus.edu.sg/nusbulletin/ay202425/programmes/school-of-continuing-lifelong-education/undergraduate-education/)
  - [SCALE current electronics-engineering degree requirements (page updated October 2026; cohort not specified)](https://scale.nus.edu.sg/programmes/undergraduate-programmes/btech-engineering/btech-electronics-engineering)
- Baseline 2026: 15 named compulsory groups; verified admission cohorts: not cohort-verified.
  - [SCALE current electronics-engineering degree requirements (page updated October 2026; cohort not specified)](https://scale.nus.edu.sg/programmes/undergraduate-programmes/btech-engineering/btech-electronics-engineering)

### scale-btech-industrial-management-engineering

- Baseline 2024: 0 named compulsory groups; verified admission cohorts: not cohort-verified.
  - [NUS Bulletin AY2024/25 SCALE engineering structure](https://www.nus.edu.sg/nusbulletin/ay202425/programmes/school-of-continuing-lifelong-education/undergraduate-education/)
  - [SCALE current industrial-management-engineering degree requirements (page updated October 2026; cohort not specified)](https://scale.nus.edu.sg/programmes/undergraduate-programmes/btech-engineering/btech-industrial-management-engineering)
- Baseline 2026: 16 named compulsory groups; verified admission cohorts: not cohort-verified.
  - [SCALE current industrial-management-engineering degree requirements (page updated October 2026; cohort not specified)](https://scale.nus.edu.sg/programmes/undergraduate-programmes/btech-engineering/btech-industrial-management-engineering)

### scale-btech-mechanical-engineering

- Baseline 2024: 0 named compulsory groups; verified admission cohorts: not cohort-verified.
  - [NUS Bulletin AY2024/25 SCALE engineering structure](https://www.nus.edu.sg/nusbulletin/ay202425/programmes/school-of-continuing-lifelong-education/undergraduate-education/)
  - [SCALE current mechanical-engineering degree requirements (page updated October 2026; cohort not specified)](https://scale.nus.edu.sg/programmes/undergraduate-programmes/btech-engineering/btech-mechanical-engineering)
- Baseline 2026: 17 named compulsory groups; verified admission cohorts: not cohort-verified.
  - [SCALE current mechanical-engineering degree requirements (page updated October 2026; cohort not specified)](https://scale.nus.edu.sg/programmes/undergraduate-programmes/btech-engineering/btech-mechanical-engineering)

### scale-btech-supply-chain-management

- Baseline 2024: 0 named compulsory groups; verified admission cohorts: not cohort-verified.
  - [NUS Bulletin AY2024/25 SCALE engineering structure](https://www.nus.edu.sg/nusbulletin/ay202425/programmes/school-of-continuing-lifelong-education/undergraduate-education/)
  - [SCALE current supply-chain-management degree requirements (page updated October 2026; cohort not specified)](https://scale.nus.edu.sg/programmes/undergraduate-programmes/btech-engineering/btech-supply-chain-management)
- Baseline 2026: 17 named compulsory groups; verified admission cohorts: not cohort-verified.
  - [SCALE current supply-chain-management degree requirements (page updated October 2026; cohort not specified)](https://scale.nus.edu.sg/programmes/undergraduate-programmes/btech-engineering/btech-supply-chain-management)

### scale-btech-business-analytics

- Baseline 2024: 19 named compulsory groups; verified admission cohorts: 2024/25.
  - [NUS Bulletin AY2024/25 SCALE Business Analytics essential courses](https://www.nus.edu.sg/nusbulletin/ay202425/programmes/school-of-continuing-lifelong-education/undergraduate-education/)

### scale-btech-cybersecurity

- Baseline 2024: 21 named compulsory groups; verified admission cohorts: 2024/25.
  - [NUS Bulletin AY2024/25 SCALE Cybersecurity essential courses](https://www.nus.edu.sg/nusbulletin/ay202425/programmes/school-of-continuing-lifelong-education/undergraduate-education/)

### scale-btech-software-engineering

- Baseline 2024: 21 named compulsory groups; verified admission cohorts: 2024/25.
  - [NUS Bulletin AY2024/25 SCALE Software Engineering essential courses](https://www.nus.edu.sg/nusbulletin/ay202425/programmes/school-of-continuing-lifelong-education/undergraduate-education/)

### cde-common

- Baseline 2024: 4 named compulsory groups; verified admission cohorts: 2024/25.
  - [Official CDE 2024 cohort updated schedule](https://cde.nus.edu.sg/edic/wp-content/uploads/sites/37/2025/07/EE-with-iDP-second-major-cohort-2024-updated-July-2025.pdf)
- Baseline 2025: 4 named compulsory groups; verified admission cohorts: 2025/26, 2026/27.
  - [CDE common curriculum](https://cde.nus.edu.sg/undergraduate/curriculum-structure/)

## Exact remaining gaps

- Six SCALE BTech engineering degrees: public current programme pages provide essential course codes, but do not certify their applicability to 2024 or 2025 entrants. The dated 2024/25 and 2025/26 Bulletins link to those changing pages. Explicit 2024–2025 records therefore contain no invented compulsory codes and point to the cohort-specific SCALE student portal. Current published lists are saved as an unverified 2026 baseline.
- SCALE legacy BTech Business Analytics/Cybersecurity/Software Engineering have dated 2024 essential lists. They are historical programmes, not new 2025+ intake options.
- Ordinary BME 2024 design-project options and some other programme-specific approved alternatives remain manual. Full elective baskets, minimum-level/grade requirements, advanced placement, double-degree variants and residential-college substitutions are not exhaustively encoded.
- Some default GE courses have approved alternatives. The data notes this; a red checklist item is not evidence that a student with an approved substitution cannot graduate.
- RMI is new in 2025. Its official July 2026 RB course PDF supplies nine course-prerequisite records. The dissertation PDF and major table differ in their printed units, so registration components and Stage 4 standing are flagged for manual checking.

## Prerequisite provenance

Most prerequisite records are intentionally absent here: the parent integration retrieves dated NUSMods service records after the official NUS CourseReg information page directs students to NUSMods. Missing records mean unknown, never no prerequisite. Direct NUS department prerequisite evidence is included for RB1101/RB2101/RB2202/RB2203/RB2301/RB2302/RB3301/RB3302/RB3303. Offering semesters are left empty when not stated. The official RB prerequisite-column dash is the evidence for an empty course-prerequisite list.

## Verification

Validated JSON parsing, unique programme/version identifiers and required-group identifiers, nonempty source URLs, exact code syntax and includes targets. No personal plan data was used.

## Final standard-CEG correction

The [standard 2021–2024 CEG curriculum](https://ceg.nus.edu.sg/curriculum/progreqay21/) replaces the indirect iDP transcription for 2024. It specifies CG1111A, internship and capstone/FYP alternatives. Its continuing-cohort technical-course update and admission-route-dependent replacements are explicit manual checks. The 2025/26 and 2026/27 lists are in `computing-business.json`, sourced from the standard newer CEG curriculum, with no generic CDE common-bundle inheritance.
