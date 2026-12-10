'use strict';

const crypto = require('node:crypto');

const COOKIE_NAME = 'pd_token';
const COOKIE_MAX_AGE = 60 * 60 * 24 * 30;

const parseCookies = (header = '') => {
  const cookies = {};
  for (const part of header.split(';')) {
    const separator = part.indexOf('=');
    if (separator === -1) continue;
    const key = part.slice(0, separator).trim();
    const value = part.slice(separator + 1).trim();
    if (key) cookies[key] = decodeURIComponent(value);
  }
  return cookies;
};

const safeEqual = (left, right) => {
  if (typeof left !== 'string' || typeof right !== 'string') return false;
  const a = Buffer.from(left);
  const b = Buffer.from(right);
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
};

const extractToken = (req, url) => {
  const authorization = req.headers.authorization || '';
  if (authorization.toLowerCase().startsWith('bearer ')) {
    return authorization.slice(7).trim();
  }
  const queryToken = url.searchParams.get('t');
  if (queryToken) return queryToken;
  const cookies = parseCookies(req.headers.cookie || '');
  return cookies[COOKIE_NAME] || null;
};

const isAuthorized = (req, url, expected) =>
  safeEqual(extractToken(req, url), expected);

const cookieHeader = (token) =>
  `${COOKIE_NAME}=${encodeURIComponent(token)}; HttpOnly; SameSite=Lax; Path=/; Max-Age=${COOKIE_MAX_AGE}`;

const clearCookieHeader = () =>
  `${COOKIE_NAME}=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0`;

const tokenFromQuery = (url) => url.searchParams.get('t');

module.exports = {
  COOKIE_NAME,
  parseCookies,
  safeEqual,
  extractToken,
  isAuthorized,
  cookieHeader,
  clearCookieHeader,
  tokenFromQuery,
};
