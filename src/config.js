'use strict';

const path = require('node:path');
const crypto = require('node:crypto');
const fs = require('node:fs');

const { ensureDir, readJson, writeJsonAtomic } = require('./util');

const ROOT = path.resolve(__dirname, '..');
const PACKAGE = require(path.join(ROOT, 'package.json'));

const resolveDataDir = (explicit) =>
  path.resolve(explicit || process.env.POCKETDEPLOY_DATA || path.join(ROOT, 'data'));

const configHome = () =>
  path.resolve(
    process.env.XDG_CONFIG_HOME || path.join(require('node:os').homedir(), '.config')
  );

const resolveConfigDir = (explicit) =>
  path.resolve(
    explicit ||
      process.env.POCKETDEPLOY_CONFIG ||
      path.join(configHome(), 'pocketdeploy')
  );

const configFile = (dataDir) => path.join(dataDir, 'config.json');
const registryFile = (dataDir) => path.join(dataDir, 'builds.json');
const apkStoreDir = (dataDir) => path.join(dataDir, 'apks');

const createToken = () => crypto.randomBytes(18).toString('base64url');

const defaultConfig = () => ({
  schema: 1,
  port: 8787,
  host: '0.0.0.0',
  token: createToken(),
  defaultChannel: 'dev',
  lastPackage: null,
  lastSerial: null,
  lastPackages: {},
});

const loadConfig = (dataDir) => {
  ensureDir(dataDir);
  const file = configFile(dataDir);
  const stored = readJson(file, null);
  if (!stored) {
    const config = defaultConfig();
    writeJsonAtomic(file, config);
    return config;
  }

  const config = { ...defaultConfig(), ...stored };
  if (!config.token) config.token = createToken();
  if (!Number.isInteger(config.port) || config.port <= 0) config.port = 8787;
  if (!config.host) config.host = '0.0.0.0';
  if (!config.defaultChannel) config.defaultChannel = 'dev';
  if (!config.lastPackages || typeof config.lastPackages !== 'object') {
    config.lastPackages = {};
  }
  return config;
};

const saveConfig = (dataDir, config) => {
  const file = configFile(dataDir);
  writeJsonAtomic(file, config, { backup: true });
  return config;
};

const rotateToken = (dataDir) => {
  const config = loadConfig(dataDir);
  config.token = createToken();
  saveConfig(dataDir, config);
  return config.token;
};

const configExists = (dataDir) => fs.existsSync(configFile(dataDir));

module.exports = {
  ROOT,
  VERSION: PACKAGE.version,
  resolveDataDir,
  resolveConfigDir,
  configHome,
  configFile,
  registryFile,
  apkStoreDir,
  loadConfig,
  saveConfig,
  rotateToken,
  configExists,
  createToken,
};
