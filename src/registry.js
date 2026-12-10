'use strict';

const fs = require('node:fs');
const path = require('node:path');

const { PocketDeployError, ensureDir, nowIso, shortId, readJson, writeJsonAtomic } = require('./util');
const { abiCompatible } = require('./apk');
const { registryFile, apkStoreDir } = require('./config');

const emptyRegistry = () => ({
  schema: 1,
  updatedAt: nowIso(),
  builds: [],
});

const loadRegistry = (dataDir) => {
  ensureDir(dataDir);
  const registry = readJson(registryFile(dataDir), emptyRegistry());
  if (!Array.isArray(registry.builds)) registry.builds = [];
  if (!registry.schema) registry.schema = 1;
  return registry;
};

const saveRegistry = (dataDir, registry) => {
  registry.updatedAt = nowIso();
  writeJsonAtomic(registryFile(dataDir), registry, { backup: true });
  return registry;
};

const uniqueId = (registry, sha256) => {
  let length = 8;
  while (length < sha256.length) {
    const candidate = sha256.slice(0, length);
    if (!registry.builds.some((build) => build.id === candidate)) return candidate;
    length += 2;
  }
  return sha256;
};

const normalizeBuild = (metadata, options) => ({
  id: null,
  package: metadata.package,
  label: metadata.label,
  versionName: metadata.versionName,
  versionCode: metadata.versionCode,
  abi: metadata.abi,
  abis: metadata.abis,
  size: metadata.size,
  sha256: metadata.sha256,
  signature: metadata.signature,
  path: metadata.path,
  channel: options.channel || 'dev',
  notes: options.notes || '',
  metadataSource: metadata.metadataSource,
  createdAt: nowIso(),
  warnings: metadata.warnings || [],
});

const addBuild = (dataDir, metadata, options = {}) => {
  const registry = loadRegistry(dataDir);
  const existing = registry.builds.find(
    (build) => build.sha256 === metadata.sha256
  );

  if (existing) {
    let changed = false;
    if (options.notes !== undefined && options.notes !== existing.notes) {
      existing.notes = options.notes;
      changed = true;
    }
    if (options.channel && options.channel !== existing.channel) {
      existing.channel = options.channel;
      changed = true;
    }
    if (!fs.existsSync(existing.path) && fs.existsSync(metadata.path)) {
      existing.path = metadata.path;
      changed = true;
    }
    if (changed) saveRegistry(dataDir, registry);
    return { build: existing, created: false };
  }

  const entry = normalizeBuild(metadata, options);
  entry.id = uniqueId(registry, metadata.sha256);

  if (options.copy) {
    const store = apkStoreDir(dataDir);
    ensureDir(store);
    const destination = path.join(store, `${metadata.sha256}.apk`);
    if (!fs.existsSync(destination)) {
      fs.copyFileSync(metadata.path, destination);
    }
    entry.path = destination;
  }

  registry.builds.push(entry);
  saveRegistry(dataDir, registry);
  return { build: entry, created: true };
};

const sortBuilds = (builds) =>
  [...builds].sort((a, b) => {
    const created = String(b.createdAt).localeCompare(String(a.createdAt));
    if (created !== 0) return created;
    return (b.versionCode ?? 0) - (a.versionCode ?? 0);
  });

const listBuilds = (dataDir, filters = {}) => {
  const registry = loadRegistry(dataDir);
  let builds = registry.builds;

  if (filters.package) {
    builds = builds.filter((build) => build.package === filters.package);
  }
  if (filters.channel) {
    builds = builds.filter((build) => build.channel === filters.channel);
  }
  if (filters.abi) {
    builds = builds.filter((build) => abiCompatible(filters.abi, build));
  }

  builds = sortBuilds(builds);
  if (filters.limit) builds = builds.slice(0, filters.limit);
  return builds;
};

const findBuild = (dataDir, options = {}) => {
  const registry = loadRegistry(dataDir);

  if (options.id) {
    const exact = registry.builds.find((build) => build.id === options.id);
    if (exact) return exact;
    const matches = registry.builds.filter((build) =>
      build.id.startsWith(options.id)
    );
    if (matches.length === 1) return matches[0];
    if (matches.length > 1) {
      throw new PocketDeployError(
        'BUILD_AMBIGUOUS',
        `El id ${options.id} coincide con varios builds.`,
        { detail: matches.map((build) => build.id).join(', ') }
      );
    }
  }

  if (options.latest) {
    const builds = listBuilds(dataDir, {
      package: options.package,
      abi: options.abi,
    });
    if (builds.length > 0) return builds[0];
  }

  throw new PocketDeployError('BUILD_NOT_FOUND', 'No se encontró el build.', {
    detail: options.id || 'sin id',
  });
};

const latestBuild = (dataDir, filters = {}) => {
  const builds = listBuilds(dataDir, filters);
  return builds[0] || null;
};

const pruneBuilds = (dataDir, options = {}) => {
  const registry = loadRegistry(dataDir);
  const missing = registry.builds.filter(
    (build) => !fs.existsSync(build.path)
  );
  const removed = [];
  let deletedFiles = 0;

  if (missing.length === 0 && !options.files) {
    return { missing: [], removed: [], deletedFiles: 0, requiresForce: false };
  }

  if (!options.force) {
    return {
      missing: missing.map((build) => ({ id: build.id, path: build.path })),
      removed: [],
      deletedFiles: 0,
      requiresForce: true,
    };
  }

  const missingIds = new Set(missing.map((build) => build.id));
  registry.builds = registry.builds.filter((build) => {
    if (!missingIds.has(build.id)) return true;
    removed.push({ id: build.id, path: build.path });
    return false;
  });

  if (options.files) {
    const store = apkStoreDir(dataDir);
    if (fs.existsSync(store)) {
      const referenced = new Set(
        registry.builds
          .map((build) => path.resolve(build.path))
          .filter((file) => file.startsWith(path.resolve(store)))
      );
      for (const entry of fs.readdirSync(store)) {
        const file = path.join(store, entry);
        if (!referenced.has(path.resolve(file))) {
          fs.rmSync(file, { force: true });
          deletedFiles += 1;
        }
      }
    }
  }

  if (removed.length > 0 || deletedFiles > 0) {
    saveRegistry(dataDir, registry);
  }

  return {
    missing: [],
    removed,
    deletedFiles,
    requiresForce: false,
  };
};

const updateConfigAfterInstall = (dataDir, config, serial, packageName) => {
  config.lastSerial = serial;
  config.lastPackage = packageName;
  config.lastPackages = {
    ...(config.lastPackages || {}),
    [serial]: packageName,
  };
  require('./config').saveConfig(dataDir, config);
};

module.exports = {
  loadRegistry,
  saveRegistry,
  addBuild,
  listBuilds,
  findBuild,
  latestBuild,
  pruneBuilds,
  updateConfigAfterInstall,
};
