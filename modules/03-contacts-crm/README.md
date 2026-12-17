# 📇 Module 03 — Read-Only Google Contacts CRM & 3-Format Backup

A **strictly read-only** Personal CRM engine that turns Google Contacts into a filterable, multi-word fuzzy-searchable Google Sheets database (`LifeOS_Contacts_CRM`) with unique-human deduplication, passive Gmail/Calendar interaction tracking, a hygiene auditor, and automated 3-format rolling Drive backups.

---

## 🧠 The 6 Core Laws

1. **Google Contacts = Sync Layer; Google Sheets = CRM Dashboard:** Google Contacts feeds your phone dialer, WhatsApp, Gmail, and Calendar. Advanced filtering, fuzzy multi-word search, and analytics live inside `LifeOS_Contacts_CRM`.
2. **Contacts Stay 100% Out of Maps (`Address` Stays Blank):** Avoid fighting rigid Western address forms. Link buildings in Notes via your Maps pin name (`BASE: North House`).
3. **`1 Phone Number = 1 Contact Card` (Never Merge Active/Secondary SIMs):** Merging multiple phone numbers onto one card causes duplicate WhatsApp chat names, broken contact sharing, and dialer blindness.
   - **Main Card:** Primary number + **ALL Emails**, **Birthday**, **Company**, **Relations**, and **Notes**.
   - **Secondary SIM Card (`Name — Work`):** Secondary number ONLY (**no Email, no Birthday**). Link to the main human via `Custom Field: Master` (or `MASTER:` in Notes).
4. **Keep Active Contacts Clean (Cold Archive Elsewhere):** Move obsolete contacts out of your daily synced account into an un-synced cold archive account rather than cluttering your phone dialer.
5. **Put Priority Names in `First name`:** Mobile dialers and WhatsApp ignore `Nickname` and `File as` for display and priority sorting.
6. **Progressive Enrichment:** Lock `Name + +CountryCode + State + Ring` on Day 1; enrich `Company`, `#tags`, and `CONTEXT:` naturally over time.

---

## 🏷️ 2-Axis Label Architecture (Max 6 Labels)

Every contact holds **1 State + 1 Ring**:

| Axis | Label | Cap | Purpose |
| :--- | :--- | :---: | :--- |
| **State** | **`00 · Inbox`** | Clear weekly | Quick street captures (`Name + Number`). Standardize every Sunday. |
| **State** | **`01 · Active`** | Unlimited | Standardized active contacts. |
| **Ring** | **`R1 · Core`** | **≤ 15 Humans** | Immediate family & closest inner circle. |
| **Ring** | **`R2 · Key`** | `15–40` | Close friends, key collaborators, mentors. |
| **Ring** | **`R3 · Orbit`** | Unlimited | Classmates, coworkers, extended relatives, acquaintances. |
| **Ring** | **`R4 · Ops`** | Unlimited | Services, technicians, shops, secondary SIM cards. |

---

## 🪪 Naming, Enums & `Notes` Conventions

* **Closest People (Nickname Priority):** `First name`: `Mom` | `Last name`: `— Legal Full Name`
* **Standard People:** `First Last`
* **Secondary SIMs:** `Same First` | `— [Device/Carrier/Country]` (e.g., `Alex — Work`)
* **Services (`R4 · Ops`):** `[Shop/Place] · [Role]` (e.g., `Apex Tech · Repair`)
* **Phones:** Strict E.164 (`+1...`, `+44...`, `+880...`) for automatic `Country` detection.
* **Phone Labels (`CRM_Config`):** `mobile`, `work`, `home`, `whatsapp`, `main`, `personal`, `business`.
* **Notes `#Tags` & Log Dates:** Any `#hashtag` (e.g., `#soc/family`, `#edu/cs`, `#ops/repair`) and `YYYY-MM-DD` date anywhere in `Notes` are automatically extracted.

---

## 📊 The 5-Tab Sheet Architecture (`LifeOS_Contacts_CRM`)

1. **`CRM_Search`:** Interactive multi-word + spaceless/dashless fuzzy search (`B1`) with **`All (Graph)`** vs **`Direct Only`** scope dropdown (`G1`).
2. **`CRM_Dashboard`:** Total Phone Cards vs. **Total Unique Humans**, Zero-Alert Hygiene Score %, Labels Breakdown (`R1` quota check), Auto-Detected Countries, 30-Day Birthday Radar, and Top `#Tags`.
3. **`Contacts_CRM`:** 24-column filterable master table with conditional formatting on `Hygiene_Alerts` and direct clickable `Google_Contacts_URL`.
4. **`Touch_Log`:** Optional 5-second mobile log (`Date | Name | Channel | Note`). `Days_Since_Touch` computes `MAX(Last_Emailed, Last_Meeting, Notes_YYYY-MM-DD, Touch_Log)`.
5. **`CRM_Config`:** Zero-code control panel for backup retention, hygiene booleans, `Secondary_Card_Pattern`, label role mapping, and `#Tag` aliases.

---

## 💾 Century-Proof 3-Format Rolling Backups

Running `backupContactsToDrive()` exports **3 open-standard formats** into an app-owned `Contacts_Auto_Backups` Drive folder (`drive.file` scope) with FIFO rotation (keeps latest `10` sets):
1. **Lossless Google Contacts CSV** (dynamic columns for all phones, emails, relations, websites, custom fields).
2. **RFC-2426 vCard 3.0 (`.vcf`)** (vendor-independent standard for Apple, Android, Proton, Nextcloud, Linux).
3. **Raw People API JSON** (complete metadata + Contact Groups dump).

---

## 🔐 Least-Privilege Security (`appsscript.json`)

This module’s public manifest locks OAuth scopes strictly to **read-only** across Contacts, Gmail, and Calendar (`contacts.readonly`, `gmail.readonly`, `calendar.readonly`), plus `drive.file` (sees only its own backup folder). `GmailApp` and `ContactsApp` write calls are excluded.

---

## 🚀 3-Minute Container-Bound Installation

1. Create a blank **Google Sheet** → **Extensions → Apps Script**.
2. Left sidebar → **`Services (+)`** → add:
   - **`People API`** (`People`)
   - **`Gmail API`** (`Gmail`)
   - **`Drive API`** (`Drive`)
   - **`Google Calendar API`** (`Calendar`)
3. Open **Project Settings (⚙️)** → check **`Show "appsscript.json" manifest file in editor`**.
4. Replace `appsscript.json` with [`appsscript.json`](./appsscript.json).
5. Paste [`src/Contacts_CRM_Sync.gs`](./src/Contacts_CRM_Sync.gs) into the code editor → Save (`Ctrl + S`).
6. Reload the Google Sheet → click the new top menu **`📇 LifeOS CRM → 🔄 Sync Contacts Now`** (or **`🚀 Sync + Backup Together`**).
7. *(Optional Automation)*: In Apps Script → **`Triggers`**, schedule `runWeeklyContactsBackupAndSync` weekly (e.g., Sunday night).