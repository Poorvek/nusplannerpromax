# CHS compulsory-course research

Verified against official NUS sources on 7 December 2026. Machine-readable data: `config/course-research/chs.json`. This covers every ordinary FASS/FoS major and CHS cross-disciplinary programme in the local faculty catalogue, excluding the professional Pharmacy degree.

## Interpretation and limits

- `required` contains individually prescribed courses and exact one-of options. It does not turn a course from an open elective list into a universally mandatory course. Remaining unit, level, theme, language-placement and experiential choices are recorded in notes.
- `coverage: complete` means the individually prescribed major core has been transcribed; it does not mean the complete graduation audit can be automated. Open baskets, conditional exemptions, specialisations, double counting, English/subject bridging and residential/NUS College pathways still require review. Shared CHS coverage remains partial.
- Versions use the cohort to select the published curriculum. Some revised official pages apply changes retroactively to existing cohorts; this file follows their current cohort labels rather than assuming the website publication year is the matriculation year. Future cohorts must display latest-known, unverified baseline status.
- `prerequisites` only contains direct official departmental evidence gathered here. An absent entry means unknown, never no prerequisites. The wider app separately uses the NUS-designated NUSMods catalogue snapshot for prerequisite coverage.

## CHS common curriculum

Ordinary CHS degrees include the shared common curriculum through `chs-fass-common` or `chs-fos-common`. These compose `chs-common`. The data identifies fixed courses for Humanities, Social Sciences, Asian Studies, Scientific Inquiry I, Design Thinking, Data Literacy, Writing, Digital Literacy and AI. Scientific Inquiry II, Communities and Engagement and two interdisciplinary courses remain open baskets.

When a degree prescribes a pillar course, that group must replace the generic pillar choice during composition. Examples: Statistics ST1131; DSA/DSAAI DSA1101; DSA/DSAAI CS1010S; DSAAI CS2109HS. A single course cannot add units twice. XDPs have different pillar exemptions and therefore contain their own common courses rather than blindly including ordinary CHS.

The AI selection change starts in academic year 2026/27, including continuing students: FASS uses HS1503/HS1504 and FoS uses HS1501/HS1502 in the normal registration rounds. Earlier approved completions remain valid. Specific programmes and CS2109S pathways have additional restrictions. Historical alternatives remain in 2024/25 cohort bundles because students may already have completed them.

Sources: [FoS 2024 freshmen handbook](https://www.science.nus.edu.sg/wp-content/uploads/2024/07/Information-for-Freshmen-to-Science-Majors-CHS_2410.pdf), [current AI pillar](https://chs.nus.edu.sg/programmes/common-curriculum/artificial-intelligence/), [Registrar approved GE list](https://www.nus.edu.sg/registrar/academic-information-policies/undergraduate-students/general-education/list-of-courses-approved-under-the-ge-pillars).

## Material cohort differences

- CNM adds NM2105 for cohort 2025 onward.
- The 2026 History core adds HY3277. Philosophy, Malay Studies and Psychology publish changed advanced-course minima. Chinese Language/Chinese Studies are replaced by Chinese Languages and Cultures/Chinese Studies (Bilingual), with revised core lists.
- DSA ends as an admission programme after 2025; DSAAI starts in 2026 with a revised calculus, statistics, computing and applied-AI core. Its prescribed CHS pillars are included explicitly.
- DSE has separate 2024/25–2025/26 and 2026/27 core lists, with major targets of 96 and 92 units respectively. Physics adds PC3270 for cohort 2026.
- BES publishes separate 2024/25–2025/26 and 2026/27 documents; both current versions use 40 CHS, 88 major and 32 UE units. The extra Writing pillar from older BES cohorts is not copied into these versions.

## Programme evidence and remaining manual rules

| Programme ID | Cohorts checked | Required groups | Core coverage | Official source |
| --- | --- | ---: | --- | --- |
| `fass-english-language-linguistics` | 2024, 2025, 2026 | 1 | complete | [Curriculum](https://fass.nus.edu.sg/elts/single-major-b-a-honours-in-english-language-and-linguistics/) |
| `fass-english-literature` | 2024, 2025, 2026 | 1 | complete | [Curriculum](https://fass.nus.edu.sg/elts/single-major-b-a-honours-in-english-literature/) |
| `fass-theatre-performance-studies` | 2024, 2025, 2026 | 2 | complete | [Curriculum](https://fass.nus.edu.sg/elts/single-major-b-a-honours-in-theatre-and-performance-studies/) |
| `fass-geography` | 2024, 2025, 2026 | 6 | complete | [Curriculum](https://fass.nus.edu.sg/geog/graduation-requirements-after-ay2021/) |
| `fass-economics` | 2024, 2025, 2026 | 8 | complete | [Curriculum](https://fass.nus.edu.sg/ecs/academic-year-2021-22-and-after/) |
| `fass-sociology` | 2024, 2025, 2026 | 3 | complete | [Curriculum](https://fass.nus.edu.sg/socanth/b-soc-sci-hons-sociology/) |
| `fass-anthropology` | 2024, 2025, 2026 | 3 | complete | [Curriculum](https://fass.nus.edu.sg/socanth/b-soc-sci-hons-anthropology/) |
| `fass-communications-new-media` | 2024 | 5 | complete | [Curriculum](https://fass.nus.edu.sg/cnm/undergraduate-major/) |
| `fass-communications-new-media` | 2025, 2026 | 6 | complete | [Curriculum](https://fass.nus.edu.sg/cnm/undergraduate-major/) |
| `fass-psychology` | 2024, 2025 | 9 | partial | [Curriculum](https://fass.nus.edu.sg/psy/honours-programme/) |
| `fass-psychology` | 2026 | 9 | partial | [Curriculum](https://fass.nus.edu.sg/psy/honours-programme/) |
| `fass-malay-studies` | 2024, 2025 | 2 | complete | [Curriculum](https://fass.nus.edu.sg/mls/honours-programme-and-single-major/) |
| `fass-malay-studies` | 2026 | 2 | complete | [Curriculum](https://fass.nus.edu.sg/mls/honours-programme-and-single-major/) |
| `fass-social-work` | 2024, 2025, 2026 | 11 | complete | [Curriculum](https://fass.nus.edu.sg/swk/entry-graduation-requirement-undergraduate/) |
| `fos-mathematics` | 2024, 2025, 2026 | 8 | complete | [Curriculum](https://www.math.nus.edu.sg/wp-content/uploads/sites/4/2026/06/MA_2122_15062026.pdf) |
| `fos-statistics` | 2024, 2025, 2026 | 8 | complete | [Curriculum](https://www.stat.nus.edu.sg/wp-content/uploads/sites/8/2026/07/STHON-AY21-22-after_updated-July-2026.pdf) |
| `fos-life-sciences` | 2024, 2025, 2026 | 5 | complete | [Curriculum](https://www.dbs.nus.edu.sg/wp-content/uploads/sites/7/2024/07/lifesciencesAY2122.pdf) |
| `fos-physics` | 2024, 2025 | 9 | complete | [Curriculum](https://www.physics.nus.edu.sg/student/primary-major-in-physics/) |
| `fos-physics` | 2026 | 10 | complete | [Curriculum](https://www.physics.nus.edu.sg/student/primary-major-in-physics/) |
| `fos-dsa` | 2024, 2025 | 14 | complete | [Curriculum](https://www.stat.nus.edu.sg/wp-content/uploads/sites/8/2026/07/DSAHON-AY22-23-AY25-26_updated-July-2026.pdf) |
| `fos-dsaai` | 2026 | 16 | complete | [Curriculum](https://www.stat.nus.edu.sg/wp-content/uploads/sites/8/2026/10/DSAAI-AY26-27-after_updated-16-Oct-2026.pdf) |
| `fos-quantitative-finance` | 2024, 2025, 2026 | 13 | complete | [Curriculum](https://www.math.nus.edu.sg/wp-content/uploads/sites/4/2026/02/QF_2122_23022026.pdf) |
| `fos-dse` | 2024, 2025 | 20 | partial | [Curriculum](https://www.math.nus.edu.sg/wp-content/uploads/sites/4/2026/07/DSE_2425_2526_06072026.pdf) |
| `fos-dse` | 2026 | 19 | partial | [Curriculum](https://www.math.nus.edu.sg/wp-content/uploads/sites/4/2026/07/DSE_2627_06072026.pdf) |
| `fass-philosophy` | 2024, 2025 | 2 | complete | [Curriculum](https://fass.nus.edu.sg/philo/overview/academic-requirements/) |
| `fass-philosophy` | 2026 | 2 | complete | [Curriculum](https://fass.nus.edu.sg/philo/overview/academic-requirements/) |
| `fass-history` | 2024, 2025 | 2 | complete | [Curriculum](https://fass.nus.edu.sg/hist/history-requirements/) |
| `fass-history` | 2026 | 3 | complete | [Curriculum](https://fass.nus.edu.sg/hist/history-requirements/) |
| `fass-japanese-studies` | 2024, 2025, 2026 | 8 | complete | [Curriculum](https://fass.nus.edu.sg/jps/honours-programme/) |
| `fass-southeast-asian-studies` | 2024, 2025, 2026 | 2 | partial | [Curriculum](https://fass.nus.edu.sg/sea/discoversea/) |
| `fass-south-asian-studies` | 2024, 2025, 2026 | 1 | complete | [Curriculum](https://fass.nus.edu.sg/sas/honours-programme/) |
| `fass-global-studies` | 2024, 2025, 2026 | 8 | complete | [Curriculum](https://fass.nus.edu.sg/globalstudies/discoverglobalstudies/) |
| `fass-political-science` | 2024, 2025, 2026 | 3 | partial | [Curriculum](https://fass.nus.edu.sg/pol/wp-content/uploads/sites/21/2023/10/Political-Science-Honours-Prospectus-AY23-24-as-of-07-Sept-2023.pdf) |
| `fass-chinese-language` | 2024, 2025 | 7 | complete | [Curriculum](https://fass.nus.edu.sg/cs/honours-programme/) |
| `fass-chinese-studies` | 2024, 2025 | 7 | complete | [Curriculum](https://fass.nus.edu.sg/cs/honours-programme/) |
| `fass-chinese-languages-cultures` | 2026 | 7 | complete | [Curriculum](https://fass.nus.edu.sg/cs/honours-programme/) |
| `fass-chinese-studies-bilingual` | 2026 | 4 | complete | [Curriculum](https://fass.nus.edu.sg/cs/honours-programme/) |
| `fos-food-science-technology` | 2024, 2025, 2026 | 15 | complete | [Curriculum](https://www.fst.nus.edu.sg/education/undergraduate-programme/course-structure/primary-major-in-fst/) |
| `fos-pharmaceutical-science` | 2024, 2025, 2026 | 13 | complete | [Curriculum](https://pharmacy.nus.edu.sg/wp-content/uploads/sites/6/2021/10/BSc-Pharm-Science-Course-Table-for-Cohort-AY2021-22-onwards-updated-2-Oct-2021.pdf) |
| `fass-ppe` | 2024, 2025, 2026 | 14 | partial | [Curriculum](https://chs.nus.edu.sg/programmes/ppe/) |
| `fass-gix` | 2026 | 24 | partial | [Curriculum](https://chs.nus.edu.sg/programmes/gi/) |
| `fos-chemistry` | 2024, 2025, 2026 | 11 | complete | [Curriculum](https://chemistry.nus.edu.sg/wp-content/uploads/sites/3/2023/03/Chemistry_CHS-new-structure_revised.pdf) |
| `fos-bes` | 2024, 2025 | 14 | partial | [Curriculum](https://envstudies.nus.edu.sg/wp-content/uploads/sites/2/2026/09/FoS_BES-XDP-Cohort-AY24-to-AY25-revised.pdf) |
| `fos-bes` | 2026 | 14 | partial | [Curriculum](https://envstudies.nus.edu.sg/wp-content/uploads/sites/2/2026/09/FoS_BES-XDP-Cohort-AY26-onwards.pdf) |

## Specific uncertainties

- Political Science: the cohort-2021-onward prospectus verifies the core, but a separate 2026 revision was not located; keep this bundle partial.
- Southeast Asian Studies: current major page verifies SE1101E, SE4101 and the language requirement; historical cohort-specific advanced-unit minima remain to verify.
- Psychology: the laboratory options are transcribed from the official chart; availability, preclusions and revised basket membership require checking each year.
- Physics: the current page appears to print `PC2103S` beside `PC2130`; this unresolved alternative is omitted rather than silently corrected. Eligible S-variant and Mathematics substitutions need manual review.
- Pharmacy and Pharmaceutical Sciences: December 2025 course descriptions confirm the Pharmaceutical Science core and provide direct prerequisite evidence. The original cohort-2021 course table has fewer elective options, so the updated descriptions control the elective note. The professional Pharmacy degree is researched separately.
- Chemistry: the official PDF is search-indexed with a September 2024 date but direct retrieval intermittently failed. Its 11-course core agrees with the current departmental FAQ. Optional specialisations are not imposed on all Chemistry majors.
- Experiential pathways frequently mix 4-, 8- and 12-unit research/internship routes and may count outside the major. These remain explicit manual choices instead of a misleading fixed-unit one-of group.
- Degree eligibility and course prerequisites can include qualification grades, completed-unit thresholds and programme membership, which the course-code prerequisite graph alone cannot express.

## Source register

- [Current Chemistry FAQs](https://chemistry.nus.edu.sg/education/faqs/)
- [Official NUS curriculum](https://chemistry.nus.edu.sg/wp-content/uploads/sites/3/2023/03/Chemistry_CHS-new-structure_revised.pdf)
- [Current CHS AI pillar](https://chs.nus.edu.sg/programmes/common-curriculum/artificial-intelligence/)
- [Official NUS curriculum](https://chs.nus.edu.sg/programmes/gi/)
- [Official NUS curriculum](https://chs.nus.edu.sg/programmes/ppe/)
- [Official NUS curriculum](https://envstudies.nus.edu.sg/wp-content/uploads/sites/2/2026/09/FoS_BES-XDP-Cohort-AY24-to-AY25-revised.pdf)
- [Official NUS curriculum](https://envstudies.nus.edu.sg/wp-content/uploads/sites/2/2026/09/FoS_BES-XDP-Cohort-AY26-onwards.pdf)
- [Official NUS curriculum](https://fass.nus.edu.sg/cnm/undergraduate-major/)
- [Official NUS curriculum](https://fass.nus.edu.sg/cs/honours-programme/)
- [Official NUS curriculum](https://fass.nus.edu.sg/ecs/academic-year-2021-22-and-after/)
- [Official NUS curriculum](https://fass.nus.edu.sg/elts/single-major-b-a-honours-in-english-language-and-linguistics/)
- [Official NUS curriculum](https://fass.nus.edu.sg/elts/single-major-b-a-honours-in-english-literature/)
- [Official NUS curriculum](https://fass.nus.edu.sg/elts/single-major-b-a-honours-in-theatre-and-performance-studies/)
- [Official NUS curriculum](https://fass.nus.edu.sg/geog/graduation-requirements-after-ay2021/)
- [Official NUS curriculum](https://fass.nus.edu.sg/globalstudies/discoverglobalstudies/)
- [Official NUS curriculum](https://fass.nus.edu.sg/hist/history-requirements/)
- [Official NUS curriculum](https://fass.nus.edu.sg/jps/honours-programme/)
- [Official NUS curriculum](https://fass.nus.edu.sg/mls/honours-programme-and-single-major/)
- [Official NUS curriculum](https://fass.nus.edu.sg/philo/overview/academic-requirements/)
- [Official NUS curriculum](https://fass.nus.edu.sg/pol/wp-content/uploads/sites/21/2023/10/Political-Science-Honours-Prospectus-AY23-24-as-of-07-Sept-2023.pdf)
- [Official NUS curriculum](https://fass.nus.edu.sg/psy/honours-programme/)
- [Psychology official curriculum chart](https://fass.nus.edu.sg/psy/wp-content/uploads/sites/24/2024/12/2420-Curriculum-Chart-v1.6-2024-12-14.pdf)
- [Official NUS curriculum](https://fass.nus.edu.sg/sas/honours-programme/)
- [Official NUS curriculum](https://fass.nus.edu.sg/sea/discoversea/)
- [Official NUS curriculum](https://fass.nus.edu.sg/socanth/b-soc-sci-hons-anthropology/)
- [Official NUS curriculum](https://fass.nus.edu.sg/socanth/b-soc-sci-hons-sociology/)
- [Official NUS curriculum](https://fass.nus.edu.sg/swk/entry-graduation-requirement-undergraduate/)
- [Current programme page](https://pharmacy.nus.edu.sg/study/undergraduate/bachelor-of-science-pharmaceutical-science/)
- [Official NUS curriculum](https://pharmacy.nus.edu.sg/wp-content/uploads/sites/6/2021/10/BSc-Pharm-Science-Course-Table-for-Cohort-AY2021-22-onwards-updated-2-Oct-2021.pdf)
- [Pharmaceutical Science cohort2022+course descriptions,Dec2025](https://pharmacy.nus.edu.sg/wp-content/uploads/sites/6/2025/12/BSc-Pharm-Science-Course-Descriptions-for-Cohort-AY2022-23-and-onwards-updated-17-Dec-2025.pdf)
- [Official NUS curriculum](https://www.dbs.nus.edu.sg/wp-content/uploads/sites/7/2024/07/lifesciencesAY2122.pdf)
- [Official NUS curriculum](https://www.fst.nus.edu.sg/education/undergraduate-programme/course-structure/primary-major-in-fst/)
- [Official NUS curriculum](https://www.math.nus.edu.sg/wp-content/uploads/sites/4/2026/02/QF_2122_23022026.pdf)
- [Official NUS curriculum](https://www.math.nus.edu.sg/wp-content/uploads/sites/4/2026/06/MA_2122_15062026.pdf)
- [Official NUS curriculum](https://www.math.nus.edu.sg/wp-content/uploads/sites/4/2026/07/DSE_2425_2526_06072026.pdf)
- [Official NUS curriculum](https://www.math.nus.edu.sg/wp-content/uploads/sites/4/2026/07/DSE_2627_06072026.pdf)
- [Registrar digital literacy approved list](https://www.nus.edu.sg/registrar/academic-information-policies/undergraduate-students/general-education/list-of-courses-approved-under-the-ge-pillars)
- [Official NUS curriculum](https://www.physics.nus.edu.sg/student/primary-major-in-physics/)
- [FoS latest common curriculum](https://www.science.nus.edu.sg/undergraduates/general-academic-requirements-and-policies/)
- [Official NUS curriculum](https://www.science.nus.edu.sg/wp-content/uploads/2024/07/Information-for-Freshmen-to-Science-Majors-CHS_2410.pdf)
- [FoS returning-student rules AY2025/26](https://www.science.nus.edu.sg/wp-content/uploads/2025/07/Information-for-Returning-Students-to-Science-Majors-CHS_2510.pdf)
- [Official NUS curriculum](https://www.stat.nus.edu.sg/wp-content/uploads/sites/8/2026/07/DSAHON-AY22-23-AY25-26_updated-July-2026.pdf)
- [Official NUS curriculum](https://www.stat.nus.edu.sg/wp-content/uploads/sites/8/2026/07/STHON-AY21-22-after_updated-July-2026.pdf)
- [Official NUS curriculum](https://www.stat.nus.edu.sg/wp-content/uploads/sites/8/2026/10/DSAAI-AY26-27-after_updated-16-Oct-2026.pdf)

## DSE unit accounting correction

The July 2026 department documents distinguish the [2024/25–2025/26 major](https://www.math.nus.edu.sg/wp-content/uploads/sites/4/2026/07/DSE_2425_2526_06072026.pdf) at96 units from the [2026/27 major](https://www.math.nus.edu.sg/wp-content/uploads/sites/4/2026/07/DSE_2627_06072026.pdf) at92. Both include DSE1101, which also meets Data Literacy.

The current cohort sample plans show ten other CHS courses (40 units): [six UE slots for2024/25–2025/26](https://www.math.nus.edu.sg/wp-content/uploads/sites/4/2026/07/Sample-study-plan072026-DSE-AY2425-AY2526.pdf) and [seven UE slots for2026/27](https://www.math.nus.edu.sg/wp-content/uploads/sites/4/2026/07/Sample-study-plan070726-DSE-AY2627-andafter.pdf). Their exclusive accounting is therefore40/96/24 and40/92/28, respectively, each summing to160. DSE1101 belongs to CORE in this app; it fulfils the Data Literacy pillar without adding the same four units twice. The generic CHS overview's44/96/20 table is inconsistent with these newer cohort documents and is not used for the current targets.

## Alternative eligibility review

Generic CHS course groups display curricular equivalences, not guaranteed registration access. Each relevant group now carries its restrictions directly in `notes`. DSE1101 has been removed from the ordinary CHS Data Literacy alternatives because the FoS policy explicitly restricts it to DSE. SPS courses, Acacia equivalents, historical approved options and AI academic-year restrictions require the stated pathway review. Prescribed-major courses take precedence over generic choices. See the [FoS academic policies](https://www.science.nus.edu.sg/undergraduates/general-academic-requirements-and-policies/) and the pillar sources above.
