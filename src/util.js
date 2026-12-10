'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

class PocketDeployError extends Error {
  constructor(code, message, options = {}) {
    super(message);
    this.name = 'PocketDeployError';
    this.code = code;
    this.exitCode = options.exitCode ?? 1;
    this.detail = options.detail ?? null;
  }
}

const ensureDir = (directory) => {
  fs.mkdirSync(directory, { recursive: true });
};

const nowIso = () => new Date().toISOString();

const shortId = (sha256) => (sha256 || '').slice(0, 8);

const formatBytes = (bytes) => {
  if (!Number.isFinite(bytes) || bytes < 0) return '—';
  if (bytes < 1024) return `${bytes} B`;
  const units = ['KB', 'MB', 'GB'];
  let value = bytes / 1024;
  let unit = 0;
  while (value >= 1024 && unit < units.length - 1) {
    value /= 1024;
    unit += 1;
  }
  return `${value.toFixed(1)} ${units[unit]}`;
};

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const readJson = (file, fallback) => {
  if (!fs.existsSync(file)) return fallback;
  try {
    return JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch (error) {
    throw new PocketDeployError(
      'CORRUPT_JSON',
      `El archivo ${path.basename(file)} no es JSON válido.`,
      { detail: error.message }
    );
  }
};

const writeJsonAtomic = (file, value, options = {}) => {
  ensureDir(path.dirname(file));
  if (options.backup && fs.existsSync(file)) {
    fs.copyFileSync(file, `${file}.bak`);
  }
  const temporary = `${file}.${process.pid}.${Date.now()}.tmp`;
  try {
    fs.writeFileSync(temporary, `${JSON.stringify(value, null, 2)}\n`, 'utf8');
    fs.renameSync(temporary, file);
  } catch (error) {
    try {
      fs.unlinkSync(temporary);
    } catch {
      // The temporary file may not exist if the write failed early.
    }
    throw new PocketDeployError(
      'WRITE_FAILED',
      `No se pudo escribir ${path.basename(file)}.`,
      { detail: error.message }
    );
  }
};

const run = (command, args = [], options = {}) => {
  const result = spawnSync(command, args, {
    cwd: options.cwd,
    env: options.env,
    input: options.input,
    timeout: options.timeout ?? 120_000,
    encoding: 'utf8',
    stdio: options.stdio ?? ['pipe', 'pipe', 'pipe'],
    maxBuffer: options.maxBuffer ?? 16 * 1024 * 1024,
  });

  return {
    ok: result.status === 0,
    code: result.status,
    signal: result.signal,
    stdout: result.stdout ?? '',
    stderr: result.stderr ?? '',
    error: result.error ?? null,
    command,
    args,
  };
};

const runBuffer = (command, args = [], options = {}) => {
  const result = spawnSync(command, args, {
    cwd: options.cwd,
    env: options.env,
    timeout: options.timeout ?? 120_000,
    encoding: null,
    stdio: ['pipe', 'pipe', 'pipe'],
    maxBuffer: options.maxBuffer ?? 64 * 1024 * 1024,
  });

  return {
    ok: result.status === 0,
    code: result.status,
    signal: result.signal,
    stdout: result.stdout ?? Buffer.alloc(0),
    stderr: result.stderr?.toString('utf8') ?? '',
    error: result.error ?? null,
  };
};

const commandExists = (command) => {
  if (String(command).includes('/') || String(command).includes('\\')) {
    try {
      fs.accessSync(command, fs.constants.X_OK);
      return true;
    } catch {
      return false;
    }
  }
  const result = process.platform === 'win32'
    ? spawnSync('where', [command], { stdio: 'ignore' })
    : spawnSync('which', [command], { stdio: 'ignore' });
  return result.status === 0;
};

const safeFilePart = (value) =>
  String(value ?? '')
    .replace(/[^a-zA-Z0-9._-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80) || 'pocketdeploy';

const header = (title) => `\n[${title}]`;

module.exports = {
  PocketDeployError,
  ensureDir,
  nowIso,
  shortId,
  formatBytes,
  sleep,
  readJson,
  writeJsonAtomic,
  run,
  runBuffer,
  commandExists,
  safeFilePart,
  header,
};
