'use strict';

const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const {
  PocketDeployError,
  ensureDir,
  readJson,
  writeJsonAtomic,
} = require('./util');
const project = require('./project');

const SCHEMA = 1;

const dataHome = () =>
  path.resolve(
    process.env.XDG_DATA_HOME || path.join(os.homedir(), '.local', 'share')
  );

const registryDir = () => path.join(dataHome(), 'pocketdeploy');
const registryFile = () => path.join(registryDir(), 'projects.json');

const emptyRegistry = () => ({ schema: SCHEMA, projects: {} });

const load = () => {
  const raw = readJson(registryFile(), null);
  if (!raw || typeof raw !== 'object') return emptyRegistry();
  const projects = raw.projects && typeof raw.projects === 'object' ? raw.projects : {};
  return { schema: SCHEMA, projects };
};

const save = (registry) => {
  ensureDir(registryDir());
  writeJsonAtomic(registryFile(), { schema: SCHEMA, projects: registry.projects }, {
    backup: true,
  });
  return registry;
};

const normalizeEntry = (entry) => ({
  id: entry.id,
  name: entry.name || entry.id,
  root: path.resolve(entry.root),
  updatedAt: entry.updatedAt || null,
});

const register = (root) => {
  const resolvedRoot = path.resolve(root);
  const info = project.projectInfo(resolvedRoot);
  const registry = load();
  const collision = Object.values(registry.projects).find(
    (entry) => entry.id === info.id && path.resolve(entry.root) !== resolvedRoot
  );
  if (collision) {
    throw new PocketDeployError(
      'PROJECT_ID_CONFLICT',
      `El id "${info.id}" ya lo usa ${collision.root}.`,
      { detail: 'Cambia el id en .devtools/project.json o registra el proyecto con otro id.' }
    );
  }
  registry.projects[info.id] = {
    id: info.id,
    name: info.name,
    root: resolvedRoot,
    updatedAt: new Date().toISOString(),
  };
  save(registry);
  return info;
};

const list = () => {
  const registry = load();
  const result = [];
  for (const entry of Object.values(registry.projects)) {
    const normalized = normalizeEntry(entry);
    if (!fs.existsSync(project.manifestPath(normalized.root))) continue;
    try {
      result.push(project.projectInfo(normalized.root));
    } catch {
      // Un manifiesto roto no debe tumbar el gateway; se omite del índice.
    }
  }
  return result.sort((a, b) => a.name.localeCompare(b.name));
};

const find = (idOrPath) => {
  if (!idOrPath) return null;
  const maybePath = path.resolve(String(idOrPath));
  if (fs.existsSync(project.manifestPath(maybePath))) {
    return project.projectInfo(maybePath);
  }
  const registry = load();
  const entry = registry.projects[idOrPath];
  if (!entry) return null;
  const normalized = normalizeEntry(entry);
  if (!fs.existsSync(project.manifestPath(normalized.root))) return null;
  return project.projectInfo(normalized.root);
};

const remove = (id) => {
  const registry = load();
  if (!registry.projects[id]) {
    throw new PocketDeployError('PROJECT_NOT_FOUND', `No hay proyecto registrado con id "${id}".`);
  }
  delete registry.projects[id];
  save(registry);
  return true;
};

const defaultProject = () => list()[0] || null;

module.exports = {
  SCHEMA,
  dataHome,
  registryDir,
  registryFile,
  load,
  save,
  register,
  list,
  find,
  remove,
  defaultProject,
};
