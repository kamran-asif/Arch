const path = require('path');

const PROTO_PATH = path.join(__dirname, '../../proto/service.proto');

const SEED_USERS = {
  '22222222-2222-2222-2222-222222222222': {
    id: '22222222-2222-2222-2222-222222222222',
    email: 'admin@acme.com',
    fullName: 'Enterprise Admin',
    role: 'ADMIN',
    organizationId: '11111111-1111-1111-1111-111111111111',
    workspaces: ['33333333-3333-3333-3333-333333333333'],
  },
  '44444444-4444-4444-4444-444444444444': {
    id: '44444444-4444-4444-4444-444444444444',
    email: 'engineer@acme.com',
    fullName: 'Staff Platform Engineer',
    role: 'MEMBER',
    organizationId: '11111111-1111-1111-1111-111111111111',
    workspaces: ['33333333-3333-3333-3333-333333333333'],
  },
};

function createUserDirectory(initialUsers = SEED_USERS) {
  const store = new Map(Object.entries(initialUsers));

  return {
    GetUserProfile: (call, callback) => {
      const { user_id: userId, tenant_id: tenantId } = call.request || {};
      const user = store.get(userId);
      // Enforce strict multi-tenant boundary when tenant_id is supplied
      if (!user || (tenantId && user.organizationId !== tenantId)) {
        return callback(null, {
          found: false,
          user_id: '',
          email: '',
          full_name: '',
          role: '',
          organization_id: '',
          workspace_ids: [],
        });
      }
      return callback(null, {
        found: true,
        user_id: user.id,
        email: user.email,
        full_name: user.fullName,
        role: user.role,
        organization_id: user.organizationId,
        workspace_ids: user.workspaces.slice(),
      });
    },

    CheckWorkspaceMembership: (call, callback) => {
      const { user_id: userId, workspace_id: workspaceId } = call.request || {};
      const user = store.get(userId);
      if (!user || !workspaceId || !user.workspaces.includes(workspaceId)) {
        return callback(null, { is_member: false, role: '' });
      }
      return callback(null, { is_member: true, role: user.role });
    },
  };
}

function startServer(port = process.env.PORT || '50054') {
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
  server.addService(enterpriseAi.UserService.service, createUserDirectory());
  server.bindAsync(`0.0.0.0:${port}`, grpc.ServerCredentials.createInsecure(), (err, boundPort) => {
    if (err) {
      console.error('[UserService] bind error:', err);
      return;
    }
    console.log(`[UserService] gRPC server listening on port ${boundPort}`);
  });
  return server;
}

if (require.main === module) {
  startServer();
}

module.exports = { createUserDirectory, SEED_USERS };
