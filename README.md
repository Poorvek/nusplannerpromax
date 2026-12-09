# NUS PlannerProMax

**An all-in-one degree planner for NUS students.**

Plan every semester, track degree requirements, build your timetable, project your GPA, and map exchange courses, all in one place.

Your plan stays in your browser.
Nothing is uploaded.

![Home: what to sort out, the next key date and this week's timetable](docs/screenshots/home.png)

## Features

### Semester board

![Semester board with grades, targets, empty spaces to fill and an internship](docs/screenshots/plan.png)

- Drag courses between semesters, or switch to a list.
- Every course is checked for prerequisites, semester offerings, preclusions and exam clashes.
- Problems show at the top, each with a **Fix** button that takes you straight to it.
- Add a grade with one tap on any finished course.
- Internships with a course code (for example ATAP, CP3880) count towards your units, and towards GPA if letter graded.

### Degree requirements

![Degree page with unit targets by category](docs/screenshots/degree.png)

- Unit targets by category: General Education, core, electives and unrestricted electives.
- Compulsory courses, second majors and minors.
- **Find a course** fills the next empty space with a course that fits.
- School of Computing Interdisciplinary (ID) and Cross-disciplinary (CD) rules are checked against the [official lists](https://www.comp.nus.edu.sg/cug/soc-22-23).
  You need at least 2 ID courses, and at most 1 CD course counts.

### Key dates and what ifs

![Key dates calendar with CourseReg rounds and exam weeks highlighted](docs/screenshots/explore.png)

- Official NUS dates: term start, recess, reading and exam weeks, holidays and every CourseReg round.
- See them as a list or a month calendar, and add them to your own calendar (`.ics`).
- **What if** lets you try adding a minor, going on exchange, doing an internship or finishing early, without touching your plan.

### Exchange and internships

![Exchange and internships page](docs/screenshots/exchange.png)

- Pick exchange semesters and map each host course to an NUS course.
- Credits convert the way the NUS SEP Credit Transfer Calculator does.
  Each partner university has its own semester workload, and NUS units = credits × 20 ÷ that workload, rounded up per course.
- Partner universities are limited to U-wide ones plus your own faculty's.
- You can still set a different rate or edit the NUS side yourself.
- Add ATAP, SIP, NOC or any internship with one tap.

### Also

- Weekly timetable from NUSMods, in vertical or horizontal layout, with 24-hour times.
- Current and projected GPA, a target calculator and S/U allowance.
- Light, dark and system themes.
- Works on phones, with a bottom tab bar.
  Installable as an app.
- Several plans side by side, with compare and a read-only share link.
- Import from a spreadsheet, and export or import backups.

<p align="center">
  <img src="docs/screenshots/mobile.png" alt="Degree page on a phone" width="300">
  &nbsp;
  <img src="docs/screenshots/plan-dark.png" alt="Semester board in dark mode" width="520">
</p>

## Data sources

- Courses, timetables and exam dates: [NUSMods API](https://api.nusmods.com/v2).
- Academic calendar: NUS Registrar's Office ([AY2026/27](https://nus.edu.sg/registrar/docs/default-source/calendar/ay2026-2027.pdf), [AY2027/28](https://nus.edu.sg/registrar/docs/default-source/calendar/ay2027-2028.pdf)).
- CourseReg rounds: [CourseReg schedule](https://www.nus.edu.sg/coursereg/docs/UGCPE_CourseRegSchedule.pdf).
- Degree requirements: faculty and NUS Bulletin pages, listed in [`docs/data-sources`](docs/data-sources).
- Exchange credit transfer: NUS Global Relations Office SEP Credit Transfer Calculator ([FAQ](https://myportal.nus.edu.sg/studentportal/academics/all/docs/SEP-Credit-Transfer-Calculator-FAQ.pdf)).

NUS PlannerProMax is unofficial and not affiliated with NUS.
Always confirm your requirements on EduRec and with your faculty.

## Getting started

Requires Node 22.12 or later.

```bash
npm install
npm run dev
```

Then open the URL Vite prints (usually http://localhost:5173).

| Command | What it does |
| --- | --- |
| `npm run dev` | Start the dev server |
| `npm test` | Run the tests (Vitest) |
| `npm run typecheck` | Type-check every package |
| `npm run build` | Build to `apps/web/dist` |

## Project structure

```
apps/web               React app (Vite, TanStack Router, Tailwind, Dexie)
packages/domain        Plan schema, GPA, S/U, units, prerequisite and clash checks, CSV parsing
packages/nusmods       NUSMods API client, course search, timetable helpers
packages/curriculum    Degree data, plan generation, requirement progress, what-ifs
config/                Degree, programme, calendar and credit-conversion data
```

## Deploy

`vercel.json` is set up for [Vercel](https://vercel.com): import the repository and deploy with the defaults.
