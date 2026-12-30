# Research behind the faculty presets

Researched 7 December 2026 for AY2024/25 onward. Shared curriculum targets, programme exceptions, evidence dates and remaining checks are included in each shipped config. These are faculty curriculum frameworks, not complete course-by-course degree audits.

- [Faculty and degree catalogue](faculty-degree-catalogue.md): programme providers, naming changes, introductions and exclusions.
- [Common curriculum research](common-curriculum.md): CHS, Computing, CDE and Business across2024–2026.
- [Professional programmes](professional-degrees.md): Medicine, Dentistry, Nursing, Law, Music and Pharmacy.
- [SCALE frameworks](scale-frameworks.md): net credit targets, APCs and current-versus-archived source conflicts.

The adjacent `*-data.json` files preserve research snapshots. The maintained app data is [config/catalogue.json](../../config/catalogue.json) and [config/faculties/](../../config/faculties/). The app reads these files directly. To rebuild the course catalogue, see [course data](course-data.md).

For2027+ matriculation years the app carries forward the latest available framework and prominently says **Unverified cohort**. Earlier cohorts whose detailed version could not be confirmed also show a baseline notice. A future-support feature is not evidence that NUS has published that future cohort's rules.

Do not add graduate-only schools as fabricated undergraduate degrees. NUS College is an additional curriculum, so its students select their actual home degree and switch on the NUS College option, which applies `config/nus-college.json` (NUS College's published mappings). Other approved substitutions are arranged separately. Double degrees and specialised routes need a custom resolved config rather than an unchecked generic combination.

Residential college course coverage and mapping boundaries: [residential-colleges.md](residential-colleges.md).
