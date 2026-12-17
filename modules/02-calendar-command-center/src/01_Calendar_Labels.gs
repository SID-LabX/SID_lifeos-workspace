function copyLabelsToAllOwnedCalendars() {
  Calendar.Calendars.get("primary");
  const token = ScriptApp.getOAuthToken();
  const headers = { Authorization: `Bearer ${token}` };

  const listRes = JSON.parse(
    UrlFetchApp.fetch("https://www.googleapis.com/calendar/v3/users/me/calendarList", { headers }).getContentText()
  );

  const srcRes = JSON.parse(
    UrlFetchApp.fetch("https://www.googleapis.com/calendar/v3/calendars/primary?eventLabelVersion=1", { headers }).getContentText()
  );
  const srcLabels = (srcRes.labelProperties && srcRes.labelProperties.eventLabels) || [];
  if (srcLabels.length === 0) return;

  // Auto-discover ALL user-created sub-calendars (skips Primary, Tasks, Birthdays, Holidays)
  const targets = (listRes.items || []).filter(c =>
    c.accessRole === "owner" &&
    !c.primary &&
    !(c.id || "").includes("#tasks@") &&
    !(c.id || "").includes("#contacts@")
  );

  for (const target of targets) {
    try {
      const tgtUrl = `https://www.googleapis.com/calendar/v3/calendars/${encodeURIComponent(target.id)}?eventLabelVersion=1`;
      const tgtRes = JSON.parse(UrlFetchApp.fetch(tgtUrl, { headers }).getContentText());
      const merged = (tgtRes.labelProperties && tgtRes.labelProperties.eventLabels)
        ? [...tgtRes.labelProperties.eventLabels]
        : [];

      let added = 0;
      for (const lbl of srcLabels) {
        const exists = merged.some(
          m => (m.name || "") === (lbl.name || "") && m.backgroundColor.toLowerCase() === lbl.backgroundColor.toLowerCase()
        );
        if (!exists) {
          merged.push({ id: Utilities.getUuid(), name: lbl.name || "", backgroundColor: lbl.backgroundColor });
          added++;
        }
      }

      if (added > 0) {
        UrlFetchApp.fetch(tgtUrl, {
          method: "patch",
          contentType: "application/json",
          headers,
          payload: JSON.stringify({ labelProperties: { eventLabels: merged } })
        });
        Logger.log(`Synced +${added} labels -> ${target.summary}`);
      } else {
        Logger.log(`Already up to date -> ${target.summary}`);
      }
    } catch (err) {
      Logger.log(`Skipped ${target.summary}: ${err.message}`);
    }
  }
}