// Optional / Parked Module: Syncs a Gmail label into Google Tasks 01_Inbox.
// Run listMyGmailLabels() first to verify exact label string before enabling trigger.

function listMyGmailLabels() {
  const labels = GmailApp.getUserLabels();
  labels.forEach(l => Logger.log(l.getName()));
}

function gmailLabelToTask() {
  const SOURCE_LABEL = "00. ⚡ Status/To-Task";
  const DONE_LABEL = "00. ⚡ Status/Synced-Task";
  const TARGET_LIST_NAME = "01_Inbox";

  const sourceLabel = GmailApp.getUserLabelByName(SOURCE_LABEL);
  if (!sourceLabel) {
    Logger.log(`Label "${SOURCE_LABEL}" not found.`);
    return;
  }

  let doneLabel = GmailApp.getUserLabelByName(DONE_LABEL);
  if (!doneLabel) doneLabel = GmailApp.createLabel(DONE_LABEL);

  let taskListId = "@default";
  const lists = Tasks.Tasklists.list().items || [];
  for (const list of lists) {
    if (list.title === TARGET_LIST_NAME) {
      taskListId = list.id;
      break;
    }
  }

  const threads = sourceLabel.getThreads(0, 20);
  for (const thread of threads) {
    const firstMsg = thread.getMessages()[0];
    const subject = thread.getFirstMessageSubject() || "(No Subject)";
    const sender = firstMsg.getFrom();
    const link = thread.getPermalink();
    const body = (firstMsg.getPlainBody() || "").slice(0, 250).replace(/\s+/g, " ").trim();

    Tasks.Tasks.insert({
      title: subject,
      notes: `From: ${sender}\nLink: ${link}\nPreview: ${body}`
    }, taskListId);

    thread.removeLabel(sourceLabel);
    thread.addLabel(doneLabel);
  }
  Logger.log(`Synced ${threads.length} email(s) into ${TARGET_LIST_NAME}.`);
}
