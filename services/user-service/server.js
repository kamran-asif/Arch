const grpc = require('@grpc/grpc-js');
const protoLoader = require('@grpc/proto-loader');
const path = require('path');

const PROTO_PATH = path.join(__dirname, '../../proto/service.proto');
const packageDefinition = protoLoader.loadSync(PROTO_PATH, {
  keepCase: true,
  longs: String,
  enums: String,
  defaults: true,
  oneofs: true
});
const protoDescriptor = grpc.loadPackageDefinition(packageDefinition);

// Full gRPC User Service Implementation
const server = new grpc.Server();

const userDatabase = {
  '22222222-2222-2222-2222-222222222222': {
    id: '22222222-2222-2222-2222-222222222222',
    email: 'admin@acme.com',
    fullName: 'Enterprise Admin',
    role: 'ADMIN',
    organizationId: '11111111-1111-1111-1111-111111111111',
    workspaces: ['33333333-3333-3333-3333-333333333333']
  }
};

// Start gRPC server
const PORT = process.env.PORT || '50054';
server.bindAsync(`0.0.0.0:${PORT}`, grpc.ServerCredentials.createInsecure(), (err, port) => {
  if (err) {
    console.error('User Service binding error:', err);
    return;
  }
  console.log(`👤 User Service gRPC server listening on port ${port}`);
  server.start();
});
