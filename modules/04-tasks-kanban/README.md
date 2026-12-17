# ✅ Module 04 — Google Tasks Kanban & Gmail Bridge

A 5-column Kanban workflow on **`tasks.google.com`** designed to separate brain dumps, active weekly execution, delegated waiting items, repeating habits, and long-term ideas—while feeding directly into [`02-calendar-command-center`](../02-calendar-command-center) and bridging actionable emails from [`01-gmail-command-center`](../01-gmail-command-center).

---

## 🧠 The 4 Laws of Google Tasks

1. **Never put undated brain dumps onto the calendar grid:** Random thoughts live in `01_Inbox` with **NO date**. Only tasks you commit to execute this week enter `02_Active` with a date/time.
2. **Separate `Start Date/Time` from `Deadline`:**
   - **Start Date/Time** = *When you sit down to work on it* (timed block on the grid).
   - **Deadline** = *When it is due* (pinned cleanly in the top "All day" banner).
3. **Check off (`○ → ✓`), never delete finished tasks:** Keep completed items as timestamped proof-of-work in `Completed`. Only delete genuinely cancelled tasks.
4. **Strict Max-3 `Starred (★)` Rule:** Star only your **Top 3 non-negotiable tasks** for the day. Switch to `Starred` view when overwhelmed and ignore everything else until those 3 finish.

---

## 🗂️ The 5-Column Kanban List Architecture

| List Name | Purpose | Date / Time? | Sort Order (`⋮ → Sort by`) |
| :--- | :--- | :---: | :--- |
| **`01_Inbox`** | Instant brain dump (`Fix audio driver`, `Buy notebook`, `Email advisor`) | **NO Date** *(off grid)* | **`My order`** *(drag top priorities up)* |
| **`02_Active`** | Everything committed to execute **this week** (`Math Study`, `Lab 3`) | **YES — Date + Time + Color** | **`Date`** or **`Deadline`** |
| **`03_Waiting_For`** | Items blocked on **other people** (`Grade fix`, `Parcel`, `Refund`) | Optional **Follow-up Date** | **`Date`** |
| **`04_Daily_Habits`** | Auto-repeating maintenance (`Medicine!`, `Grooming`, `Room reset`) | **YES — Repeat ON** | **`My order`** |
| **`05_Someday`** | Future projects, books, movies, side ideas (zero weekly guilt) | **NO Date** | **`My order`** or **`Title`** |

### ⚡ Capacity Packer Time-Hint Syntax
> The Google Tasks API strips clock times (`1:10 PM`, `10:00 PM`) from `due` timestamps. For tasks that must stay pinned at exact hours inside `03_Capacity_And_Stats.gs`, include **`[duration] @time`** in the task's title or notes (e.g., `Medicine [10m] @10pm` or `Problem Set [1.5h] @2pm`).

---

## 📊 Execution Rules & Shortcuts

* **`Pending tasks` (365-Day Rollup):** Uncompleted past tasks roll into `Pending tasks` at the top of Today in Calendar. Keep it `≤ 3`: finish it, reschedule it, or strip the date back to `01_Inbox`.
* **`Show completed tasks` Toggle (`Day ▾ / Week ▾` in Calendar):** Turn **ON** during the day for reality checks; **OFF** to inspect remaining uncompleted work.
* **Appointment Schedule Conflict Rule:** Google Appointment Schedules ignore Tasks. For critical study blocks that must block external bookings, drag/copy the task onto `Primary` Calendar as a timed **`Busy`** event.

| Shortcut / Action (`tasks.google.com`) | Result |
| :--- | :--- |
| **`Enter`** | Create new task below |
| **`Ctrl + Up` / `Ctrl + Down`** | Reorder task priority up/down |
| **`Shift + Enter`** | Expand/collapse Details, Start Date, Deadline & Repeat |
| **Drag & Drop** | Drag a task from the Calendar right panel onto any hour slot |
| **`All tasks` → `Ctrl + F`** | Search workaround across every list |

---

## 📬 The Gmail → Tasks Pipeline (`Shift + T`)

1. Enable **`Keyboard shortcuts on`** in Gmail `Settings → General`.
2. Open any actionable email (assignment, bill deadline, form).
3. Press **`Shift + T`** → creates a Google Task in the open panel with a **direct clickable backlink to that email thread**.
4. Move to `02_Active` (or `03_Waiting_For`), add Date/Deadline + `[duration]` hint, then press **`e`** in Gmail to Archive the email.