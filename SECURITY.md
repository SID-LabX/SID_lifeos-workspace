# 🔐 Security Policy & Least-Privilege Model

## Supported Versions

| Version | Supported          |
| ------- | ------------------ |
| Latest  | :white_check_mark: |
| < 1.0   | :x:                |

## Reporting a Vulnerability

We take the security of this project seriously. If you believe you have found a security vulnerability, please do **NOT** open a public issue.

Instead, please report it privately via GitHub:
1. Navigate to the **Security** tab of this repository.
2. Click **Report a vulnerability** to open a private draft advisory.

### Response Timeline
- **Initial acknowledgment:** Within 48 hours.
- **Status update:** Within 7 business days with an assessment or patch plan.
- **Coordination:** Public release details will be coordinated before advisory publication.

---

## 🛡️ Architecture Security & Least-Privilege Model

LifeOS handles sensitive personal data (contacts, calendars, email metadata, and backups). All modules enforce strict isolation and Google OAuth manifest locks:

### 1. Explicit `oauthScopes` Ceiling (`appsscript.json`)
Rather than allowing Apps Script’s automatic scope inference to request broad permissions, manifests explicitly pin minimum required scopes:

| Resource | CRM Public Scope | Calendar Engine Scope | What Is Physically Blocked |
| :--- | :--- | :--- | :--- |
| **Contacts** | `contacts.readonly` | *(Not requested)* | Cannot edit, merge, or delete any contact (`403` enforced by Google OAuth) |
| **Gmail** | `gmail.readonly` *(REST `format=metadata`)* | *(Not requested; uses `script.send_mail` only)* | `GmailApp` is banned in read-only modules; cannot delete, trash, or alter mail |
| **Drive** | `drive.file` | *(Not requested)* | Can access **only** files/folders it creates (`Contacts_Auto_Backups`); blind to all other Drive files |
| **Tasks** | *(Not requested)* | `tasks.readonly` | Zero write/delete access to Google Tasks |
| **Calendar** | `calendar.readonly` | `calendar` | CRM is strictly read-only; Calendar engine only mutates bot-owned `lifeos_salah_key` / `lifeos_lore_key` events |

### 2. Zero Secrets in Source Code
- All database Sheet IDs (`LIFEOS_SHEET_ID`, `CRM_TARGET_SHEET_ID`), Drive backup folder IDs (`CRM_APP_BACKUP_FOLDER_ID`), and Web App authorization tokens (`RECALC_SECRET`) live strictly inside Google Apps Script **`ScriptProperties`** (`Project Settings → Script Properties`).
- **Rule for adopters:** Never paste live Web App `?key=...` URLs, personal `.xml` exports, or `.json` contact/label dumps into committed files (`.gitignore` excludes `personal-backups/`, `my-exports/`, `*.csv`, `*.vcf`, `.env`, and `.clasp.json`).

### 3. Self-Audit Checklist for Adopters
Before running any `.gs` module on your own Google account:
1. Open **Project Settings → Show `"appsscript.json"` manifest file in editor** and inspect `oauthScopes`.
2. Confirm `RECALC_SECRET` is set in **Script Properties** before deploying `doGet()` as a Web App.
3. Verify `Contacts_CRM_Sync.gs` contains no `GmailApp` or `ContactsApp` write calls.