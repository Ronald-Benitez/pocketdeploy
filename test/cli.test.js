'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');

const { parse, parseGlobal } = require('../src/cli');

test('cli: opciones globales salen del resto', () => {
  const result = parseGlobal(['add', 'x.apk', '--data-dir', '/tmp/pd', '--json']);
  assert.deepEqual(result.rest, ['add', 'x.apk']);
  assert.equal(result.dataDir, '/tmp/pd');
  assert.equal(result.json, true);
  assert.equal(result.help, false);
});

test('cli: parsea valores y booleanos', () => {
  const result = parse(
    ['--notes', 'hola', '--copy', 'archivo.apk'],
    { values: ['notes'], booleans: ['copy'] }
  );
  assert.deepEqual(result.options, { notes: 'hola', copy: true });
  assert.deepEqual(result.positional, ['archivo.apk']);
});

test('cli: acepta --clave=valor', () => {
  const result = parse(['--notes=hola'], { values: ['notes'] });
  assert.equal(result.options.notes, 'hola');
});

test('cli: rechaza opciones desconocidas y valores faltantes', () => {
  assert.throws(
    () => parse(['--nope'], {}),
    (error) => error.code === 'USAGE'
  );
  assert.throws(
    () => parse(['--notes'], { values: ['notes'] }),
    (error) => error.code === 'USAGE'
  );
});
