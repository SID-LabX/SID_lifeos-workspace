# 📬 Module 01 — Gmail 100-Year Command Center

A scalable, multi-account Gmail architecture built around **10 permanent numbered pillars (`00`–`09`)**, **protocol-based filters (`filters-template.xml`)**, **4-icon Superstars**, and a **5-panel workflow dashboard**—designed to work identically across Personal, Professional, Sandbox/Test, and Academic accounts without per-sender filter sprawl.

---

## 🧠 Core Design Decisions

1. **Folders → Sticky Tags + Unified Archive:** Important emails are **Archived (`e`)**, never deleted. They leave `Inbox` while retaining all colored labels and staying 100% searchable in `All Mail`.
2. **Protocol-First Filtering (No Sender Sprawl):** Rather than creating 200 filters for individual companies or temporary semester codes, rules lock onto **universal `Subject:` protocols** (`OTP`, `receipt`, `refund`, `boarding pass`, `Privacy Policy`) and **lifelong `From:` domains** (`.edu`, `.ac.*`, `github.com`).
3. **Never Scan Body Text (`Has the words`) for General Categories:** Footers (`unsubscribe`), abbreviations (`SAT` = Saturday), and daily digest emails (`Daily Agenda`) trigger false positives in body text. General filters anchor strictly to `Subject:` and `From:`.
4. **The 90% Entropy Ceiling:** Filters handle ~85–90% of structured automated traffic. Remaining human conversations (`(no subject)`) and rare 1-off exceptions surface automatically in a pinned `in:inbox has:nouserlabels` panel (`💬 Unsorted & Humans`)—zero blind spots.

> Deep dive on Gmail tokenization, underscore/colon quirks, and rule mechanics: [`../../docs/gmail-filter-engineering.md`](../../docs/gmail-filter-engineering.md)

---

## 🗂️ The 10-Pillar Taxonomy (`00`–`09`)

Numbering root labels `00`–`09` forces consistent priority sorting across Web, Android, and iOS.

| Pillar | Purpose | Sub-Labels | Default `Skip Inbox`? |
| :--- | :--- | :--- | :---: |
| **`00. ⚡ Status`** | Temporary workflow states + reads | `Urgent`, `To Reply`, `Waiting`, `Read Later` | No *(Manual + Digests)* |
| **`01. 👤 Personal`** | Private human life outside work/school | `People & Family`, `ID & Legal`, `Health`, `Home & Utilities` | No |
| **`02. 🎓 Edu & Work`** | Academic & career lifecycle | `Applications`, `Scholarships & Aid`, `Study & Courses`, `Career & Jobs`, `Docs & Certs` | No |
| **`03. 💰 Finance`** | All money inflow/outflow & tax | `Banking & Cards`, `Payments & Bills`, `Receipts & Orders`, `Refunds & Disputes`, `Tax & Assets` | No |
| **`04. ✈️ Travel`** | Physical transit & stays | `Train & Bus`, `Flights & Trips`, `Stays`, `Events & Rides` | No |
| **`05. 🎮 Entertainment`** | Games & media | `Gaming`, `Streaming & Media` | **Yes** |
| **`06. 🌐 Social`** | Feeds, communities & campus flyers | `Networks`, `Communities` | **Yes** |
| **`07. 🛠️ Tech & Security`** | Disposable OTPs & dev/CI logs | `2FA & Alerts`, `Apps & Cloud` | Side accounts: **Yes** · Apps: **Yes** |
| **`08. 🗂️ Projects`** | Active temporary missions | *(Create/archive per project)* | No |
| **`09. 🗄️ Vault`** | Long-term reference & legal terms | `Manuals & Guides`, `Misc` | **Yes** *(+ Mark Read on Terms)* |

> Color contrast & Dark Mode palette guide: [`../../docs/dark-mode-palette-9-to-20.md`](../../docs/dark-mode-palette-9-to-20.md)

---

## 🚀 5-Minute Installation Guide

> **Strict Order:** Always import **Labels (`Step 1`) FIRST** and **Filters (`Step 2`) SECOND** so filters snap onto pre-colored, nested labels.

### Step 1: Clone the 10-Pillar Labels & Colors
1. Open [`https://script.google.com`](https://script.google.com) on the target Gmail account → **`+ New project`**.
2. Left sidebar → **`Services (+)`** → add **`Gmail API`**.
3. Copy [`scripts/importLabels.gs`](./scripts/importLabels.gs) into the editor.
4. Replace `const LABELS_TO_IMPORT = [];` with the JSON array from [`labels-schema.json`](./labels-schema.json) (or your own output from [`scripts/exportLabels.gs`](./scripts/exportLabels.gs)).
5. Click **Save (`Ctrl+S`) → `Run`** → authorize OAuth → refresh Gmail.
   *(Note: If a Workspace/University admin blocks Apps Script Gmail API, skip Step 1—Step 2 automatically creates any labels referenced by the filters.)*

### Step 2: Import the Universal Filters
1. In Gmail (Desktop): **Settings (⚙️) → See all settings → `Filters and Blocked Addresses`**.
2. Scroll to the bottom → **`Import filters`** → select [`filters-template.xml`](./filters-template.xml) → **`Open file`**.
3. Check the desired filters + **CHECK ✅ `Apply new filters to existing email`** → **`Create filters`**.
4. **Optional Multi-Account Archetype Tweaks:**
   - **Personal / Primary:** Keep `Skip the Inbox` **OFF** on Filter #1 (`2FA & Alerts`) so critical portal/account alerts remain visible.
   - **Sandbox / Dev / Professional:** Edit Filter #1 (`2FA & Alerts`) and turn `Skip the Inbox` **ON** to keep routine login codes out of Inbox.
   - **University / Campus:** Customize or remove Filter #15 (`Campus Flyers & Blood Donors`) based on your institution's domain.

### Step 3: Build the 5-Panel Workflow Command Center
1. **Enable 4-Icon Superstars (`Settings → General → Stars`):** Drag **Red Bang (`!`)**, **Purple Question (`?`)**, and **Green Check (`✓`)** next to Yellow Star (`★`) → **`Save Changes`**.
2. **Copy exact `label:` codes:** Click `00. ⚡ Status/Urgent`, `To Reply`, and `Waiting` in the sidebar and copy each `label:...` string from the search bar.
3. **Configure Multiple Inboxes (`Settings → Inbox`):**
   - `Inbox type`: **`Multiple inboxes`**
   - **Section 1:** `has:red-bang OR <Urgent-code>` → `🔥 Urgent / Do Today`
   - **Section 2:** `<To-Reply-code>` → `↩️ To Reply`
   - **Section 3:** `has:purple-question OR <Waiting-code>` → `⏳ Waiting / Tracking`
   - **Section 4:** `in:inbox has:nouserlabels` → `💬 Unsorted & Humans`
   - **Section 5:** `is:starred -has:red-bang -has:purple-question -has:green-check` → `⭐ Starred Priority`
   - `Maximum page size`: **`10`** | `Position`: **`Right of the inbox`** | `Importance markers`: **`No markers`**
4. Click **`Save Changes`** → press **`F5`** to render the panels.

### Step 4: Speed & Safety Polish
- **`General`:** Set `Undo Send` = **`30 seconds`**, `Keyboard shortcuts` = **`On`**.
- **`Advanced`:** Enable **`Auto-advance`** + **`Templates`** → `Save Changes` → go back to **`General → Auto-advance`** → **`Go to the next (newer) conversation`**.
- **`Labels`:** Set quiet categories (`05`, `06`, `07`, `09`) to **`show if unread`** under `Show in label list` while keeping `Show in message list` = **`show`**.