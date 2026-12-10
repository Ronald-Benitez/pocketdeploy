'use strict';

const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const crypto = require('node:crypto');

const { PocketDeployError, commandExists, run } = require('./util');

const KNOWN_ABIS = ['arm64-v8a', 'armeabi-v7a', 'x86_64', 'x86', 'universal'];

const toolCache = new Map();

const androidSdkCandidates = () => [
  process.env.ANDROID_HOME,
  process.env.ANDROID_SDK_ROOT,
  path.join(os.homedir(), 'Android', 'Sdk'),
  path.join(os.homedir(), 'Library', 'Android', 'sdk'),
  process.env.LOCALAPPDATA
    ? path.join(process.env.LOCALAPPDATA, 'Android', 'Sdk')
    : null,
].filter(Boolean);

const androidSdkRoot = () =>
  androidSdkCandidates().find((candidate) => fs.existsSync(candidate)) || null;

const compareVersions = (a, b) => {
  const left = a.split('.').map((part) => Number(part) || 0);
  const right = b.split('.').map((part) => Number(part) || 0);
  for (let index = 0; index < Math.max(left.length, right.length); index += 1) {
    const delta = (left[index] ?? 0) - (right[index] ?? 0);
    if (delta !== 0) return delta;
  }
  return 0;
};

const findBuildTool = (name) => {
  if (toolCache.has(name)) return toolCache.get(name);

  const sdk = androidSdkRoot();
  if (sdk) {
    const buildTools = path.join(sdk, 'build-tools');
    if (fs.existsSync(buildTools)) {
      const versions = fs
        .readdirSync(buildTools)
        .filter((entry) => /^\d+\.\d+\.\d+$/.test(entry))
        .sort((a, b) => compareVersions(b, a));

      for (const version of versions) {
        const candidate = path.join(
          buildTools,
          version,
          process.platform === 'win32' ? `${name}.exe` : name
        );
        if (fs.existsSync(candidate)) {
          toolCache.set(name, candidate);
          return candidate;
        }
      }
    }
  }

  if (commandExists(name)) {
    toolCache.set(name, name);
    return name;
  }

  toolCache.set(name, null);
  return null;
};

const parseFilename = (apkPath) => {
  const base = path.basename(apkPath, path.extname(apkPath));
  const versionCodeMatch = base.match(/-vc(\d+)/i);
  const versionCode = versionCodeMatch ? Number(versionCodeMatch[1]) : null;

  const beforeVersionCode = versionCodeMatch
    ? base.slice(0, versionCodeMatch.index)
    : base;
  const versionNameMatch = beforeVersionCode.match(
    /-(\d+\.\d+\.\d+(?:[-.][A-Za-z0-9.]+)*)$/
  );
  const versionName = versionNameMatch ? versionNameMatch[1] : null;

  const abiMatch = base.match(
    /(arm64-v8a|armeabi-v7a|x86_64|x86|universal)/i
  );
  const abi = abiMatch ? abiMatch[1].toLowerCase() : null;

  return {
    versionCode,
    versionName,
    abi,
    abis: abi ? [abi] : [],
  };
};

const parseBadging = (output) => {
  const packageMatch = output.match(
    /package:\s+name='([^']+)'\s+versionCode='([^']+)'(?:\s+versionName='([^']*)')?/
  );
  const nativeCodeMatch = output.match(/native-code:\s*((?:'[^']+'\s*)+)/);
  const labelMatch = output.match(/application-label:'([^']*)'/);
  const sdkMatch = output.match(/sdkVersion:'([^']+)'/);
  const targetSdkMatch = output.match(/targetSdkVersion:'([^']+)'/);

  let abis = [];
  if (nativeCodeMatch) {
    abis = [...nativeCodeMatch[1].matchAll(/'([^']+)'/g)].map((match) => match[1]);
  }

  return {
    package: packageMatch?.[1] ?? null,
    versionCode: packageMatch ? Number(packageMatch[2]) : null,
    versionName: packageMatch?.[3] ?? null,
    abis,
    label: labelMatch?.[1] ?? null,
    sdkVersion: sdkMatch ? Number(sdkMatch[1]) : null,
    targetSdkVersion: targetSdkMatch ? Number(targetSdkMatch[1]) : null,
  };
};

const parseApksigner = (output) => {
  const match = output.match(/certificate SHA-256 digest:\s*([a-f0-9]+)/i);
  return match ? match[1].toLowerCase() : null;
};

const sha256File = (file) => {
  const hash = crypto.createHash('sha256');
  const buffer = fs.readFileSync(file);
  hash.update(buffer);
  return hash.digest('hex');
};

const analyzeApk = (apkPath, options = {}) => {
  const absolute = path.resolve(apkPath);
  if (!fs.existsSync(absolute) || !fs.statSync(absolute).isFile()) {
    throw new PocketDeployError('APK_NOT_FOUND', `No existe el APK: ${absolute}`, {
      exitCode: 2,
    });
  }

  if (path.extname(absolute).toLowerCase() !== '.apk') {
    throw new PocketDeployError('APK_INVALID', `El archivo no es un APK: ${absolute}`);
  }

  const stat = fs.statSync(absolute);
  const fromName = parseFilename(absolute);
  const warnings = [];

  let fromAapt = null;
  const aapt = findBuildTool('aapt');
  if (aapt) {
    const result = run(aapt, ['dump', 'badging', absolute], { timeout: 30_000 });
    if (result.ok) {
      fromAapt = parseBadging(result.stdout);
    } else {
      warnings.push(`aapt falló: ${result.stderr.trim() || result.error?.message || 'error desconocido'}`);
    }
  } else {
    warnings.push('aapt no está disponible; metadatos desde el nombre del archivo.');
  }

  let signature = null;
  const apksigner = findBuildTool('apksigner');
  if (apksigner) {
    const result = run(apksigner, ['verify', '--print-certs', absolute], {
      timeout: 30_000,
    });
    if (result.ok) signature = parseApksigner(result.stdout);
    else warnings.push('apksigner no pudo verificar la firma.');
  } else {
    warnings.push('apksigner no está disponible; firma no verificada.');
  }

  const abis = fromAapt?.abis?.length ? fromAapt.abis : fromName.abis;
  const normalizedAbis = abis.filter((abi) => KNOWN_ABIS.includes(abi));
  const abi = normalizedAbis.length > 1
    ? 'universal'
    : normalizedAbis[0] || 'unknown';

  const packageName = fromAapt?.package || options.package || null;
  const versionCode = fromAapt?.versionCode ?? fromName.versionCode ?? null;
  const versionName = fromAapt?.versionName ?? fromName.versionName ?? null;

  let metadataSource = 'unknown';
  if (packageName && versionCode !== null) metadataSource = 'aapt';
  else if (fromName.versionCode !== null || fromName.versionName) metadataSource = 'filename';
  if (options.package && !fromAapt?.package) metadataSource = 'manual';

  return {
    path: absolute,
    filename: path.basename(absolute),
    size: stat.size,
    sha256: sha256File(absolute),
    package: packageName,
    label: fromAapt?.label ?? null,
    versionCode,
    versionName,
    abi,
    abis: normalizedAbis,
    signature,
    sdkVersion: fromAapt?.sdkVersion ?? null,
    targetSdkVersion: fromAapt?.targetSdkVersion ?? null,
    metadataSource,
    analyzedAt: new Date().toISOString(),
    warnings,
  };
};

const abiCompatible = (deviceAbi, build) => {
  if (!deviceAbi) return false;
  if (build.abi === 'universal' || build.abi === 'unknown') return true;
  if (Array.isArray(build.abis) && build.abis.includes(deviceAbi)) return true;
  return build.abi === deviceAbi;
};

module.exports = {
  KNOWN_ABIS,
  androidSdkRoot,
  findBuildTool,
  parseFilename,
  parseBadging,
  parseApksigner,
  sha256File,
  analyzeApk,
  abiCompatible,
};
