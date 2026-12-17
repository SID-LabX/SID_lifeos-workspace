// ============================================================================
// 00_SETUP_AND_CONFIG.gs — Central Zero-Hardcode Config, Timezone & Installer
// ============================================================================

let _losTzCache = null;

function los_getTimezone_() {
  if (_losTzCache) return _losTzCache;
  try {
    const cal = Calendar.Calendars.get("primary");
    if (cal && cal.timeZone) {
      _losTzCache = cal.timeZone;
      return _losTzCache;
    }
  } catch (e) {}
  _losTzCache = Session.getScriptTimeZone() || "UTC";
  return _losTzCache;
}

function los_getStatsSheet_() {
  const props = PropertiesService.getScriptProperties();
  let ssId = props.getProperty("LIFEOS_SHEET_ID");
  let ss = null;
  if (ssId) {
    ss = SpreadsheetApp.openById(ssId);
  }
  if (!ss) {
    const active = SpreadsheetApp.getActiveSpreadsheet();
    if (active) {
      ss = active;
      props.setProperty("LIFEOS_SHEET_ID", ss.getId());
    }
  }
  if (!ss) {
    ss = SpreadsheetApp.create("LifeOS_Statistical_Database");
    props.setProperty("LIFEOS_SHEET_ID", ss.getId());
    ss.getActiveSheet().setName("Weekly_History_V3");
  }

  const ensureTab = (name, headers) => {
    let sh = ss.getSheetByName(name);
    if (!sh) sh = ss.insertSheet(name);
    if (sh.getLastRow() === 0 || (name === "Tag_History" && sh.getLastRow() === 1 && sh.getLastColumn() === 3)) {
      sh.clear();
      sh.appendRow(headers);
      sh.getRange(1, 1, 1, headers.length).setFontWeight("bold");
      sh.setFrozenRows(1);
    }
    return sh;
  };

  ensureTab("Weekly_History_V3", [
    "Week_ID", "End_Date", "Total_Event_Hrs", "Total_Tasks_Done",
    "Calendar_Breakdown", "Color_Breakdown", "Pillar_Breakdown", "TaskList_Breakdown"
  ]);
  ensureTab("Daily_Snapshots_V3", [
    "Date", "Event_Hrs", "Tasks_Count", "Tasks_Hrs", "Truly_Free_Hrs",
    "Overbooked_Tasks", "Prime_Deep_Gaps", "Overdue_Tasks"
  ]);
  ensureTab("Tag_History", ["Week_ID", "Pillar", "Full_Tag", "Hours"]);

  return ss;
}

function los_normalizeTimeStr_(rawDisplay, fallback) {
  const s = String(rawDisplay || "").trim();
  const m = s.match(/^(\d{1,2}):(\d{2})(?::(\d{2}))?\s*(am|pm)?$/i);
  if (!m) return fallback;
  let hh = Number(m[1]);
  const mm = m[2];
  const ss = m[3] || "00";
  const ap = (m[4] || "").toLowerCase();
  if (ap === "pm" && hh < 12) hh += 12;
  if (ap === "am" && hh === 12) hh = 0;
  if (hh < 0 || hh > 23) return fallback;
  return `${String(hh).padStart(2, "0")}:${mm}:${ss}`;
}

function los_getConfig_(ss) {
  const targetSs = ss || los_getStatsSheet_();
  let sh = targetSs.getSheetByName("System_Config");
  const props = PropertiesService.getScriptProperties();

  if (!sh) {
    sh = targetSs.insertSheet("System_Config");
    const initCity = props.getProperty("SALAH_CITY") || "Dhaka";
    const initCountry = props.getProperty("SALAH_COUNTRY") || "Bangladesh";
    const initMethod = Number(props.getProperty("SALAH_METHOD") || 1);
    const initSchool = Number(props.getProperty("SALAH_SCHOOL") || 1);

    const rows = [
      ["Setting", "Value", "Description"],
      ["Waking_Start", "07:00:00", "Daily capacity start time (24h HH:mm:ss)"],
      ["Waking_End", "23:00:00", "Daily capacity end time (24h HH:mm:ss)"],
      ["Default_Task_Mins", 30, "Fallback duration for untagged tasks"],
      ["Min_Free_Gap_Mins", 30, "Minimum gap duration shown in Capacity email"],
      ["Primary_Cal_Fallback_Name", "Primary", "Display name if primary calendar summary is blank"],
      ["Salah_Calendar_Name", "00_Salah", "Sub-calendar name for Salah plugin"],
      ["Radar_Calendar_Name", "03_Radar", "Sub-calendar name for all-day milestones"],
      ["Lore_Calendar_Name", "04_World_&_Lore", "Sub-calendar name for World Lore & Astro plugin"],
      ["Salah_City", initCity, "City for Aladhan Salah API"],
      ["Salah_Country", initCountry, "Country for Aladhan Salah API"],
      ["Salah_Method", initMethod, "Aladhan calculation method ID (1 = Karachi)"],
      ["Salah_School", initSchool, "Aladhan Asr juristic school (1 = Hanafi, 0 = Shafi'i)"],
      ["Salah_Days_Ahead", 14, "Rolling days ahead for Salah sync (14-30)"],
      ["Lore_Days_Ahead", 14, "Rolling days ahead for World Lore & Astro sync (14-30)"],
      ["Edu_Calendar_Keywords", "university,college,school,classes,lecture,courses", "Calendar keywords mapped to [EDU]"],
      ["Dev_Label_Keywords", "deep work,coding,dev,cse,engineering,projects", "Color label keywords mapped to [DEV]"],
      ["Courses_Label_Keywords", "courses,theory,study,revision", "Color label keywords mapped to [EDU/Study]"],
      ["Health_Label_Keywords", "health,meds,fitness,sleep,gym", "Color label keywords mapped to [HLT]"],
      ["Social_Label_Keywords", "social,family,hobbies,gaming", "Color label keywords mapped to [SOC]"],
      ["Ops_Label_Keywords", "admin,routines,travel,buffers", "Color label keywords mapped to [OPS]"],
      ["Classes_Label_Keywords", "classes,labs,meetings,viva", "Color label keywords mapped to [EDU/Classes]"],
      ["Deadlines_Label_Keywords", "deadlines,finance,urgent,career", "Color label keywords mapped to [CAR]"],
      ["Exam_Regex_Keywords", "\\[exam\\]|exam|quiz|midterm|final|deadline|due|viva|submission", "Regex for 14-day Exam & Deadline Radar"]
    ];
    sh.getRange("B2:B3").setNumberFormat("@");
    sh.getRange(1, 1, rows.length, 3).setValues(rows);
    sh.getRange(1, 1, 1, 3).setFontWeight("bold").setBackground("#1f2937").setFontColor("#ffffff");
    sh.autoResizeColumns(1, 3);
  }

  const lastRow = sh.getLastRow();
  const vals = sh.getRange(2, 1, Math.max(1, lastRow - 1), 2).getDisplayValues();
  const m = {};
  for (const [k, v] of vals) { if (k) m[String(k).trim()] = String(v).trim(); }

  const splitKw = (key, def) => (m[key] || def).split(",").map(s => s.trim().toLowerCase()).filter(Boolean);

  return {
    wakingStart: los_normalizeTimeStr_(m["Waking_Start"], "07:00:00"),
    wakingEnd: los_normalizeTimeStr_(m["Waking_End"], "23:00:00"),
    defaultTaskMins: Math.max(5, Number(m["Default_Task_Mins"]) || 30),
    minFreeGapMins: Math.max(5, Number(m["Min_Free_Gap_Mins"]) || 30),
    primaryFallbackName: m["Primary_Cal_Fallback_Name"] || "Primary",
    salahCalName: m["Salah_Calendar_Name"] || "00_Salah",
    radarCalName: m["Radar_Calendar_Name"] || "03_Radar",
    loreCalName: m["Lore_Calendar_Name"] || "04_World_&_Lore",
    salahCity: m["Salah_City"] || "Dhaka",
    salahCountry: m["Salah_Country"] || "Bangladesh",
    salahMethod: Number(m["Salah_Method"] || 1),
    salahSchool: Number(m["Salah_School"] || 1),
    salahDaysAhead: Math.min(30, Math.max(1, Number(m["Salah_Days_Ahead"]) || 14)),
    loreDaysAhead: Math.min(30, Math.max(1, Number(m["Lore_Days_Ahead"]) || 14)),
    eduCalKeywords: splitKw("Edu_Calendar_Keywords", "university,college,school,classes,lecture,courses"),
    devLabelKeywords: splitKw("Dev_Label_Keywords", "deep work,coding,dev,cse,engineering,projects"),
    coursesLabelKeywords: splitKw("Courses_Label_Keywords", "courses,theory,study,revision"),
    healthLabelKeywords: splitKw("Health_Label_Keywords", "health,meds,fitness,sleep,gym"),
    socialLabelKeywords: splitKw("Social_Label_Keywords", "social,family,hobbies,gaming"),
    opsLabelKeywords: splitKw("Ops_Label_Keywords", "admin,routines,travel,buffers"),
    classesLabelKeywords: splitKw("Classes_Label_Keywords", "classes,labs,meetings,viva"),
    deadlinesLabelKeywords: splitKw("Deadlines_Label_Keywords", "deadlines,finance,urgent,career"),
    examRegexStr: m["Exam_Regex_Keywords"] || "\\[exam\\]|exam|quiz|midterm|final|deadline|due|viva|submission"
  };
}

function los_ensureCalendar_(calName, tz, headers) {
  const listRes = UrlFetchApp.fetch("https://www.googleapis.com/calendar/v3/users/me/calendarList", { headers, muteHttpExceptions: true });
  const items = listRes.getResponseCode() === 200 ? (JSON.parse(listRes.getContentText()).items || []) : [];
  const found = items.find(c => (c.summary || "").toLowerCase() === calName.toLowerCase());
  if (found) return found.id;

  const created = Calendar.Calendars.insert({ summary: calName, timeZone: tz });
  Logger.log(`Created missing calendar: ${calName}`);
  return created.id;
}

// ============================================================================
// 1-CLICK INSTALLER (Idempotent Trigger & Calendar Setup)
// ============================================================================
function setupLifeOS() {
  const tz = los_getTimezone_();
  const ss = los_getStatsSheet_();
  const cfg = los_getConfig_(ss);

  const props = PropertiesService.getScriptProperties();
  if (!props.getProperty("RECALC_SECRET")) {
    const newSecret = Utilities.getUuid().replace(/-/g, "");
    props.setProperty("RECALC_SECRET", newSecret);
    Logger.log(`Generated RECALC_SECRET (save for Web App ?key=...): ${newSecret}`);
  } else {
    Logger.log("RECALC_SECRET already exists in ScriptProperties (preserved).");
  }

  Calendar.Calendars.get("primary");
  const headers = { Authorization: `Bearer ${ScriptApp.getOAuthToken()}` };
  los_ensureCalendar_(cfg.radarCalName, tz, headers);
  if (typeof syncSalahRolling === "function") los_ensureCalendar_(cfg.salahCalName, tz, headers);
  if (typeof syncWorldLoreRolling === "function") los_ensureCalendar_(cfg.loreCalName, tz, headers);

  const existing = ScriptApp.getProjectTriggers();
  const clearFn = names => {
    for (const tr of existing) {
      if (names.includes(tr.getHandlerFunction())) ScriptApp.deleteTrigger(tr);
    }
  };

  if (typeof syncSalahRolling === "function") {
    clearFn(["syncSalahRolling", "syncDhakaSalahRolling"]);
    ScriptApp.newTrigger("syncSalahRolling").timeBased().everyDays(1).atHour(3).create();
  }
  if (typeof syncWorldLoreRolling === "function") {
    clearFn(["syncWorldLoreRolling"]);
    ScriptApp.newTrigger("syncWorldLoreRolling").timeBased().everyDays(1).atHour(4).create();
  }
  if (typeof sendMorningCapacityCheck === "function") {
    clearFn(["sendMorningCapacityCheck"]);
    ScriptApp.newTrigger("sendMorningCapacityCheck").timeBased().everyDays(1).atHour(7).create();
  }
  if (typeof logWeeklyStatsToSheet === "function") {
    clearFn(["logWeeklyStatsToSheet"]);
    ScriptApp.newTrigger("logWeeklyStatsToSheet").timeBased().onWeekDay(ScriptApp.WeekDay.SUNDAY).atHour(21).create();
  }
  if (typeof copyLabelsToAllOwnedCalendars === "function") {
    clearFn(["copyLabelsToAllOwnedCalendars"]);
    ScriptApp.newTrigger("copyLabelsToAllOwnedCalendars").timeBased().onWeekDay(ScriptApp.WeekDay.SUNDAY).atHour(22).create();
  }

  Logger.log(`LifeOS Setup Complete! Timezone: ${tz} | Database: ${ss.getUrl()}`);
}