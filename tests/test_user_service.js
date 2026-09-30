const assert = require('assert');
const { createUserDirectory } = require('../services/user-service/server');

const directory = createUserDirectory();

// 1. Valid user inside matching tenant succeeds
directory.GetUserProfile(
  {
    request: {
      user_id: '22222222-2222-2222-2222-222222222222',
      tenant_id: '11111111-1111-1111-1111-111111111111',
    },
  },
  (err, res) => {
    assert.strictEqual(err, null);
    assert.strictEqual(res.found, true);
    assert.strictEqual(res.role, 'ADMIN');
  }
);

// 2. Cross-tenant lookup is blocked (strict multi-tenant isolation)
directory.GetUserProfile(
  {
    request: {
      user_id: '22222222-2222-2222-2222-222222222222',
      tenant_id: '99999999-9999-9999-9999-999999999999',
    },
  },
  (err, res) => {
    assert.strictEqual(err, null);
    assert.strictEqual(res.found, false);
  }
);

// 3. Workspace membership verification
directory.CheckWorkspaceMembership(
  {
    request: {
      user_id: '44444444-4444-4444-4444-444444444444',
      workspace_id: '33333333-3333-3333-3333-333333333333',
    },
  },
  (err, res) => {
    assert.strictEqual(err, null);
    assert.strictEqual(res.is_member, true);
    assert.strictEqual(res.role, 'MEMBER');
  }
);

directory.CheckWorkspaceMembership(
  {
    request: {
      user_id: '44444444-4444-4444-4444-444444444444',
      workspace_id: 'unauthorized-workspace',
    },
  },
  (err, res) => {
    assert.strictEqual(err, null);
    assert.strictEqual(res.is_member, false);
  }
);

console.log('All UserService multi-tenant & workspace membership tests passed.');
