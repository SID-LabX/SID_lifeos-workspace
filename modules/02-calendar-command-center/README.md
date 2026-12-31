# 📅 Module 02 — Calendar Command Center & Capacity Engine

A 6+1 layer Google Calendar architecture paired with a **Google Apps Script engine (`LifeOS_CommandCenter`)** that computes true remaining capacity (via overlapping-interval merging + greedy task bin-packing), logs empirical weekly work hours across 8 permanent pillars into Google Sheets, and syncs optional Prayer/Fasting and World Lore/Astronomy feeds.

---

## 🧠 The 4 Laws of Calendar Scaling

1. **Separate fixed timetables into Sub-Calendar Layers:** Never dump semester lectures or prayer windows onto your `Primary` execution calendar. Toggle layers ON/OFF in 1 click without deleting anything.
2. **Unified Color Language:** Both Events and Tasks (`○`) share the exact same [`9 → 20` Dark Mode Luminous Palette](../../docs/dark-mode-palette-9-to-20.md).
3. **Built-In Breathing Buffers:** Enable **`End 5 minutes earlier`** (or `Speedy meetings`) so every 60-minute block ends with a natural reset window.
4. **End-of-Day Reality Pass:** An un-edited missed block lies to your analytics. Resize finished blocks to actual duration and delete/tag skipped blocks (`_ cancelled` + `Free`) so `LifeOS_Statistical_Database` stays empirically honest.

---

## 🗂️ The 6+1 Permanent Calendar Layers

| Layer | Purpose | `Busy / Free` Rule | Toggle Behavior |
| :--- | :--- | :--- | :--- |
| **`Primary`** | Active execution in open white space: deep work, study, workouts, exams, `[SOC/Family]` interrupts | `Busy` (`9 → 20` HEX labels) | **Always ON** |
| **`Tasks`** *(Built-in)* | Actionable `○ / ✓` checklists (`01_Inbox`, `02_Active`, `03_Waiting_For`, `04_Daily_Habits`) | Supports `[30m] @1:10pm` hints | Toggle OFF to view pure events |
| **`00_Salah`** *(Optional Plugin)* | Auto-synced 5x daily prayers + window end-times + `⛔ Forbidden` markers + Ramadan `Sahri/Iftar` | Prayers = `Busy` · `⛔ Forbidden` = `Free` | 1-click hide |
| **`01_Anchors`** | Daily biological anchors: cooking/meals, gym, sleep boundaries | `Busy` | Toggle OFF to inspect work capacity |
| **`02_Courses`** *(Chapter Layer)* | Fixed semester lectures, labs, quizzes (`#F43F5E`), cancelled classes (`_ cancelled` + `Free`) | Live = `#FB923C` · Cancelled = `Free` | Toggle OFF on breaks; archive after graduation |
| **`03_Radar`** | **All-day long-range anchors ONLY:** application deadlines, semester dates, trips, holidays | All-day markers | Pair with `02_Courses` in Month (`M`) view |
| **`04_World_&_Lore`** *(Optional Plugin)* | Wikipedia On This Day + Featured Article, Local Daylight Length, Moon/Supermoons + Hijri Lunar Anchors, Meteor Showers & Solstices, Verified 2027–2030 Eclipses, Bengali 6 Seasons & Heritage, NASA JPL Asteroids (`<5 LD`), Smart-Filtered Rocket Launches, USGS Major Earthquakes & NOAA `G3+` Solar Storms | `Free` (`transparent`) — 0 capacity impact | Toggle OFF when not browsing |

---

## 🏷️ Hierarchical `[PILLAR/Sub]` Tagging & 3-Tier Classifier

Never create flat root tags for temporary courses (`[CSE110]`) or specific people. Every prefix maps into **8 permanent life pillars** inside `Tag_History`:

- **`[DEV]`** — Coding, projects, GitHub, systems (`[DEV/LifeOS]`, `[DEV/DSA]`)
- **`[EDU]`** — Any semester course, self-study, books (`[EDU/ENG102]`, `[EDU/CS50x]`)
- **`[SOC]`** — All humans: family, friends, networking (`[SOC/Family]`, `[SOC/Friends]`)
- **`[OPS]`** — Cooking, laundry, banking, errands, transit (`[OPS/Transit]`, `[OPS/Errands]`)
- **`[HLT]`** — Meds, gym, sports, medical (`[HLT/Gym]`, `[HLT/Meds]`)
- **`[CAR]`** — Admissions, scholarships, tuition, CV, internships (`[CAR/Finance]`)
- **`[DIN]`** — Prayer, spiritual study (`[DIN/Salah]`)
- **`[FUN]`** — Gaming, movies, music, leisure (`[FUN/Gaming]`)

**Auto-Classification Waterfall (`03_Capacity_And_Stats.gs`):**
1. **Tier 1:** Explicit `[PILLAR/Sub]` prefix (e.g., `[SOC/Friends] Dinner` → `[SOC]` / `[SOC/Friends]`).
2. **Tier 2:** Auto course-code regex (`ENG102`, `CSE-220`, `PHY111` → `[EDU]` / `[EDU/CODE]`).
3. **Tier 3:** Fallback via Calendar Layer or Custom Color Label configured in `System_Config`.

---

## ⚙️ Recommended Google Calendar Settings

- **`General → View Options`:** `Show weekends: ON`, `Show declined events: OFF`, `Show week numbers: ON`, `Reduce brightness of past events: ON`, `Custom view: 3–4 days (X)`, `Keyboard shortcuts: ON`.
- **`General → Event Settings`:** Default `60 mins` + `End 5 minutes earlier` ON, `Add invitations: Only if sender is known`, `Auto-add Google Meet: OFF`.
- **`Primary` Notifications:** Default `5 mins before` (notification), All-day `0 days before at 9:00 AM`, `Daily agenda: Email` (optional).
- **Speed Bookmark:** Bookmark `https://cal.new` as `+Cal`.

### Appointment Schedules (`Booking pages +`) Note
On free personal Google accounts, Appointment Schedules only check **`Primary`** for `Busy` conflicts (ignoring sub-calendars like `02_Courses` or `00_Salah`). Set your booking availability windows strictly during known free hours, add a `10-min` buffer and `Max 2 bookings/day`, and include 1 required `Topic / Agenda` form field.

---

## 🚀 Installation (3 Minutes)

1. Open [`https://script.google.com`](https://script.google.com) → **`+ New project`** (name it `LifeOS_CommandCenter`).
2. Left sidebar → **`Services (+)`** → add **`Google Calendar API`** and **`Tasks API`**.
3. Open **Project Settings (⚙️)** → check **`Show "appsscript.json" manifest file in editor`**.
4. Replace `appsscript.json` with [`appsscript.json`](./appsscript.json) and copy all **6 `.gs` files** from [`src/`](./src) into the project (`00_Setup_And_Config.gs`, `01_Calendar_Labels.gs`, `02_Salah_Sync.gs`, `03_Capacity_And_Stats.gs`, `04_Lore_Core.gs`, `04_Lore_Sync.gs`).
   - `02_Salah_Sync.gs` and the pair `04_Lore_Core.gs` + `04_Lore_Sync.gs` are optional plugins.
   - **Do not** copy `04_Lore_Core.test.js` into Apps Script — it is for local Node.js unit testing only.
5. Run **`setupLifeOS()`** once:
   - Auto-detects your primary calendar timezone.
   - Creates `LifeOS_Statistical_Database` (with `Weekly_History_V3`, `Daily_Snapshots_V3`, `Tag_History`, and `System_Config`).
   - Generates a random `RECALC_SECRET` inside **Script Properties**.
   - Creates missing sub-calendars and registers daily/weekly triggers idempotently.
6. Open `LifeOS_Statistical_Database → System_Config` to customize `Waking_Start`, `Waking_End`, `Salah_City`, `Salah_Country`, and pillar keywords—zero code edits required.

### Optional: 1-Tap Mobile Recalibration Web App (`doGet`)
1. **Deploy → New deployment → Web app** (`Execute as: Me`, `Who has access: Anyone`).
2. Grab your generated `RECALC_SECRET` from **Project Settings → Script Properties**.
3. Bookmark `<YOUR_WEB_APP_URL>?key=<RECALC_SECRET>` on your phone's home screen.
   *(Remember: after any future edit to `.gs` files, use **Deploy → Manage deployments → ✏️ Edit → Version: New version → Deploy**.)*

---

## 🧪 Local Testing & Modular Architecture (`04_Lore_*` V3)

The World Lore & Astronomy plugin is split into two files so pure logic stays isolated and unit-testable locally without touching Google's servers:

* **`src/04_Lore_Core.gs`** — 100% pure JavaScript (zero Google APIs):
  * Lunar phase & Supermoon proximity math (`perigee` heuristic)
  * Pure solar-equation daylight calculator (decoupled from `00_Salah`)
  * Tabular Hijri converter (`1st` of month + `Ayyam al-Beed 13/14/15`, approx.)
  * Haversine great-circle distance & USGS earthquake filter
  * NOAA `G3+` (`Kp >= 7`) solar storm parser (supports array & object formats)
  * Smart rocket launch priority filter (major agencies/vehicles standalone; minor launches tucked into the daily `📜` card)
  * Verified **2027–2030 eclipse catalog** (20 total: 10 solar + 10 lunar, with BD visibility notes)
  * **Revised Bangla Academy (2019)** 6 `Shadritu` season transitions & heritage milestones
  * Deterministic daily lore card payload builder (always enforces `transparency: "transparent"`)
* **`src/04_Lore_Sync.gs`** — Thin Apps Script adapter wired to `00_Setup_And_Config.gs` (`los_getTimezone_`, `los_getStatsSheet_`, `los_getConfig_`, `los_ensureCalendar_`), featuring `DRY_RUN` mode, per-feed `try/catch`, per-feed signatures (`lifeos_lore_sig`), and 3 independent sync windows:
  * **Future rolling (`today → +DAYS_AHEAD`):** Eclipses, Moons/Supermoons, Hijri anchors, Daylight, Bengali milestones, Meteor showers/Solstices, Asteroids (`<5 LD`), Launches, Daily `📜` card.
  * **Today-only live (`today`):** Wikipedia Featured Article (`/featured/YYYY/MM/DD` returns `404` for future dates).
  * **Recent past (`-7d → now`):** USGS Earthquakes (`M >= 6.5` global or `M >= 4.5` within `500 km`) & NOAA `G3+` Solar Storms (`Kp >= 7`).

### Running Unit Tests Locally (VS Code / Node.js)
```bash
cd modules/02-calendar-command-center/src
node --test
```

### Safe Upgrade Workflow
1. Branch locally and verify `node --test` passes.
2. Push/paste `.gs` files into Apps Script with **`DRY_RUN: true`** in `04_Lore_Sync.gs` and inspect every `[DRY] CREATE / UPDATE / DELETE` line in Execution Log.
3. Flip **`DRY_RUN: false`**, run once, then run a **second time immediately** to confirm idempotency (`+0 / ~0 / -0`).
4. Confirm `sendMorningCapacityCheck()` reports the exact same `Truly Free` hours (contract preserved).