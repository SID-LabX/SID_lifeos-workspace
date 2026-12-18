// ============================================================================
// 02_SALAH_SYNC.gs — Zero-Hardcode Dynamic Prayer & Fasting Sync (With Retry)
// Depends on: 00_Setup_And_Config.gs
// ============================================================================

function syncDhakaSalahRolling() {
  syncSalahRolling(); // Backward-compatible alias
}

function syncSalahRolling() {
  Calendar.Calendars.get("primary");
  const tz = los_getTimezone_();
  const ss = los_getStatsSheet_();
  const cfg = los_getConfig_(ss);

  const INCLUDE_FORBIDDEN = true;
  const FORCE_FASTING_MODE = false;
  const SYNC_HIJRI_HOLIDAYS_TO_RADAR = false;
  const DURATIONS = { Fajr: 20, Dhuhr: 20, Jumah: 45, Asr: 20, Maghrib: 15, Isha: 20 };

  const token = ScriptApp.getOAuthToken();
  const headers = { Authorization: `Bearer ${token}` };

  const calListRes = UrlFetchApp.fetch("https://www.googleapis.com/calendar/v3/users/me/calendarList", { headers, muteHttpExceptions: true });
  const calList = calListRes.getResponseCode() === 200 ? (JSON.parse(calListRes.getContentText()).items || []) : [];

  const salahCalId = los_ensureCalendar_(cfg.salahCalName, tz, headers);
  const radarCal = calList.find(c => (c.summary || "").toLowerCase() === cfg.radarCalName.toLowerCase());

  const now = new Date();
  const days = [];
  const monthKeys = new Set();

  for (let i = 0; i < cfg.salahDaysAhead + 1; i++) {
    const d = new Date(now.getTime() + i * 86400000);
    const nextD = new Date(d.getTime() + 86400000);
    const yyyy = Utilities.formatDate(d, tz, "yyyy");
    const mm = Utilities.formatDate(d, tz, "MM");
    days.push({
      ddMMyyyy: Utilities.formatDate(d, tz, "dd-MM-yyyy"),
      yyyyMMdd: Utilities.formatDate(d, tz, "yyyy-MM-dd"),
      nextYyyyMMdd: Utilities.formatDate(nextD, tz, "yyyy-MM-dd"),
      offsetStr: Utilities.formatDate(d, tz, "XXX"),
      isFriday: Utilities.formatDate(d, tz, "EEE") === "Fri"
    });
    monthKeys.add(`${yyyy}-${Number(mm)}`);
  }

  const fetchAladhanMonth_ = (yr, mo) => {
    const url = `https://api.aladhan.com/v1/calendarByCity/${yr}/${mo}?city=${encodeURIComponent(cfg.salahCity)}&country=${encodeURIComponent(cfg.salahCountry)}&method=${cfg.salahMethod}&school=${cfg.salahSchool}`;
    let lastErr = "";
    for (let attempt = 1; attempt <= 3; attempt++) {
      try {
        const httpRes = UrlFetchApp.fetch(url, { muteHttpExceptions: true });
        const code = httpRes.getResponseCode();
        if (code === 200) {
          const parsed = JSON.parse(httpRes.getContentText());
          if (parsed && Array.isArray(parsed.data) && parsed.data.length > 0) {
            return parsed.data;
          }
          lastErr = `Empty data payload for ${yr}-${mo}`;
        } else {
          lastErr = `HTTP ${code} for ${yr}-${mo}`;
        }
      } catch (e) {
        lastErr = e.message;
      }
      if (attempt < 3) Utilities.sleep(attempt * 2500);
    }
    Logger.log(`Aladhan API failed after 3 attempts: ${lastErr}`);
    return null;
  };

  const dataByDate = {};
  for (const key of monthKeys) {
    const [yr, mo] = key.split("-");
    const entries = fetchAladhanMonth_(yr, mo);
    if (entries) {
      for (const entry of entries) {
        dataByDate[entry.date.gregorian.date] = entry;
      }
    }
  }

  if (Object.keys(dataByDate).length === 0) {
    throw new Error(`Aladhan API failed for ${cfg.salahCity} (${[...monthKeys].join(", ")}). Aborting loudly instead of silent completion.`);
  }

  const fmt12h = hhmm => {
    const [hStr, mStr] = hhmm.split(":");
    const h = Number(hStr);
    return `${h % 12 || 12}:${mStr} ${h >= 12 ? "PM" : "AM"}`;
  };
  const cleanHHMM = raw => (raw || "").split(" ")[0];
  const shiftIso = (baseIso, offsetMins) => {
    const d = new Date(new Date(baseIso).getTime() + offsetMins * 60000);
    return Utilities.formatDate(d, tz, "yyyy-MM-dd'T'HH:mm:ssXXX");
  };

  const syncWindowEvents = (calId, desiredEvents, timeMinIso, timeMaxIso) => {
    const existingUrl =
      `https://www.googleapis.com/calendar/v3/calendars/${encodeURIComponent(calId)}/events` +
      `?singleEvents=true&maxResults=500&timeMin=${encodeURIComponent(timeMinIso)}&timeMax=${encodeURIComponent(timeMaxIso)}`;
    const existingRes = UrlFetchApp.fetch(existingUrl, { headers, muteHttpExceptions: true });
    const existingItems = existingRes.getResponseCode() === 200 ? (JSON.parse(existingRes.getContentText()).items || []) : [];
    const byKey = {};
    for (const ev of existingItems) {
      const k = ev.extendedProperties && ev.extendedProperties.private && ev.extendedProperties.private.lifeos_salah_key;
      if (k) byKey[k] = ev;
    }

    let c = 0, u = 0;
    for (const ev of desiredEvents) {
      const k = ev.extendedProperties.private.lifeos_salah_key;
      const ex = byKey[k];
      if (ex) {
        const sameTitle = ex.summary === ev.summary;
        const sameStart = ev.start.date
          ? (ex.start.date === ev.start.date)
          : (new Date(ex.start.dateTime).getTime() === new Date(ev.start.dateTime).getTime());
        const sameEnd = ev.end.date
          ? (ex.end.date === ev.end.date)
          : (new Date(ex.end.dateTime).getTime() === new Date(ev.end.dateTime).getTime());
        if (sameTitle && sameStart && sameEnd) continue;

        UrlFetchApp.fetch(
          `https://www.googleapis.com/calendar/v3/calendars/${encodeURIComponent(calId)}/events/${ex.id}`,
          { method: "patch", contentType: "application/json", headers, payload: JSON.stringify(ev) }
        );
        u++;
      } else {
        UrlFetchApp.fetch(
          `https://www.googleapis.com/calendar/v3/calendars/${encodeURIComponent(calId)}/events`,
          { method: "post", contentType: "application/json", headers, payload: JSON.stringify(ev) }
        );
        c++;
      }
    }

    const desiredKeys = new Set(desiredEvents.map(e => e.extendedProperties.private.lifeos_salah_key));
    for (const [k, ex] of Object.entries(byKey)) {
      if (!desiredKeys.has(k)) {
        UrlFetchApp.fetch(
          `https://www.googleapis.com/calendar/v3/calendars/${encodeURIComponent(calId)}/events/${ex.id}`,
          { method: "delete", headers }
        );
      }
    }
    return { created: c, updated: u };
  };

  const salahEvents = [];
  const radarEvents = [];

  for (let i = 0; i < cfg.salahDaysAhead; i++) {
    const day = days[i];
    const entry = dataByDate[day.ddMMyyyy];
    if (!entry) continue;

    const t = entry.timings;
    const nextEntry = dataByDate[days[i + 1].ddMMyyyy];
    const hijri = entry.date.hijri;
    const isRamadan = Number(hijri.month.number) === 9;
    const isFastingDay = isRamadan || FORCE_FASTING_MODE;

    const fajr = cleanHHMM(t.Fajr);
    const sunrise = cleanHHMM(t.Sunrise);
    const dhuhr = cleanHHMM(t.Dhuhr);
    const asr = cleanHHMM(t.Asr);
    const maghrib = cleanHHMM(t.Maghrib);
    const sunset = cleanHHMM(t.Sunset || t.Maghrib);
    const isha = cleanHHMM(t.Isha);
    const imsak = cleanHHMM(t.Imsak);
    const nextFajr = nextEntry ? cleanHHMM(nextEntry.timings.Fajr) : fajr;

    const addTimed = (keySuffix, title, startHHMM, startOffsetMins, durMins, isBusy, desc) => {
      const baseIso = `${day.yyyyMMdd}T${startHHMM}:00${day.offsetStr}`;
      const startIso = startOffsetMins ? shiftIso(baseIso, startOffsetMins) : baseIso;
      const endIso = shiftIso(startIso, durMins);
      salahEvents.push({
        summary: title,
        description: desc || "",
        start: { dateTime: startIso, timeZone: tz },
        end: { dateTime: endIso, timeZone: tz },
        transparency: isBusy ? "opaque" : "transparent",
        extendedProperties: { private: { lifeos_salah_key: `${day.yyyyMMdd}_${keySuffix}` } }
      });
    };

    addTimed("Fajr", `Fajr (ends ${fmt12h(sunrise)})`, fajr, 0, DURATIONS.Fajr, true);
    addTimed(
      "Dhuhr",
      day.isFriday ? `Jumu'ah (ends ${fmt12h(asr)})` : `Dhuhr (ends ${fmt12h(asr)})`,
      dhuhr, 0, day.isFriday ? DURATIONS.Jumah : DURATIONS.Dhuhr, true
    );
    addTimed("Asr", `Asr (ends ${fmt12h(sunset)})`, asr, 0, DURATIONS.Asr, true);
    addTimed(
      "Maghrib",
      isFastingDay ? `🌅 Maghrib + Iftar (ends ${fmt12h(isha)})` : `Maghrib (ends ${fmt12h(isha)})`,
      maghrib, 0, DURATIONS.Maghrib, true
    );
    addTimed("Isha", `Isha (ends ${fmt12h(nextFajr)})`, isha, 0, DURATIONS.Isha, true);

    if (isFastingDay && imsak) {
      addTimed("Sahri", `🌙 Sahri Ends / Imsak (Fajr ${fmt12h(fajr)})`, imsak, 0, 10, true);
    }

    if (INCLUDE_FORBIDDEN) {
      addTimed("Forb_Sunrise", "⛔ Forbidden: Sunrise (Tulu)", sunrise, 0, 15, false, "No Salah until ~15m after sunrise.");
      addTimed("Forb_Zawaal", "⛔ Forbidden: Zawaal (Solar Noon)", dhuhr, -10, 10, false, "No Salah ~10m before Dhuhr.");
      addTimed("Forb_Sunset", "⛔ Forbidden: Sunset (Ghurub)", sunset, -15, 15, false, "Makruh/Haram ~15m before sunset (except that day's Asr).");
    }

    if (SYNC_HIJRI_HOLIDAYS_TO_RADAR && radarCal && Array.isArray(hijri.holidays) && hijri.holidays.length > 0) {
      radarEvents.push({
        summary: `🌙 ${hijri.holidays.join(" / ")}`,
        description: `Hijri Date: ${hijri.day} ${hijri.month.en} ${hijri.year} AH`,
        start: { date: day.yyyyMMdd },
        end: { date: day.nextYyyyMMdd },
        transparency: "transparent",
        extendedProperties: { private: { lifeos_salah_key: `hijri_${day.yyyyMMdd}` } }
      });
    }
  }

  const wStart = `${days[0].yyyyMMdd}T00:00:00${days[0].offsetStr}`;
  const lastDay = days[cfg.salahDaysAhead - 1];
  const wEnd = `${lastDay.yyyyMMdd}T23:59:59${lastDay.offsetStr}`;
  const sRes = syncWindowEvents(salahCalId, salahEvents, wStart, wEnd);

  if (radarCal && radarEvents.length > 0) {
    syncWindowEvents(radarCal.id, radarEvents, wStart, wEnd);
  }

  Logger.log(`${cfg.salahCalName} (${cfg.salahCity}, ${cfg.salahDaysAhead}d) -> +${sRes.created} / ~${sRes.updated}`);
}