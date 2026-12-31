# NUS PlannerProMax

**A degree planner for NUS undergraduates.**

Plan every semester, track degree requirements, check courses, build a timetable, project your GPA and map exchange courses.
All in one place, and all in your browser.

Live app: https://nusplannerpromax.vercel.app

![Home: a greeting, the next class with Get there and degree progress, above the semester timetable](docs/screenshots/home.png)

## Contents

- [Overview](#overview)
- [Coverage](#coverage)
- [Features](#features)
  - [Setup wizard](#setup-wizard)
  - [Home](#home)
  - [Semester board](#semester-board)
  - [Course checks](#course-checks)
  - [Degree requirements](#degree-requirements)
  - [Alerts and plan health](#alerts-and-plan-health)
  - [Key dates](#key-dates)
  - [CourseReg preparation](#coursereg-preparation)
  - [Timetable](#timetable)
  - [Exchange and internships](#exchange-and-internships)
  - [What if and compare](#what-if-and-compare)
  - [Feedback](#feedback)
  - [Plans, sharing and backups](#plans-sharing-and-backups)
  - [Appearance, phones and install](#appearance-phones-and-install)
- [How it works](#how-it-works)
- [Data sources](#data-sources)
- [Getting started](#getting-started)
- [Testing](#testing)
- [Deploy](#deploy)
- [Privacy](#privacy)
- [Creators](#creators)
- [Licence and reuse](#licence-and-reuse)
- [Disclaimer](#disclaimer)

## Overview

NUS PlannerProMax turns your degree rules into a plan you can see and edit.
You answer a few questions once.
The app drafts a semester-by-semester plan, then keeps it honest as you change it.

- Requirements, prerequisites, offerings and clashes are checked as you plan.
- Problems are surfaced early, each with a way to fix it.
- Dates that matter (classes, exams, CourseReg, applications) sit next to your plan.
- Your plan lives in your browser.
  Nothing is uploaded unless you turn on sync, which encrypts it first.

## Coverage

The app aims to support every NUS undergraduate faculty and school.

- Degree catalogue in `config/catalogue.json`: **142 degrees** across 12 faculty and school groups.
  The groups are CHS (36), FASS (24), Science (13), Computing (7), CDE (15), Business (10), Dentistry, Law, Medicine, Nursing (3), Music (21) and SCALE (10).
- Requirement frameworks in `config/faculties/`: **27 faculty and programme families**, each with versions by matriculation year.
  They include CHS, Computing, CDE, Business (including Accountancy and Real Estate), Law, Medicine, Dentistry, Nursing, Pharmacy, Music, SCALE and more.
- Add-ons in `config/additional-programmes.json`: **65 second majors, 112 minors and 85 specialisations**.
- RC and UTCP courses for Tembusu, CAPT, RC4, Acacia and RVRC are included in course lookup. Choose your college and full UTCP enrolment in setup or Settings to apply the supported faculty mappings, track the 4+1 programme and update course spaces. RVRC GE suggestions are supported too. Tailored/reduced and exit mappings remain faculty checks. See [coverage details](docs/data-sources/residential-colleges.md).
- Intakes from AY2023/24 onwards.
  Later intakes carry forward the latest framework.
- Graduate-only schools are not offered as undergraduate degrees.
  NUS College students pick their home degree and answer Yes to **Are you a NUSC student?**
  It covers the published intakes of CHS, Computing, Design and Engineering, Business, Law and Music.
  Communications and New Media and Social Work are not covered yet.

How closely each programme is checked is shown in the app.
See [Degree requirements](#degree-requirements).

## Features

### Setup wizard

A short guided setup builds your first plan.

- Pick your matriculation year.
- Search your faculty and degree.
  Arrow keys and Enter select an option.
- Add minors, second majors and specialisations, or a second degree.
- Your current semester is guessed from the NUS academic calendar.
  Once exams end, setup defaults to the next semester.
- Say whether you are going on exchange or doing an internship for credit.
  Host universities are suggested as you type.
- Confirm your past semesters.
  The courses you usually take are filled in for you.
  Tap one to remove it, and it is struck through.
  Courses that clear a requirement carry a **Needed for X** badge.
  Once a course clears a requirement, redundant suggestions for it drop away.
- The last step picks the background and, on a computer, a sidebar or a floating dock.
  Change either later in Settings under **Appearance**.
- Already set up on another device?
  Enter or scan your sync code and skip setup.
- Already have a backup?
  Import it from the setup screen instead.

### Home

- One reminder at a time, so Home stays calm.
- A timetable for the current week.
- Progress and GPA, folded away until you want them.
- **Next steps** lists what to do now, this week and later. Fold it, or dismiss it.
- A guided tour of Home, Plan, Degree, the dock, search and settings.

### Semester board

![Semester board with past years folded, empty spaces to fill and the current semester](docs/screenshots/plan.png)

- Drag courses between semesters, or switch to a list.
- Add a grade with one tap on any finished course.
- Set a target grade on a planned course.
  Current and projected GPA update as you go.
- Mark a course S/U.
  The option appears only for courses that allow it, and your S/U allowance is tracked.
- Courses graded CS/CU follow NUSMods.
- Empty elective spaces show where a course is still needed.
  Add a course directly and it fills its programme's space.
- A suggestion tray holds unplaced courses until you put them in a semester.
- Tap a course to edit its semester or choose **Replace course**.
  Moves between NUS semesters keep its recorded result. A different course starts with its own grade record, and Undo restores the original.
- Plan tags show what each course counts towards.

### Course checks

Every course is checked against NUSMods data and your degree rules.

- Prerequisites.
- Semester offerings.
- Preclusions.
- Exam clashes.
- Major level rules, exclusions and caps.
- Retired courses.
- Semester workload against the 18-unit minimum.
  It is relaxed for the final semester, internships, final year projects and exchange.

Problems show at the top, each with a **Fix** button that takes you straight to it.

The course picker helps you choose.

- Browse lists appear before you type.
- Search by code or title.
- One search at the top finds courses and venues together, best match first.
  Venues open with a map, bus stops and the classes held there.
- Progress rings show how far each requirement has come.
- A course shows which requirements it counts for.
- Courses already in your plan are marked.
- Every course links to its NUSMods page and reviews, in search and in prerequisite trees.
- Search opens a course first; choose the semester there if you want to add it.
- Unmet prerequisites show as one short line. Open it for a tree of what's done, too late or missing.

### Degree requirements

![Degree page: total units and General Education pillars with courses that count](docs/screenshots/degree.png)

- Unit targets by category: General Education, core, electives and unrestricted electives.
- General Education pillars, with a named pillar course dropping out once another clears the pillar.
- Compulsory courses and choice groups.
- Specialisation, minor and second-major lists with an "N of M picked" count.
- Add or remove a minor, second major or specialisation at any time, in Settings or from Degree.
  Courses and grades stay in place: a new programme uses free elective spaces, and removing it gives them back.
- Units beyond a requirement count as electives.
- Taken GE, ID/CD and elective courses count towards their requirements.
- School of Computing Interdisciplinary (ID) and Cross-disciplinary (CD) rules are checked against the [official lists](https://www.comp.nus.edu.sg/cug/soc-22-23).
  You need at least 2 ID courses, and at most 1 CD course counts.
- **Find a course** fills the next empty space with a course that fits.

Each programme shows a badge for how well it is verified.

- **Checked against NUS for your intake** means the rules were checked against the official source.
- **Partly checked against NUS** means some rules are baseline assumptions.
- Both link to the official NUS page, so you can confirm.

### Alerts and plan health

- Alerts fold into one slim pill at the top of every page.
  Nothing on the page moves.
- Hover or tap the pill to drop the full list over the page.
- Alerts are coloured by severity: errors and warnings.
- On wide screens, two or three alerts sit side by side.
- On a computer, a new alert pops open briefly, then folds away.
  On a phone, the count on the bell goes up instead.
- Dismiss an alert with the cross.
  It stays hidden until it changes or a new term starts.
- The pill is a dynamic island.
  It also cycles through the next key date and the next exam.
- On phones the pill becomes a bell in the top bar.
- A plan health score starts at 100.
  It loses points for each kind of problem, with a cap per kind, and lists what to fix.

### Key dates

![Key dates list with exchange applications, holidays and exams](docs/screenshots/explore.png)

- Official NUS dates: term start, recess, reading and exam weeks, and holidays.
- CourseReg rounds.
- Your own exam dates.
- Application windows for exchange and internships, for every faculty.
  Exact dates are shown where NUS publishes them.
  Otherwise they are approximate and marked "about".
- A list or a month calendar.
- Export to your own calendar as `.ics`.

### CourseReg preparation

- While CourseReg is open, a short list on the Plan page checks each course planned for that semester.
- It confirms the course is offered.
- It suggests backups from the same requirement that are offered and not already planned.
- It follows the CourseReg dates and is hidden the rest of the year.
  It is also hidden for exchange and internship semesters.

### Timetable

- **Normal view** shows every class of the semester, built from NUSMods lesson data.
- **Weekly view** steps through real weeks, with only that week's classes, holidays, recess and your exams.
- Vertical or horizontal layout, with 24-hour times.
- Phones show the whole timetable too.
  **Compact phone timetable** in Settings shows one day at a time instead.
- Click or tap a lesson to see its other classes.
  For **Directions**, hover over it, or use the button above the timetable after a tap.
- Directions shows the room on a map with the nearest bus stops and their buses.
- Hide a course from the timetable without removing it from your plan, or remove it with the bin.
- Teaching a course? **TA** lets you pick every class you teach. It adds no units. **Take** switches it back, just as it was in your plan.
- **Add to calendar** in the share menu saves a semester's lessons and exams for any calendar app, without recess week and holidays.
- NUSMods links carry hidden and TA courses both ways.
- Home greets you with your next class and venue, with a button for directions.
- A path shows how far through the semester you are, with recess, holidays and your own exams along the way.
  It moves on as each class ends.

### Exchange and internships

![Exchange and internships page](docs/screenshots/exchange.png)

The exchange workspace has a shortlist, in-place mappings and a live check.

- Pick exchange semesters and map each host course to an NUS course.
- Core courses can be mapped, and exchange courses can count for a minor.
- Credits convert the way the NUS SEP Credit Transfer Calculator does.
  Each partner university has its own semester workload.
  NUS units = credits × 20 ÷ that workload, rounded up per course.
- Partner universities are limited to U-wide ones plus your own faculty's.
- You can still set a different rate or edit the NUS side yourself.
- Map courses from a side sheet on the plan.

Internships have their own tab.

- Add ATAP, SIP, NOC or any internship with one tap.
- Internships with a course code (for example ATAP, CP3880) count towards your units.
  They count towards GPA if letter graded.

### What if and compare

- **What if** lets you try adding a minor, going on exchange, doing an internship or finishing early.
  Your real plan is not touched.
- **Compare** puts two or three plans side by side.
  Rows that differ are highlighted.
- **Graduate outcomes** shows employment and median pay when the plans are different degrees.
  The figures come from the Graduate Employment Survey on data.gov.sg.
  Where the survey has no row for a degree, it is labelled as the whole degree or the closest one.

### Feedback

- Send feedback from the sidebar or from Settings under **Help**, with an optional screenshot of the page or your own image.
- A small card in the corner asks once a week, from three days after setup, until you send feedback.
- Feedback goes to a small Vercel function and is stored in Supabase.
  Setup: run `supabase/feedback.sql` in the Supabase SQL editor, then set `SUPABASE_URL` and `SUPABASE_SECRET_KEY` in Vercel.
  Also run `supabase/rate-limits.sql`, so the flood limits hold across server instances.
- New submissions receive a private tracking link at `/feedback#<token>`, including submissions without an email address.
  Save or bookmark the link. Anyone holding it can read only the report's status and resolution note.
  The token stays in the URL fragment and is sent in a POST body when checking updates. Only its SHA-256 hash is stored.
- In the private inbox, **Save resolution note** publishes a plain-text update for that report's tracking link. Status changes remain separate.
  Concurrent note edits are rejected with a refresh prompt, and clearing a note removes it from the tracking page.
- Existing reports have no tracking links. Lost links cannot be recovered from stored hashes.
- Tracking uses reserved `tracking_hash`, `resolution_note`, and `resolution_revision` fields in the existing feedback `context` JSON.
  No database migration or new environment variables are required. The existing Supabase row-level security remains unchanged.
- We read reports at `/inbox`, which is private.
  Set `FEEDBACK_INBOX_PASSWORD` in Vercel to open it.
  Changing the password signs everyone out.
- Optional: a Telegram message for each new report.
  Set `TELEGRAM_BOT_TOKEN` and `TELEGRAM_CHAT_ID` in Vercel, then redeploy.
  It shows the whole report and its screenshot, with buttons to mark it seen or done.
  Send the bot `/reports` for open reports or `/stats` for visitor numbers.
  It sends a summary every Monday morning, or when you send `/summary`.
- `.github/workflows/site-check.yml` checks the site and feedback storage twice an hour.
  Add the same two values as GitHub Actions secrets to get a Telegram message when something goes down or comes back.
  Run it by hand from the Actions tab to check that messages arrive.

### Analytics

- The Analytics tab in `/inbox` shows visits, active students, setup drop-off, pages, sources, faculties and devices.
  Setup: run `supabase/analytics.sql` in the Supabase SQL editor.
- Add `?from=name` to a link you post, such as `?from=linkedin`, to see how many people it brought.
- Devices that have opened the inbox are not counted.

### Sync devices

Keep a plan and your settings the same on your laptop and phone, without an account.

- Turn it on in Settings under **Backup and app**.
  It is off until you do.
- Each plan has its own switch and code, so only the ones you turn on are synced.
- You get a 16-character code and a QR code.
  Type or scan it on your other device, during setup or in Settings.
  That device switches to the plan. Its other plans stay as they are.
- Edits upload a few seconds after you make them, and arrive when the other device opens the app.
- If a plan changes on two devices at once, the newest version wins and the other is kept as a copy.
  The copy does not sync.
- Deleting a plan only deletes it on that device.
  Your other devices keep it, and its code brings it back.
- **New code** stops the old one.
  **Delete synced data** removes what is stored and leaves the plan on your devices.
- Synced data with no changes for a year is deleted the next time anyone makes a new code.
  Plans stay on your devices, and you can start a new code.
- A lost code cannot be recovered.
  Any device that is still syncing can show it.
- Setup: run `supabase/sync.sql` in the Supabase SQL editor.
  It uses the same two Vercel variables as feedback.

### Plans, sharing and backups

- Keep several plans.
- Share a read-only link to a plan.
- Export a backup file and import it later, in Settings under **Backup and app**, or at setup.
- Backups include your settings, such as the theme, background and timetable view.
- A backup reminder appears once a term, when classes start or exams end.
- The app asks the browser to keep your data safe, and says plainly when it cannot.

### Appearance, phones and install

![Degree page on a phone](docs/screenshots/mobile.png)

- Light, dark and system themes.
- Six backgrounds, from plain to gradients.
  Cards, the sidebar and menus pick up the one you choose.
- Six timetable colour sets, each spread so courses are easy to tell apart.
- A sidebar or a floating dock on computers.
  Drag the dock to any edge, lock it, or let it hide until you need it.
- On phones, the dock stays along the bottom and shrinks to icons as you scroll down.
- Installable as an app on supported browsers.
  **Install app** in Settings shows the steps for the device you are on.
- Basic offline support through a service worker.

![Semester board in dark mode with an alert in the top pill](docs/screenshots/plan-dark.png)

## How it works

PlannerProMax is a static single-page app.
There is no account, and the only server code is the feedback, inbox, visit and sync endpoints in `api/`.

```
apps/web               React app (Vite, TanStack Router, Tailwind v4, Dexie)
packages/domain        Plan schema, GPA, S/U, units, prerequisite and clash checks, plan health
packages/nusmods       NUSMods API client, course search, timetable helpers
packages/curriculum    Degree data, plan generation, requirement progress, what-ifs
config/                Degree, programme, calendar and credit-conversion data
docs/data-sources      Research notes behind the degree data
api/                   Feedback, inbox, visit and sync endpoints (Vercel functions)
supabase/              Database setup for feedback, analytics and sync
```

Data flow:

1. The wizard answers resolve to a degree through `packages/curriculum`.
   It merges the faculty framework for your intake with your add-ons.
2. The same package drafts the plan and allocates courses to requirements.
3. The plan is stored in IndexedDB through Dexie.
4. `packages/nusmods` fetches course, timetable and exam data from the NUSMods API.
5. `packages/domain` checks the plan against that data.
   It produces issues, GPA, S/U use and the health score.
6. The web app renders the plan, the checks and the alerts.

Degree rules, calendars and application windows are plain JSON in `config/`.
Updating them needs no code change.

## Data sources

- Courses, timetables, exam dates and the classes in each venue: [NUSMods API](https://api.nusmods.com/v2).
- Venue names, floors and locations, bus stops and their buses: [NUSMods](https://github.com/nusmodifications/nusmods) (MIT License, Copyright (c) 2014 - Present, NUSModifications).
  Refresh them with `node scripts/build-venues.mjs`.
- Venue maps: [OpenStreetMap](https://www.openstreetmap.org/copyright) contributors.
- Academic calendar: NUS Registrar's Office ([AY2026/27](https://nus.edu.sg/registrar/docs/default-source/calendar/ay2026-2027.pdf), [AY2027/28](https://nus.edu.sg/registrar/docs/default-source/calendar/ay2027-2028.pdf)).
- CourseReg rounds: [CourseReg schedule](https://www.nus.edu.sg/coursereg/docs/UGCPE_CourseRegSchedule.pdf).
- Degree requirements, minors and second majors: faculty pages and the NUS Bulletin.
  Notes are in [`docs/data-sources`](docs/data-sources).
- Exchange and internship application windows: faculty and department pages, for example the School of Computing for ATAP and DTLP.
- Exchange credit transfer: NUS Global Relations Office SEP Credit Transfer Calculator ([FAQ](https://myportal.nus.edu.sg/studentportal/academics/all/docs/SEP-Credit-Transfer-Calculator-FAQ.pdf)).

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
| `npm run build` | Type-check and build to `apps/web/dist` |
| `npm run preview` | Serve the production build locally |
| `npm test` | Run the tests once (Vitest) |
| `npm run test:watch` | Run the tests in watch mode |
| `npm run typecheck` | Type-check every package |

## Testing

- Tests use [Vitest](https://vitest.dev) with jsdom and Testing Library.
- IndexedDB is faked with `fake-indexeddb`.
- Domain and curriculum packages have unit tests for checks, GPA, requirements and plan generation.
- The web app has component and flow tests for setup, the board, exchange, key dates and alerts.

```bash
npm test                      # on a slower laptop: npm test -- --maxWorkers=2
npm run typecheck
```

### GitHub Actions CI

[CI runs](https://github.com/Poorvek/nusplannerpromax/actions/workflows/ci.yml) check pull requests to `main`, pushes to `main`, and merge-queue candidates. The workflow can also be started manually from Actions.

The **CI checks** job uses Node.js 24 on Linux. It caches npm downloads using `package-lock.json`, then runs `npm ci`, `npm run typecheck`, `npm test -- --maxWorkers=2`, and `npm run build`. New commits cancel older runs for the same PR or branch. The job has read-only repository access and needs no production secrets.

To require CI before merging, the repository owner must configure protection for `main`, require a pull request, and add **CI checks** from **GitHub Actions** as a required status check. Require branches to be up to date before merging. Preserve any existing review requirements. Workflow configuration alone does not enforce merge protection. Vercel deployment permissions are configured separately.

## Deploy

`vercel.json` is set up for [Vercel](https://vercel.com).
Import the repository and deploy with the defaults.

The version shown in the app comes from `apps/web/package.json`. Raise it once per release, not per change:

- Third number (2.2.1): fixes and small additions.
- Second number (2.3): a new feature worth telling students about.
- First number (3.0): a redesign.

**What's new** in Settings has one entry per feature version, so 2.2.1 and 2.2.2 are part of 2.2.
The entries and their limits are in `apps/web/src/features/settings/releases.ts`, and a test checks them.
Existing users see a small dismissible banner with a link to Settings → Help → What's new.
Dismissing it or opening the notes marks that entry as seen in this browser, across all plans.
Changing the latest entry shows it again; a new browser starts with the current entry marked as seen during setup.
The tour also points out where to find the notes.
Feedback includes it with the commit, for example `2.0 (940bf52)`.

## Privacy

- Your plan is stored in your browser (IndexedDB).
- There are no accounts.
- Your courses, grades and GPA are not uploaded, unless you turn on sync.
- Sync is optional.
  The plans you sync and your settings, grades included, are encrypted on your device before they are sent.
  The key is made from your code, which is never sent, so we cannot read them.
  We store the encrypted data, a scrambled ID, a save count and the time it last changed.
  Data with no changes for a year is deleted.
  Anyone with your code can open your plans, so treat it like a password.
- Scanning a QR code uses your camera only while the scanner is open.
  The picture is not saved or sent.
- We count anonymous visits to see how the app is used.
  Each visit stores a random browser ID kept in a cookie, the time, the pages opened, how far you got in setup, whether you have a plan, your faculty, phone or computer, and the site that linked you here.
  It does not store your name, email, IP address, degree, courses or grades.
- Course data comes from the public NUSMods API.
- Opening a venue loads its map from OpenStreetMap, which sees the area shown and this site's address but nothing about your plan.
- A share link carries the plan in the link itself, after the `#`, so it is never sent to a server.
  It leaves out grades.
  Anyone with the link can read it, so share it with care.
- Clearing site data deletes your plan.
  Export a backup first.
- Feedback is opt-in.
  When you send it, your message is stored so we can read it, along with the app version, page, browser, screen size, degree and intake.
  A screenshot, your email and your plan (without grades) are sent only if you add them.
  We also get it as a Telegram message, so it passes through Telegram.
  Grades in a page screenshot are blurred unless you choose to show them.
  To stop floods, sending feedback, signing in to the inbox or turning on sync stores a scrambled form of your IP address for a short time, never the address itself.

## Creators

Created by **Shounak Mirji** and **Devireddy Poorvek Reddy**, Year 2 Business Artificial Intelligence Systems (BAIS) students at the NUS School of Computing.

For queries or reuse permission requests, contact us on Telegram: [Shounak (@miirji)](https://t.me/miirji) and [Poorvek (@Poorvek)](https://t.me/Poorvek).

## Licence and reuse

Copyright (c) 2026 Shounak Mirji and Devireddy Poorvek Reddy.

- **The [hosted website](https://nusplannerpromax.vercel.app) is free for everyone to use**, including its installable and offline features. You may export and share your own plans and data.
- **Reusing our original code or assets requires prior written permission from both creators**, including for other products, redistribution or separately hosted copies. Giving credit alone is not permission.
- Third-party licences, earlier licence grants, applicable legal exceptions and GitHub's platform rights remain unaffected. These terms do not restrict general ideas or independently created implementations.

See [LICENSE](LICENSE) for the full custom terms. This project is not licensed under MIT or an open-source licence.

## Disclaimer

NUS PlannerProMax is unofficial and not affiliated with NUS.
Rules change, and programme details vary by intake.
Always confirm your requirements on EduRec and with your faculty.

## Planning limitations

Double-degree planning and its what-if results do not fully model combined unit totals, sharing, waivers or programme duration. A persistent warning explains this until acknowledged. Affected Music, Architecture and Industrial Design intakes also show specific credit warnings and a partial verification badge. See the [official-source follow-up](docs/data-sources/planning-limitations-2026-12-15.md) for the exact cohorts and unresolved discrepancies.

Course spaces still to choose represent degree requirements; their suggested semester is flexible, subject to prerequisites and availability.
