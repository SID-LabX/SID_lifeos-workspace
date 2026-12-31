// =========================================================
// 06_Lore_Core.gs — Pure Logic & Verified Catalogs (No Google APIs!)
// Works identically in Google Apps Script AND Node.js (for VS Code tests).
// =========================================================

const LORE_CONST = {
  DHAKA_LAT: 23.8103,
  DHAKA_LON: 90.4125,
  TZ_OFFSET_HOURS: 6,
  SYNODIC_DAYS: 29.53058867,
  ANOMALISTIC_DAYS: 27.55454988,
  NEW_MOON_EPOCH_MS: Date.UTC(2000, 0, 6, 18, 14, 0),
  PERIGEE_EPOCH_MS: Date.UTC(2000, 0, 19, 12, 34, 0),
  AU_TO_LD: 389.170375,
  MAJOR_AGENCIES: ["spacex", "nasa", "isro", "esa", "jaxa", "rocket lab", "blue origin", "ula", "arianespace"],
  MAJOR_VEHICLES: ["starship", "falcon heavy", "falcon 9", "artemis", "sls", "new glenn", "electron", "ariane 6", "lvm3", "h3"]
};

// Verified 2027–2030 Solar & Lunar Eclipses (20 total: 10 Solar + 10 Lunar)
// Sources: NASA/GSFC, TimeAndDate Dhaka Visibility
const ECLIPSE_CATALOG_2027_2030 = [
  // 2027
  { dateUtc: "2027-02-06T16:00:00Z", dateBst: "2027-02-06", kind: "Solar", type: "Annular", bdVisible: false, bdNote: "Not visible from BD (Chile, Argentina, W. Africa)." },
  { dateUtc: "2027-02-20T23:14:00Z", dateBst: "2027-02-21", kind: "Lunar", type: "Penumbral", bdVisible: true, bdNote: "Visible in Dhaka (3:12–7:13 AM BST; max 5:12 AM, moonset 6:28 AM)." },
  { dateUtc: "2027-07-18T16:04:00Z", dateBst: "2027-07-18", kind: "Lunar", type: "Penumbral", bdVisible: true, bdNote: "Very slight penumbral over BD (max ~10:03 PM BST, barely noticeable)." },
  { dateUtc: "2027-08-02T10:07:00Z", dateBst: "2027-08-02", kind: "Solar", type: "Total", bdVisible: true, bdNote: "Partial in Dhaka (4:45–5:44 PM BST; max ~5:12 PM, ~3% covered). Use ISO solar glasses!" },
  { dateUtc: "2027-08-17T07:14:00Z", dateBst: "2027-08-17", kind: "Lunar", type: "Penumbral", bdVisible: false, bdNote: "Not visible from BD (Pacific, Americas)." },
  // 2028
  { dateUtc: "2028-01-12T04:14:00Z", dateBst: "2028-01-12", kind: "Lunar", type: "Partial", bdVisible: false, bdNote: "Not visible from BD (Americas, Europe, Africa)." },
  { dateUtc: "2028-01-26T15:08:00Z", dateBst: "2028-01-26", kind: "Solar", type: "Annular", bdVisible: false, bdNote: "Not visible from BD (Ecuador, Peru, Brazil, Spain)." },
  { dateUtc: "2028-07-06T18:20:00Z", dateBst: "2028-07-07", kind: "Lunar", type: "Partial", bdVisible: true, bdNote: "Visible in Dhaka (9:44 PM Jul 6 – 2:55 AM Jul 7 BST; max 12:19 AM, ~33%)." },
  { dateUtc: "2028-07-22T02:55:00Z", dateBst: "2028-07-22", kind: "Solar", type: "Total", bdVisible: false, bdNote: "Not visible from BD (Australia, New Zealand)." },
  { dateUtc: "2028-12-31T16:53:00Z", dateBst: "2028-12-31", kind: "Lunar", type: "Total (Blood Moon)", bdVisible: true, bdNote: "Fully visible in Dhaka! Totality 10:16–11:27 PM BST (max 10:52 PM)." },
  // 2029
  { dateUtc: "2029-01-14T17:13:00Z", dateBst: "2029-01-14", kind: "Solar", type: "Partial", bdVisible: false, bdNote: "Not visible from BD (North & Central America)." },
  { dateUtc: "2029-06-12T04:05:00Z", dateBst: "2029-06-12", kind: "Solar", type: "Partial", bdVisible: false, bdNote: "Not visible from BD (Arctic, Scandinavia, N. Asia, Canada)." },
  { dateUtc: "2029-06-26T03:23:00Z", dateBst: "2029-06-26", kind: "Lunar", type: "Total", bdVisible: false, bdNote: "Not visible from BD (Americas, Europe, Africa, Middle East)." },
  { dateUtc: "2029-07-11T15:36:00Z", dateBst: "2029-07-11", kind: "Solar", type: "Partial", bdVisible: false, bdNote: "Not visible from BD (Chile, Argentina)." },
  { dateUtc: "2029-12-05T15:03:00Z", dateBst: "2029-12-05", kind: "Solar", type: "Partial", bdVisible: false, bdNote: "Not visible from BD (Chile, Argentina, Antarctica)." },
  { dateUtc: "2029-12-20T22:43:00Z", dateBst: "2029-12-21", kind: "Lunar", type: "Total (Blood Moon)", bdVisible: true, bdNote: "Visible in Dhaka! Totality 4:14–5:09 AM BST (moonset 6:42 AM)." },
  // 2030
  { dateUtc: "2030-06-01T06:28:00Z", dateBst: "2030-06-01", kind: "Solar", type: "Annular", bdVisible: true, bdNote: "Slight partial in Dhaka (~12:19–1:46 PM BST; ~1% covered). Use ISO solar glasses!" },
  { dateUtc: "2030-06-15T18:33:00Z", dateBst: "2030-06-16", kind: "Lunar", type: "Partial", bdVisible: true, bdNote: "Visible in Dhaka (10:14 PM Jun 15 – 2:52 AM Jun 16 BST; ~50% umbral)." },
  { dateUtc: "2030-11-25T06:50:00Z", dateBst: "2030-11-25", kind: "Solar", type: "Total", bdVisible: false, bdNote: "Not visible from BD (Southern Africa, Indian Ocean, Australia)." },
  { dateUtc: "2030-12-09T22:28:00Z", dateBst: "2030-12-10", kind: "Lunar", type: "Penumbral", bdVisible: true, bdNote: "Visible in Dhaka (early morning BST)." }
];

const RARE_ASTRO_ANNUAL = {
  "01-03": "🌠 Quadrantids Meteor Shower Peak (~120 meteors/hr — pre-dawn)",
  "03-20": "☀️ Vernal Equinox (Equal Day & Night)",
  "04-22": "🌠 Lyrids Meteor Shower Peak (~18 meteors/hr)",
  "05-06": "🌠 Eta Aquariids Meteor Shower Peak (Halley's Comet debris)",
  "06-21": "☀️ Summer Solstice (Longest Day in Bangladesh)",
  "08-12": "🌠 Perseids Meteor Shower Peak (~100 meteors/hr — best show)",
  "09-22": "🍂 Autumnal Equinox (Equal Day & Night)",
  "10-21": "🌠 Orionids Meteor Shower Peak (Halley's Comet debris)",
  "11-17": "🌠 Leonids Meteor Shower Peak",
  "12-13": "🌠 Geminids Meteor Shower Peak Night 1 (~120+/hr — look East after 9 PM)",
  "12-14": "🌠 Geminids Meteor Shower Peak Night 2 (~120+/hr)",
  "12-21": "❄️ Winter Solstice (Shortest Day / Longest Night in Bangladesh)"
};

// Revised Bangla Academy 2019 Calendar (fixed Gregorian dates every year; avoids duplicating official BD public holidays)
const BENGALI_MILESTONES = {
  "02-01": { title: "📚 Amar Ekushey Book Fair Opens (Bangla Academy)", desc: "Annual month-long Bengali literary & book fair at Bangla Academy / Suhrawardy Udyan." },
  "02-14": { title: "🌼 Boshonto (Spring) Begins — 1st Falgun", desc: "Shadritu transition: Pohela Falgun — shimul & palash bloom, mild spring weather." },
  "04-13": { title: "🌿 Chaitra Sankranti (Last Day of Bangla Year)", desc: "Final day of the Bengali calendar year before Pohela Boishakh." },
  "04-14": { title: "🔥 Grishmo (Summer) Begins — 1st Boishakh", desc: "Shadritu transition: Pohela Boishakh — Bengali New Year, mango/Kalbaishakhi season." },
  "06-15": { title: "🌧️ Borsha (Monsoon) Begins — 1st Asharh", desc: "Shadritu transition: Heavy monsoon rains, green fields, hilsa season." },
  "08-16": { title: "☁️ Shorot (Autumn) Begins — 1st Bhadro", desc: "Shadritu transition: Clear blue skies, white clouds, kashphool & shiuli flowers." },
  "10-17": { title: "🌾 Hemonto (Late Autumn) Begins — 1st Kartik", desc: "Shadritu transition: Cool misty mornings, Aman rice harvest approaches." },
  "11-16": { title: "🍚 Nabanna Season — 1st Ogrohayon", desc: "Traditional Bengali new-rice harvest festival season." },
  "12-16": { title: "❄️ Sheet (Winter) Begins — 1st Poush", desc: "Shadritu transition: Poush winter season — pitha & khejur rosh (also Victory Day on BD Holidays calendar)." }
};

const HIJRI_MONTH_NAMES = [
  "", "Muharram", "Safar", "Rabi' al-Awwal", "Rabi' al-Thani",
  "Jumada al-Ula", "Jumada al-Thani", "Rajab", "Sha'ban",
  "Ramadan", "Shawwal", "Dhu al-Qi'dah", "Dhu al-Hijjah"
];

// Deterministic signature string from config object
function computeFeedSig(obj) {
  return JSON.stringify(obj);
}

// Haversine great-circle distance in km
function haversineKm(lat1, lon1, lat2, lon2) {
  const toRad = d => (d * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) *
    Math.sin(dLon / 2) * Math.sin(dLon / 2);
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function format12hFromMinutes(totalMins) {
  const wrapped = ((Math.round(totalMins) % 1440) + 1440) % 1440;
  const h = Math.floor(wrapped / 60);
  const m = wrapped % 60;
  return `${h % 12 || 12}:${String(m).padStart(2, "0")} ${h >= 12 ? "PM" : "AM"}`;
}

// Pure NOAA-style solar equation for sunrise, sunset & daylight length (zero dependency on 00_Salah!)
function computeDhakaSunTimes(yyyyMMdd, lat, lon, tzOffsetHours) {
  const useLat = lat === undefined ? LORE_CONST.DHAKA_LAT : lat;
  const useLon = lon === undefined ? LORE_CONST.DHAKA_LON : lon;
  const useTz = tzOffsetHours === undefined ? LORE_CONST.TZ_OFFSET_HOURS : tzOffsetHours;

  const [y, m, d] = yyyyMMdd.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  const startOfYear = new Date(Date.UTC(y, 0, 1));
  const dayOfYear = Math.floor((dt - startOfYear) / 86400000) + 1;

  const gamma = ((2 * Math.PI) / 365) * (dayOfYear - 1);
  const eqTime = 229.18 * (
    0.000075 + 0.001868 * Math.cos(gamma) - 0.032077 * Math.sin(gamma) -
    0.014615 * Math.cos(2 * gamma) - 0.040849 * Math.sin(2 * gamma)
  );
  const decl =
    0.006918 - 0.399912 * Math.cos(gamma) + 0.070257 * Math.sin(gamma) -
    0.006758 * Math.cos(2 * gamma) + 0.000907 * Math.sin(2 * gamma) -
    0.002697 * Math.cos(3 * gamma) + 0.00148 * Math.sin(3 * gamma);

  const toRad = deg => (deg * Math.PI) / 180;
  const toDeg = rad => (rad * 180) / Math.PI;
  const zenith = toRad(90.833);
  const latRad = toRad(useLat);
  const cosHA = Math.cos(zenith) / (Math.cos(latRad) * Math.cos(decl)) - Math.tan(latRad) * Math.tan(decl);

  if (cosHA < -1 || cosHA > 1) return null;
  const haDeg = toDeg(Math.acos(cosHA));

  const sunriseMins = 720 - 4 * (useLon + haDeg) - eqTime + useTz * 60;
  const sunsetMins = 720 - 4 * (useLon - haDeg) - eqTime + useTz * 60;
  const daylightMins = Math.round(sunsetMins - sunriseMins);
  const dlHrs = Math.floor(daylightMins / 60);
  const dlRem = daylightMins % 60;

  return {
    sunriseStr: format12hFromMinutes(sunriseMins),
    sunsetStr: format12hFromMinutes(sunsetMins),
    daylightMins,
    daylightStr: `${dlHrs}h ${dlRem}m`
  };
}

// Lunar synodic age (0..29.53) + anomalistic perigee proximity (Supermoon check)
function computeLunarInfo(utcMs) {
  const age = (((utcMs - LORE_CONST.NEW_MOON_EPOCH_MS) / 86400000) % LORE_CONST.SYNODIC_DAYS + LORE_CONST.SYNODIC_DAYS) % LORE_CONST.SYNODIC_DAYS;
  const anomAge = (((utcMs - LORE_CONST.PERIGEE_EPOCH_MS) / 86400000) % LORE_CONST.ANOMALISTIC_DAYS + LORE_CONST.ANOMALISTIC_DAYS) % LORE_CONST.ANOMALISTIC_DAYS;
  const distFromPerigeeDays = Math.min(anomAge, LORE_CONST.ANOMALISTIC_DAYS - anomAge);
  // Supermoon heuristic: Full Moon within ~1.6 days of lunar perigee (~362k km or closer)
  const isNearPerigee = distFromPerigeeDays <= 1.6;
  return { age, distFromPerigeeDays, isNearPerigee };
}

function detectMoonPhase(prevNoonMs, currNoonMs) {
  const prev = computeLunarInfo(prevNoonMs);
  const curr = computeLunarInfo(currNoonMs);

  if (curr.age < prev.age) {
    return {
      key: "new",
      title: curr.isNearPerigee ? "🌑 New Moon (Super New Moon)" : "🌑 New Moon (New Lunar Month)",
      desc: `Lunar Cycle Age: ${curr.age.toFixed(1)} / 29.5 days`
    };
  }
  if (prev.age < 7.3826 && curr.age >= 7.3826) {
    return { key: "fq", title: "🌓 First Quarter Moon", desc: `Lunar Cycle Age: ${curr.age.toFixed(1)} / 29.5 days` };
  }
  if (prev.age < 14.7653 && curr.age >= 14.7653) {
    return {
      key: "full",
      title: curr.isNearPerigee ? "🌕✨ SUPERMOON (Full Moon at Perigee!)" : "🌕 Full Moon (Peak Illumination)",
      desc: `Lunar Cycle Age: ${curr.age.toFixed(1)} / 29.5 days${curr.isNearPerigee ? ` · Perigee offset ~${curr.distFromPerigeeDays.toFixed(1)}d (appears larger & brighter!)` : ""}`
    };
  }
  if (prev.age < 22.1479 && curr.age >= 22.1479) {
    return { key: "lq", title: "🌗 Last Quarter Moon", desc: `Lunar Cycle Age: ${curr.age.toFixed(1)} / 29.5 days` };
  }
  return null;
}

// Pure tabular Islamic (Kuwaiti) date conversion — deterministic across Apps Script & Node (no ICU quirks!)
function getHijriApprox(yyyyMMdd) {
  const [y, m, d] = yyyyMMdd.split("-").map(Number);
  let jd;
  if (m <= 2) {
    const yy = y - 1;
    const mm = m + 12;
    const a = Math.floor(yy / 100);
    const b = 2 - a + Math.floor(a / 4);
    jd = Math.floor(365.25 * (yy + 4716)) + Math.floor(30.6001 * (mm + 1)) + d + b - 1524;
  } else {
    const a = Math.floor(y / 100);
    const b = 2 - a + Math.floor(a / 4);
    jd = Math.floor(365.25 * (y + 4716)) + Math.floor(30.6001 * (m + 1)) + d + b - 1524;
  }
  const l0 = jd - 1948440 + 10632;
  const n = Math.floor((l0 - 1) / 10631);
  let l = l0 - 10631 * n + 354;
  const j = Math.floor((10985 - l) / 5316) * Math.floor((50 * l) / 17719) + Math.floor(l / 5670) * Math.floor((43 * l) / 15238);
  l = l - Math.floor((30 - j) / 15) * Math.floor((17719 * j) / 50) - Math.floor(j / 16) * Math.floor((15238 * j) / 43) + 29;
  const month = Math.floor((24 * l) / 709);
  const day = l - Math.floor((709 * month) / 24);
  const year = 30 * n + j - 30;
  return { day, month, monthName: HIJRI_MONTH_NAMES[month] || `Month ${month}`, year };
}

// Classify rocket launch as "major" (standalone event) vs "minor" (tucked into daily card)
function classifyLaunch(launchObj) {
  const provider = (launchObj.lsp_name || (launchObj.launch_service_provider && launchObj.launch_service_provider.name) || "").toLowerCase();
  const name = (launchObj.name || "").toLowerCase();
  const combined = `${provider} ${name}`;
  const isMajorAgency = LORE_CONST.MAJOR_AGENCIES.some(a => provider.includes(a));
  const isMajorVehicle = LORE_CONST.MAJOR_VEHICLES.some(v => combined.includes(v));
  return (isMajorAgency || isMajorVehicle) ? "major" : "minor";
}

// Filter USGS GeoJSON earthquakes: M >= globalMinMag globally OR M >= localMinMag within localRadiusKm of Dhaka
function filterEarthquakes(features, homeLat, homeLon, globalMinMag, localMinMag, localRadiusKm) {
  const results = [];
  for (const f of (features || [])) {
    if (!f.properties || !f.geometry || !Array.isArray(f.geometry.coordinates)) continue;
    const mag = Number(f.properties.mag);
    const [lon, lat, depthKm] = f.geometry.coordinates;
    if (isNaN(mag) || isNaN(lat) || isNaN(lon)) continue;

    const distKm = haversineKm(homeLat, homeLon, lat, lon);
    const isGlobalMajor = mag >= globalMinMag;
    const isLocalNotable = mag >= localMinMag && distKm <= localRadiusKm;

    if (isGlobalMajor || isLocalNotable) {
      results.push({
        id: f.id,
        mag,
        place: f.properties.place || "Unknown location",
        timeMs: Number(f.properties.time),
        depthKm: depthKm !== undefined ? Number(depthKm).toFixed(1) : "?",
        distKm: Math.round(distKm),
        isLocalNotable,
        url: f.properties.url || ""
      });
    }
  }
  return results;
}

// Parse & filter NOAA planetary Kp index for strong geomagnetic storms (G3+ => Kp >= 7)
// Handles BOTH NOAA array-of-arrays (legacy) AND array-of-objects formats
function filterStrongSolarStorms(kpData, minKp) {
  if (!Array.isArray(kpData) || kpData.length === 0) return [];
  const byDayMax = {};

  for (let i = 0; i < kpData.length; i++) {
    const row = kpData[i];
    let timeTag, kp;
    if (Array.isArray(row)) {
      if (i === 0 && String(row[0]).toLowerCase().includes("time")) continue; // header
      timeTag = row[0];
      kp = parseFloat(row[1]);
    } else if (row && typeof row === "object") {
      timeTag = row.time_tag;
      kp = parseFloat(row.Kp || row.kp);
    }
    if (!timeTag || isNaN(kp) || kp < minKp) continue;

    const dayUtc = String(timeTag).slice(0, 10);
    if (!byDayMax[dayUtc] || kp > byDayMax[dayUtc].kp) {
      const gScale = kp >= 9 ? "G5 Extreme" : (kp >= 8 ? "G4 Severe" : "G3 Strong");
      byDayMax[dayUtc] = { dayUtc, timeTag: String(timeTag), kp, gScale };
    }
  }
  return Object.values(byDayMax);
}

// Build clean daily 📜 Wikipedia + Daylight + Featured Article + Minor Launches card
function buildDailyLoreCard(opts) {
  const {
    day, holidays, events, births, deaths,
    tfa, sunTimes, minorLaunches, sig
  } = opts;

  const fmtWiki = item => {
    const yr = item.year ? `[${item.year}] ` : "";
    const txt = (item.text || "").replace(/\s+/g, " ").trim();
    const url = (item.pages && item.pages[0] && item.pages[0].content_urls && item.pages[0].content_urls.desktop)
      ? item.pages[0].content_urls.desktop.page : "";
    return `• ${yr}${txt}${url ? `\n  🔗 ${url}` : ""}`;
  };

  let desc = `🏛️ WORLD LORE & OBSERVANCES — ${day.label}\n`;
  if (sunTimes) {
    desc += `\n☀️ DHAKA DAYLIGHT: ${sunTimes.daylightStr} (Sunrise ${sunTimes.sunriseStr} · Sunset ${sunTimes.sunsetStr})\n`;
  }
  if (tfa && tfa.title) {
    desc += `\n📖 TODAY'S FEATURED ARTICLE\n• ${tfa.title}\n  ${tfa.extract || ""}${tfa.url ? `\n  🔗 ${tfa.url}` : ""}\n`;
  }
  if (holidays.length) desc += `\n🌍 OBSERVANCES / SPECIAL DAYS\n${holidays.map(fmtWiki).join("\n")}\n`;
  if (events.length) desc += `\n📜 HISTORY (${events.length})\n${events.map(fmtWiki).join("\n\n")}\n`;
  if (births.length) desc += `\n🎂 NOTABLE BIRTHS\n${births.map(fmtWiki).join("\n")}\n`;
  if (deaths.length) desc += `\n🕯️ NOTABLE DEATHS\n${deaths.map(fmtWiki).join("\n")}\n`;
  if (minorLaunches && minorLaunches.length > 0) {
    desc += `\n🛰️ MINOR ROCKET LAUNCHES (${minorLaunches.length})\n`;
    desc += minorLaunches.map(l => `• [${l.status}] ${l.name} (${l.dhakaTimeStr}) — ${l.provider}`).join("\n") + "\n";
  }

  const headlineSrc = events[0] || holidays[0] || births[0];
  if (!headlineSrc && !tfa) return null;
  const leadTxt = headlineSrc ? (headlineSrc.text || "").replace(/\s+/g, " ").trim() : tfa.title;
  const shortLead = leadTxt.length > 48 ? leadTxt.slice(0, 45) + "..." : leadTxt;
  const prefix = (headlineSrc && headlineSrc.year) ? `📜 ${day.label} (${headlineSrc.year})` : `🌍 ${day.label}`;

  return {
    summary: `${prefix}: ${shortLead}`,
    description: desc.trim(),
    start: { date: day.yyyyMMdd },
    end: { date: day.nextYyyyMMdd },
    transparency: "transparent", // Contract: ALWAYS Free so 05_Capacity never breaks!
    extendedProperties: { private: { lifeos_lore_key: `wiki_${day.yyyyMMdd}`, lifeos_lore_sig: sig } }
  };
}

// Node.js CommonJS export (completely ignored by Google Apps Script!)
if (typeof module !== "undefined" && module.exports) {
  module.exports = {
    LORE_CONST,
    ECLIPSE_CATALOG_2027_2030,
    RARE_ASTRO_ANNUAL,
    BENGALI_MILESTONES,
    computeFeedSig,
    haversineKm,
    format12hFromMinutes,
    computeDhakaSunTimes,
    computeLunarInfo,
    detectMoonPhase,
    getHijriApprox,
    classifyLaunch,
    filterEarthquakes,
    filterStrongSolarStorms,
    buildDailyLoreCard
  };
}