// =========================================================
// 04_Lore_Sync.gs — Zero-Hardcode World Lore & Astronomy Engine (V3)
// Depends on: 00_Setup_And_Config.gs, 04_Lore_Core.gs
// Entry point (called by 4 AM Trigger & setupLifeOS): syncWorldLoreRolling()
// Contract: ALL events use transparency: "transparent" (never eats capacity!)
// =========================================================

function syncWorldLoreRolling() {
  Calendar.Calendars.get("primary");
  const tz = los_getTimezone_();
  const ss = los_getStatsSheet_();
  const sysCfg = los_getConfig_(ss);

  const CFG = {
    CAL_NAME: sysCfg.loreCalName,
    DAYS_AHEAD: sysCfg.loreDaysAhead,
    PAST_EVENT_LOOKBACK_DAYS: 7,     // For real-time USGS Quakes & NOAA Solar Storms
    DRY_RUN: true,                   // ⚠️ KEEP true FOR FIRST TEST RUN, then flip to false!

    // Preserved from your tuned V2 settings
    MAX_HOLIDAYS: 4,
    MAX_EVENTS: 10,
    MAX_BIRTHS: 1,
    MAX_DEATHS: 1,
    ENABLE_FEATURED_ARTICLE: true,   // Today-only live endpoint (skips future 404s cleanly)
    ENABLE_DAYLIGHT: true,           // Pure solar math (zero dependency on 00_Salah!)

    // Space & Astronomy
    ENABLE_MOON_AND_SUPERMOON: true,
    ENABLE_HIJRI_ANCHORS: true,      // 1st of Hijri month + Ayyam al-Beed (13/14/15)
    ENABLE_RARE_ASTRO: true,         // Meteor showers, solstices, equinoxes
    ENABLE_ECLIPSES: true,           // Verified 2027-2030 catalog with Dhaka visibility
    ENABLE_NASA_ASTEROIDS: true,
    MAX_ASTEROID_LD: 5,              // Your tightened V2 value!
    ENABLE_ROCKET_LAUNCHES: true,
    MINOR_LAUNCH_MODE: "card",       // "card" (inside daily card) | "event" | "skip"

    // Bengali Heritage & Seasons
    ENABLE_BENGALI_MILESTONES: true, // 6 Shadritu + Nabanna, Pohela Falgun, Book Fair

    // Real-Time Earth & Solar Weather (past/current observations)
    ENABLE_EARTHQUAKES: true,
    QUAKE_GLOBAL_MIN_MAG: 6.5,
    QUAKE_LOCAL_MIN_MAG: 4.5,
    QUAKE_LOCAL_RADIUS_KM: 500,
    ENABLE_SOLAR_STORMS: true,
    SOLAR_MIN_KP: 7                  // G3+ Strong/Severe/Extreme storms only
  };

  const token = ScriptApp.getOAuthToken();
  const calHeaders = { Authorization: `Bearer ${token}` };
  const calId = los_ensureCalendar_(CFG.CAL_NAME, tz, calHeaders);

  // Build dynamic future window using primary calendar timezone (no hardcoded +06:00!)
  const now = new Date();
  const days = [];
  for (let i = 0; i < CFG.DAYS_AHEAD; i++) {
    const d = new Date(now.getTime() + i * 86400000);
    const nextD = new Date(d.getTime() + 86400000);
    days.push({
      index: i,
      dateObj: d,
      tzOffsetStr: getTzOffsetStr_(d, tz),
      tzOffsetHrs: getTzOffsetHours_(d, tz),
      mm: Utilities.formatDate(d, tz, "MM"),
      dd: Utilities.formatDate(d, tz, "dd"),
      yyyy: Utilities.formatDate(d, tz, "yyyy"),
      mmdd: Utilities.formatDate(d, tz, "MM-dd"),
      label: Utilities.formatDate(d, tz, "MMM d"),
      yyyyMMdd: Utilities.formatDate(d, tz, "yyyy-MM-dd"),
      nextYyyyMMdd: Utilities.formatDate(nextD, tz, "yyyy-MM-dd")
    });
  }
  const todayDay = days[0];

  // Separate fetch windows so future sync NEVER deletes recent past Quakes/Solar events!
  const futureMinIso = `${days[0].yyyyMMdd}T00:00:00${days[0].tzOffsetStr}`;
  const futureMaxIso = `${days[days.length - 1].yyyyMMdd}T23:59:59${days[days.length - 1].tzOffsetStr}`;
  const pastStartDate = new Date(now.getTime() - CFG.PAST_EVENT_LOOKBACK_DAYS * 86400000);
  const pastStartStr = Utilities.formatDate(pastStartDate, tz, "yyyy-MM-dd");
  const pastMinIso = `${pastStartStr}T00:00:00${getTzOffsetStr_(pastStartDate, tz)}`;

  const existingFuture = fetchLoreEvents_(calId, calHeaders, futureMinIso, futureMaxIso);
  const existingPast = fetchLoreEvents_(calId, calHeaders, pastMinIso, futureMaxIso);

  // Per-feed signatures (changing one setting ONLY updates that feed!)
  const sigLaunch = computeFeedSig({ m: CFG.MINOR_LAUNCH_MODE, e: CFG.ENABLE_ROCKET_LAUNCHES });
  const sigWikiBase = computeFeedSig({
    h: CFG.MAX_HOLIDAYS, e: CFG.MAX_EVENTS, b: CFG.MAX_BIRTHS, d: CFG.MAX_DEATHS,
    dl: CFG.ENABLE_DAYLIGHT, ml: CFG.MINOR_LAUNCH_MODE, l: CFG.ENABLE_ROCKET_LAUNCHES,
    city: sysCfg.salahCity
  });
  const sigWikiToday = computeFeedSig({ base: sigWikiBase, tfa: CFG.ENABLE_FEATURED_ARTICLE });
  const sigNeo = computeFeedSig({ ld: CFG.MAX_ASTEROID_LD, e: CFG.ENABLE_NASA_ASTEROIDS });
  const sigStatic = computeFeedSig({
    v: 3, m: CFG.ENABLE_MOON_AND_SUPERMOON, h: CFG.ENABLE_HIJRI_ANCHORS,
    a: CFG.ENABLE_RARE_ASTRO, ec: CFG.ENABLE_ECLIPSES, bn: CFG.ENABLE_BENGALI_MILESTONES
  });
  const sigQuake = computeFeedSig({ g: CFG.QUAKE_GLOBAL_MIN_MAG, l: CFG.QUAKE_LOCAL_MIN_MAG, r: CFG.QUAKE_LOCAL_RADIUS_KM });
  const sigSolar = computeFeedSig({ kp: CFG.SOLAR_MIN_KP });

  const desiredFuture = [];
  const keepFutureKeys = new Set();

  // A. ROCKET LAUNCHES (Fetch first so minor launches tuck into daily card!)
  const minorLaunchesByDay = {};
  if (CFG.ENABLE_ROCKET_LAUNCHES) {
    const launches = safeFetchLaunches_(futureMinIso, futureMaxIso);
    for (const r of launches) {
      if (!r.net) continue;
      const netDate = new Date(r.net);
      if (isNaN(netDate.getTime())) continue;
      const dayKey = Utilities.formatDate(netDate, tz, "yyyy-MM-dd");
      const localTimeStr = Utilities.formatDate(netDate, tz, "MMM d, h:mm a");
      const status = (r.status && r.status.abbrev) ? r.status.abbrev : "TBD";
      const provider = r.lsp_name || (r.launch_service_provider && r.launch_service_provider.name) || "Space Agency";
      const tier = classifyLaunch(r);

      if (tier === "major" || CFG.MINOR_LAUNCH_MODE === "event") {
        const startIso = formatLocalIso_(netDate, tz);
        const endIso = formatLocalIso_(new Date(netDate.getTime() + 15 * 60000), tz);
        desiredFuture.push({
          summary: `🚀 Launch [${status}]: ${r.name}`,
          description: `Provider: ${provider}\nTier: ${tier.toUpperCase()}\nStatus: ${(r.status && r.status.name) || status}\nNET (${sysCfg.salahCity}): ${localTimeStr}`,
          start: { dateTime: startIso, timeZone: tz },
          end: { dateTime: endIso, timeZone: tz },
          transparency: "transparent",
          extendedProperties: { private: { lifeos_lore_key: `launch_${r.id}`, lifeos_lore_sig: sigLaunch } }
        });
      } else if (CFG.MINOR_LAUNCH_MODE === "card") {
        if (!minorLaunchesByDay[dayKey]) minorLaunchesByDay[dayKey] = [];
        minorLaunchesByDay[dayKey].push({ name: r.name, status, provider, dhakaTimeStr: localTimeStr });
      }
    }
  }

  // B. DAILY WIKIPEDIA LORE + DAYLIGHT + FEATURED ARTICLE (TODAY ONLY)
  const wikiEnabled = (CFG.MAX_HOLIDAYS + CFG.MAX_EVENTS + CFG.MAX_BIRTHS + CFG.MAX_DEATHS) > 0 || CFG.ENABLE_FEATURED_ARTICLE || CFG.ENABLE_DAYLIGHT;
  if (wikiEnabled) {
    let todayTfa = null;
    if (CFG.ENABLE_FEATURED_ARTICLE) {
      todayTfa = safeFetchWikiTfa_(todayDay.yyyy, todayDay.mm, todayDay.dd);
    }

    for (const day of days) {
      const loreKey = `wiki_${day.yyyyMMdd}`;
      const isToday = day.index === 0;
      const dayMinors = minorLaunchesByDay[day.yyyyMMdd] || [];
      const daySig = isToday
      ? computeFeedSig({ s: sigWikiToday, m: dayMinors.length, hasTfa: Boolean(todayTfa) })
      : computeFeedSig({ s: sigWikiBase, m: dayMinors.length });

      const existing = existingFuture[loreKey];
      const existingSig = existing && existing.extendedProperties && existing.extendedProperties.private && existing.extendedProperties.private.lifeos_lore_sig;
      if (existing && existingSig === daySig) {
        keepFutureKeys.add(loreKey);
        continue;
      }

      const wikiData = safeFetchWikiAll_(day.mm, day.dd);
      const rawEvents = wikiData ? [...(wikiData.selected || [])] : [];
      const seenTxt = new Set(rawEvents.map(e => e.text));
      if (wikiData) {
        for (const e of (wikiData.events || [])) {
          if (!seenTxt.has(e.text)) { rawEvents.push(e); seenTxt.add(e.text); }
        }
      }

      const card = buildDailyLoreCard({
        day,
        cityLabel: sysCfg.salahCity,
        holidays: wikiData ? (wikiData.holidays || []).slice(0, CFG.MAX_HOLIDAYS) : [],
        events: rawEvents.slice(0, CFG.MAX_EVENTS),
        births: wikiData ? (wikiData.births || []).slice(0, CFG.MAX_BIRTHS) : [],
        deaths: wikiData ? (wikiData.deaths || []).slice(0, CFG.MAX_DEATHS) : [],
        tfa: isToday ? todayTfa : null,
        sunTimes: CFG.ENABLE_DAYLIGHT ? computeDhakaSunTimes(day.yyyyMMdd, LORE_CONST.DHAKA_LAT, LORE_CONST.DHAKA_LON, day.tzOffsetHrs) : null,
        minorLaunches: dayMinors,
        sig: daySig
      });
      if (card) desiredFuture.push(card);
    }
  }

  // C. MOON/SUPERMOON, HIJRI ANCHORS, METEOR/SOLSTICES, ECLIPSES, BENGALI
  for (const day of days) {
    if (CFG.ENABLE_MOON_AND_SUPERMOON) {
      const noonMs = new Date(`${day.yyyyMMdd}T12:00:00${day.tzOffsetStr}`).getTime();
      const moon = detectMoonPhase(noonMs - 86400000, noonMs);
      if (moon) {
        desiredFuture.push({
          summary: moon.title,
          description: moon.desc,
          start: { date: day.yyyyMMdd },
          end: { date: day.nextYyyyMMdd },
          transparency: "transparent",
          extendedProperties: { private: { lifeos_lore_key: `moon_${day.yyyyMMdd}`, lifeos_lore_sig: sigStatic } }
        });
      }
    }

    if (CFG.ENABLE_HIJRI_ANCHORS) {
      const hijri = getHijriApprox(day.yyyyMMdd);
      if (hijri.day === 1) {
        desiredFuture.push({
          summary: `🌙 1st ${hijri.monthName} ${hijri.year} AH (approx.)`,
          description: "Start of new Hijri month (tabular astronomy — verify official local moon sighting).",
          start: { date: day.yyyyMMdd },
          end: { date: day.nextYyyyMMdd },
          transparency: "transparent",
          extendedProperties: { private: { lifeos_lore_key: `hijri_${day.yyyyMMdd}`, lifeos_lore_sig: sigStatic } }
        });
      } else if (hijri.day === 13 || hijri.day === 14 || hijri.day === 15) {
        desiredFuture.push({
          summary: `⚪ White Day (Ayyam al-Beed) — ${hijri.day} ${hijri.monthName}`,
          description: `Sunnah fasting window (${hijri.day} ${hijri.monthName} ${hijri.year} AH approx. — verify local moon sighting).`,
          start: { date: day.yyyyMMdd },
          end: { date: day.nextYyyyMMdd },
          transparency: "transparent",
          extendedProperties: { private: { lifeos_lore_key: `hijri_${day.yyyyMMdd}`, lifeos_lore_sig: sigStatic } }
        });
      }
    }

    if (CFG.ENABLE_RARE_ASTRO && RARE_ASTRO_ANNUAL[day.mmdd]) {
      desiredFuture.push({
        summary: RARE_ASTRO_ANNUAL[day.mmdd],
        description: "Annual Astronomical Milestone / Meteor Shower Peak (best viewed away from city lights).",
        start: { date: day.yyyyMMdd },
        end: { date: day.nextYyyyMMdd },
        transparency: "transparent",
        extendedProperties: { private: { lifeos_lore_key: `astro_${day.yyyyMMdd}`, lifeos_lore_sig: sigStatic } }
      });
    }

    if (CFG.ENABLE_BENGALI_MILESTONES && BENGALI_MILESTONES[day.mmdd]) {
      const bm = BENGALI_MILESTONES[day.mmdd];
      desiredFuture.push({
        summary: bm.title,
        description: `${bm.desc}\n(Official Revised Bangla Academy Calendar — 2019)`,
        start: { date: day.yyyyMMdd },
        end: { date: day.nextYyyyMMdd },
        transparency: "transparent",
        extendedProperties: { private: { lifeos_lore_key: `bengali_${day.yyyyMMdd}`, lifeos_lore_sig: sigStatic } }
      });
    }
  }

  if (CFG.ENABLE_ECLIPSES) {
    const windowSet = new Set(days.map(d => d.yyyyMMdd));
    for (const ec of ECLIPSE_CATALOG_2027_2030) {
      if (!windowSet.has(ec.dateBst)) continue;
      const peakDate = new Date(ec.dateUtc);
      const startIso = formatLocalIso_(peakDate, tz);
      const endIso = formatLocalIso_(new Date(peakDate.getTime() + 30 * 60000), tz);
      const visBadge = ec.bdVisible ? "👀 VISIBLE IN BD" : "🌍 Global";
      const icon = ec.kind === "Solar" ? "🌞" : "🌒";
      desiredFuture.push({
        summary: `${icon} [${visBadge}] ${ec.type} ${ec.kind} Eclipse`,
        description: `${ec.bdNote}\nGlobal Peak (UTC): ${ec.dateUtc}\nPeak (Local): ${Utilities.formatDate(peakDate, tz, "MMM d, h:mm a")}`,
        start: { dateTime: startIso, timeZone: tz },
        end: { dateTime: endIso, timeZone: tz },
        transparency: "transparent",
        extendedProperties: { private: { lifeos_lore_key: `eclipse_${ec.dateBst}_${ec.kind}`, lifeos_lore_sig: sigStatic } }
      });
    }
  }

  // D. NASA JPL CLOSE-APPROACH ASTEROIDS (< MAX_ASTEROID_LD)
  if (CFG.ENABLE_NASA_ASTEROIDS) {
    const asteroids = safeFetchAsteroids_(days[0].yyyyMMdd, days[days.length - 1].yyyyMMdd, CFG.MAX_ASTEROID_LD, tz);
    for (const a of asteroids) {
      desiredFuture.push({
        summary: `☄️ Asteroid Flyby: ${a.des} (${a.distLD} LD)`,
        description: `NASA JPL Close Approach\nObject: ${a.full}\nMiss Distance: ${a.distLD} Lunar Distances\nSpeed: ${a.velKms} km/s\nTracker: https://cneos.jpl.nasa.gov/ca/`,
        start: { dateTime: a.startIso, timeZone: tz },
        end: { dateTime: a.endIso, timeZone: tz },
        transparency: "transparent",
        extendedProperties: { private: { lifeos_lore_key: a.key, lifeos_lore_sig: sigNeo } }
      });
    }
  }

  // E. REAL-TIME PAST OBSERVATIONS (-7d -> now): USGS QUAKES & NOAA SOLAR STORMS
  const desiredPast = [];
  if (CFG.ENABLE_EARTHQUAKES) {
    const quakes = safeFetchQuakes_(pastMinIso, now.toISOString(), CFG);
    for (const q of quakes) {
      const qDate = new Date(q.timeMs);
      const startIso = formatLocalIso_(qDate, tz);
      const endIso = formatLocalIso_(new Date(qDate.getTime() + 15 * 60000), tz);
      const badge = q.isLocalNotable ? `🇧🇩 NEAR ${sysCfg.salahCity.toUpperCase()} (${q.distKm}km)` : "🌋 GLOBAL";
      desiredPast.push({
        summary: `[${badge}] M${q.mag.toFixed(1)} Earthquake — ${q.place}`,
        description: `Magnitude: M${q.mag.toFixed(1)}\nDepth: ${q.depthKm} km\nDistance from ${sysCfg.salahCity}: ${q.distKm} km\nSource: USGS ${q.url}`,
        start: { dateTime: startIso, timeZone: tz },
        end: { dateTime: endIso, timeZone: tz },
        transparency: "transparent",
        extendedProperties: { private: { lifeos_lore_key: `quake_${q.id}`, lifeos_lore_sig: sigQuake } }
      });
    }
  }

  if (CFG.ENABLE_SOLAR_STORMS) {
    const storms = safeFetchSolarStorms_(CFG.SOLAR_MIN_KP);
    for (const st of storms) {
      const nextD = new Date(new Date(`${st.dayUtc}T12:00:00Z`).getTime() + 86400000);
      const nextDayStr = Utilities.formatDate(nextD, "UTC", "yyyy-MM-dd");
      desiredPast.push({
        summary: `🧲 Solar Storm Alert: ${st.gScale} (Kp ${st.kp.toFixed(1)})`,
        description: `NOAA SWPC Planetary K-Index peaked at Kp ${st.kp.toFixed(1)} (${st.gScale}) around ${st.timeTag} UTC.`,
        start: { date: st.dayUtc },
        end: { date: nextDayStr },
        transparency: "transparent",
        extendedProperties: { private: { lifeos_lore_key: `solar_${st.dayUtc}`, lifeos_lore_sig: sigSolar } }
      });
    }
  }

  const fRes = applyLoreSync_(calId, calHeaders, existingFuture, desiredFuture, keepFutureKeys, null, CFG.DRY_RUN);
  const pRes = applyLoreSync_(calId, calHeaders, existingPast, desiredPast, new Set(), ["quake_", "solar_"], CFG.DRY_RUN);

  const mode = CFG.DRY_RUN ? "[DRY RUN — NO CHANGES WRITTEN]" : "[LIVE]";
  Logger.log(`${mode} (${tz}) Future -> +${fRes.c} / ~${fRes.u} / -${fRes.d} | Past (Quakes/Solar) -> +${pRes.c} / ~${pRes.u} / -${pRes.d}`);
}

// =========================================================
// TIMEZONE HELPERS & GOOGLE ADAPTERS
// =========================================================
function getTzOffsetStr_(dateObj, tz) {
  const z = Utilities.formatDate(dateObj, tz, "Z"); // e.g. "+0600"
  return `${z.slice(0, 3)}:${z.slice(3)}`;
}

function getTzOffsetHours_(dateObj, tz) {
  const z = Utilities.formatDate(dateObj, tz, "Z");
  const sign = z[0] === "-" ? -1 : 1;
  return sign * (Number(z.slice(1, 3)) + Number(z.slice(3, 5)) / 60);
}

function formatLocalIso_(dateObj, tz) {
  return `${Utilities.formatDate(dateObj, tz, "yyyy-MM-dd'T'HH:mm:ss")}${getTzOffsetStr_(dateObj, tz)}`;
}

function fetchLoreEvents_(calId, headers, timeMinIso, timeMaxIso) {
  const url =
    `https://www.googleapis.com/calendar/v3/calendars/${encodeURIComponent(calId)}/events` +
    `?singleEvents=true&maxResults=500&timeMin=${encodeURIComponent(timeMinIso)}&timeMax=${encodeURIComponent(timeMaxIso)}`;
  const items = JSON.parse(UrlFetchApp.fetch(url, { headers }).getContentText()).items || [];
  const byKey = {};
  for (const ev of items) {
    const k = ev.extendedProperties && ev.extendedProperties.private && ev.extendedProperties.private.lifeos_lore_key;
    if (k) byKey[k] = ev;
  }
  return byKey;
}

function applyLoreSync_(calId, headers, existingByKey, desiredEvents, keepKeys, managedPrefixes, dryRun) {
  let c = 0, u = 0, d = 0;
  const desiredKeys = new Set([...keepKeys]);

  for (const ev of desiredEvents) {
    const k = ev.extendedProperties.private.lifeos_lore_key;
    desiredKeys.add(k);
    const ex = existingByKey[k];
    if (ex) {
      const exSig = ex.extendedProperties && ex.extendedProperties.private && ex.extendedProperties.private.lifeos_lore_sig;
      const newSig = ev.extendedProperties.private.lifeos_lore_sig;
      const sameTitle = ex.summary === ev.summary;
      const sameDesc = (ex.description || "") === (ev.description || "");
      const sameStart = ev.start.date
        ? (ex.start.date === ev.start.date)
        : (new Date(ex.start.dateTime).getTime() === new Date(ev.start.dateTime).getTime());
      if (exSig === newSig && sameTitle && sameDesc && sameStart) continue;

      if (dryRun) Logger.log(`[DRY] UPDATE: ${ev.summary}`);
      else UrlFetchApp.fetch(
        `https://www.googleapis.com/calendar/v3/calendars/${encodeURIComponent(calId)}/events/${ex.id}`,
        { method: "patch", contentType: "application/json", headers, payload: JSON.stringify(ev) }
      );
      u++;
    } else {
      if (dryRun) Logger.log(`[DRY] CREATE: ${ev.summary}`);
      else UrlFetchApp.fetch(
        `https://www.googleapis.com/calendar/v3/calendars/${encodeURIComponent(calId)}/events`,
        { method: "post", contentType: "application/json", headers, payload: JSON.stringify(ev) }
      );
      c++;
    }
  }

  for (const [k, ex] of Object.entries(existingByKey)) {
    const isManaged = managedPrefixes
      ? managedPrefixes.some(p => k.startsWith(p))
      : (!k.startsWith("quake_") && !k.startsWith("solar_"));
    if (isManaged && !desiredKeys.has(k)) {
      if (dryRun) Logger.log(`[DRY] DELETE: ${ex.summary}`);
      else UrlFetchApp.fetch(
        `https://www.googleapis.com/calendar/v3/calendars/${encodeURIComponent(calId)}/events/${ex.id}`,
        { method: "delete", headers }
      );
      d++;
    }
  }
  return { c, u, d };
}

function safeFetchWikiAll_(mm, dd) {
  try {
    const res = UrlFetchApp.fetch(`https://api.wikimedia.org/feed/v1/wikipedia/en/onthisday/all/${mm}/${dd}`, {
      headers: { "User-Agent": "LifeOS-Calendar-Lore/3.0 (personal-use)" },
      muteHttpExceptions: true
    });
    return res.getResponseCode() === 200 ? JSON.parse(res.getContentText()) : null;
  } catch (e) { Logger.log("Wiki /all error: " + e.message); return null; }
}

function safeFetchWikiTfa_(yyyy, mm, dd) {
  try {
    const res = UrlFetchApp.fetch(`https://api.wikimedia.org/feed/v1/wikipedia/en/featured/${yyyy}/${mm}/${dd}`, {
      headers: { "User-Agent": "LifeOS-Calendar-Lore/3.0 (personal-use)" },
      muteHttpExceptions: true
    });
    if (res.getResponseCode() !== 200) return null;
    const tfa = JSON.parse(res.getContentText()).tfa;
    if (!tfa) return null;
    return {
      title: (tfa.titles && tfa.titles.normalized) || tfa.title || "",
      extract: (tfa.extract || "").slice(0, 320).trim(),
      url: (tfa.content_urls && tfa.content_urls.desktop) ? tfa.content_urls.desktop.page : ""
    };
  } catch (e) { Logger.log("Wiki TFA error: " + e.message); return null; }
}

function safeFetchAsteroids_(startStr, endStr, maxLD, tz) {
  try {
    const res = UrlFetchApp.fetch(
      `https://ssd-api.jpl.nasa.gov/cad.api?date-min=${startStr}&date-max=${endStr}&dist-max=${maxLD}LD&sort=date&fullname=true`,
      { muteHttpExceptions: true }
    );
    if (res.getResponseCode() !== 200) return [];
    const cad = JSON.parse(res.getContentText());
    const idx = f => (cad.fields || []).indexOf(f);
    const iDes = idx("des"), iCd = idx("cd"), iDist = idx("dist"), iVel = idx("v_rel"), iFull = idx("fullname");
    const out = [];
    for (const row of (cad.data || []).slice(0, 15)) {
      const des = row[iDes];
      let d;
      try { d = Utilities.parseDate(row[iCd], "UTC", "yyyy-MMM-dd HH:mm"); }
      catch (e) { d = new Date(`${String(row[iCd]).replace(/-/g, " ")} UTC`); }
      if (isNaN(d.getTime())) continue;
      const startIso = formatLocalIso_(d, tz);
      const endIso = formatLocalIso_(new Date(d.getTime() + 15 * 60000), tz);
      out.push({
        des,
        full: (row[iFull] || des).trim(),
        distLD: (Number(row[iDist]) * LORE_CONST.AU_TO_LD).toFixed(2),
        velKms: Number(row[iVel]).toFixed(1),
        startIso,
        endIso,
        key: `neo_${String(des).replace(/[^a-zA-Z0-9]/g, "")}_${startIso.slice(0, 10)}`
      });
    }
    return out;
  } catch (e) { Logger.log("NASA CAD error: " + e.message); return []; }
}

function safeFetchLaunches_(startIso, endIso) {
  try {
    const u1 = new Date(startIso).toISOString();
    const u2 = new Date(endIso).toISOString();
    const res = UrlFetchApp.fetch(
      `https://ll.thespacedevs.com/2.3.0/launches/upcoming/?limit=20&mode=list&net__gte=${encodeURIComponent(u1)}&net__lte=${encodeURIComponent(u2)}`,
      { muteHttpExceptions: true }
    );
    return res.getResponseCode() === 200 ? (JSON.parse(res.getContentText()).results || []) : [];
  } catch (e) { Logger.log("Launch Library error: " + e.message); return []; }
}

function safeFetchQuakes_(startIso, endIsoUtc, cfg) {
  try {
    const u1 = new Date(startIso).toISOString();
    const url = `https://earthquake.usgs.gov/fdsnws/event/1/query?format=geojson&starttime=${encodeURIComponent(u1)}&endtime=${encodeURIComponent(endIsoUtc)}&minmagnitude=${cfg.QUAKE_LOCAL_MIN_MAG}`;
    const res = UrlFetchApp.fetch(url, { muteHttpExceptions: true });
    if (res.getResponseCode() !== 200) return [];
    const features = JSON.parse(res.getContentText()).features || [];
    return filterEarthquakes(features, LORE_CONST.DHAKA_LAT, LORE_CONST.DHAKA_LON, cfg.QUAKE_GLOBAL_MIN_MAG, cfg.QUAKE_LOCAL_MIN_MAG, cfg.QUAKE_LOCAL_RADIUS_KM);
  } catch (e) { Logger.log("USGS Quake error: " + e.message); return []; }
}

function safeFetchSolarStorms_(minKp) {
  try {
    const res = UrlFetchApp.fetch("https://services.swpc.noaa.gov/products/noaa-planetary-k-index.json", { muteHttpExceptions: true });
    if (res.getResponseCode() !== 200) return [];
    return filterStrongSolarStorms(JSON.parse(res.getContentText()), minKp);
  } catch (e) { Logger.log("NOAA Solar error: " + e.message); return []; }
}