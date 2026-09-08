const assert = require('assert');
const crypto = require('crypto');
const { verifyHs256Jwt, ROLE_PERMISSIONS } = require('../services/auth-service/server');

function base64UrlEncode(buf) {
  return Buffer.from(buf)
    .toString('base64')
    .replace(/=/g, '')
    .replace(/\+/g, '-')
    .replace(/\//g, '_');
}

function signTestJwt(payload, secret) {
  const header = base64UrlEncode(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
  const body = base64UrlEncode(JSON.stringify(payload));
  const sig = base64UrlEncode(crypto.createHmac('sha256', secret).update(`${header}.${body}`).digest());
  return `${header}.${body}.${sig}`;
}

const secret = 'unit-test-secret-key';
const now = Math.floor(Date.now() / 1000);

// 1. Valid token passes
const validToken = signTestJwt(
  { sub: 'usr-101', email: 'eng@acme.com', role: 'ADMIN', tenant_id: 'org-1', exp: now + 3600 },
  secret
);
const resValid = verifyHs256Jwt(`Bearer ${validToken}`, secret);
assert.strictEqual(resValid.valid, true);
assert.strictEqual(resValid.claims.sub, 'usr-101');
assert.strictEqual(resValid.claims.role, 'ADMIN');

// 2. Wrong secret fails
const resTampered = verifyHs256Jwt(validToken, 'wrong-secret');
assert.strictEqual(resTampered.valid, false);

// 3. Expired token fails
const expiredToken = signTestJwt({ sub: 'usr-101', exp: now - 30 }, secret);
const resExpired = verifyHs256Jwt(expiredToken, secret);
assert.strictEqual(resExpired.valid, false);
assert.strictEqual(resExpired.reason, 'token expired');

// 4. RBAC least-privilege checks
assert.ok(ROLE_PERMISSIONS.ADMIN.includes('admin:workspace'));
assert.ok(!ROLE_PERMISSIONS.VIEWER.includes('write:documents'));

console.log('All Auth JWT & RBAC tests passed.');
