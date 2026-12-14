'use strict';

const fs = require('node:fs');
const path = require('node:path');

const { ensureDir, readJson, writeJsonAtomic } = require('./util');

const SCHEMA = 1;

const stateFile = (dataDir) => path.join(dataDir, 'state.json');
const legacyConfigFile = (dataDir) => path.join(dataDir, 'config.json');

const emptyState = () => ({
  schema: SCHEMA,
  lastPackage: null,
  lastSerial: null,
  lastPackages: {},
});

const load = (dataDir) => {
  const raw = readJson(stateFile(dataDir), null);
  if (raw && typeof raw === 'object') {
    return {
      ...emptyState(),
      ...raw,
      lastPackages:
        raw.lastPackages && typeof raw.lastPackages === 'object'
          ? raw.lastPackages
          : {},
    };
  }
  const legacy = readJson(legacyConfigFile(dataDir), null);
  if (legacy && typeof legacy === 'object') {
    return {
      ...emptyState(),
      lastPackage: legacy.lastPackage || null,
      lastSerial: legacy.lastSerial || null,
      lastPackages:
        legacy.lastPackages && typeof legacy.lastPackages === 'object'
          ? legacy.lastPackages
          : {},
    };
  }
  return emptyState();
};

const save = (dataDir, state) => {
  ensureDir(dataDir);
  writeJsonAtomic(stateFile(dataDir), { ...state, schema: SCHEMA }, { backup: true });
  return state;
};

const recordInstall = (dataDir, serial, packageName) => {
  const state = load(dataDir);
  state.lastSerial = serial;
  state.lastPackage = packageName;
  state.lastPackages = {
    ...(state.lastPackages || {}),
    [serial]: packageName,
  };
  return save(dataDir, state);
};

const packageFor = (dataDir, serial) => {
  const state = load(dataDir);
  return state.lastPackages?.[serial] || state.lastPackage || null;
};

module.exports = {
  SCHEMA,
  stateFile,
  emptyState,
  load,
  save,
  recordInstall,
  packageFor,
};
