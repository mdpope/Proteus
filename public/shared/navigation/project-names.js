export function projectName(value) {
  if (typeof value !== 'string' || !value.trim() || value.length > 200) {
    throw new Error('Choose a name of 1–200 characters.');
  }
  return value.trim();
}

const nameKey = name => name.trim().normalize('NFC').toLowerCase();

export function namedProject(catalog, workspaceId, name, exceptId) {
  const key = nameKey(name);
  return catalog.projects.find(row => row.workspaceId === workspaceId && row.id !== exceptId && nameKey(row.name) === key);
}

export function availableProjectName(catalog, workspaceId, value, exceptId) {
  const name = projectName(value);
  if (namedProject(catalog, workspaceId, name, exceptId)) {
    throw new Error('A project with that name already exists in this workspace.');
  }
  return name;
}
