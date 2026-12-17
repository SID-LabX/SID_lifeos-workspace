# 🗺️ Module 05 — Google Maps & My Maps 10-Layer Mobility Atlas

A 3-tool spatial system built for regions where public Google Maps POIs are incomplete or street addressing is unstructured—separating **daily unmarked bases**, **verified public POIs**, **unlisted street infrastructure**, and **offline Plus Code fallbacks**.

---

## 🧠 The 5 Laws of Infinite Map Scaling

1. **Google Contacts stay 100% out of Google Maps (`Address` stays blank):** Never fight rigid Western address forms (`PO Box / Postal code`). Contacts store people; Maps stores physical buildings.
2. **Map the *Physical Building*, never the individual person:** If 5 relatives live in one house, create **ONE pin** (`Base — North House`). Track residents in pin notes or CRM.
3. **Use Each Tool Only for What It Does Best:**
   - **`Labeled` (`🟩`):** `~6–12` active everyday unmarked bases needing visible map text + Search bar access.
   - **`01_Safe_Bases` (`🏠` — Hidden List):** Deliberate redundant backup holding `+ Notes` & Plus Codes for those bases (hidden on map = zero icon collision).
   - **Standard `Lists` (`00`, `02`–`07`):** **Named Public Places ONLY** where Google already has an accurate public POI.
   - **`My Maps` (`01_Regional_Atlas`):** **ALL unlisted/unmarked places** (rare houses, unmarked shops, tea stalls, shortcuts, food courts).
4. **Respect Platform Caps & Bugs:**
   - **Lists Mobile Cap:** Lists slow down past `~2,000` pins (split regionally around `~1,000` pins if relocating).
   - **Starred (`⭐`) Desktop Bug:** Stops rendering on desktop past `~200` pins.
   - **`Labeled` Search Dependency:** Requires Google Account **`Web & App Activity` ON**—turning it off breaks search for `Home`, `Work`, and custom `Labeled` pins.
   - **Place ID Rot:** Public POIs occasionally vanish/get recreated; always fill `+ Note` with `[Place Name + Area + Key Detail]`.
5. **Keep Non-Daily Layers Hidden by Default:** Only `00_Temporary` and `02_Work_&_Study` stay visible daily.

---

## 📌 Standard Google Maps `Lists` (`00`–`07` + Built-Ins)

| # | List Name | Icon | Contents | Default State |
| :-: | :--- | :---: | :--- | :---: |
| **00** | **`00_Temporary`** | 🟠 | **Street Capture Inbox:** Save any spot on the street + `+ Note`. Process weekly into `Lists`/`My Maps` or delete. | **Show** |
| **01** | **`01_Safe_Bases`** | 🏠 | Redundant vault for `Home`, `Work`, and active `Base — ...` houses (**holds `+ Notes`, gate cues & Plus Codes**). | **Hidden** |
| **02** | **`02_Work_&_Study`** | 🏢 | Named offices, study cafes (`+ Note`: Wi-Fi/outlets), print shops, libraries. | **Show** |
| **03** | **`03_Transit_&_Logistics`** | 🎫 | Named bus counters, rail stations, metro gates, airports, pickup points. *(Use a non-bus emoji so pins stay distinct from Google's default blue transit icons at medium zoom.)* | **Show / Hide** |
| **04** | **`04_Food_Verified`** | 🍛 | **Personally tried `8+/10` spots ONLY** (`+ Note`: best dish, approx price, seating). | **Hidden** |
| **05** | **`05_Explore_Wishlist`** | 🔖 | Unverified recommendations. Visit → graduate to `04`/`07` or delete. | **Hidden** |
| **06** | **`06_Medical_&_Services`** | 🏥 | Named hospitals, diagnostic labs, pharmacies, banks, repair shops, tailors. | **Hidden** |
| **07** | **`07_Nature_&_Culture`** | 🌿 | Named parks, museums, landmarks, viewpoints globally. | **Hidden** |

**Built-In List Caps:** `❤️ Favorites` (`< 15` all-time named spots) · `⭐ Starred places` (`0` normally; temporary "Today's Route" scratchpad only) · `🚩 Want to go` (`0`) · `🧳 Travel plans` (active 3–5 day trips only).

---

## 🌍 `Google My Maps` (`mymaps.google.com`) — 10-Layer Regional Atlas

**Core Law:** `1 Country / Region = 1 Atlas` *(never split by city, because mobile Google Maps renders only **1 My Map** at a time)*. Store inside `Google Drive / 00_LifeOS_Maps`. Hard caps: `10` layers · `2,000` pins/layer · `10,000` pins total.

| Layer | Purpose & Contents |
| :--- | :--- |
| **`L01: Households & Rare Bases`** | Unmarked houses visited rarely (keeps `Labeled <= 12`) |
| **`L02: Unlisted Uni, Study & Print`** | Unmarked campus gates, print shops, study nooks |
| **`L03: Unlisted Transit & Pickups`** | Unlisted bus counters, highway stops, local pickup corners |
| **`L04: Unlisted Restaurants`** | Verified spots missing from public Maps |
| **`L05: Tea Stalls & Street Food`** | Street carts and local stalls |
| **`L06: Food Courts & Clusters`** | **1 PIN ONLY at main entrance** — list all stalls & dishes in Description |
| **`L07: Unlisted Services & Medical`** | Unmarked ATMs, clinics, mechanics *(style by `Type` column)* |
| **`L08: Shortcuts & Parking`** | Alley shortcuts & safe parking |
| **`L09: Unlisted Wishlist`** | Unverified unlisted spots |
| **`L10: Custom Routes & Zones`** | Pre-planned trip lines & zone polygons |

*Tip:* You can bulk-import POIs into any layer using [`atlas-layer-template.csv`](./atlas-layer-template.csv). On Android, open `Saved → Maps → Regional Atlas`, toggle layers, and **press Back once** (not `X`) to float layers over live GPS.

---

## 🧭 Offline Survival, Timeline & Calendar Integration

* **Offline Maps:** Download metro areas (`Profile → Offline maps`, Wi-Fi auto-update ON). Note: Offline Maps computes **Driving routes only**.
* **Offline Plus Code Fallback:** Because `My Maps` requires data, store critical rural/base **Plus Codes** (`XXXX+XXX, City`) inside **`01_Safe_Bases`** (cached offline) and a local offline note.
* **Timeline Cloud Protection:** `Profile → Your Timeline → Location & privacy settings` → **`Auto-delete: Don't auto-delete`** + enable **Encrypted Cloud Backup (`☁️`)**.
* **1-Tap Calendar Navigation:** Paste Maps Share links or Plus Codes into Google Calendar's **`Location`** field.
* **6-Month Backup:** `mymaps.google.com → Export KML/KMZ` + `takeout.google.com → Maps (your places)` + Android `Export Timeline data`.