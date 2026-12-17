function exportLabels() {
  const res = Gmail.Users.Labels.list('me');
  const userLabels = (res.labels || [])
    .filter(l => l.type === 'user')
    .sort((a, b) => a.name.split('/').length - b.name.split('/').length || a.name.localeCompare(b.name))
    .map(l => ({
      name: l.name,
      labelListVisibility: l.labelListVisibility || 'labelShow',
      messageListVisibility: l.messageListVisibility || 'show',
      color: l.color || null
    }));
  Logger.log(JSON.stringify(userLabels));
}
