'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync } = require('node:child_process');

const ROOT = path.resolve(__dirname, '..');
const BIN = path.join(ROOT, 'bin', 'pocketdeploy.js');

const makeEnv = () => {
  const base = fs.mkdtempSync(path.join(os.tmpdir(), 'pocketdeploy-cli-'));
  return {
    base,
    env: {
      ...process.env,
      XDG_DATA_HOME: path.join(base, 'data-home'),
      XDG_CONFIG_HOME: path.join(base, 'config-home'),
      POCKETDEPLOY_DATA: '',
      POCKETDEPLOY_CONFIG: '',
    },
  };
};

test('cli: project init crea manifiesto, registro y estado por proyecto', () => {
  const { base, env } = makeEnv();
  const projectRoot = path.join(base, 'MiApp');
  fs.mkdirSync(path.join(projectRoot, 'dist', 'apk-local'), { recursive: true });
  try {
    const output = execFileSync(
      process.execPath,
      [
        BIN,
        'project',
        'init',
        '--id',
        'miapp',
        '--name',
        'Mi App',
        '--package',
        'com.ejemplo.miapp',
        '--json',
      ],
      { cwd: projectRoot, env, encoding: 'utf8' }
    );
    const payload = JSON.parse(output);
    assert.equal(payload.ok, true);
    assert.equal(payload.data.project.id, 'miapp');

    const manifest = JSON.parse(
      fs.readFileSync(path.join(projectRoot, '.devtools', 'project.json'), 'utf8')
    );
    assert.equal(manifest.id, 'miapp');
    assert.deepEqual(manifest.builds.dirs, ['dist/apk-local']);
    assert.equal(manifest.builds.packages[0].package, 'com.ejemplo.miapp');

    const registryFile = path.join(env.XDG_DATA_HOME, 'pocketdeploy', 'projects.json');
    const registry = JSON.parse(fs.readFileSync(registryFile, 'utf8'));
    assert.equal(registry.projects.miapp.root, projectRoot);

    const listed = JSON.parse(
      execFileSync(process.execPath, [BIN, 'project', 'list', '--json'], {
        cwd: projectRoot,
        env,
        encoding: 'utf8',
      })
    );
    assert.equal(listed.data.length, 1);
    assert.equal(listed.data[0].stateDir, path.join(projectRoot, '.devtools', 'local', 'pocketdeploy'));
  } finally {
    fs.rmSync(base, { recursive: true, force: true });
  }
});

test('cli: sin proyecto falla con PROJECT_REQUIRED', () => {
  const { base, env } = makeEnv();
  try {
    let failed = null;
    try {
      execFileSync(process.execPath, [BIN, 'list', '--json'], { cwd: base, env, encoding: 'utf8' });
    } catch (error) {
      failed = error;
    }
    assert.ok(failed, 'debe fallar');
    const payload = JSON.parse(failed.stdout);
    assert.equal(payload.ok, false);
    assert.equal(payload.error.code, 'PROJECT_REQUIRED');
  } finally {
    fs.rmSync(base, { recursive: true, force: true });
  }
});
