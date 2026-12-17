// ============================================================================
// Contacts_CRM_Sync.gs (v2.0 — Zero-Hardcode, Read-Only, Century-Proof)
// Security: contacts.readonly + gmail.readonly + calendar.readonly + drive.file
// Binding: Bound Spreadsheet -> ScriptProperties("CRM_TARGET_SHEET_ID") -> Auto-Create
// ============================================================================

// ============================================================================
// CUSTOM MENU (Active automatically when container-bound)
// ============================================================================
function onOpen() {
  try {
    SpreadsheetApp.getUi()
      .createMenu("📇 LifeOS CRM")
      .addItem("🔄 Sync Contacts Now", "syncContactsCRM")
      .addItem("💾 Run Backup Now (CSV + VCF + JSON)", "backupContactsToDrive")
      .addItem("🔧 Rebuild Search Tab", "rebuildSearchTab")
      .addSeparator()
      .addItem("🚀 Sync + Backup Together", "runWeeklyContactsBackupAndSync")
      .addToUi();
  } catch (e) { /* Ignored when running standalone outside Sheet UI */ }
}

// ============================================================================
// ENTRY 1: FULL DYNAMIC SYNC -> Config + Contacts + Search + Dashboard
// ============================================================================
function syncContactsCRM() {
  const ss = crm_resolveTargetSpreadsheet_();
  const tz = ss.getSpreadsheetTimeZone() || Session.getScriptTimeZone() || "UTC";
  const now = new Date();
  const todayStr = Utilities.formatDate(now, tz, "yyyy-MM-dd");

  // 1. Auto-discover ALL user contact labels dynamically
  const groupRes = People.ContactGroups.list({ groupFields: "name,groupType,memberCount", pageSize: 1000 });
  const userGroups = (groupRes.contactGroups || []).filter(g => g.groupType === "USER_CONTACT_GROUP");
  const groupByRes = {};
  for (const g of userGroups) groupByRes[g.resourceName] = g.name;

  // 2. Load Config & Ensure Auxiliary Tabs
  const cfg = crm_loadOrInitConfig_(ss, userGroups);
  crm_ensureTouchLogTab_(ss);

  // 3. Read Contacts + Touch_Log + Passive Interaction Signals
  const connections = crm_fetchAllConnections_();
  const touchLogMap = crm_readTouchLog_(ss, tz);
  const gmailLastMap = cfg.scanGmail ? crm_scanGmailMetadata_(cfg.gmailMaxMsgs) : {};
  const calData = cfg.scanCalDays > 0
    ? crm_scanCalendar_(connections, cfg.scanCalDays, cfg.calExcludeKeywords)
    : { lastByPerson: {}, nextByPerson: {} };

  let secondaryRegex = null;
  try {
    if (cfg.secondaryCardRegex) secondaryRegex = new RegExp(cfg.secondaryCardRegex, "i");
  } catch (e) { secondaryRegex = null; }

  // 4. Process Every Contact
  const rows = [];
  const upcomingBirthdays = [];
  const uniqueHumansAll = new Set();
  const uniqueHumansByTier = {};
  const stats = { total: connections.length, byLabel: {}, cleanCount: 0, tagCounts: {}, countryCounts: {} };

  for (const p of connections) {
    const resName = p.resourceName || "";
    const personId = resName.replace("people/", "");
    const url = personId ? `https://contacts.google.com/person/${personId}` : "";

    const primaryName = (p.names && p.names[0]) || {};
    const displayName = (primaryName.displayName || "").trim();
    const familyName = (primaryName.familyName || "").trim();
    const nickname = (p.nicknames && p.nicknames[0] && p.nicknames[0].value) ? p.nicknames[0].value.trim() : "";

    // Labels mapped via CRM_Config
    const contactLabels = [];
    for (const m of (p.memberships || [])) {
      const grpRes = m.contactGroupMembership && m.contactGroupMembership.contactGroupResourceName;
      if (grpRes && groupByRes[grpRes]) contactLabels.push(groupByRes[grpRes]);
    }

    const states = [], tiers = [], otherLabels = [];
    let bestTierOrder = 999;

    for (const lbl of contactLabels) {
      stats.byLabel[lbl] = (stats.byLabel[lbl] || 0) + 1;
      const mapped = cfg.labelMap[lbl.toLowerCase()];
      const role = mapped ? mapped.role : "Other";
      if (role === "State") states.push(lbl);
      else if (role === "Tier") {
        tiers.push(lbl);
        if (mapped && mapped.order < bestTierOrder) bestTierOrder = mapped.order;
      } else otherLabels.push(lbl);
    }

    // Phones, Country Auto-Detection & Emails
    const phones = p.phoneNumbers || [];
    const primaryPhone = phones[0] ? (phones[0].value || "").trim() : "";
    const phoneLabel = phones[0] ? (phones[0].type || phones[0].formattedType || "").trim() : "";
    const country = crm_detectCountryFromPhone_(primaryPhone);
    if (country) stats.countryCounts[country] = (stats.countryCounts[country] || 0) + 1;

    const emails = (p.emailAddresses || []).map(e => (e.value || "").trim().toLowerCase()).filter(Boolean);
    const primaryEmail = emails[0] || "";

    // Org
    const org = (p.organizations && p.organizations[0]) || {};
    const company = (org.name || "").trim();
    const department = (org.department || "").trim();
    const jobTitle = (org.title || "").trim();

    // Birthday + 30-Day Radar
    let birthday = "";
    const bday = p.birthdays && p.birthdays[0] && p.birthdays[0].date;
    if (bday && bday.month && bday.day) {
      const mm = String(bday.month).padStart(2, "0");
      const dd = String(bday.day).padStart(2, "0");
      birthday = bday.year ? `${bday.year}-${mm}-${dd}` : `--${mm}-${dd}`;
      const daysUntilBday = crm_daysUntilBirthday_(bday.month, bday.day, now);
      if (daysUntilBday >= 0 && daysUntilBday <= 30) {
        upcomingBirthdays.push({ name: displayName || "(No Name)", dateStr: `${mm}-${dd}`, daysAway: daysUntilBday, tier: tiers.join(", ") });
      }
    }

    // Custom Fields (read dynamically)
    const customMap = {};
    const customPairs = (p.userDefined || [])
      .filter(u => u.key || u.value)
      .map(u => {
        const k = (u.key || "").trim();
        const v = (u.value || "").trim();
        if (k) customMap[k.toLowerCase()] = v;
        return `${k}: ${v}`;
      })
      .join(" | ");

    // Related People
    const related = (p.relations || [])
      .filter(r => r.person)
      .map(r => `${r.person}${r.type ? ` (${r.type})` : ""}`)
      .join("; ");

    // Notes & #Tag Extraction (works anywhere in free-form paragraphs)
    const notes = (p.biographies && p.biographies[0] && p.biographies[0].value) ? p.biographies[0].value.trim() : "";
    const rawTags = notes.match(/(?:^|\s)(#[a-z0-9/_-]+)/gi) || [];
    const normalizedTags = [...new Set(rawTags.map(t => {
      const clean = t.trim().toLowerCase();
      return cfg.tagAliases[clean] || clean;
    }))];
    for (const tg of normalizedTags) stats.tagCounts[tg] = (stats.tagCounts[tg] || 0) + 1;

    // Master_Human Identity (separates SIM cards from Unique Humans)
    let masterHuman = customMap["master"] || "";
    if (!masterHuman) {
      const mNote = notes.match(/^MASTER:\s*(.+)$/im);
      if (mNote) masterHuman = mNote[1].trim();
    }
    if (!masterHuman && displayName) {
      if (secondaryRegex && secondaryRegex.test(displayName)) {
        masterHuman = displayName.replace(secondaryRegex, "$1").trim();
      } else {
        masterHuman = displayName;
      }
    }
    const masterKey = (masterHuman || resName).toLowerCase();
    uniqueHumansAll.add(masterKey);
    for (const t of tiers) {
      if (!uniqueHumansByTier[t]) uniqueHumansByTier[t] = new Set();
      uniqueHumansByTier[t].add(masterKey);
    }

    // Passive Last Contacted: MAX(Gmail, Calendar Past, Notes Dates, Touch_Log Tab)
    let lastEmailedMs = 0;
    for (const em of emails) {
      if (gmailLastMap[em] && gmailLastMap[em] > lastEmailedMs) lastEmailedMs = gmailLastMap[em];
    }
    const lastCalMs = calData.lastByPerson[resName] || 0;
    const nextCalMs = calData.nextByPerson[resName] || 0;

    let latestNoteDateMs = 0;
    const noteDates = notes.match(/\b(20\d{2}-\d{2}-\d{2})\b/g) || [];
    for (const dStr of noteDates) {
      const parts = dStr.split("-");
      const ms = new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]), 12, 0, 0).getTime();
      if (!isNaN(ms) && ms > latestNoteDateMs) latestNoteDateMs = ms;
    }

    const touchLogMs = touchLogMap[(displayName || "").toLowerCase()] || touchLogMap[masterKey] || 0;
    const lastTouchMs = Math.max(lastEmailedMs, lastCalMs, latestNoteDateMs, touchLogMs);

    const lastEmailedStr = lastEmailedMs ? Utilities.formatDate(new Date(lastEmailedMs), tz, "yyyy-MM-dd") : "";
    const lastMeetingStr = lastCalMs ? Utilities.formatDate(new Date(lastCalMs), tz, "yyyy-MM-dd") : "";
    const nextMeetingStr = nextCalMs ? Utilities.formatDate(new Date(nextCalMs), tz, "yyyy-MM-dd") : "";
    const daysSinceTouch = lastTouchMs ? Math.max(0, Math.floor((now.getTime() - lastTouchMs) / 86400000)) : "";

    // Config-Driven Hygiene Auditor
    const alerts = [];
    if (cfg.checkState && states.length === 0) alerts.push("Missing State");
    if (cfg.checkTier && tiers.length === 0) alerts.push("Missing Tier");
    if (!primaryPhone) alerts.push("Missing Phone");
    else if (cfg.checkCountryCode && !primaryPhone.startsWith("+")) alerts.push("Missing +Code");
    if (primaryPhone && cfg.checkPhoneLabel && !cfg.validPhoneLabels.has(phoneLabel.toLowerCase())) {
      alerts.push(`Phone Label (${phoneLabel || "blank"})`);
    }
    if (cfg.checkMultiNumber && phones.length > 1) alerts.push(`Multi-Number (${phones.length})`);
    if (cfg.checkLastName && !familyName) alerts.push("Missing Last Name");
    if (cfg.checkTitleCase) {
      if (company && company[0] === company[0].toLowerCase()) alerts.push("Lowercase Company");
      if (jobTitle && jobTitle[0] === jobTitle[0].toLowerCase()) alerts.push("Lowercase Title");
    }
    if (cfg.checkTags && normalizedTags.length === 0) alerts.push("No #tags");

    if (alerts.length === 0) stats.cleanCount++;

    rows.push([
      displayName || "(No Name)",
      masterHuman || displayName || "(No Name)",
      nickname,
      states.join(", "),
      tiers.join(", "),
      otherLabels.join(", "),
      country,
      primaryPhone,
      phoneLabel,
      primaryEmail,
      company,
      department,
      jobTitle,
      normalizedTags.join(" "),
      customPairs,
      related,
      birthday,
      notes,
      lastEmailedStr,
      lastMeetingStr,
      nextMeetingStr,
      daysSinceTouch,
      alerts.join(" | "),
      url,
      bestTierOrder
    ]);
  }

  rows.sort((a, b) => a[24] - b[24] || a[0].localeCompare(b[0]));
  const sheetRows = rows.map(r => r.slice(0, 24));

  const headers = [
    "Display_Name", "Master_Human", "Nickname", "State", "Tier", "Other_Labels",
    "Country", "Phone", "Phone_Label", "Email", "Company", "Department", "Job_Title",
    "Tags", "Custom_Fields", "Related_People", "Birthday", "Notes",
    "Last_Emailed", "Last_Meeting", "Next_Meeting", "Days_Since_Touch",
    "Hygiene_Alerts", "Google_Contacts_URL"
  ];

  crm_writeContactsTab_(ss, headers, sheetRows);
  crm_ensureSearchTab_(ss);
  crm_writeDashboardTab_(ss, todayStr, stats, uniqueHumansAll.size, uniqueHumansByTier, upcomingBirthdays, cfg);

  Logger.log(`CRM v2.0 Synced! Cards: ${stats.total} | Unique Humans: ${uniqueHumansAll.size} | Clean: ${stats.cleanCount}/${stats.total}`);
}

// ============================================================================
// ENTRY 2: LOSSLESS CENTURY-PROOF BACKUP (CSV + UNIVERSAL vCard + RAW JSON)
// ============================================================================
function backupContactsToDrive() {
  const ss = crm_resolveTargetSpreadsheet_();
  const tz = ss.getSpreadsheetTimeZone() || Session.getScriptTimeZone() || "UTC";

  const groupRes = People.ContactGroups.list({ groupFields: "name,groupType,memberCount", pageSize: 1000 });
  const userGroups = (groupRes.contactGroups || []).filter(g => g.groupType === "USER_CONTACT_GROUP");
  const cfg = crm_loadOrInitConfig_(ss, userGroups);

  const token = ScriptApp.getOAuthToken();
  const folderId = crm_getOrCreateAppOwnedBackupFolder_(ss, token);
  const stamp = Utilities.formatDate(new Date(), tz, "yyyy-MM-dd_HHmm");

  const connections = crm_fetchAllConnections_();
  const groupByRes = {};
  for (const g of userGroups) groupByRes[g.resourceName] = g.name;

  // 1. Dynamic Lossless Google Contacts CSV
  const googleCsv = crm_buildLosslessGoogleCsv_(connections, groupByRes);
  crm_uploadDriveFile_(folderId, `Contacts_Importable_${stamp}.csv`, "text/csv", googleCsv, token);

  // 2. Universal RFC-2426 vCard 3.0 (.vcf)
  const vcfContent = crm_buildVCardExport_(connections, groupByRes);
  crm_uploadDriveFile_(folderId, `Contacts_Universal_${stamp}.vcf`, "text/vcard", vcfContent, token);

  // 3. Full-Fidelity Raw People API JSON
  const rawPayload = {
    exportedAt: new Date().toISOString(),
    totalContacts: connections.length,
    contactGroups: groupRes.contactGroups || [],
    connections
  };
  crm_uploadDriveFile_(folderId, `Contacts_Raw_${stamp}.json`, "application/json", JSON.stringify(rawPayload, null, 2), token);

  // 4. FIFO Retention per Format
  const tCsv = crm_enforceFifoRetention_(folderId, ".csv", cfg.keepBackups, token);
  const tVcf = crm_enforceFifoRetention_(folderId, ".vcf", cfg.keepBackups, token);
  const tJson = crm_enforceFifoRetention_(folderId, ".json", cfg.keepBackups, token);

  Logger.log(`Backup v2.0 complete (${connections.length} contacts). Folder: ${folderId} | Rotated: ${tCsv} CSV, ${tVcf} VCF, ${tJson} JSON`);
}

function runWeeklyContactsBackupAndSync() {
  syncContactsCRM();
  backupContactsToDrive();
}

// ============================================================================
// INTERNAL HELPERS
// ============================================================================
function crm_resolveTargetSpreadsheet_() {
  const active = SpreadsheetApp.getActiveSpreadsheet();
  if (active) return active;

  const props = PropertiesService.getScriptProperties();
  const savedId = props.getProperty("CRM_TARGET_SHEET_ID");
  if (savedId) {
    try { return SpreadsheetApp.openById(savedId); } catch (e) { /* recreate below */ }
  }

  const created = SpreadsheetApp.create("LifeOS_Contacts_CRM");
  props.setProperty("CRM_TARGET_SHEET_ID", created.getId());
  return created;
}

function crm_loadOrInitConfig_(ss, userGroups) {
  let sh = ss.getSheetByName("CRM_Config");
  if (!sh) {
    sh = ss.insertSheet("CRM_Config");
    const savedFolderId = PropertiesService.getScriptProperties().getProperty("CRM_APP_BACKUP_FOLDER_ID") || "AUTO_CREATED_ON_FIRST_BACKUP";

    const settingsInit = [
      ["Setting", "Value", "Description"],
      ["Backup_Folder_ID", savedFolderId, "App-owned folder ID (auto-created under drive.file on 1st backup)"],
      ["Keep_Last_N_Backups", 10, "Keeps latest N weekly sets (CSV+VCF+JSON); oldest auto-trashed"],
      ["Scan_Gmail_Metadata", true, "Read-only From/To/Date scan (TRUE/FALSE)"],
      ["Gmail_Max_Messages", 200, "Recent Gmail messages to scan (100-500)"],
      ["Scan_Calendar_Days", 180, "Days back to scan Calendar meetings (0 to skip)"],
      ["Calendar_Exclude_Keywords", "holiday,birthdays,salah,world_&_lore", "Comma-separated calendar name keywords to skip"],
      ["Secondary_Card_Pattern", "^(.+?)(?:\\s+(?:—|-))?(?:\\s+\\d+)?(?:\\s*\\((?:Work|Home|Office|Personal|Business|Mobile|Cell|SIM\\s*\\d+|Secondary|Backup)\\)|\\s+(?:Business|Personal|Office|Work|Home|Cell|Secondary|Backup|SIM\\s*\\d+|USA|UK|AU|UAE|\\d+))$", "Regex with capture group (1) to group multi-SIM cards under 1 Unique Human"],
      ["R1_Max_Quota_Warning", 15, "Dashboard warning threshold for Unique Humans in Priority 1 Tier"],
      ["Check_Missing_Label_State", true, "Flag contacts without a State label"],
      ["Check_Missing_Label_Tier", true, "Flag contacts without a Tier label"],
      ["Check_Country_Code", true, "Flag numbers missing +CountryCode"],
      ["Check_Phone_Label", true, "Flag phone labels outside Valid_Phone_Labels"],
      ["Valid_Phone_Labels", "mobile,work,home,whatsapp,main,personal,business", "Comma-separated allowed phone labels"],
      ["Check_Last_Name", false, "Set TRUE to flag missing Last Name (FALSE = nickname-safe)"],
      ["Check_Multi_Number", true, "Flag cards with >1 phone number (1:1 protection)"],
      ["Check_Tags_In_Notes", false, "Set TRUE to flag contacts with zero #hashtags in Notes"],
      ["Check_Title_Case", true, "Flag lowercase Company or Job Title"]
    ];
    sh.getRange(1, 1, settingsInit.length, 3).setValues(settingsInit);
    sh.getRange(1, 1, 1, 3).setFontWeight("bold").setBackground("#1f2937").setFontColor("#ffffff");

    const labelInit = [["Label_Name", "Role (State/Tier/Other)", "Sort_Order"]];
    const sortedGroups = [...userGroups].sort((a, b) => a.name.localeCompare(b.name));
    let tierOrder = 1;
    for (const g of sortedGroups) {
      let role = "Other", order = 99;
      if (/^(00|01|99)\b/i.test(g.name)) { role = "State"; order = 0; }
      else if (/^R[1-9]\b/i.test(g.name)) { role = "Tier"; order = tierOrder++; }
      labelInit.push([g.name, role, order]);
    }
    sh.getRange(1, 5, labelInit.length, 3).setValues(labelInit);
    sh.getRange(1, 5, 1, 3).setFontWeight("bold").setBackground("#1f2937").setFontColor("#ffffff");

    const aliasInit = [
      ["Old_Tag", "Map_To_Tag"],
      ["#uni", "#edu/university"]
    ];
    sh.getRange(1, 9, aliasInit.length, 2).setValues(aliasInit);
    sh.getRange(1, 9, 1, 2).setFontWeight("bold").setBackground("#1f2937").setFontColor("#ffffff");

    sh.autoResizeColumns(1, 10);
  }

  const lastRow = sh.getLastRow();
  const sVals = sh.getRange(2, 1, Math.max(1, lastRow - 1), 2).getValues();
  const sMap = {};
  for (const [k, v] of sVals) { if (k) sMap[String(k).trim()] = v; }

  const toBool = (val, def) => (val === "" || val === undefined) ? def : String(val).trim().toLowerCase() === "true";

  const lVals = sh.getRange(2, 5, Math.max(1, lastRow - 1), 3).getValues();
  const labelMap = {};
  for (const [name, role, order] of lVals) {
    if (name) {
      labelMap[String(name).trim().toLowerCase()] = {
        role: String(role || "Other").trim(),
        order: Number(order) || 99
      };
    }
  }

  const aVals = sh.getRange(2, 9, Math.max(1, lastRow - 1), 2).getValues();
  const tagAliases = {};
  for (const [oldT, newT] of aVals) {
    if (oldT && newT) tagAliases[String(oldT).trim().toLowerCase()] = String(newT).trim().toLowerCase();
  }

  const validLblRaw = String(sMap["Valid_Phone_Labels"] || "mobile,work,home,whatsapp,main,personal,business");
  const calExclRaw = String(sMap["Calendar_Exclude_Keywords"] || "holiday,birthdays,salah,world_&_lore");

  return {
    keepBackups: Math.max(1, Number(sMap["Keep_Last_N_Backups"]) || 10),
    scanGmail: toBool(sMap["Scan_Gmail_Metadata"], true),
    gmailMaxMsgs: Math.min(500, Math.max(10, Number(sMap["Gmail_Max_Messages"]) || 200)),
    scanCalDays: Math.max(0, Number(sMap["Scan_Calendar_Days"]) || 180),
    calExcludeKeywords: calExclRaw.split(",").map(s => s.trim().toLowerCase()).filter(Boolean),
    secondaryCardRegex: String(sMap["Secondary_Card_Pattern"] || ""),
    r1Quota: Number(sMap["R1_Max_Quota_Warning"]) || 15,
    checkState: toBool(sMap["Check_Missing_Label_State"], true),
    checkTier: toBool(sMap["Check_Missing_Label_Tier"], true),
    checkCountryCode: toBool(sMap["Check_Country_Code"], true),
    checkPhoneLabel: toBool(sMap["Check_Phone_Label"], true),
    validPhoneLabels: new Set(validLblRaw.split(",").map(s => s.trim().toLowerCase()).filter(Boolean)),
    checkLastName: toBool(sMap["Check_Last_Name"], false),
    checkMultiNumber: toBool(sMap["Check_Multi_Number"], true),
    checkTags: toBool(sMap["Check_Tags_In_Notes"], false),
    checkTitleCase: toBool(sMap["Check_Title_Case"], true),
    labelMap,
    tagAliases
  };
}

function crm_fetchAllConnections_() {
  const all = [];
  let pageToken = null;
  do {
    const params = {
      personFields: "names,nicknames,phoneNumbers,emailAddresses,organizations,birthdays,biographies,relations,userDefined,urls,memberships,metadata",
      pageSize: 1000
    };
    if (pageToken) params.pageToken = pageToken;
    const res = People.People.Connections.list("people/me", params);
    if (res.connections) all.push(...res.connections);
    pageToken = res.nextPageToken;
  } while (pageToken);
  return all;
}

function crm_detectCountryFromPhone_(phone) {
  if (!phone || !phone.startsWith("+")) return "";
  const digits = phone.replace(/\D/g, "");
  const codes = [
    ["880", "BD"], ["971", "UAE"], ["966", "SA"], ["974", "QA"], ["965", "KW"],
    ["968", "OM"], ["973", "BH"], ["852", "HK"], ["353", "IE"], ["351", "PT"],
    ["358", "FI"], ["420", "CZ"], ["65", "SG"], ["60", "MY"], ["61", "AU"],
    ["64", "NZ"], ["62", "ID"], ["63", "PH"], ["66", "TH"], ["81", "JP"],
    ["82", "KR"], ["86", "CN"], ["91", "IN"], ["92", "PK"], ["94", "LK"],
    ["44", "UK"], ["49", "DE"], ["33", "FR"], ["39", "IT"], ["34", "ES"],
    ["31", "NL"], ["41", "CH"], ["46", "SE"], ["47", "NO"], ["45", "DK"],
    ["90", "TR"], ["20", "EG"], ["27", "ZA"], ["55", "BR"], ["52", "MX"],
    ["7", "RU/KZ"], ["1", "US/CA"]
  ];
  for (const [prefix, label] of codes) {
    if (digits.startsWith(prefix)) return label;
  }
  return "INTL";
}

function crm_daysUntilBirthday_(month, day, now) {
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  let target = new Date(now.getFullYear(), month - 1, day);
  if (target < today) target = new Date(now.getFullYear() + 1, month - 1, day);
  return Math.round((target.getTime() - today.getTime()) / 86400000);
}

function crm_ensureTouchLogTab_(ss) {
  let sh = ss.getSheetByName("Touch_Log");
  if (!sh) {
    sh = ss.insertSheet("Touch_Log");
    sh.getRange(1, 1, 1, 4)
      .setValues([["Date (YYYY-MM-DD)", "Contact_Display_Name", "Channel (WhatsApp/Call/InPerson)", "Quick_Note"]])
      .setFontWeight("bold").setBackground("#1f2937").setFontColor("#ffffff");
    sh.setFrozenRows(1);
    sh.autoResizeColumns(1, 4);
  }
}

function crm_readTouchLog_(ss, tz) {
  const map = {};
  const sh = ss.getSheetByName("Touch_Log");
  if (!sh || sh.getLastRow() < 2) return map;
  const vals = sh.getRange(2, 1, sh.getLastRow() - 1, 2).getValues();
  for (const [dVal, name] of vals) {
    if (!dVal || !name) continue;
    let ms = 0;
    if (dVal instanceof Date) ms = dVal.getTime();
    else {
      const str = String(dVal).trim();
      const parsed = new Date(str.includes("T") ? str : `${str}T12:00:00`);
      if (!isNaN(parsed.getTime())) ms = parsed.getTime();
    }
    const key = String(name).trim().toLowerCase();
    if (ms > 0 && (!map[key] || ms > map[key])) map[key] = ms;
  }
  return map;
}

function crm_scanGmailMetadata_(maxMsgs) {
  const map = {};
  try {
    const token = ScriptApp.getOAuthToken();
    const headers = { Authorization: `Bearer ${token}` };
    const listUrl = `https://gmail.googleapis.com/gmail/v1/users/me/messages?maxResults=${maxMsgs}&q=${encodeURIComponent("newer_than:365d")}`;
    const listRes = JSON.parse(UrlFetchApp.fetch(listUrl, { headers }).getContentText());
    const msgIds = (listRes.messages || []).map(m => m.id);
    if (msgIds.length === 0) return map;

    const extractEmails = str => ((str || "").match(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g) || []).map(s => s.toLowerCase());
    const batchSize = 40;
    for (let i = 0; i < msgIds.length; i += batchSize) {
      const reqs = msgIds.slice(i, i + batchSize).map(id => ({
        url: `https://gmail.googleapis.com/gmail/v1/users/me/messages/${id}?format=metadata&metadataHeaders=From&metadataHeaders=To&metadataHeaders=Cc`,
        headers,
        muteHttpExceptions: true
      }));
      const responses = UrlFetchApp.fetchAll(reqs);
      for (const r of responses) {
        if (r.getResponseCode() !== 200) continue;
        const msg = JSON.parse(r.getContentText());
        const ms = Number(msg.internalDate || 0);
        if (!ms) continue;
        for (const h of ((msg.payload && msg.payload.headers) || [])) {
          for (const addr of extractEmails(h.value)) {
            if (!map[addr] || ms > map[addr]) map[addr] = ms;
          }
        }
      }
    }
  } catch (err) {
    Logger.log(`Gmail metadata scan skipped: ${err.message}`);
  }
  return map;
}

function crm_scanCalendar_(connections, lookbackDays, excludeKeywords) {
  const lastByPerson = {};
  const nextByPerson = {};
  const nowMs = Date.now();
  const selfEmail = (Session.getActiveUser().getEmail() || "").trim().toLowerCase();

  const emailToRes = {};
  const fullNameMatchers = [];

  for (const p of connections) {
    const resName = p.resourceName;
    let isSelf = false;
    for (const e of (p.emailAddresses || [])) {
      const em = (e.value || "").trim().toLowerCase();
      if (em && em === selfEmail) isSelf = true;
      else if (em) emailToRes[em] = resName;
    }
    if (isSelf) continue;

    const disp = ((p.names && p.names[0] && p.names[0].displayName) || "").trim();
    const nick = ((p.nicknames && p.nicknames[0] && p.nicknames[0].value) || "").trim();
    const patterns = [];
    if (disp.length >= 5) patterns.push(disp.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
    if (nick.length >= 4) patterns.push(`@${nick.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}`);
    if (patterns.length > 0) {
      fullNameMatchers.push({ resName, regex: new RegExp(`\\b(${patterns.join("|")})`, "i") });
    }
  }

  try {
    Calendar.Calendars.get("primary");
    const token = ScriptApp.getOAuthToken();
    const headers = { Authorization: `Bearer ${token}` };

    const calList = JSON.parse(
      UrlFetchApp.fetch("https://www.googleapis.com/calendar/v3/users/me/calendarList", { headers }).getContentText()
    ).items || [];
    const ownedCals = calList.filter(c => {
      if (c.accessRole !== "owner") return false;
      const sum = (c.summary || "").toLowerCase();
      return !excludeKeywords.some(kw => sum.includes(kw));
    });

    const tMin = new Date(nowMs - lookbackDays * 86400000).toISOString();
    const tMax = new Date(nowMs + 30 * 86400000).toISOString();

    for (const cal of ownedCals) {
      const url =
        `https://www.googleapis.com/calendar/v3/calendars/${encodeURIComponent(cal.id)}/events` +
        `?singleEvents=true&maxResults=1000&timeMin=${encodeURIComponent(tMin)}&timeMax=${encodeURIComponent(tMax)}`;
      const items = JSON.parse(UrlFetchApp.fetch(url, { headers }).getContentText()).items || [];

      for (const ev of items) {
        if (ev.status === "cancelled") continue;
        const startRaw = ev.start && (ev.start.dateTime || ev.start.date);
        if (!startRaw) continue;
        const evMs = new Date(startRaw).getTime();
        const text = `${ev.summary || ""} ${ev.description || ""}`;

        const matched = new Set();
        for (const att of (ev.attendees || [])) {
          const em = (att.email || "").toLowerCase();
          if (em && em !== selfEmail && emailToRes[em]) matched.add(emailToRes[em]);
        }
        for (const fm of fullNameMatchers) {
          if (fm.regex.test(text)) matched.add(fm.resName);
        }

        for (const rName of matched) {
          if (evMs <= nowMs) {
            if (!lastByPerson[rName] || evMs > lastByPerson[rName]) lastByPerson[rName] = evMs;
          } else {
            if (!nextByPerson[rName] || evMs < nextByPerson[rName]) nextByPerson[rName] = evMs;
          }
        }
      }
    }
  } catch (err) {
    Logger.log(`Calendar scan skipped: ${err.message}`);
  }
  return { lastByPerson, nextByPerson };
}

function crm_buildLosslessGoogleCsv_(connections, groupByRes) {
  let maxEm = 1, maxPh = 1, maxCf = 1, maxRel = 1, maxUrl = 1;
  for (const p of connections) {
    maxEm = Math.max(maxEm, (p.emailAddresses || []).length);
    maxPh = Math.max(maxPh, (p.phoneNumbers || []).length);
    maxCf = Math.max(maxCf, (p.userDefined || []).length);
    maxRel = Math.max(maxRel, (p.relations || []).length);
    maxUrl = Math.max(maxUrl, (p.urls || []).length);
  }

  const headers = [
    "Name", "Given Name", "Additional Name", "Family Name", "Nickname", "Notes", "Birthday",
    "Group Membership", "Organization 1 - Name", "Organization 1 - Title", "Organization 1 - Department"
  ];
  for (let i = 1; i <= maxEm; i++) headers.push(`E-mail ${i} - Type`, `E-mail ${i} - Value`);
  for (let i = 1; i <= maxPh; i++) headers.push(`Phone ${i} - Type`, `Phone ${i} - Value`);
  for (let i = 1; i <= maxRel; i++) headers.push(`Relation ${i} - Type`, `Relation ${i} - Value`);
  for (let i = 1; i <= maxUrl; i++) headers.push(`Website ${i} - Type`, `Website ${i} - Value`);
  for (let i = 1; i <= maxCf; i++) headers.push(`Custom Field ${i} - Type`, `Custom Field ${i} - Value`);

  const esc = v => `"${String(v || "").replace(/"/g, '""')}"`;
  const lines = [headers.map(esc).join(",")];

  for (const p of connections) {
    const n = (p.names && p.names[0]) || {};
    const nick = (p.nicknames && p.nicknames[0] && p.nicknames[0].value) || "";
    const notes = (p.biographies && p.biographies[0] && p.biographies[0].value) || "";
    const b = p.birthdays && p.birthdays[0] && p.birthdays[0].date;
    const bStr = (b && b.month && b.day) ? `${b.year || ""}-${String(b.month).padStart(2, "0")}-${String(b.day).padStart(2, "0")}` : "";

    const grps = ["* myContacts"];
    for (const m of (p.memberships || [])) {
      const r = m.contactGroupMembership && m.contactGroupMembership.contactGroupResourceName;
      if (r && groupByRes[r]) grps.push(groupByRes[r]);
    }

    const org = (p.organizations && p.organizations[0]) || {};
    const row = [
      n.displayName || "", n.givenName || "", n.middleName || "", n.familyName || "", nick, notes, bStr,
      grps.join(" ::: "), org.name || "", org.title || "", org.department || ""
    ];

    const em = p.emailAddresses || [];
    for (let i = 0; i < maxEm; i++) row.push(em[i] ? (em[i].type || "Personal") : "", em[i] ? em[i].value : "");
    const ph = p.phoneNumbers || [];
    for (let i = 0; i < maxPh; i++) row.push(ph[i] ? (ph[i].type || "Mobile") : "", ph[i] ? ph[i].value : "");
    const rel = p.relations || [];
    for (let i = 0; i < maxRel; i++) row.push(rel[i] ? (rel[i].type || "Relative") : "", rel[i] ? rel[i].person : "");
    const urls = p.urls || [];
    for (let i = 0; i < maxUrl; i++) row.push(urls[i] ? (urls[i].type || "Profile") : "", urls[i] ? urls[i].value : "");
    const cf = p.userDefined || [];
    for (let i = 0; i < maxCf; i++) row.push(cf[i] ? cf[i].key : "", cf[i] ? cf[i].value : "");

    lines.push(row.map(esc).join(","));
  }
  return lines.join("\n");
}

function crm_buildVCardExport_(connections, groupByRes) {
  const esc = s => String(s || "").replace(/\\/g, "\\\\").replace(/\n/g, "\\n").replace(/;/g, "\\;").replace(/,/g, "\\,");
  const cards = [];

  for (const p of connections) {
    const n = (p.names && p.names[0]) || {};
    const lines = ["BEGIN:VCARD", "VERSION:3.0"];
    lines.push(`FN:${esc(n.displayName || n.givenName || "Unnamed")}`);
    lines.push(`N:${esc(n.familyName)};${esc(n.givenName)};${esc(n.middleName)};${esc(n.honorificPrefix)};${esc(n.honorificSuffix)}`);

    if (p.nicknames && p.nicknames[0] && p.nicknames[0].value) lines.push(`NICKNAME:${esc(p.nicknames[0].value)}`);
    for (const ph of (p.phoneNumbers || [])) {
      const t = (ph.type || "CELL").toUpperCase();
      lines.push(`TEL;TYPE=${t}:${ph.value}`);
    }
    for (const em of (p.emailAddresses || [])) {
      const t = (em.type || "INTERNET").toUpperCase();
      lines.push(`EMAIL;TYPE=${t}:${em.value}`);
    }
    const org = (p.organizations && p.organizations[0]) || {};
    if (org.name || org.department) lines.push(`ORG:${esc(org.name || "")};${esc(org.department || "")}`);
    if (org.title) lines.push(`TITLE:${esc(org.title)}`);

    const b = p.birthdays && p.birthdays[0] && p.birthdays[0].date;
    if (b && b.month && b.day) {
      lines.push(`BDAY:${b.year || "1900"}-${String(b.month).padStart(2, "0")}-${String(b.day).padStart(2, "0")}`);
    }
    for (const u of (p.urls || [])) lines.push(`URL:${u.value}`);

    const cats = [];
    for (const m of (p.memberships || [])) {
      const r = m.contactGroupMembership && m.contactGroupMembership.contactGroupResourceName;
      if (r && groupByRes[r]) cats.push(esc(groupByRes[r]));
    }
    if (cats.length > 0) lines.push(`CATEGORIES:${cats.join(",")}`);

    const relLines = (p.relations || []).map(r => `${r.person} (${r.type || "related"})`);
    const cfLines = (p.userDefined || []).map(c => `${c.key}: ${c.value}`);
    const bio = (p.biographies && p.biographies[0] && p.biographies[0].value) || "";
    const fullNote = [bio, relLines.length ? `Related: ${relLines.join("; ")}` : "", cfLines.length ? `Custom: ${cfLines.join(" | ")}` : ""].filter(Boolean).join("\n");
    if (fullNote) lines.push(`NOTE:${esc(fullNote)}`);

    lines.push("END:VCARD");
    cards.push(lines.join("\r\n"));
  }
  return cards.join("\r\n");
}

function crm_getOrCreateAppOwnedBackupFolder_(ss, token) {
  const props = PropertiesService.getScriptProperties();
  let folderId = props.getProperty("CRM_APP_BACKUP_FOLDER_ID");
  if (!folderId) {
    const cfgSh = ss.getSheetByName("CRM_Config");
    const cfgVal = cfgSh ? String(cfgSh.getRange("B2").getValue() || "").trim() : "";
    if (cfgVal && cfgVal !== "AUTO_CREATED_ON_FIRST_BACKUP") folderId = cfgVal;
  }
  const headers = { Authorization: `Bearer ${token}` };

  if (folderId) {
    const chk = UrlFetchApp.fetch(`https://www.googleapis.com/drive/v3/files/${folderId}?fields=id,trashed`, { headers, muteHttpExceptions: true });
    if (chk.getResponseCode() === 200 && !JSON.parse(chk.getContentText()).trashed) return folderId;
  }

  const res = JSON.parse(UrlFetchApp.fetch("https://www.googleapis.com/drive/v3/files", {
    method: "post",
    contentType: "application/json",
    headers,
    payload: JSON.stringify({ name: "Contacts_Auto_Backups", mimeType: "application/vnd.google-apps.folder" })
  }).getContentText());

  folderId = res.id;
  props.setProperty("CRM_APP_BACKUP_FOLDER_ID", folderId);
  const cfgSh = ss.getSheetByName("CRM_Config");
  if (cfgSh) cfgSh.getRange("B2").setValue(folderId);
  return folderId;
}

function crm_uploadDriveFile_(folderId, fileName, mimeType, content, token) {
  const boundary = "lifeos_" + Utilities.getUuid();
  const meta = JSON.stringify({ name: fileName, parents: [folderId], mimeType });
  const body =
    `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${meta}\r\n` +
    `--${boundary}\r\nContent-Type: ${mimeType}; charset=UTF-8\r\n\r\n${content}\r\n` +
    `--${boundary}--`;

  UrlFetchApp.fetch("https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart", {
    method: "post",
    contentType: `multipart/related; boundary=${boundary}`,
    headers: { Authorization: `Bearer ${token}` },
    payload: body
  });
}

function crm_enforceFifoRetention_(folderId, ext, keepN, token) {
  const headers = { Authorization: `Bearer ${token}` };
  const q = `'${folderId}' in parents and trashed = false`;
  const listUrl = `https://www.googleapis.com/drive/v3/files?q=${encodeURIComponent(q)}&fields=files(id,name,createdTime)&orderBy=createdTime desc&pageSize=100`;
  const files = (JSON.parse(UrlFetchApp.fetch(listUrl, { headers }).getContentText()).files || [])
    .filter(f => (f.name || "").toLowerCase().endsWith(ext));

  let trashed = 0;
  for (let i = keepN; i < files.length; i++) {
    UrlFetchApp.fetch(`https://www.googleapis.com/drive/v3/files/${files[i].id}`, {
      method: "patch", contentType: "application/json", headers, payload: JSON.stringify({ trashed: true })
    });
    trashed++;
  }
  return trashed;
}

function crm_writeContactsTab_(ss, headers, rows) {
  let sh = ss.getSheetByName("Contacts_CRM");
  if (!sh) sh = ss.insertSheet("Contacts_CRM");
  if (sh.getFilter()) sh.getFilter().remove();
  sh.clear();
  sh.clearConditionalFormatRules();

  sh.getRange(1, 1, 1, headers.length).setValues([headers]).setFontWeight("bold").setBackground("#1f2937").setFontColor("#ffffff");
  if (rows.length > 0) sh.getRange(2, 1, rows.length, headers.length).setValues(rows);

  sh.setFrozenRows(1);
  sh.setFrozenColumns(1);
  sh.getRange(1, 1, Math.max(2, rows.length + 1), headers.length).createFilter();

  if (rows.length > 0) {
    const alertRange = sh.getRange(2, 23, rows.length, 1);
    sh.setConditionalFormatRules([
      SpreadsheetApp.newConditionalFormatRule().whenCellNotEmpty().setBackground("#fee2e2").setFontColor("#991b1b").setRanges([alertRange]).build()
    ]);
  }
}

function crm_ensureSearchTab_(ss, forceReset) {
  let sh = ss.getSheetByName("CRM_Search");
  if (sh && !forceReset) return;
  if (!sh) sh = ss.insertSheet("CRM_Search");
  else sh.clear();

  sh.getRange("A1:I1").setBackground("#1f2937").setFontColor("#ffffff").setFontWeight("bold").setVerticalAlignment("middle");
  sh.getRange("A1").setValue("🔍 SEARCH:");
  sh.getRange("B1:E1").merge().setBackground("#fef9c3").setFontColor("#111827").setFontWeight("normal");
  sh.getRange("F1").setValue("Scope:").setHorizontalAlignment("right");
  sh.getRange("G1").setValue("All (Graph)").setBackground("#e5e7eb").setFontColor("#111827").setHorizontalAlignment("center");
  sh.getRange("G1").setDataValidation(
    SpreadsheetApp.newDataValidation().requireValueInList(["All (Graph)", "Direct Only"], true).setAllowInvalid(false).build()
  );
  sh.setRowHeight(1, 34);

  const headers = ["Display_Name", "Tier", "Country", "Phone", "Email", "Company · Role", "Tags", "Relation / Connected", "Notes / Link"];
  sh.getRange(3, 1, 1, headers.length).setValues([headers]).setFontWeight("bold").setBackground("#374151").setFontColor("#ffffff");
  sh.setFrozenRows(3);

  const directCols = `Contacts_CRM!A2:A & " " & Contacts_CRM!B2:B & " " & Contacts_CRM!C2:C & " " & Contacts_CRM!E2:E & " " & Contacts_CRM!G2:G & " " & Contacts_CRM!H2:H & " " & Contacts_CRM!J2:J & " " & Contacts_CRM!K2:K & " " & Contacts_CRM!L2:L & " " & Contacts_CRM!M2:M & " " & Contacts_CRM!N2:N`;
  const graphCols = `${directCols} & " " & Contacts_CRM!O2:O & " " & Contacts_CRM!P2:P & " " & Contacts_CRM!R2:R`;

  const formula =
    `=IF(TRIM(B1)="", "Type in B1 above (e.g. alice, engineering, +15550199, cousin london)...", ` +
    `IFERROR(FILTER({Contacts_CRM!A2:A, Contacts_CRM!E2:E, Contacts_CRM!G2:G, Contacts_CRM!H2:H, Contacts_CRM!J2:J, ` +
    `ARRAYFORMULA(Contacts_CRM!K2:K & IF((Contacts_CRM!K2:K<>"")*(Contacts_CRM!M2:M<>""), " · ", "") & Contacts_CRM!M2:M), ` +
    `Contacts_CRM!N2:N, ` +
    `ARRAYFORMULA(Contacts_CRM!O2:O & IF((Contacts_CRM!O2:O<>"")*(Contacts_CRM!P2:P<>""), " | ", "") & Contacts_CRM!P2:P), ` +
    `ARRAYFORMULA(Contacts_CRM!R2:R & IF(Contacts_CRM!R2:R<>"", " — ", "") & Contacts_CRM!X2:X)}, ` +
    `BYROW(ARRAYFORMULA(IF($G$1="Direct Only", ${directCols}, ${graphCols})), ` +
    `LAMBDA(r, AND(ARRAYFORMULA(ISNUMBER(SEARCH(SPLIT(TRIM($B$1), " "), r & " " & REGEXREPLACE(r, "[\\s-]", "")))))))), "No matching contacts found."))`;

  sh.getRange("A4").setFormula(formula);

  const widths = [220, 95, 70, 145, 200, 180, 150, 250, 280];
  for (let i = 0; i < widths.length; i++) sh.setColumnWidth(i + 1, widths[i]);
  sh.getRange("H4:I200").setWrap(true);
}

function rebuildSearchTab() {
  const ss = crm_resolveTargetSpreadsheet_();
  crm_ensureSearchTab_(ss, true);
}

function crm_writeDashboardTab_(ss, todayStr, stats, uniqueTotal, uniqueByTier, upcomingBirthdays, cfg) {
  let sh = ss.getSheetByName("CRM_Dashboard");
  if (!sh) sh = ss.insertSheet("CRM_Dashboard");
  sh.clear();

  const healthPct = stats.total > 0 ? Math.round((stats.cleanCount / stats.total) * 100) : 100;
  const rows = [
    ["LifeOS Contacts CRM — Dashboard (v2.0)", `Last Synced: ${todayStr}`],
    ["Metric", "Count / Status"],
    ["Total Phone Cards", stats.total],
    ["Total Unique Humans", uniqueTotal],
    ["Zero-Alert Hygiene Score", `${healthPct}% (${stats.cleanCount}/${stats.total})`],
    ["", ""],
    ["Labels Breakdown (Cards / Unique Humans)", "Count"]
  ];

  for (const [lbl, cnt] of Object.entries(stats.byLabel).sort((a, b) => b[1] - a[1])) {
    const mapped = cfg.labelMap[lbl.toLowerCase()];
    const uniq = uniqueByTier[lbl] ? uniqueByTier[lbl].size : "";
    let display = uniq !== "" ? `${cnt} cards (${uniq} humans)` : `${cnt}`;
    if (mapped && mapped.role === "Tier" && mapped.order === 1 && uniq > cfg.r1Quota) {
      display += ` ⚠️ Over ${cfg.r1Quota} human quota`;
    }
    rows.push([lbl, display]);
  }

  rows.push(["", ""], ["Countries (Auto-Detected)", "Count"]);
  for (const [c, cnt] of Object.entries(stats.countryCounts).sort((a, b) => b[1] - a[1])) rows.push([c, cnt]);

  rows.push(["", ""], ["Upcoming Birthdays (Next 30 Days)", "Date / Countdown"]);
  if (upcomingBirthdays.length === 0) rows.push(["None in next 30 days", "—"]);
  else {
    upcomingBirthdays.sort((a, b) => a.daysAway - b.daysAway);
    for (const b of upcomingBirthdays) rows.push([`${b.name} (${b.tier || "No Tier"})`, `${b.dateStr} (in ${b.daysAway}d)`]);
  }

  rows.push(["", ""], ["Top #Tags Found in Notes", "Count"]);
  for (const [tg, cnt] of Object.entries(stats.tagCounts).sort((a, b) => b[1] - a[1]).slice(0, 20)) rows.push([tg, cnt]);

  sh.getRange(1, 1, rows.length, 2).setValues(rows);
  sh.getRange(1, 1, 2, 2).setFontWeight("bold").setBackground("#1f2937").setFontColor("#ffffff");
  sh.autoResizeColumns(1, 2);
}