const crypto = require('crypto');
const { BoundedIdempotencyCache } = require('./idempotency');

function createNotificationProcessor(options = {}) {
  const dedup = new BoundedIdempotencyCache(options.maxCacheEntries || 2000);
  const deadLetterQueue = [];
  const transportFn =
    options.transportFn ||
    ((alert) => {
      console.log(`[NotificationService] Dispatched to ${alert.userId}: ${alert.title}`);
      return { delivered: true };
    });

  function dispatch(payload, idempotencyKey = '') {
    const { userId, title, message, channel = 'in_app' } = payload || {};
    if (!userId || !title || !message) {
      return { statusCode: 400, body: { error: 'userId, title, and message are required' } };
    }

    const effectiveKey =
      idempotencyKey ||
      crypto.createHash('sha256').update(`${userId}:${channel}:${title}:${message}`).digest('hex');

    const cached = dedup.get(effectiveKey);
    if (cached) {
      return { statusCode: 200, body: { ...cached, duplicate: true } };
    }

    const record = {
      notificationId: `ntf_${crypto.randomUUID().replace(/-/g, '')}`,
      userId,
      title,
      channel,
      timestamp: new Date().toISOString(),
    };

    try {
      transportFn({ userId, title, message, channel });
      const response = { status: 'DISPATCHED', ...record, duplicate: false };
      dedup.set(effectiveKey, response);
      return { statusCode: 202, body: response };
    } catch (err) {
      deadLetterQueue.push({ ...record, message, reason: err.message });
      return {
        statusCode: 503,
        body: { status: 'QUEUED_DLQ', notificationId: record.notificationId, error: 'downstream unavailable' },
      };
    }
  }

  return { dispatch, deadLetterQueue };
}

function startServer(port = process.env.PORT || 50055) {
  const express = require('express');
  const app = express();
  const processor = createNotificationProcessor();

  app.use(express.json());

  app.get('/healthz', (_req, res) => {
    res.json({ status: 'ok', dlqDepth: processor.deadLetterQueue.length });
  });

  app.post('/api/notify', (req, res) => {
    const key = req.headers['idempotency-key'] || '';
    const result = processor.dispatch(req.body, key);
    res.status(result.statusCode).json(result.body);
  });

  return app.listen(port, () => {
    console.log(`[NotificationService] HTTP server running on port ${port}`);
  });
}

if (require.main === module) {
  startServer();
}

module.exports = { createNotificationProcessor };
