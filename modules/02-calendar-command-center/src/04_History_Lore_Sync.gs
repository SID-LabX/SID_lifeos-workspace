// ============================================================================
// 04_HISTORY_LORE_SYNC.gs — Zero-Hardcode World Lore & Astronomy Engine
// Depends on: 00_Setup_And_Config.gs
// ============================================================================

function syncWorldLoreRolling() {
  Calendar.Calendars.get("primary");
  const tz = los_getTimezone_();
  const ss = los_getStatsSheet_();
  const sysCfg = los_getConfig_(ss);

  const CFG = {
    CAL_NAME: sysCfg.loreCalName,
    DAYS_AHEAD: sysCfg.loreDaysAhead,
    MAX_HOLIDAYS: 4,
    MAX_EVENTS: 10,
    MAX_BIRTHS: 1,
    MAX_DEATHS: 1,
    ENABLE_MOON_AND_RARE_ASTRO: true,
    ENABLE_NASA_ASTEROIDS: true,
    MAX_ASTEROID_LD: 5,
    ENABLE_ROCKET_LAUNCHES: true
  };

  const CONFIG_SIG = [
    CFG.MAX_HOLIDAYS, CFG.MAX_EVENTS, CFG.MAX_BIRTHS, CFG.MAX_DEATHS,
    CFG.ENABLE_MOON_AND_RARE_ASTRO, CFG.ENABLE_NASA_ASTEROIDS, CFG.MAX_ASTEROID_LD, CFG.ENABLE_ROCKET_LAUNCHES
  ].join("_");

  const token = ScriptApp.getOAuthToken();
  const calHeaders = { Authorization: `Bearer ${token}` };
  const calId = los_ensureCalendar_(CFG.CAL_NAME, tz, calHeaders);

  const now = new Date();
  const days = [];
  for (let i = 0; i < CFG.DAYS_AHEAD; i++) {
    const d = new Date(now.getTime() + i * 86400000);
    const nextD = new Date(d.getTime() + 86400000);
    days.push({
      mm: Utilities.formatDate(d, tz, "MM"),
      dd: Utilities.formatDate(d, tz, "dd"),
      mmdd: Utilities.formatDate(d, tz, "MM-dd"),
      label: Utilities.formatDate(d, tz, "MMM d"),
      yyyyMMdd: Utilities.formatDate(d, tz, "yyyy-MM-dd"),
      nextYyyyMMdd: Utilities.formatDate(nextD, tz, "yyyy-MM-dd"),
      offsetStr: Utilities.formatDate(d, tz, "XXX")
    });
  }

  const wMin = `${days[0].yyyyMMdd}T00:00:00${days[0].offsetStr}`;
  const lastD = days[days.length - 1];
  const wMax = `${lastD.yyyyMMdd}T23:59:59${lastD.offsetStr}`;

  const existingUrl =
    `https://www.googleapis.com/calendar/v3/calendars/${encodeURIComponent(calId)}/events` +
    `?singleEvents=true&maxResults=250&timeMin=${encodeURIComponent(wMin)}&timeMax=${encodeURIComponent(wMax)}`;
  const existingRes = UrlFetchApp.fetch(existingUrl, { headers: calHeaders, muteHttpExceptions: true });
  const existingItems = existingRes.getResponseCode() === 200 ? (JSON.parse(existingRes.getContentText()).items || []) : [];
  const existingByKey = {};
  for (const ev of existingItems) {
    const k = ev.extendedProperties && ev.extendedProperties.private && ev.extendedProperties.private.lifeos_lore_key;
    if (k) existingByKey[k] = ev;
  }

  const desiredEvents = [];
  const keepExistingKeys = new Set();

  // A. Wikipedia On This Day
  const wikiEnabled = (CFG.MAX_HOLIDAYS + CFG.MAX_EVENTS + CFG.MAX_BIRTHS + CFG.MAX_DEATHS) > 0;
  if (wikiEnabled) {
    for (const day of days) {
      const loreKey = `wiki_${day.yyyyMMdd}`;
      const existing = existingByKey[loreKey];
      const existingSig = existing && existing.extendedProperties && existing.extendedProperties.private.lifeos_lore_sig;
      if (existing && existingSig === CONFIG_SIG) {
        keepExistingKeys.add(loreKey);
        continue;
      }

      const wikiUrl = `https://api.wikimedia.org/feed/v1/wikipedia/en/onthisday/all/${day.mm}/${day.dd}`;
      const wikiRes = UrlFetchApp.fetch(wikiUrl, {
        headers: { "User-Agent": "LifeOS-Calendar-Lore/2.0 (personal-use)" },
        muteHttpExceptions: true
      });
      if (wikiRes.getResponseCode() !== 200) continue;

      const data = JSON.parse(wikiRes.getContentText());
      const rawEvents = [...(data.selected || [])];
      const seenTxt = new Set(rawEvents.map(e => e.text));
      for (const e of (data.events || [])) {
        if (!seenTxt.has(e.text)) { rawEvents.push(e); seenTxt.add(e.text); }
      }

      const holidays = (data.holidays || []).slice(0, CFG.MAX_HOLIDAYS);
      const events = rawEvents.slice(0, CFG.MAX_EVENTS);
      const births = (data.births || []).slice(0, CFG.MAX_BIRTHS);
      const deaths = (data.deaths || []).slice(0, CFG.MAX_DEATHS);

      const fmtLine = item => {
        const yr = item.year ? `[${item.year}] ` : "";
        const txt = (item.text || "").replace(/\s+/g, " ").trim();
        const url = (item.pages && item.pages[0] && item.pages[0].content_urls && item.pages[0].content_urls.desktop)
          ? item.pages[0].content_urls.desktop.page : "";
        return `• ${yr}${txt}${url ? `\n  🔗 ${url}` : ""}`;
      };

      let desc = `🏛️ WORLD LORE & OBSERVANCES — ${day.label}\n`;
      if (holidays.length) desc += `\n🌍 OBSERVANCES / SPECIAL DAYS\n${holidays.map(fmtLine).join("\n")}\n`;
      if (events.length) desc += `\n📜 HISTORY (${events.length})\n${events.map(fmtLine).join("\n\n")}\n`;
      if (births.length) desc += `\n🎂 NOTABLE BIRTHS\n${births.map(fmtLine).join("\n")}\n`;
      if (deaths.length) desc += `\n🕯️ NOTABLE DEATHS\n${deaths.map(fmtLine).join("\n")}\n`;

      const headlineSrc = events[0] || holidays[0] || births[0];
      if (!headlineSrc) continue;
      const leadTxt = (headlineSrc.text || "").replace(/\s+/g, " ").trim();
      const shortLead = leadTxt.length > 48 ? leadTxt.slice(0, 45) + "..." : leadTxt;
      const prefix = headlineSrc.year ? `📜 ${day.label} (${headlineSrc.year})` : `🌍 ${day.label}`;

      desiredEvents.push({
        summary: `${prefix}: ${shortLead}`,
        description: desc.trim(),
        start: { date: day.yyyyMMdd },
        end: { date: day.nextYyyyMMdd },
        transparency: "transparent",
        extendedProperties: { private: { lifeos_lore_key: loreKey, lifeos_lore_sig: CONFIG_SIG } }
      });
    }
  }

  // B. Moon Phases + Meteor Showers + Solstices
  if (CFG.ENABLE_MOON_AND_RARE_ASTRO) {
    const SYNODIC = 29.53058867;
    const EPOCH_MS = Date.UTC(2000, 0, 6, 18, 14, 0);
    const getLunarAge = ms => (((ms - EPOCH_MS) / 86400000) % SYNODIC + SYNODIC) % SYNODIC;

    const RARE_ASTRO_EVENTS = {
      "01-03": "🌠 Quadrantids Meteor Shower Peak (~120 meteors/hr — pre-dawn)",
      "03-20": "☀️ March Equinox (Equal Day & Night)",
      "04-22": "🌠 Lyrids Meteor Shower Peak (~18 meteors/hr)",
      "05-06": "🌠 Eta Aquariids Meteor Shower Peak (Halley's Comet debris!)",
      "06-21": "☀️ June Solstice (Northern Summer / Southern Winter)",
      "08-12": "🌠 Perseids Meteor Shower Peak (~100 meteors/hr — best show!)",
      "09-22": "🍂 September Equinox (Equal Day & Night)",
      "10-21": "🌠 Orionids Meteor Shower Peak (Halley's Comet debris)",
      "11-17": "🌠 Leonids Meteor Shower Peak",
      "12-13": "🌠 Geminids Meteor Shower Peak Night 1 (~120+ meteors/hr — look East after 9 PM!)",
      "12-14": "🌠 Geminids Meteor Shower Peak Night 2 (~120+ meteors/hr)",
      "12-21": "❄️ December Solstice (Northern Winter / Southern Summer)"
    };

    for (const day of days) {
      const noonMs = new Date(`${day.yyyyMMdd}T12:00:00${day.offsetStr}`).getTime();
      const ageNow = getLunarAge(noonMs);
      const agePrev = getLunarAge(noonMs - 86400000);

      let moonTitle = null;
      if (ageNow < agePrev) moonTitle = "🌑 New Moon (New Lunar Month Begins)";
      else if (agePrev < 7.3826 && ageNow >= 7.3826) moonTitle = "🌓 First Quarter Moon";
      else if (agePrev < 14.7653 && ageNow >= 14.7653) moonTitle = "🌕 Full Moon (Peak Illumination)";
      else if (agePrev < 22.1479 && ageNow >= 22.1479) moonTitle = "🌗 Last Quarter Moon";

      if (moonTitle) {
        desiredEvents.push({
          summary: moonTitle,
          description: `Lunar Cycle Age: ${ageNow.toFixed(1)} / 29.5 days`,
          start: { date: day.yyyyMMdd },
          end: { date: day.nextYyyyMMdd },
          transparency: "transparent",
          extendedProperties: { private: { lifeos_lore_key: `moon_${day.yyyyMMdd}`, lifeos_lore_sig: CONFIG_SIG } }
        });
      }

      if (RARE_ASTRO_EVENTS[day.mmdd]) {
        desiredEvents.push({
          summary: RARE_ASTRO_EVENTS[day.mmdd],
          description: "Annual Astronomical Milestone / Meteor Shower Peak (Best viewed away from city glare after midnight).",
          start: { date: day.yyyyMMdd },
          end: { date: day.nextYyyyMMdd },
          transparency: "transparent",
          extendedProperties: { private: { lifeos_lore_key: `astro_${day.yyyyMMdd}`, lifeos_lore_sig: CONFIG_SIG } }
        });
      }
    }
  }

  // C. NASA JPL Close-Approach Asteroids
  if (CFG.ENABLE_NASA_ASTEROIDS) {
    try {
      const cadUrl = `https://ssd-api.jpl.nasa.gov/cad.api?date-min=${days[0].yyyyMMdd}&date-max=${lastD.yyyyMMdd}&dist-max=${CFG.MAX_ASTEROID_LD}LD&sort=date&fullname=true`;
      const cadRes = UrlFetchApp.fetch(cadUrl, { muteHttpExceptions: true });
      if (cadRes.getResponseCode() === 200) {
        const cad = JSON.parse(cadRes.getContentText());
        const idx = f => (cad.fields || []).indexOf(f);
        const iDes = idx("des"), iCd = idx("cd"), iDist = idx("dist"), iVel = idx("v_rel"), iFull = idx("fullname");

        for (const row of (cad.data || []).slice(0, 15)) {
          const des = row[iDes];
          const full = (row[iFull] || des).trim();
          const cdStr = row[iCd];
          const distLD = (Number(row[iDist]) * 389.170375).toFixed(2);
          const velKms = Number(row[iVel]).toFixed(1);

          let approachDate;
          try { approachDate = Utilities.parseDate(cdStr, "UTC", "yyyy-MMM-dd HH:mm"); }
          catch (e) { approachDate = new Date(`${cdStr.replace(/-/g, " ")} UTC`); }
          if (isNaN(approachDate.getTime())) continue;

          const startIso = Utilities.formatDate(approachDate, tz, "yyyy-MM-dd'T'HH:mm:ssXXX");
          const endIso = Utilities.formatDate(new Date(approachDate.getTime() + 15 * 60000), tz, "yyyy-MM-dd'T'HH:mm:ssXXX");
          const cleanKey = `neo_${des.replace(/[^a-zA-Z0-9]/g, "")}_${startIso.slice(0, 10)}`;

          desiredEvents.push({
            summary: `☄️ Asteroid Flyby: ${des} (${distLD} LD)`,
            description: `NASA JPL Close Approach\nObject: ${full}\nMiss Distance: ${distLD} Lunar Distances\nRelative Speed: ${velKms} km/s\nTracker: https://cneos.jpl.nasa.gov/ca/`,
            start: { dateTime: startIso, timeZone: tz },
            end: { dateTime: endIso, timeZone: tz },
            transparency: "transparent",
            extendedProperties: { private: { lifeos_lore_key: cleanKey, lifeos_lore_sig: CONFIG_SIG } }
          });
        }
      }
    } catch (err) {
      Logger.log("NASA Asteroid API skipped: " + err.message);
    }
  }

  // D. Upcoming Rocket Launches
  if (CFG.ENABLE_ROCKET_LAUNCHES) {
    try {
      const startIsoUtc = new Date(wMin).toISOString();
      const endIsoUtc = new Date(wMax).toISOString();
      const llUrl = `https://ll.thespacedevs.com/2.3.0/launches/upcoming/?limit=20&mode=list&net__gte=${encodeURIComponent(startIsoUtc)}&net__lte=${encodeURIComponent(endIsoUtc)}`;
      const llRes = UrlFetchApp.fetch(llUrl, { muteHttpExceptions: true });
      if (llRes.getResponseCode() === 200) {
        const launches = JSON.parse(llRes.getContentText()).results || [];
        for (const r of launches) {
          if (!r.net) continue;
          const netDate = new Date(r.net);
          if (isNaN(netDate.getTime())) continue;

          const startIso = Utilities.formatDate(netDate, tz, "yyyy-MM-dd'T'HH:mm:ssXXX");
          const endIso = Utilities.formatDate(new Date(netDate.getTime() + 15 * 60000), tz, "yyyy-MM-dd'T'HH:mm:ssXXX");
          const status = (r.status && r.status.abbrev) ? r.status.abbrev : "TBD";
          const provider = r.lsp_name || (r.launch_service_provider && r.launch_service_provider.name) || "Space Agency";

          desiredEvents.push({
            summary: `🚀 Launch [${status}]: ${r.name}`,
            description: `Provider: ${provider}\nStatus: ${(r.status && r.status.name) || status}\nNET (Local): ${Utilities.formatDate(netDate, tz, "MMM d, h:mm a")}`,
            start: { dateTime: startIso, timeZone: tz },
            end: { dateTime: endIso, timeZone: tz },
            transparency: "transparent",
            extendedProperties: { private: { lifeos_lore_key: `launch_${r.id}`, lifeos_lore_sig: CONFIG_SIG } }
          });
        }
      }
    } catch (err) {
      Logger.log("Launch Library skipped: " + err.message);
    }
  }

  let created = 0, updated = 0, deleted = 0;
  const desiredKeys = new Set([...keepExistingKeys]);

  for (const ev of desiredEvents) {
    const k = ev.extendedProperties.private.lifeos_lore_key;
    desiredKeys.add(k);
    const ex = existingByKey[k];
    if (ex) {
      const exSig = ex.extendedProperties && ex.extendedProperties.private && ex.extendedProperties.private.lifeos_lore_sig;
      const sameTitle = ex.summary === ev.summary;
      const sameDesc = (ex.description || "") === (ev.description || "");
      const sameStart = ev.start.date ? (ex.start.date === ev.start.date) : (new Date(ex.start.dateTime).getTime() === new Date(ev.start.dateTime).getTime());
      if (exSig === CONFIG_SIG && sameTitle && sameDesc && sameStart) continue;

      UrlFetchApp.fetch(
        `https://www.googleapis.com/calendar/v3/calendars/${encodeURIComponent(calId)}/events/${ex.id}`,
        { method: "patch", contentType: "application/json", headers: calHeaders, payload: JSON.stringify(ev) }
      );
      updated++;
    } else {
      UrlFetchApp.fetch(
        `https://www.googleapis.com/calendar/v3/calendars/${encodeURIComponent(calId)}/events`,
        { method: "post", contentType: "application/json", headers: calHeaders, payload: JSON.stringify(ev) }
      );
      created++;
    }
  }

  for (const [k, ex] of Object.entries(existingByKey)) {
    if (!desiredKeys.has(k)) {
      UrlFetchApp.fetch(
        `https://www.googleapis.com/calendar/v3/calendars/${encodeURIComponent(calId)}/events/${ex.id}`,
        { method: "delete", headers: calHeaders }
      );
      deleted++;
    }
  }

  Logger.log(`${CFG.CAL_NAME} -> +${created} created | ~${updated} updated | -${deleted} deleted`);
}