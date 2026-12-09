# Professional degrees and nonstandard faculty curricula

Researched 7 December 2026 against official NUS sources. These are implementation notes, not a complete graduation audit. AY2025/26 and AY2026/27 share several rules below, but the linked cohort qualifications must be retained.

## A single 160-unit faculty template is unsafe

The Registrar explicitly excludes Dentistry, Law, Medicine, Music, Nursing and Pharmacy from its generic degree-structure tables. They need programme-specific handling. [Registrar degree requirements](https://www.nus.edu.sg/registrar/academic-information-policies/undergraduate-students/degree-requirements)

| Faculty / school | Degree | Safe target / grading treatment |
| --- | --- | --- |
| Faculty of Dentistry | Bachelor of Dental Surgery (BDS) | Four years; professional examinations. No verified generic unit total. Do not substitute 160 or ordinary GPA. |
| Yong Loo Lin School of Medicine | Bachelor of Medicine and Bachelor of Surgery (MBBS) | Five years / five phases. No verified generic unit total. Do not substitute 160 or ordinary GPA. |
| Yong Loo Lin School of Medicine, Alice Lee Centre for Nursing Studies | Bachelor of Science (Nursing), Bachelor of Science (Nursing) (Honours) | Modular and GPA-based; distinguish 120-unit three-year exit and 160-unit honours pathway. |
| Faculty of Law | Bachelor of Laws (Honours) | Four years, total 160–164 units. NUS GPA adopted from AY2025/26; classification and progression still law-specific. |
| Yong Siew Toh Conservatory of Music | Bachelor of Music (Honours) | Four years, 160 units, GPA-based; major-specific and noncredit requirements also apply. |
| Faculty of Science | Bachelor of Pharmacy / Bachelor of Pharmacy (Honours) | Four years, 160 units. Dedicated healthcare common curriculum, not CHS. |

The table is a synthesis of the programme-specific sources in the following sections; values must not be transferred between rows.

## Dentistry and Medicine

BDS comprises two preclinical and two clinical years. The official bulletin lists the professional subjects, not a generic 160-unit curriculum. [AY2026/27 Dentistry bulletin](https://www.nus.edu.sg/nusbulletin/ay202627/programmes/faculty-of-dentistry/undergraduate-education/)

MBBS lasts five phases; its enhanced curriculum applies to admissions from AY2023/24. Clinical placement and professional examination rules cannot be evaluated by the present unit/letter-grade engine. The same school separately hosts modular Nursing; sharing a faculty does **not** mean sharing a preset. [AY2026/27 Medicine and Nursing bulletin](https://www.nus.edu.sg/nusbulletin/ay202627/programmes/yong-loo-lin-school-of-medicine-including-nursing/undergraduate-education/)

Registrar transcript information has a separate Dentistry/Medicine grading table with professional grading options such as Distinction, Merit and Pass. It does not map those options to the ordinary modular GPA calculation. Implementation should use `gpaSupported:false`, `totalUnits:null`, and a manual clinical/professional-requirements notice for MBBS/BDS until a dedicated model exists. [Transcript grade legend, updated 25 June 2026, printed page 13](https://www.nus.edu.sg/registrar/docs/default-source/administrative-policies-procedures/transcript-information-grade-legend.pdf)

## Nursing

The entry-level BSc Nursing curriculum for cohort AY2023/24 onward totals 120 units, including 4 units of unrestricted electives. The published course table includes clinical placements, odd credit sizes and year-long courses; its modules should not be forced into a uniform 4-unit assumption. [Entry-level curriculum PDF](https://medicine.nus.edu.sg/nursing/wp-content/uploads/sites/2/2023/07/AY2023-Curriculum-Structure-for-BSc-Nursing-_-Entry-Level_.pdf)

The revised honours year is 40 units: common courses 20; either research or coursework track 8; unrestricted electives 12. This applies from AY2025/26 for diploma upgraders and AY2026/27 for the entire honours-year cohort. Those are implementation dates for the honours curriculum, not freshmen admission-cohort labels. [Revised honours curriculum PDF](https://medicine.nus.edu.sg/nursing/wp-content/uploads/sites/2/2025/07/New-BSc-Nursing-Honours-Curriculum-AY25_26.pdf)

Healthcare common curriculum is five specially designed courses: SPH1901, MD1902, SPH1904, MD1903 and BMI1101; it is not the ordinary six-pillar GE basket. Confirm current code suffixes against the chosen course table. [Nursing healthcare curriculum](https://medicine.nus.edu.sg/nursing/education-programmes/undergraduate/bachelor-of-science-nursing-honours/nus-common-curriculum-for-health-professional-education/)

Safe initial modelling: separate BSc120 and honours160 degree options; healthcare-common category; clinical/core category; UE category. Clinical hours, placement completion, progression and diploma exemptions remain manual. Do not apply the Nursing rules to MBBS because both belong to Medicine.

## Law

The current programme-structure page states 160–164 units and links a specific schedule for cohorts AY2025/26 onward. The current grading policy explicitly says NUS GPA applies from AY2025/26. This newer faculty-specific statement takes precedence over older/general pages still describing Law as an exception. [Programme structure](https://law.nus.edu.sg/study/programmes/undergraduate-programmes/bachelor-of-laws/programme-structure/), [Law grading policy](https://law.nus.edu.sg/study/academic-information/grading-policy/)

The AY2025/26+ schedule lists these compulsory positive-unit courses (year-long courses counted once):

```text
LC1001:8 LC1002:4 LC1003:8 LC1004:8 LC1016:8 LC1025:4
LC2004:8 LC2008:8 LC2010:4 LC2006:8 LC2007:8
(LC2012 OR LC2013):4 LC2018:2 LC2017:4 LC3001:8
GEA1000:4
```

The older schedule above lists LC2017 as4 units; the current degree-requirements table increases it to6 units with effect from AY2026/27 and lists100 compulsory units for AY2025/26+ cohorts. Use the current version when building a preset. [Current Law degree requirements](https://law1a.nus.edu.sg/student_matters/llb_prog/deg_req.html)

It also requires zero-unit LC2009 Pro Bono, LC3002 Internships and LC3003A/LC3003B Ethics Refresher Seminars. Current validation requiring module units >=0.5 cannot represent those requirements faithfully: use explicit manual/noncredit checks, not invented positive credits. A complete Law preset needs degree-specific elective rules and the 160–164 range. [Cohort AY2025/26+ schedule](https://law.nus.edu.sg/study/wp-content/uploads/sites/23/2025/12/LLB-Programme-Structure_AY2526-onwards.pdf)

## Music

BMus(Hons) rules for admissions from AY2023/24 specify 160 units: major 68, Music Studies 28, GE24 and UE40. The six GE pillars include prescribed MUH1101 (Critique and Expression), GEA1000 (Data Literacy), and MUA2163 (Communities and Engagement). Music Studies includes MUT1101/MUT1102/MUT2101/MUT2102, a contextual studies elective, MUA1163/MUA1167 and MUA3163. Six semesters of satisfactory noon-recital attendance and required ensemble activities are noncredit checks. GPA is used, but Highest Distinction has an additional capstone-grade condition. Twenty music majors require their own detailed major-course lists, so a faculty-level preset may safely expose the shared 28+24+40 structure and a labelled 68-unit major basket without claiming a complete course audit. [AY2026/27 YST bulletin](https://www.nus.edu.sg/nusbulletin/ay202627/programmes/yong-siew-toh-conservatory-of-music/undergraduate-education/)

## Pharmacy (Faculty of Science, outside CHS)

The AY2026/27 Science bulletin specifies Pharmacy: healthcare common curriculum20, major116 and UE24, total160. It uses modular GPA, with nongradepoint courses excluded. Do not assign the CHS 52-unit common curriculum just because the programme belongs to Science. [AY2026/27 Science bulletin](https://www.nus.edu.sg/nusbulletin/ay202627/programmes/faculty-of-science/undergraduate-education/)

A dedicated cohort AY2025/26+ programme table verifies these totals, gives the five healthcare courses (including BMI1101A in that version), and specifies two residential-college courses as part of UE. Those residential requirements must not be silently counted as additional units beyond the UE basket. [Cohort AY2025/26+ Pharmacy table, December 2025](https://pharmacy.nus.edu.sg/wp-content/uploads/sites/6/2025/12/BPharm-Website_Dec25_25_26.pdf)

## Cross-disciplinary and organisational placement

Real Estate is currently a BBA major under NUS Business School, not a degree preset under a separate School of Design and Environment. The current Real Estate curriculum states 160 units. [Real Estate curriculum](https://bschool.nus.edu.sg/real-estate/bba/curriculum/)

Bachelor of Environmental Studies is a four-year 160-unit cross-disciplinary programme with a programme-specific structure; it must not be assumed to have the ordinary CHS major split. Its current university page lists 40 units of GE+CHS courses. [BES programme and university requirements](https://envstudies.nus.edu.sg/programme/programme-and-university-requirements/), [CHS BES description](https://chs.nus.edu.sg/programmes/bes/)

NUS College is a complementary curriculum paired with a degree-bearing faculty/college, not an independent degree. It replaces substantial portions of common curriculum/GE, rather than adding an extra full faculty preset. [AY2026/27 NUS College bulletin](https://www.nus.edu.sg/nusbulletin/ay202627/programmes/nus-college/undergraduate-education/)

## App issue discovered while researching

The current app's `suResult` uses C as the S/U pass threshold (`GP >= 2`). The current Registrar grade legend says D or above receives S and F receives U. Correct the modular conversion threshold to D (`GP >= 1`) and keep it separate from course-specific S/U eligibility. [Transcript grade legend, printed page 2](https://www.nus.edu.sg/registrar/docs/default-source/administrative-policies-procedures/transcript-information-grade-legend.pdf)

## AY2024/25 and future-cohort extension

The current faculty CWNA calculator expressly covers cohorts AY2024/25 and earlier, whereas its GPA calculator covers AY2025/26 onward. Use `law-legacy` for2024 and `nus-gpa` for2025 onward; never migrate a2024 Law student to modular GPA merely because the current calendar year is2026. [CWNA calculator](https://law.nus.edu.sg/study/cwna-calculator/), [GPA calculator](https://law.nus.edu.sg/study/student-resources/academic-calculator/gpa-calculator/)

`professional-data.json` supplies the requested family map. Open-ended `fromYear` rules describe the latest published reference structure, not a claim that future cohorts have already been certified. Medicine and Dentistry use null totals; no160-unit assumption is inserted. Derived Nursing basket arithmetic is explicitly labelled in its notes.
