# ⚡ LifeOS — Google Workspace Personal Operating System

![Google Apps Script](https://img.shields.io/badge/Google%20Apps%20Script-V8-4285F4?style=flat&logo=google)
![Architecture](https://img.shields.io/badge/Architecture-Zero%20Server%20%7C%20Modular-10B981?style=flat)
![OAuth](https://img.shields.io/badge/OAuth-Least%20Privilege-F43F5E?style=flat)
![License](https://img.shields.io/badge/License-Source--Available-F59E0B?style=flat)

A **zero-cost, zero-hardcoding, privacy-first Personal Operating System** built natively on **Google Workspace** (Gmail, Calendar, Tasks, Contacts, Maps, Drive, and Sheets) powered by **Google Apps Script**.

Instead of relying on fragmented paid SaaS tools or external servers, LifeOS turns Google’s native ecosystem into an integrated **email triage engine, capacity planner, statistical time-tracker, personal CRM, and mobility atlas**—with open-format portability (`.xml`, `.json`, `.csv`, RFC-2426 `.vcf`).

---

## 🗺️ System Architecture

```mermaid
flowchart LR
    G[📬 Gmail<br/>15-Filter Engine + Command Center] -->|Shift+T / Actionable| T[✅ Google Tasks<br/>5-Column Kanban]
    G -.->|Read-Only Metadata| CRM[📇 Contacts CRM<br/>Sheets + 3-Format Backup]
    T -->|Due Tasks + Duration Hints| CAL[📅 Calendar Command Center<br/>6 Layers + 9-to-20 Palette]
    CAL -->|Interval Merge + Bin Packing| BRIEF[📊 Morning / Recalc Brief<br/>HTML Email + 3-Tab Stats]
    CAL -.->|Meeting Attendees| CRM
    MAP[🗺️ Maps + My Maps<br/>10-Layer Mobility Atlas] -.->|Location Links / Plus Codes| CAL
```

---

## 🧩 Core Modules (Install Independently)

| Module | Problem Solved | Key Engineering Highlights |
| :--- | :--- | :--- |
| **[`01-gmail-command-center`](./modules/01-gmail-command-center)** | Eliminates inbox chaos without brittle per-sender rules | 10-pillar numbered taxonomy (`00`–`09`), 15 protocol-based filters (`filters-template.xml`), 5-panel workflow dashboard, Apps Script JSON color cloner |
| **[`02-calendar-command-center`](./modules/02-calendar-command-center)** | Replaces idealistic schedules with true remaining capacity | Overlapping-interval merging, greedy task bin-packer (`[30m] @1:10pm`), DST-safe `XXX` timezone math, `doGet()` mobile recalibration endpoint, optional Prayer & Astronomy/NASA JPL plugins |
| **[`03-contacts-crm`](./modules/03-contacts-crm)** | Fixes weak native contact search, multi-SIM WhatsApp bugs & lack of backups | Strict `contacts.readonly` + `gmail.readonly` OAuth lock, multi-word spaceless search (`CRM_Search`), unique-human vs multi-SIM grouping, rolling `.csv` + `.vcf` + `.json` backups with FIFO rotation |
| **[`04-tasks-kanban`](./modules/04-tasks-kanban)** | Prevents undated brain dumps from cluttering time blocks | 5-list Kanban workflow separating *Start Date* from *Deadline* + Gmail `Shift+T` bridge |
| **[`05-maps-mobility-atlas`](./modules/05-maps-mobility-atlas)** | Solves missing POIs & broken address forms in developing regions | Splits public POIs (`Lists`), daily bases (`Labeled`), and unlisted spots (`My Maps` 10-layer atlas) + offline Plus Code fallback |

---

## 📸 Visual Previews

| 📬 Gmail 10-Pillar Command Center | 📅 6-Layer Calendar (`9 → 20` Palette) |
| :---: | :---: |
| ![Gmail Command Center](./docs/screenshots/gcal.png) | ![Calendar Layers](./docs/screenshots/mail_label.png) |

| 📊 `[Life OS]` Morning Capacity Brief | 📇 Read-Only Contacts CRM (`CRM_Search`) |
| :---: | :---: |
| ![Capacity Brief](./docs/screenshots/03-capacity-brief-email.png) | ![Contacts CRM](./docs/screenshots/04-contacts-crm-search.png) |

---

## 🚀 Quickstart

Each module lives independently inside [`modules/`](./modules) with its own step-by-step setup guide:
1. **Gmail System:** [`modules/01-gmail-command-center/README.md`](./modules/01-gmail-command-center/README.md)
2. **Calendar & Capacity Engine:** [`modules/02-calendar-command-center/README.md`](./modules/02-calendar-command-center/README.md)
3. **Read-Only Contacts CRM:** [`modules/03-contacts-crm/README.md`](./modules/03-contacts-crm/README.md)
4. **Tasks Kanban & Gmail Bridge:** [`modules/04-tasks-kanban/README.md`](./modules/04-tasks-kanban/README.md)
5. **Maps & Mobility Atlas:** [`modules/05-maps-mobility-atlas/README.md`](./modules/05-maps-mobility-atlas/README.md)

See [`ARCHITECTURE.md`](./ARCHITECTURE.md) for algorithm & system-design details and [`SECURITY.md`](./SECURITY.md) for the OAuth least-privilege model.

---

## Contributing

We welcome contributions! Please review [CONTRIBUTING.md](CONTRIBUTING.md) and note that all contributors must sign our [Contributor License Agreement (CLA)](CLA.md) before pull requests can be merged.

## License

This project is licensed under the terms of the [PROPRIETARY SOURCE-AVAILABLE LICENSE](LICENSE).