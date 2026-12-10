'use strict';

const os = require('node:os');

const PRIVATE_IPV4 = [
  /^10\./,
  /^192\.168\./,
  /^172\.(1[6-9]|2\d|3[01])\./,
];

const VIRTUAL_INTERFACE = /^(lo|docker|br-|veth|virbr|vmnet|tailscale|tun|tap|utun|zt)/i;

const isPrivateIPv4 = (address) =>
  PRIVATE_IPV4.some((pattern) => pattern.test(address));

const isVirtualInterface = (name) => VIRTUAL_INTERFACE.test(name);

const listLanAddresses = () => {
  const interfaces = os.networkInterfaces();
  const addresses = [];

  for (const [name, entries] of Object.entries(interfaces)) {
    if (isVirtualInterface(name)) continue;
    for (const entry of entries || []) {
      if (entry.family !== 'IPv4' || entry.internal) continue;
      if (!isPrivateIPv4(entry.address)) continue;
      addresses.push({ name, address: entry.address });
    }
  }

  return addresses;
};

const pickLanAddress = () => {
  const addresses = listLanAddresses();
  const preferred = [
    /^192\.168\./,
    /^10\./,
    /^172\./,
  ];

  for (const pattern of preferred) {
    const match = addresses.find((entry) => pattern.test(entry.address));
    if (match) return match.address;
  }

  return addresses[0]?.address || '127.0.0.1';
};

const resolveHost = (host) => {
  if (!host || host === '0.0.0.0' || host === '::') return pickLanAddress();
  if (host === 'localhost') return '127.0.0.1';
  return host;
};

const baseUrl = ({ host, port }) => `http://${resolveHost(host)}:${port}`;

const withToken = (url, token) => {
  if (!token) return url;
  const parsed = new URL(url);
  parsed.searchParams.set('t', token);
  return parsed.toString();
};

const localUrl = (port) => `http://127.0.0.1:${port}`;

const qrSvg = async (text, options = {}) => {
  const QRCode = require('qrcode');
  return QRCode.toString(text, {
    type: 'svg',
    errorCorrectionLevel: 'M',
    margin: options.margin ?? 1,
    width: options.width ?? 320,
    color: {
      dark: options.dark ?? '#111827',
      light: options.light ?? '#ffffff',
    },
  });
};

module.exports = {
  isPrivateIPv4,
  isVirtualInterface,
  listLanAddresses,
  pickLanAddress,
  resolveHost,
  baseUrl,
  withToken,
  localUrl,
  qrSvg,
};
