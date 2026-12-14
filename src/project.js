'use strict';

const fs = require('node:fs');
const path = require('node:path');

const {
  PocketDeployError,
  ensureDir,
  readJson,
  writeJsonAtomic,
} = require('./util');

const MANIFEST_DIR = '.devtools';
const MANIFEST_FILE = 'project.json';
const MANIFEST_RELATIVE = path.join(MANIFEST_DIR, MANIFEST_FILE);
const STATE_RELATIVE = path.join('.devtools', 'local', 'pocketdeploy');

const ID_PATTERN = /^[a-z0-9][a-z0-9._-]*$/;

const slugify = (value) => {
  const slug = String(value || 'project')
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9._-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .replace(/[._-]{2,}/g, '-')
    .slice(0, 64);
  return slug || 'project';
};

const manifestPath = (root) => path.join(root, MANIFEST_RELATIVE);
const stateDir = (root) => path.join(root, STATE_RELATIVE);

const findProjectRoot = (start = process.cwd()) => {
  let current = path.resolve(start);
  const { root } = path.parse(current);
  for (;;) {
    if (fs.existsSync(manifestPath(current))) return current;
    if (current === root) return null;
    current = path.dirname(current);
  }
};

const defaultManifest = (root, overrides = {}) => {
  const name = overrides.name || path.basename(root) || 'project';
  return {
    schema: 1,
    id: overrides.id || slugify(name),
    name,
    builds: {
      dirs: overrides.dirs || ['dist/apk-local'],
      packages: overrides.packages || [],
    },
    design: {
      workspace: overrides.workspace || 'design/boardlab',
    },
  };
};

const normalizePackages = (packages) => {
  if (!Array.isArray(packages)) return [];
  return packages
    .map((entry) => {
      if (typeof entry === 'string') {
        return { id: slugify(entry), package: entry, label: entry };
      }
      if (!entry || typeof entry !== 'object' || !entry.package) return null;
      return {
        id: entry.id || slugify(entry.package),
        package: String(entry.package),
        label: entry.label || entry.package,
      };
    })
    .filter(Boolean);
};

const normalizeManifest = (raw, root) => {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    throw new PocketDeployError(
      'PROJECT_MANIFEST_INVALID',
      `El manifiesto de ${root} no es un objeto JSON.`
    );
  }
  if (raw.schema !== 1) {
    throw new PocketDeployError(
      'PROJECT_MANIFEST_INVALID',
      `El manifiesto de ${root} usa schema ${raw.schema}; se esperaba 1.`
    );
  }
  const defaults = defaultManifest(root);
  const id = raw.id || defaults.id;
  if (typeof id !== 'string' || !ID_PATTERN.test(id)) {
    throw new PocketDeployError(
      'PROJECT_MANIFEST_INVALID',
      `El id de proyecto "${id}" no es válido. Usa minúsculas, números, punto, guion o guion bajo.`
    );
  }
  const builds = raw.builds && typeof raw.builds === 'object' ? raw.builds : {};
  const design = raw.design && typeof raw.design === 'object' ? raw.design : {};
  return {
    ...raw,
    schema: 1,
    id,
    name: raw.name || defaults.name,
    builds: {
      dirs: Array.isArray(builds.dirs) && builds.dirs.length > 0
        ? builds.dirs.map(String)
        : defaults.builds.dirs,
      packages: normalizePackages(builds.packages),
    },
    design: {
      workspace: design.workspace || defaults.design.workspace,
    },
  };
};

const readManifest = (root) => {
  const file = manifestPath(root);
  if (!fs.existsSync(file)) {
    throw new PocketDeployError(
      'PROJECT_NOT_FOUND',
      `No hay manifiesto de proyecto en ${root}.`,
      { detail: `Crea ${MANIFEST_RELATIVE} con "pocketdeploy project init".` }
    );
  }
  const raw = readJson(file, null);
  if (!raw) {
    throw new PocketDeployError(
      'PROJECT_MANIFEST_INVALID',
      `No se pudo leer ${file}.`
    );
  }
  return normalizeManifest(raw, root);
};

const writeManifest = (root, manifest) => {
  ensureDir(root);
  writeJsonAtomic(manifestPath(root), manifest, { backup: true });
  return manifest;
};

const updateManifest = (root, patch = {}) => {
  const existing = fs.existsSync(manifestPath(root))
    ? readManifest(root)
    : defaultManifest(root);
  const next = {
    ...existing,
    ...patch,
    schema: 1,
    builds: {
      ...existing.builds,
      ...(patch.builds || {}),
    },
    design: {
      ...existing.design,
      ...(patch.design || {}),
    },
  };
  return writeManifest(root, normalizeManifest(next, root));
};

const initManifest = (root, overrides = {}) => {
  if (fs.existsSync(manifestPath(root))) {
    return updateManifest(root, {
      ...(overrides.id ? { id: overrides.id } : {}),
      ...(overrides.name ? { name: overrides.name } : {}),
      ...(overrides.packages ? { builds: { packages: normalizePackages(overrides.packages) } } : {}),
      ...(overrides.dirs ? { builds: { dirs: overrides.dirs } } : {}),
      ...(overrides.workspace ? { design: { workspace: overrides.workspace } } : {}),
    });
  }
  const manifest = normalizeManifest(defaultManifest(root, overrides), root);
  return writeManifest(root, manifest);
};

const projectInfo = (root) => {
  const resolvedRoot = path.resolve(root);
  const manifest = readManifest(resolvedRoot);
  return {
    id: manifest.id,
    name: manifest.name,
    root: resolvedRoot,
    manifest,
    stateDir: stateDir(resolvedRoot),
  };
};

const ensureStateDir = (root) => {
  const dir = stateDir(root);
  ensureDir(dir);
  return dir;
};

const publicProject = (project) => ({
  id: project.id,
  name: project.name,
  root: project.root,
  stateDir: project.stateDir,
  builds: project.manifest?.builds || null,
  design: project.manifest?.design || null,
});

module.exports = {
  MANIFEST_DIR,
  MANIFEST_FILE,
  MANIFEST_RELATIVE,
  STATE_RELATIVE,
  slugify,
  manifestPath,
  stateDir,
  findProjectRoot,
  readManifest,
  writeManifest,
  updateManifest,
  initManifest,
  projectInfo,
  ensureStateDir,
  publicProject,
  defaultManifest,
  normalizeManifest,
};
