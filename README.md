# NUS PlannerProMax

A degree planner for NUS students. Plan every semester, track requirements, build your timetable, project your GPA and map exchange courses in one place.

Data stays in your browser. Nothing is uploaded.

## Features

- **Guided setup**: pick your degree, minors, second majors, exchange and internships, and get a full semester-by-semester plan.
- **Semester board**: blocks, list or weekly timetable view. Drag modules between semesters. Every module is checked for prerequisites, semester offerings, preclusions and exam clashes.
- **Requirements**: unit targets by category, compulsory courses and minor baskets, with one-tap picks.
- **GPA and S/U**: current and projected GPA, semester trend, a target calculator and S/U allowance.
- **Exchange and internships**: course mappings with host credits, approval status and fallbacks, plus a copyable table for submission.
- **Timeline**: deadlines per semester with suggested tasks and calendar export.
- **Import and backup**: paste from a spreadsheet, export and import plan backups, keep several plans side by side.

Module information comes from the [NUSMods API](https://api.nusmods.com/v2). NUS PlannerProMax is unofficial and not affiliated with NUS. Confirm requirements on EduRec.

## Development

Requires Node 22.12 or later.

```
npm install
npm run dev        # http://localhost:5173
npm test
npm run typecheck
npm run build      # output in apps/web/dist
```

## Structure

```
apps/web               React app (Vite, TanStack Router, Tailwind, Dexie)
packages/domain        Plan schema, GPA, S/U, units, prerequisite and clash checks, CSV parsing
packages/nusmods       NUSMods API client, module search, timetable helpers
packages/curriculum    Degree data resolver, plan generation, requirement progress
config/                Degree, programme and course data
```

## Deploy

`vercel.json` is set up for Vercel: import the repository and deploy with the defaults.
