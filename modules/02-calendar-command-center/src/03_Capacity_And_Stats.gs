// ============================================================================
// 03_CAPACITY_AND_STATS.gs — Zero-Hardcode Dynamic Capacity & Statistical Engine
// Depends on: 00_Setup_And_Config.gs
// ============================================================================

function isCancelledTitle_(title) {
  return /(?:^|[\s_\-\[(])cancel{1,2}ed\b/i.test(title || "");
}

function upsertRowByKey_(sheet, keyCol, keyVal, rowData) {
  const lastRow = sheet.getLastRow();
  if (lastRow > 1) {
    const keys = sheet.getRange(2, keyCol, lastRow - 1, 1).getDisplayValues().flat();
    const idx = keys.indexOf(keyVal);
    if (idx !== -1) {
      sheet.getRange(idx + 2, 1, 1, rowData.length).setValues([rowData]);
      return;
    }
  }
  sheet.appendRow(rowData);
}

function classifyEventTags_(title, calName, labelName, cfg) {
  const t = (title || "").trim();
  const c = (calName || "").toLowerCase();
  const l = (labelName || "").toLowerCase();

  // Tier 1: Explicit [PILLAR/Sub] or [TAG]
  const bracketMatch = t.match(/^\[([^\]]+)\]/);
  if (bracketMatch) {
    const raw = bracketMatch[1].trim();
    if (raw.includes("/")) {
      const parts = raw.split("/").map(s => s.trim()).filter(Boolean);
      const pillar = `[${parts[0].toUpperCase()}]`;
      return { pillar, fullTag: `[${parts[0].toUpperCase()}/${parts.slice(1).join("/")}]` };
    }
    if (/^[A-Z]{2,5}[- ]?\d{2,4}[A-Z]?$/i.test(raw)) {
      const code = raw.replace(/[- ]+/g, "").toUpperCase();
      return { pillar: "[EDU]", fullTag: `[EDU/${code}]` };
    }
    const upper = raw.toUpperCase();
    return { pillar: `[${upper}]`, fullTag: `[${upper}]` };
  }

  // Tier 2: Auto-detect ANY University Course Code (e.g. ENG102, CSE-220, PHY111)
  const courseMatch = t.match(/^([A-Z]{2,5})[- ]?(\d{3,4}[A-Z]?)\b/);
  if (courseMatch) {
    const code = `${courseMatch[1]}${courseMatch[2]}`.toUpperCase();
    return { pillar: "[EDU]", fullTag: `[EDU/${code}]` };
  }

  // Tier 3: Dynamic Config-Driven Fallback via Calendar Layer or Custom Color Label
  const hasAny = (str, list) => list.some(kw => str.includes(kw));
  if (c.includes(cfg.salahCalName.toLowerCase()) || c.includes("salah")) return { pillar: "[DIN]", fullTag: "[DIN/Salah]" };
  if (hasAny(c, cfg.eduCalKeywords)) return { pillar: "[EDU]", fullTag: "[EDU/General]" };
  if (hasAny(l, cfg.devLabelKeywords)) return { pillar: "[DEV]", fullTag: "[DEV/General]" };
  if (hasAny(l, cfg.coursesLabelKeywords)) return { pillar: "[EDU]", fullTag: "[EDU/Study]" };
  if (hasAny(l, cfg.healthLabelKeywords)) return { pillar: "[HLT]", fullTag: "[HLT/General]" };
  if (hasAny(l, cfg.socialLabelKeywords)) return { pillar: "[SOC]", fullTag: "[SOC/General]" };
  if (hasAny(l, cfg.opsLabelKeywords)) return { pillar: "[OPS]", fullTag: "[OPS/General]" };
  if (hasAny(l, cfg.classesLabelKeywords)) return { pillar: "[EDU]", fullTag: "[EDU/Classes]" };
  if (hasAny(l, cfg.deadlinesLabelKeywords)) return { pillar: "[CAR]", fullTag: "[CAR/Deadlines]" };

  return { pillar: "[MISC]", fullTag: "[MISC/Untagged]" };
}

function parseTaskMeta_(task, todayStr, offsetStr, defaultMins) {
  const text = `${task.title || ""} ${task.notes || ""}`;

  let durMins = defaultMins;
  const durMatch = text.match(/\[(\d+(?:\.\d+)?)\s*(m|min|mins|h|hr|hrs)\]/i);
  if (durMatch) {
    const val = parseFloat(durMatch[1]);
    const unit = durMatch[2].toLowerCase();
    durMins = unit.startsWith("h") ? Math.round(val * 60) : Math.round(val);
    if (durMins < 5) durMins = 5;
  }

  let preferredMs = null;
  const timeMatch = text.match(/@(\d{1,2})(?::(\d{2}))?\s*(am|pm)?/i);
  if (timeMatch) {
    let hh = Number(timeMatch[1]);
    const mm = Number(timeMatch[2] || "0");
    const ap = (timeMatch[3] || "").toLowerCase();
    if (ap === "pm" && hh < 12) hh += 12;
    if (ap === "am" && hh === 12) hh = 0;
    if (hh >= 0 && hh <= 23 && mm >= 0 && mm <= 59) {
      const hhStr = String(hh).padStart(2, "0");
      const mmStr = String(mm).padStart(2, "0");
      preferredMs = new Date(`${todayStr}T${hhStr}:${mmStr}:00${offsetStr}`).getTime();
    }
  }

  return { durMins, preferredMs };
}

function sendMorningCapacityCheck() {
  runCapacityEngine_(false);
}

function sendRestOfDayCheck() {
  runCapacityEngine_(true);
}

function runCapacityEngine_(fromNowOnly) {
  Calendar.Calendars.get("primary");
  const tz = los_getTimezone_();
  const ss = los_getStatsSheet_();
  const cfg = los_getConfig_(ss);

  const token = ScriptApp.getOAuthToken();
  const headers = { Authorization: `Bearer ${token}` };

  const now = new Date();
  const offsetStr = Utilities.formatDate(now, tz, "XXX");
  const todayStr = Utilities.formatDate(now, tz, "yyyy-MM-dd");
  const fullStartIso = `${todayStr}T${cfg.wakingStart}${offsetStr}`;
  const dayEndIso = `${todayStr}T${cfg.wakingEnd}${offsetStr}`;

  const windowStartMs = fromNowOnly
    ? Math.max(now.getTime(), new Date(fullStartIso).getTime())
    : new Date(fullStartIso).getTime();
  const windowEndMs = new Date(dayEndIso).getTime();

  if (windowEndMs <= windowStartMs) {
    Logger.log("Past configured waking window.");
    return;
  }

  const calListRes = UrlFetchApp.fetch("https://www.googleapis.com/calendar/v3/users/me/calendarList", { headers, muteHttpExceptions: true });
  const calList = calListRes.getResponseCode() === 200 ? (JSON.parse(calListRes.getContentText()).items || []) : [];
  const ownedCals = calList.filter(c => c.accessRole === "owner");

  const eventIntervals = [];
  const calHrs = {};
  const salahLines = [];
  const countedEvents = [];
  const nonSalahEvents = [];
  const primaryEventTitles = new Set();

  for (const cal of ownedCals) {
    const calName = cal.primary ? (cal.summary || cfg.primaryFallbackName) : (cal.summary || "Calendar");
    const isSalahCal = calName.toLowerCase().includes(cfg.salahCalName.toLowerCase()) || calName.toLowerCase().includes("salah");

    const url =
      `https://www.googleapis.com/calendar/v3/calendars/${encodeURIComponent(cal.id)}/events` +
      `?singleEvents=true&maxResults=250&timeMin=${encodeURIComponent(fullStartIso)}&timeMax=${encodeURIComponent(dayEndIso)}`;
    const evRes = UrlFetchApp.fetch(url, { headers, muteHttpExceptions: true });
    const items = evRes.getResponseCode() === 200 ? (JSON.parse(evRes.getContentText()).items || []) : [];

    for (const ev of items) {
      if (ev.status === "cancelled") continue;
      if (!ev.start || !ev.start.dateTime || !ev.end || !ev.end.dateTime) continue;

      const title = ev.summary || "(Untitled)";
      if (cal.primary) primaryEventTitles.add(title.trim().toLowerCase());
      const evStartMs = new Date(ev.start.dateTime).getTime();
      const evEndMs = new Date(ev.end.dateTime).getTime();

      if (isSalahCal) {
        const tStr = Utilities.formatDate(new Date(evStartMs), tz, "h:mm a");
        salahLines.push({ ms: evStartMs, text: `${title} — ${tStr}` });
      }

      if (ev.transparency === "transparent") continue;
      if (isCancelledTitle_(title)) continue;

      const s = Math.max(windowStartMs, evStartMs);
      const e = Math.min(windowEndMs, evEndMs);
      if (e > s) {
        eventIntervals.push([s, e]);
        const hrs = (e - s) / 3600000;
        calHrs[calName] = (calHrs[calName] || 0) + hrs;
        const t1 = Utilities.formatDate(new Date(s), tz, "h:mm a");
        const t2 = Utilities.formatDate(new Date(e), tz, "h:mm a");
        if (!isSalahCal) nonSalahEvents.push({ ms: s, text: `<b>${t1} – ${t2}</b> · <span style="color:#FB923C;">[${calName}]</span> ${title}` });
        countedEvents.push(`[${calName}] ${title} (${t1}–${t2})`);
      }
    }
  }

  eventIntervals.sort((a, b) => a[0] - b[0]);
  const mergedEvents = [];
  for (const iv of eventIntervals) {
    if (mergedEvents.length === 0 || iv[0] > mergedEvents[mergedEvents.length - 1][1]) {
      mergedEvents.push([...iv]);
    } else {
      mergedEvents[mergedEvents.length - 1][1] = Math.max(mergedEvents[mergedEvents.length - 1][1], iv[1]);
    }
  }

  let eventBusyMs = 0;
  for (const m of mergedEvents) eventBusyMs += (m[1] - m[0]);

  let freeSlots = [];
  let cursor = windowStartMs;
  for (const [s, e] of mergedEvents) {
    if (s > cursor) freeSlots.push({ start: cursor, end: s });
    cursor = Math.max(cursor, e);
  }
  if (windowEndMs > cursor) freeSlots.push({ start: cursor, end: windowEndMs });

  const todayTasks = [];
  const overdueTasks = [];
  const allLists = Tasks.Tasklists.list().items || [];

  for (const list of allLists) {
    let pageToken = null;
    do {
      const res = Tasks.Tasks.list(list.id, {
        showCompleted: false,
        maxResults: 100,
        pageToken: pageToken || undefined
      });
      for (const t of (res.items || [])) {
        if (!t.due) continue;
        const cleanTaskTitle = (t.title || "").trim().toLowerCase();
        if (primaryEventTitles.has(cleanTaskTitle)) continue;
        const dueDay = t.due.slice(0, 10);
        if (dueDay === todayStr) {
          const meta = parseTaskMeta_(t, todayStr, offsetStr, cfg.defaultTaskMins);
          todayTasks.push({
            list: list.title,
            title: t.title || "(Untitled Task)",
            durMins: meta.durMins,
            preferredMs: meta.preferredMs
          });
        } else if (dueDay < todayStr) {
          overdueTasks.push(`[${list.title}] ${t.title} (${dueDay})`);
        }
      }
      pageToken = res.nextPageToken;
    } while (pageToken);
  }

  const pinned = todayTasks.filter(t => t.preferredMs !== null).sort((a, b) => a.preferredMs - b.preferredMs);
  const unpinned = todayTasks.filter(t => t.preferredMs === null);
  const orderedTasks = [...pinned, ...unpinned];

  const placedTasks = [];
  const overbookedTasks = [];
  let tasksBusyMs = 0;

  const placeInSlots = (durMs, minStartMs) => {
    for (let i = 0; i < freeSlots.length; i++) {
      const slot = freeSlots[i];
      const effectiveStart = Math.max(slot.start, minStartMs);
      if (slot.end - effectiveStart >= durMs) {
        const assignedStart = effectiveStart;
        const assignedEnd = effectiveStart + durMs;
        const replacement = [];
        if (assignedStart > slot.start) replacement.push({ start: slot.start, end: assignedStart });
        if (slot.end > assignedEnd) replacement.push({ start: assignedEnd, end: slot.end });
        freeSlots.splice(i, 1, ...replacement);
        return { start: assignedStart, end: assignedEnd };
      }
    }
    return null;
  };

  for (const task of orderedTasks) {
    const durMs = task.durMins * 60000;
    const minStart = task.preferredMs ? Math.max(windowStartMs, task.preferredMs) : windowStartMs;
    let placed = placeInSlots(durMs, minStart);
    if (!placed && task.preferredMs) placed = placeInSlots(durMs, windowStartMs);

    if (placed) {
      tasksBusyMs += durMs;
      placedTasks.push({
        ...task,
        start: placed.start,
        end: placed.end,
        pushed: task.preferredMs && placed.start > task.preferredMs
      });
    } else {
      overbookedTasks.push(task);
    }
  }
  placedTasks.sort((a, b) => a.start - b.start);

  const usableGaps = [];
  let sliverMs = 0;
  let totalFreeMs = 0;
  for (const slot of freeSlots) {
    const len = slot.end - slot.start;
    totalFreeMs += len;
    if (len >= cfg.minFreeGapMins * 60000) usableGaps.push(slot);
    else sliverMs += len;
  }

  const totalWindowMs = windowEndMs - windowStartMs;
  const totalWindowHrs = totalWindowMs / 3600000;
  const eventHrs = eventBusyMs / 3600000;
  const taskHrs = tasksBusyMs / 3600000;
  const trulyFreeHrs = totalFreeMs / 3600000;

  const eventPct = Math.round((eventBusyMs / totalWindowMs) * 100);
  const taskPct = Math.round((tasksBusyMs / totalWindowMs) * 100);
  const freePct = Math.max(0, 100 - eventPct - taskPct);

  const deadlines = [];
  const twoWeeksIso = new Date(now.getTime() + 14 * 86400000).toISOString();
  const examRegex = new RegExp(`(${cfg.examRegexStr})`, "i");
  const toUtcDayMs = s => {
    const [y, m, d] = s.split("-").map(Number);
    return Date.UTC(y, m - 1, d);
  };
  const todayUtcMs = toUtcDayMs(todayStr);

  for (const cal of ownedCals) {
    const metaUrl = `https://www.googleapis.com/calendar/v3/calendars/${encodeURIComponent(cal.id)}?eventLabelVersion=1`;
    const metaRes = UrlFetchApp.fetch(metaUrl, { headers, muteHttpExceptions: true });
    const labels = metaRes.getResponseCode() === 200
      ? ((JSON.parse(metaRes.getContentText()).labelProperties || {}).eventLabels || []) : [];
    const redIds = new Set(labels.filter(l => (l.backgroundColor || "").toLowerCase() === "#f43f5e").map(l => l.id));

    const rUrl =
      `https://www.googleapis.com/calendar/v3/calendars/${encodeURIComponent(cal.id)}/events` +
      `?eventLabelVersion=1&singleEvents=true&maxResults=250&timeMin=${encodeURIComponent(fullStartIso)}&timeMax=${encodeURIComponent(twoWeeksIso)}`;
    const rRes = UrlFetchApp.fetch(rUrl, { headers, muteHttpExceptions: true });
    const rItems = rRes.getResponseCode() === 200 ? (JSON.parse(rRes.getContentText()).items || []) : [];

    for (const ev of rItems) {
      if (ev.status === "cancelled") continue;
      const title = ev.summary || "";
      if (isCancelledTitle_(title)) continue;
      const isRed = ev.eventLabelId && redIds.has(ev.eventLabelId);
      if (!isRed && !examRegex.test(title)) continue;

      const evDayStr = (ev.start.date || ev.start.dateTime).slice(0, 10);
      const diffDays = Math.round((toUtcDayMs(evDayStr) - todayUtcMs) / 86400000);
      if (diffDays >= 0) {
        const tag = diffDays === 0 ? "🚨 TODAY" : (diffDays === 1 ? "⚠️ TOMORROW" : `⏳ IN ${diffDays} DAYS`);
        deadlines.push({ diffDays, text: `${tag}: <b>${title}</b> (${evDayStr})` });
      }
    }
  }
  deadlines.sort((a, b) => a.diffDays - b.diffDays);

  const fmtTime = ms => Utilities.formatDate(new Date(ms), tz, "h:mm a");

  let primeDeepCount = 0;
  const gapsHtml = usableGaps.map(g => {
    const mins = (g.end - g.start) / 60000;
    const hrs = (mins / 60).toFixed(2);
    let badge = "⚡ QUICK ADMIN", col = "#FBBF24";
    if (mins >= 90) { badge = "🔥 PRIME DEEP WORK"; col = "#5B8DEF"; primeDeepCount++; }
    else if (mins >= 45) { badge = "📘 MEDIUM STUDY"; col = "#38BDF8"; }
    return `<tr>
      <td style="padding:5px 0;color:#e5e7eb;"><b>${fmtTime(g.start)} – ${fmtTime(g.end)}</b> (${hrs}h)</td>
      <td style="padding:5px 0;text-align:right;"><span style="background:${col};color:#0b0f19;padding:2px 8px;border-radius:999px;font-size:11px;font-weight:700;">${badge}</span></td>
    </tr>`;
  }).join("");

  const placedTasksHtml = placedTasks.map(t => {
    const pushNote = t.pushed ? ` <span style="color:#FB923C;font-size:11px;">(pushed to avoid overlap)</span>` : "";
    return `<li><b>${fmtTime(t.start)} – ${fmtTime(t.end)}</b> (${t.durMins}m) · <span style="color:#93c5fd;">[${t.list}]</span> ${t.title}${pushNote}</li>`;
  }).join("");

  const calSummaryLine = Object.entries(calHrs)
    .sort((a, b) => b[1] - a[1])
    .map(([k, v]) => `${k}: <b>${v.toFixed(1)}h</b>`)
    .join(" · ") || "None";

  salahLines.sort((a, b) => a.ms - b.ms);
  nonSalahEvents.sort((a, b) => a.ms - b.ms);
  const startLabel = fmtTime(windowStartMs);
  const endLabel = fmtTime(windowEndMs);

  const html = `
  <div style="background:#0f1117;color:#e5e7eb;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;padding:24px;border-radius:12px;max-width:660px;margin:auto;border:1px solid #1f2937;">
    <h2 style="margin:0 0 4px 0;color:#ffffff;">${fromNowOnly ? "⚡ REST-OF-DAY RECALIBRATION" : "📅 MORNING CAPACITY & TASK PACKER"} — ${todayStr}</h2>
    <p style="margin:0 0 18px 0;color:#9ca3af;font-size:13px;">Window: ${startLabel} – ${endLabel} (${totalWindowHrs.toFixed(1)}h · ${tz}) · All owned calendars & all task lists included</p>

    <div style="background:#171a23;padding:16px;border-radius:10px;border:1px solid #262b38;margin-bottom:16px;">
      <div style="font-size:14px;margin-bottom:8px;">
        <b style="color:#34D399;font-size:20px;">${trulyFreeHrs.toFixed(1)}h TRULY FREE</b> (${freePct}%)
        <span style="color:#9ca3af;font-size:13px;"> · Events: <b>${eventHrs.toFixed(1)}h</b> · Tasks (${placedTasks.length}): <b>${taskHrs.toFixed(1)}h</b></span>
      </div>
      <div style="width:100%;height:10px;background:#262b38;border-radius:999px;overflow:hidden;">
        <div style="width:${eventPct}%;height:100%;background:#FB923C;float:left;"></div>
        <div style="width:${taskPct}%;height:100%;background:#5B8DEF;float:left;"></div>
        <div style="width:${freePct}%;height:100%;background:#34D399;float:left;"></div>
      </div>
      <p style="margin:10px 0 0 0;font-size:11px;color:#9ca3af;">
        🟧 Events (${eventPct}%) · 🟦 Tasks (${taskPct}%) · 🟩 Truly Free (${freePct}%)<br>
        ${calSummaryLine}
      </p>
    </div>

    ${overbookedTasks.length ? `
    <div style="background:#2a1218;padding:14px;border-radius:10px;border:1px solid #F43F5E;margin-bottom:16px;">
      <h3 style="margin:0 0 6px 0;font-size:14px;color:#FDA4AF;">🚨 OVERBOOKED: ${overbookedTasks.length} Task(s) Physically Cannot Fit Today!</h3>
      <ul style="margin:0;padding-left:18px;font-size:13px;color:#FECDD3;">
        ${overbookedTasks.map(t => `<li>[${t.list}] ${t.title} (${t.durMins}m)</li>`).join("")}
      </ul>
    </div>` : ""}

    <div style="background:#171a23;padding:16px;border-radius:10px;border:1px solid #262b38;margin-bottom:16px;">
      <h3 style="margin:0 0 8px 0;font-size:14px;color:#34D399;">⏱️ Remaining TRULY FREE Gaps (&ge; ${cfg.minFreeGapMins}m)</h3>
      <table style="width:100%;border-collapse:collapse;font-size:13px;">
        ${gapsHtml || `<tr><td style='color:#9ca3af;'>Zero open gaps &ge; ${cfg.minFreeGapMins}m left after Events + Tasks.</td></tr>`}
      </table>
      ${sliverMs > 0 ? `<p style="margin:8px 0 0 0;font-size:11px;color:#6b7280;">+ ${(sliverMs / 60000).toFixed(0)} mins total in micro-slivers (&lt;${cfg.minFreeGapMins}m)</p>` : ""}
    </div>

    <div style="background:#171a23;padding:16px;border-radius:10px;border:1px solid #262b38;margin-bottom:16px;">
      <h3 style="margin:0 0 8px 0;font-size:14px;color:#FB923C;">📅 Scheduled Events Today (${nonSalahEvents.length})</h3>
      <ul style="margin:0;padding-left:18px;font-size:13px;line-height:1.6;">
       ${nonSalahEvents.length ? nonSalahEvents.map(ev => `<li>${ev.text}</li>`).join("") : "<li style='color:#9ca3af;'>No non-Salah events remaining today.</li>"}
      </ul>
    </div>

    <div style="background:#171a23;padding:16px;border-radius:10px;border:1px solid #262b38;margin-bottom:16px;">
      <h3 style="margin:0 0 8px 0;font-size:14px;color:#5B8DEF;">🧩 Today's Tasks Auto-Packed Into Nearest Free Slots (${placedTasks.length})</h3>
      <ul style="margin:0;padding-left:18px;font-size:13px;line-height:1.6;">
        ${placedTasksHtml || "<li style='color:#9ca3af;'>No uncompleted tasks scheduled for today.</li>"}
      </ul>
    </div>

    <div style="background:#171a23;padding:16px;border-radius:10px;border:1px solid #262b38;margin-bottom:16px;">
      <h3 style="margin:0 0 8px 0;font-size:14px;color:#F43F5E;">🚨 14-Day Exam & Deadline Radar (${deadlines.length})</h3>
      <ul style="margin:0;padding-left:18px;font-size:13px;line-height:1.6;">
        ${deadlines.length ? deadlines.map(d => `<li>${d.text}</li>`).join("") : "<li style='color:#9ca3af;'>No exams/deadlines in next 14 days.</li>"}
      </ul>
    </div>

    ${overdueTasks.length ? `
    <div style="background:#171a23;padding:14px;border-radius:10px;border:1px solid #78350f;margin-bottom:16px;">
      <h3 style="margin:0 0 6px 0;font-size:13px;color:#FBBF24;">⚠️ Overdue Tasks From Previous Days (${overdueTasks.length} — Not in today's math)</h3>
      <ul style="margin:0;padding-left:18px;font-size:12px;color:#fde68a;">
        ${overdueTasks.map(t => `<li>${t}</li>`).join("")}
      </ul>
    </div>` : ""}

    ${salahLines.length ? `
    <div style="background:#171a23;padding:16px;border-radius:10px;border:1px solid #262b38;margin-bottom:12px;">
      <h3 style="margin:0 0 8px 0;font-size:14px;color:#2DD4BF;">🕌 Today's Salah & Forbidden Windows</h3>
      <ul style="margin:0;padding-left:18px;font-size:12px;color:#cbd5e1;line-height:1.5;">
        ${salahLines.map(s => `<li>${s.text}</li>`).join("")}
      </ul>
    </div>` : ""}

    <div style="font-size:11px;color:#6b7280;padding:4px;">
      <b>Events Counted:</b> ${countedEvents.length ? countedEvents.join(" · ") : "None"}
    </div>
  </div>`;

  MailApp.sendEmail({
    to: Session.getActiveUser().getEmail(),
    subject: `[Life OS] ${fromNowOnly ? "Rest of Day" : "Capacity"}: ${trulyFreeHrs.toFixed(1)}h Truly Free (${placedTasks.length} Tasks Packed)`,
    htmlBody: html
  });

  if (!fromNowOnly) {
    upsertRowByKey_(ss.getSheetByName("Daily_Snapshots_V3"), 1, todayStr, [
      todayStr,
      Number(eventHrs.toFixed(2)),
      todayTasks.length,
      Number(taskHrs.toFixed(2)),
      Number(trulyFreeHrs.toFixed(2)),
      overbookedTasks.length,
      primeDeepCount,
      overdueTasks.length
    ]);
  }

  Logger.log(`Done! Truly free: ${trulyFreeHrs.toFixed(1)}h | Placed tasks: ${placedTasks.length} | Overbooked: ${overbookedTasks.length}`);
}

function logWeeklyStatsToSheet() {
  Calendar.Calendars.get("primary");
  const tz = los_getTimezone_();
  const ss = los_getStatsSheet_();
  const cfg = los_getConfig_(ss);
  const token = ScriptApp.getOAuthToken();
  const headers = { Authorization: `Bearer ${token}` };

  const now = new Date();
  const sevenDaysAgo = new Date(now.getTime() - 7 * 86400000);
  const weekId = Utilities.formatDate(now, tz, "YYYY-'W'ww");
  const endDateStr = Utilities.formatDate(now, tz, "yyyy-MM-dd");

  const calListRes = UrlFetchApp.fetch("https://www.googleapis.com/calendar/v3/users/me/calendarList", { headers, muteHttpExceptions: true });
  const calList = calListRes.getResponseCode() === 200 ? (JSON.parse(calListRes.getContentText()).items || []) : [];
  const ownedCals = calList.filter(c => c.accessRole === "owner");

  const sheetHours = {};
  const colorTotals = {};
  const pillarTotals = {};
  const fullTagTotals = {};
  let totalHrs = 0;

  for (const cal of ownedCals) {
    const calName = cal.primary ? (cal.summary || cfg.primaryFallbackName) : (cal.summary || "Calendar");

    const metaUrl = `https://www.googleapis.com/calendar/v3/calendars/${encodeURIComponent(cal.id)}?eventLabelVersion=1`;
    const metaRes = UrlFetchApp.fetch(metaUrl, { headers, muteHttpExceptions: true });
    const labels = metaRes.getResponseCode() === 200
      ? ((JSON.parse(metaRes.getContentText()).labelProperties || {}).eventLabels || []) : [];
    const labelMap = {};
    for (const l of labels) labelMap[l.id] = l.name || l.backgroundColor;

    const evUrl =
      `https://www.googleapis.com/calendar/v3/calendars/${encodeURIComponent(cal.id)}/events` +
      `?eventLabelVersion=1&singleEvents=true&maxResults=2500` +
      `&timeMin=${encodeURIComponent(sevenDaysAgo.toISOString())}&timeMax=${encodeURIComponent(now.toISOString())}`;
    const evRes = UrlFetchApp.fetch(evUrl, { headers, muteHttpExceptions: true });
    const items = evRes.getResponseCode() === 200 ? (JSON.parse(evRes.getContentText()).items || []) : [];

    for (const ev of items) {
      if (ev.status === "cancelled") continue;
      if (!ev.start || !ev.start.dateTime || !ev.end || !ev.end.dateTime) continue;
      if (isCancelledTitle_(ev.summary)) continue;
      if (ev.transparency === "transparent") continue;

      const hrs = (new Date(ev.end.dateTime).getTime() - new Date(ev.start.dateTime).getTime()) / 3600000;
      if (hrs <= 0) continue;

      sheetHours[calName] = (sheetHours[calName] || 0) + hrs;
      totalHrs += hrs;

      const lblName = (ev.eventLabelId && labelMap[ev.eventLabelId]) ? labelMap[ev.eventLabelId] : "";
      if (lblName) colorTotals[lblName] = (colorTotals[lblName] || 0) + hrs;

      const { pillar, fullTag } = classifyEventTags_(ev.summary, calName, lblName, cfg);
      pillarTotals[pillar] = (pillarTotals[pillar] || 0) + hrs;
      const combo = `${pillar}||${fullTag}`;
      fullTagTotals[combo] = (fullTagTotals[combo] || 0) + hrs;
    }
  }

  const listCounts = {};
  let totalTasksDone = 0;
  const allLists = Tasks.Tasklists.list().items || [];

  for (const list of allLists) {
    let count = 0;
    let pageToken = null;
    do {
      const res = Tasks.Tasks.list(list.id, {
        showCompleted: true, showHidden: true,
        completedMin: sevenDaysAgo.toISOString(), maxResults: 100,
        pageToken: pageToken || undefined
      });
      count += (res.items || []).filter(t => t.status === "completed").length;
      pageToken = res.nextPageToken;
    } while (pageToken);

    if (count > 0) listCounts[list.title] = count;
    totalTasksDone += count;
  }

  const fmtMap = (obj, unit) =>
    Object.entries(obj).sort((a, b) => b[1] - a[1])
      .map(([k, v]) => `${k}: ${unit === "h" ? v.toFixed(1) + "h" : v}`)
      .join(" | ");

  upsertRowByKey_(ss.getSheetByName("Weekly_History_V3"), 1, weekId, [
    weekId,
    endDateStr,
    Number(totalHrs.toFixed(1)),
    totalTasksDone,
    fmtMap(sheetHours, "h"),
    fmtMap(colorTotals, "h"),
    fmtMap(pillarTotals, "h"),
    fmtMap(listCounts, "")
  ]);

  const tagSh = ss.getSheetByName("Tag_History");
  const tagRows = tagSh.getLastRow() > 1 ? tagSh.getRange(2, 1, tagSh.getLastRow() - 1, 4).getDisplayValues() : [];
  const kept = tagRows.filter(r => r[0] !== weekId);
  for (const [combo, hrs] of Object.entries(fullTagTotals).sort((a, b) => b[1] - a[1])) {
    const [pillar, fullTag] = combo.split("||");
    kept.push([weekId, pillar, fullTag, Number(hrs.toFixed(1))]);
  }
  if (tagSh.getLastRow() > 1) tagSh.getRange(2, 1, tagSh.getLastRow() - 1, 4).clearContent();
  if (kept.length > 0) tagSh.getRange(2, 1, kept.length, 4).setValues(kept);

  Logger.log(`Logged 8-Pillar dynamic stats for ${weekId} -> ${ss.getUrl()}`);
}

function doGet(e) {
  const SECRET = PropertiesService.getScriptProperties().getProperty("RECALC_SECRET");
  if (!SECRET || !e || !e.parameter || e.parameter.key !== SECRET) {
    return ContentService.createTextOutput("Unauthorized");
  }
  sendRestOfDayCheck();
  return ContentService.createTextOutput("Recalculated! Check Gmail.");
}