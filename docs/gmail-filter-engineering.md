# 🧠 Gmail Filter Engineering & Edge-Case Reference

Technical notes and empirical lessons learned while testing universal Gmail filters across multiple real-world accounts (Personal, Dev/Professional, Sandbox, and University Workspace).

---

## 1. Box Boolean Algebra
- **Across different boxes (`From` + `Subject`):** Combines with **`AND`**.
- **Spaces inside a single box:** Combines with **`AND`**.
- **Uppercase `OR` inside a box:** Combines with **`OR`** *(lowercase `or` breaks the query)*.
- **Combining `From` OR `Subject` in one filter:** Leave `From:` and `Subject:` empty, and write `(from:(...) OR subject:(...))` inside **`Has the words`**.

---

## 2. Gmail Tokenization & Matching Quirks (Verified Bugs)

1. **No `*` Wildcards:** Gmail chops addresses and text into tokens at `@`, `.`, `-`, `:`, and spaces. Use domain tokens (`edu`, `ac.bd`, `@domain.com`) instead of `*.edu`.
2. **Case-Insensitive Matching (`SAT` → `Saturday`):** Gmail ignores uppercase/lowercase. Putting bare `SAT` in an Admissions filter false-matches emails mentioning `"SAT, Oct 3rd"`. Always qualify short acronyms (`"SAT exam" OR "SAT score"`).
3. **Colon Stripping (`"Invitation:"` → `"Invitation"`):** Punctuation inside quotes is treated as whitespace/ignored, so `"Invitation:"` matches every `"Invitation"` everywhere.
4. **Underscores `_` Are NOT Separators:** Gmail treats `ACCOUNT_DELETION_SUBMISSION` as one unbreakable token—searching `"ACCOUNT_DELETION"` will not match it.
5. **The `Doesn't have` Trap:** Putting `discord reddit` (space-separated) inside `Doesn't have` compiles to `-(discord AND reddit)`. Always place exclusions in `Has the words` as `-from:(...)` or `-subject:(...)` with **zero space** after `-` or `:`.
6. **Why Body Text (`unsubscribe`, `Has the words`) Breaks Systems:** University mailing lists (Google Groups), government tax portals, and daily calendar digests include words like `unsubscribe`, `OTP`, or course codes in footers/bodies. General filters must lock strictly to **`Subject:`** and **`From:`**.
7. **`category:` Is Post-Filter:** Gmail assigns `category:promotions` / `social` *after* incoming filters evaluate, so `category:` conditions do not reliably fire on incoming mail.
8. **Parent vs. Sub-Label Search:** Querying a parent label (`label:02.-🎓-edu---work`) does **not** return emails that only carry a nested child label (`Applications`).

---

## 3. Multi-Account Delivery & Troubleshooting Notes
- **`All Mail` hides `Spam` and `Trash`:** Always search **`in:anywhere <query>`** when debugging missing verification emails.
- **2025–2026 Hard SMTP Enforcement:** Some local/regional transactional OTP subdomains fail SPF/DKIM/DMARC alignment and are rejected at SMTP (`550`) even while marketing/order servers from the same brand deliver normally.
- **Email-Swap Cooldowns (Dot-Trick Bypass):** Gmail ignores dots (`.`) before `@gmail.com` (`user.name@` = `username@`), while third-party sites treat dotted variants as distinct addresses when bypassing email-change locks.