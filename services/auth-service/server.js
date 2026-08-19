const crypto = require('crypto');
const path = require('path');

const PROTO_PATH = path.join(__dirname, '../../proto/service.proto');
const JWT_SECRET = process.env.JWT_SECRET || 'dev-insecure-jwt-secret-change-in-prod';

const ROLE_PERMISSIONS = {
  ADMIN: ['read:documents', 'write:documents', 'execute:ai_chat', 'admin:workspace'],
  MEMBER: ['read:documents', 'write:documents', 'execute:ai_chat'],
  VIEWER: ['read:documents', 'execute:ai_chat'],
};

function base64UrlDecode(segment) {
  const normalized = segment.replace(/-/g, '+').replace(/_/g, '/');
  const pad = normalized.length % 4 === 0 ? '' : '='.repeat(4 - (normalized.length % 4));
  return Buffer.from(normalized + pad, 'base64');
}

function verifyHs256Jwt(rawToken, secret = JWT_SECRET) {
  if (!rawToken || typeof rawToken !== 'string') {
    return { valid: false, reason: 'missing token' };
  }
  const clean = rawToken.startsWith('Bearer ') ? rawToken.slice(7).trim() : rawToken.trim();
  const parts = clean.split('.');
  if (parts.length !== 3) {
    return { valid: false, reason: 'malformed JWT structure' };
  }

  const [headerB64, payloadB64, signatureB64] = parts;
  const expectedSig = crypto
    .createHmac('sha256', secret)
    .update(`${headerB64}.${payloadB64}`)
    .digest();
  const actualSig = base64UrlDecode(signatureB64);

  if (expectedSig.length !== actualSig.length || !crypto.timingSafeEqual(expectedSig, actualSig)) {
    return { valid: false, reason: 'signature mismatch' };
  }

  try {
    const header = JSON.parse(base64UrlDecode(headerB64).toString('utf8'));
    if (header.alg !== 'HS256') {
      return { valid: false, reason: `unsupported alg ${header.alg}` };
    }
    const payload = JSON.parse(base64UrlDecode(payloadB64).toString('utf8'));
    const nowSec = Math.floor(Date.now() / 1000);
    if (typeof payload.exp === 'number' && payload.exp < nowSec) {
      return { valid: false, reason: 'token expired' };
    }
    return { valid: true, claims: payload };
  } catch (err) {
    return { valid: false, reason: 'invalid JSON claims' };
  }
}

function createAuthHandlers() {
  return {
    ValidateToken: (call, callback) => {
      const result = verifyHs256Jwt(call.request.token);
      if (!result.valid) {
        return callback(null, {
          is_valid: false,
          user_id: '',
          email: '',
          role: '',
          tenant_id: '',
        });
      }
      const claims = result.claims;
      return callback(null, {
        is_valid: true,
        user_id: String(claims.sub || claims.user_id || ''),
        email: String(claims.email || ''),
        role: String(claims.role || 'MEMBER').toUpperCase(),
        tenant_id: String(claims.tenant_id || claims.org_id || ''),
      });
    },

    GetUserPermissions: (call, callback) => {
      const requestedResource = call.request.resource || '';
      // Default lookup resolves role permissions; unknown roles fall back to least-privilege VIEWER
      const role = (call.request.role || 'MEMBER').toUpperCase();
      const permissions = ROLE_PERMISSIONS[role] || ROLE_PERMISSIONS.VIEWER;
      const allowed = !requestedResource || permissions.includes(requestedResource);
      return callback(null, { allowed, permissions });
    },
  };
}

function startServer(port = process.env.AUTH_GRPC_PORT || '50051') {
  const grpc = require('@grpc/grpc-js');
  const protoLoader = require('@grpc/proto-loader');
  const packageDefinition = protoLoader.loadSync(PROTO_PATH, {
    keepCase: true,
    longs: String,
    enums: String,
    defaults: true,
    oneofs: true,
  });
  const protoDescriptor = grpc.loadPackageDefinition(packageDefinition);
  const enterpriseAi = protoDescriptor.enterprise.ai;

  const server = new grpc.Server();
  server.addService(enterpriseAi.AuthService.service, createAuthHandlers());
  server.bindAsync(`0.0.0.0:${port}`, grpc.ServerCredentials.createInsecure(), (err, boundPort) => {
    if (err) {
      console.error('[AuthService] bind failed:', err);
      return;
    }
    console.log(`[AuthService] gRPC server listening on port ${boundPort}`);
  });
  return server;
}

if (require.main === module) {
  startServer();
}

module.exports = { verifyHs256Jwt, createAuthHandlers, ROLE_PERMISSIONS };
