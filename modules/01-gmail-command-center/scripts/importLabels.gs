function importLabels() {
  // Replace [] with the JSON array from labels-schema.json or exportLabels()
  const LABELS_TO_IMPORT = [];

  LABELS_TO_IMPORT.sort((a, b) => a.name.split('/').length - b.name.split('/').length);

  const existing = {};
  (Gmail.Users.Labels.list('me').labels || []).forEach(l => {
    if (l.type === 'user') existing[l.name] = l.id;
  });

  for (const item of LABELS_TO_IMPORT) {
    const payload = {
      name: item.name,
      labelListVisibility: item.labelListVisibility || 'labelShow',
      messageListVisibility: item.messageListVisibility || 'show'
    };
    if (item.color) payload.color = item.color;

    try {
      if (existing[item.name]) {
        Gmail.Users.Labels.patch(payload, 'me', existing[item.name]);
      } else {
        const created = Gmail.Users.Labels.create(payload, 'me');
        existing[item.name] = created.id;
      }
    } catch (e) {
      delete payload.color;
      try {
        if (existing[item.name]) {
          Gmail.Users.Labels.patch(payload, 'me', existing[item.name]);
        } else {
          Gmail.Users.Labels.create(payload, 'me');
        }
      } catch (err) {
        Logger.log('Skipped ' + item.name + ': ' + err.message);
      }
    }
  }
  Logger.log('Done! Cloned ' + LABELS_TO_IMPORT.length + ' labels.');
}
