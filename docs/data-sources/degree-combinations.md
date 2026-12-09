# Degree-combination selector research

Researched 7 December 2026. Machine-readable catalogue: `config/additional-programmes.json`.

## Catalogue and interpretation

The [Registrar second-major list](https://www.nus.edu.sg/registrar/academic-information-policies/undergraduate-students/special-programmes/double-major-programmes) supplies actual second-major names, including restricted programmes and named music pathways. A second major is a non-Honours component of one degree; a primary honours curriculum is not its requirements. The [Registrar minor list](https://www.nus.edu.sg/registrar/academic-information-policies/undergraduate-students/special-programmes/minor-programmes) supplies current minor names and open/restricted classifications. Jointly hosted entries appearing twice are deduplicated. The catalogue has 64 second-major selector entries and 100 minors, including a faculty-listed BAIS minor absent from the Registrar table.

Current catalogue availability is not historical-cohort certification. The minor list is explicitly effective Semester 2 AY2026/27. Academic-year introductions (for example Criminal Justice) use `availableFromYear` and notes, not an invented restriction to new admission cohorts. Explicit admission-cohort labels use `startYear`/`endYear`. Current China Studies listings include different FASS/NUSC routes; partner substitution rules remain manual.

For admissions from AY2019/20, the Registrar gives generic minima of 40 units for second majors and 20 for minors. These are stored as `minimumUnits`, not automatically asserted as every programme's exact required units. Overlap ceilings, distinct-course rules, residency, application/continuation grades and host-programme exceptions require confirmation. A planner selection does not constitute EduRec declaration or faculty admission.

## Detailed curriculum coverage

Thirteen entries have directly sourced partial curriculum versions. Others intentionally have `versions: []`; users need the source-linked programme curriculum/manual editor, not a made-up course list.

| Entry | Evidence and conditions |
| --- | --- |
| Second Major Computer Science | [SoC curriculum](https://www.comp.nus.edu.sg/programmes/ug/major/cs-secmajor/): prescribed foundation and elective choice, plus advanced elective basket. Admission and continuation grades apply; core-course equivalents and the EE2028+EE2026 two-course replacement need checking. |
| Minor Computer Science | [SoC curriculum](https://www.comp.nus.edu.sg/programmes/ug/minorc/cs-minor/): programming option plus Category II/III choices. Equivalent course variants fill one subject slot; they must not be counted as independent categories. |
| Second Major Statistics | [Cohort 2021 onward PDF](https://www.stat.nus.edu.sg/wp-content/uploads/sites/8/2026/07/ST2MJ-AY21-22-after_updated-July-2026.pdf): 40–42-unit route, exact fixed choices plus calculus/advanced baskets. Engineering-only 2-unit alternatives affect credit totals. |
| Minor Statistics | [Cohort 2021 onward PDF](https://www.stat.nus.edu.sg/wp-content/uploads/sites/8/2026/07/STMIN-AY21-22-after_updated-July-2026.pdf): fixed statistical choices and approved calculus/advanced requirements. MA1511 AND MA1512 is a two-course alternative and remains manual. |
| Second Major Mathematics | [Cohort 2021 onward PDF](https://www.math.nus.edu.sg/wp-content/uploads/sites/4/2026/07/MA2_2122_14102025.pdf): fixed course groups and eligible lower/upper baskets; total 40–44 units. [Department restrictions](https://www.math.nus.edu.sg/ug/majmin/secmajors/ma2/) cover primary Maths, DSA/DSAAI and Maths minor. |
| Minor Mathematics | [Cohort 2021 onward PDF](https://www.math.nus.edu.sg/wp-content/uploads/sites/4/2026/07/MAmin_2122_14102025.pdf): 20–23-unit group/basket requirements are recorded as guidance, not a flattened list that might count two equivalent variants as separate subjects. |
| Second Major Economics | [Cohort 2021 onward rules](https://fass.nus.edu.sg/ecs/academic-year-2021-22-and-after-2/): named core plus electives; mathematical/statistical preclusions can require replacement electives rather than awarded credit. |
| Minor Economics | [Cohort 2021 onward rules](https://fass.nus.edu.sg/ecs/students-matriculated-in-academic-year-2021-22-minor-in-econs/): foundation/intermediate choices with distinct waiver and recognised-course rules. BSP1703 waiver does not count its units toward the minor. |
| Second Major and Minor Management | [Current non-BBA curriculum](https://bba.nus.edu.sg/second-major-minors-for-non-bba-students/): foundation and upper-level selections differ by programme, with area and level limits. Equivalent variants fill one subject. Restricted, for non-BBA students. |
| Minor Information Security | [Cohort 2021 onward structure](https://www.comp.nus.edu.sg/programmes/ug/minorc/isc-minor/): CS2040/C and CS2107 plus electives; programming is an entry prerequisite outside the 20-unit structure. The page retains an older 24-unit sentence, so its explicit newer table is used with a visible discrepancy note. |
| Minor Information Systems | [IS minor](https://www.comp.nus.edu.sg/programmes/ug/minorc/is-minor/): explicitly for admission cohorts 2021–2024; older core plus approved elective choices. |
| Minor Business Artificial Intelligence Systems | [BAIS minor](https://www.comp.nus.edu.sg/programmes/ug/minorc/minor-in-bais/): admission cohort 2025 onward; CS2030, IS2108 and IS2109 plus eligible electives and entry conditions. This faculty listing supplements the Registrar table. |

## Eligibility and overlaps

Known exclusions are encoded as `excludedPrimaryIds` with a direct `eligibilitySource`. They are **not exhaustive**: cross-component restrictions, transfers, admission routes and individual exceptions are not a complete admission engine.

- Current [CS second-major page](https://www.comp.nus.edu.sg/programmes/ug/major/cs-secmajor/) excludes SoC and CDE students, similar computing programmes and Geospatial Intelligence. Previously admitted older students may have different treatment.
- [CS minor](https://www.comp.nus.edu.sg/programmes/ug/minorc/cs-minor/), [Information Security minor](https://www.comp.nus.edu.sg/programmes/ug/minorc/isc-minor/), [IS minor](https://www.comp.nus.edu.sg/programmes/ug/minorc/is-minor/) and [BAIS minor](https://www.comp.nus.edu.sg/programmes/ug/minorc/minor-in-bais/) publish exclusions, including BAIS primary students. InfoSec explicitly excludes Business Analytics from cohort 2024 onward. BAIS minor also precludes specified AI minors.
- [SoC's other-minor table](https://www.comp.nus.edu.sg/programmes/ug/minoro/) is a direct-admission combinations table, not proof that an omitted combination is universally impossible. Its positive options must not be inverted into blanket negative eligibility rules.
- Maths/Statistics and Economics rules have additional same-discipline and recognised-course restrictions. These are retained in the source-linked notes. Management excludes BBA students under its non-BBA route.

`primaryProgrammeIds` identifies matching home majors for duplicate-selection warnings, including home aliases resolved by the application. It is a matching aid, not an assertion of university-wide preclusion. Course list matches and unit totals alone cannot establish approved double counting or full programme completion.
