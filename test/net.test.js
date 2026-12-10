'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');

const net = require('../src/net');

test('net: distingue IPv4 privadas y públicas', () => {
  assert.equal(net.isPrivateIPv4('192.168.1.20'), true);
  assert.equal(net.isPrivateIPv4('10.0.0.5'), true);
  assert.equal(net.isPrivateIPv4('172.20.1.1'), true);
  assert.equal(net.isPrivateIPv4('8.8.8.8'), false);
  assert.equal(net.isPrivateIPv4('172.32.0.1'), false);
});

test('net: excluye interfaces virtuales', () => {
  assert.equal(net.isVirtualInterface('docker0'), true);
  assert.equal(net.isVirtualInterface('veth123'), true);
  assert.equal(net.isVirtualInterface('wlan0'), false);
  assert.equal(net.isVirtualInterface('enp3s0'), false);
});

test('net: construye URLs y añade token', () => {
  assert.equal(
    net.withToken('http://192.168.1.10:8787/apk/abc', 'token'),
    'http://192.168.1.10:8787/apk/abc?t=token'
  );
  assert.equal(
    net.withToken('http://192.168.1.10:8787/apk/abc?x=1', 'token'),
    'http://192.168.1.10:8787/apk/abc?x=1&t=token'
  );
  assert.equal(net.baseUrl({ host: '127.0.0.1', port: 8787 }), 'http://127.0.0.1:8787');
});

test('net: genera un SVG de QR', async () => {
  const svg = await net.qrSvg('http://127.0.0.1:8787/apk/abc?t=token', { width: 120 });
  assert.match(svg, /^<svg/);
  assert.equal(svg.trim().endsWith('</svg>'), true);
});
