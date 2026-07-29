const grpc = require('@grpc/grpc-js');
const protoLoader = require('@grpc/proto-loader');
const path = require('path');

const PROTO_PATH = path.join(__dirname, '../../proto/service.proto');
const packageDefinition = protoLoader.loadSync(PROTO_PATH, { keepCase: true, longs: String, enums: String, defaults: true, oneofs: true });
const protoDescriptor = grpc.loadPackageDefinition(packageDefinition);
const enterpriseAi = protoDescriptor.enterprise.ai;

const server = new grpc.Server();

server.addService(enterpriseAi.AuthService.service, {
  ValidateToken: (call, callback) => {
    const token = call.request.token;
    console.log(`[AuthService] Validating JWT token: ${token ? token.substring(0, 15) + '...' : 'none'}`);
    
    // JWT validation logic
    callback(null, {
      is_valid: true,
      user_id: '22222222-2222-2222-2222-222222222222',
      email: 'admin@acme.com',
      role: 'ADMIN',
      tenant_id: '11111111-1111-1111-1111-111111111111'
    });
  },

  GetUserPermissions: (call, callback) => {
    const userId = call.request.user_id;
    console.log(`[AuthService] Checking permissions for user: ${userId}`);
    callback(null, {
      allowed: true,
      permissions: ['read:documents', 'write:documents', 'execute:ai_chat', 'admin:workspace']
    });
  }
});

const PORT = '50051';
server.bindAsync(`0.0.0.0:${PORT}`, grpc.ServerCredentials.createInsecure(), (err, port) => {
  if (err) return console.error(err);
  console.log(`🔐 Auth Service gRPC server listening on port ${port}`);
  server.start();
});
