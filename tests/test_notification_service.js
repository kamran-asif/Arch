const assert = require('assert');
const { createNotificationProcessor } = require('../services/notification-service/server');

// 1. Missing fields rejected with 400
const proc = createNotificationProcessor({ transportFn: () => ({ delivered: true }) });
const bad = proc.dispatch({ userId: 'u1', title: '' });
assert.strictEqual(bad.statusCode, 400);

// 2. Duplicate delivery with same payload or Idempotency-Key suppressed
const first = proc.dispatch({ userId: 'u1', title: 'Index Complete', message: '42 chunks indexed' }, 'idem-100');
const second = proc.dispatch({ userId: 'u1', title: 'Index Complete', message: '42 chunks indexed' }, 'idem-100');
assert.strictEqual(first.statusCode, 202);
assert.strictEqual(first.body.duplicate, false);
assert.strictEqual(second.statusCode, 200);
assert.strictEqual(second.body.duplicate, true);
assert.strictEqual(second.body.notificationId, first.body.notificationId);

// 3. Transport failure routes alert to dead-letter queue
const failingProc = createNotificationProcessor({
  transportFn: () => {
    throw new Error('SMTP gateway timeout');
  },
});
const dlqRes = failingProc.dispatch({ userId: 'u2', title: 'Alert', message: 'High lag' });
assert.strictEqual(dlqRes.statusCode, 503);
assert.strictEqual(dlqRes.body.status, 'QUEUED_DLQ');
assert.strictEqual(failingProc.deadLetterQueue.length, 1);

console.log('All NotificationService idempotency & DLQ tests passed.');
