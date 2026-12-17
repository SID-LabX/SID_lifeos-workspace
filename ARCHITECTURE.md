# 🏗️ LifeOS — System Architecture & Engineering Decisions

This document explains *why* LifeOS is engineered the way it is—covering the algorithms, data invariants, platform quirks, and scalability trade-offs across all five modules.

---

## 1. Core Architectural Principles

1. **Zero-Server, Zero-Cost Native Execution:** Everything executes inside Google’s V8 Apps Script runtime backed by Google Sheets, Drive, Calendar, Gmail, Tasks, and Contacts—zero third-party servers, zero recurring SaaS fees.
2. **Zero Hardcoding (`System_Config` & `CRM_Config`):** Timezones (`Calendar.Calendars.get("primary").timeZone`), waking hours, calculation methods, pillar keywords, label mappings, and backup retention counts live in user-editable Google Sheet config tabs rather than source code.
3. **Century-Proof Open Portability:** Every module exports to vendor-independent open standards (`.xml`, `.json`, `.csv`, RFC-2426 `.vcf`).
4. **Permanent Layers Over Temporary Phases:** Calendar sheets, Gmail root pillars (`00`–`09`), and `[PILLAR/Sub]` tags model lifelong domains (`[DEV]`, `[EDU]`, `[SOC]`, `[OPS]`, `[HLT]`, `[CAR]`, `[DIN]`, `[FUN]`) rather than temporary semesters or companies.

---

## 2. Key Algorithms & Engineering Subsystems

### A. Interval Merging & Greedy Task Bin-Packing (`03_Capacity_And_Stats.gs`)
Personal calendars frequently contain overlapping events across multiple sub-calendars (e.g., overlapping classes, prayer windows, and personal blocks). Naively summing event durations double-counts busy time and exaggerates unavailability.

1. **Interval Merging (`O(n log n)`):**
   - Collects all `opaque` (`Busy`), non-cancelled events across **all** user-owned calendars within `[Waking_Start, Waking_End]` (or `[Now, Waking_End]` during `doGet()` mobile recalibration).
   - Explicitly ignores `transparent` (`Free`) events and cancelled classes matched by `isCancelledTitle_()`.
   - Sorts intervals by start timestamp and merges overlapping/adjacent ranges before subtracting from the waking window to compute exact `TRULY FREE` time gaps.
2. **Two-Pass Greedy Task Bin-Packing:**
   - Parses task metadata (`[30m]`, `[1.5h]`, `@1:10pm`) via `parseTaskMeta_()` to work around Google Tasks API stripping clock times from `due` fields.
   - Deduplicates tasks that share an identical title with an existing Primary Calendar event.
   - Places time-pinned (`@HH:MM`) tasks into the earliest fitting gap at or after their preferred time (falling back to the earliest available gap if blocked), then packs unpinned tasks sequentially. Tasks that physically cannot fit are flagged in an explicit **`🚨 OVERBOOKED`** alert block.

### B. Idempotent State-Key & Config-Signature Sync (`02_Salah_Sync.gs`, `04_History_Lore_Sync.gs`)
- Bot-managed calendar events store private extended properties (`lifeos_salah_key`, `lifeos_lore_key`, `lifeos_lore_sig`).
- On every daily trigger, the engine compares desired state vs. existing calendar items: unchanged events are skipped (`0` API writes), modified parameters trigger targeted `PATCH` updates, and disabled feeds are automatically `DELETE`d without touching any human-created events.
- Uses per-day `Utilities.formatDate(d, tz, "XXX")` offsets and `Date.UTC()` day arithmetic so DST transitions and midnight boundaries never drift.

### C. `1 Phone Number = 1 Card` CRM Graph (`Contacts_CRM_Sync.gs`)
Merging multiple phone numbers onto a single Google Contact card causes real-world failures in WhatsApp (duplicate chat names, broken contact sharing) and mobile dialers.
- **Data Invariant:** Keep 1 phone number per Google Contact card; store shared metadata (`Email`, `Birthday`, `Company`, `Relations`, `Notes`) exclusively on the primary card.
- **Logical Deduplication:** `syncContactsCRM()` groups secondary cards under a single **`Master_Human`** key (via `Custom Field: Master`, `MASTER:` in Notes, or configurable `Secondary_Card_Pattern` regex) so `CRM_Dashboard` reports accurate **Unique Humans** alongside **Total Phone Cards**.
- **Spaceless/Dashless Fuzzy Search (`CRM_Search`):** Combines `BYROW` + `LAMBDA` + `ISNUMBER(SEARCH(SPLIT(...)))` against both raw text and `REGEXREPLACE(r, "[\s-]", "")` so phone numbers without dashes (`017...`) and multi-word queries across columns (`bracu cse`) match instantaneously, with an `All (Graph)` vs `Direct Only` scope toggle.

### D. The 90% Filter Entropy Ceiling (`01-gmail-command-center`)
Attempting to reach 100% email classification via static keyword filters creates unmaintainable filter sprawl and breaks when senders alter copywriting tone.
- **Design Decision:** Lock ~15 universal filters strictly to **`From:`** domains and **`Subject:`** protocol tokens (never scanning body text, where footers like `unsubscribe` or abbreviations like `SAT` cause false positives).
- **Zero-Blind-Spot Fallback:** Pin `in:inbox has:nouserlabels` directly onto the home screen (`💬 Unsorted & Humans`) via Multiple Inboxes so private human conversations (`(no subject)`) and the remaining ~10% edge cases surface automatically in one place.

---

## 3. ISO Week-Year & Timezone Correctness
- Weekly analytics keys use **`YYYY-'W'ww`** (ISO week-numbering year) rather than `yyyy-'W'ww` to prevent late-December weeks from colliding with January `W01` keys.
- `los_getTimezone_()` queries the primary Google Calendar timezone dynamically at runtime, eliminating silent drift from stale `appsscript.json` project defaults.