const http = require('http');
const path = require('path');
const { TokenBucketRateLimiter } = require('./rate_limiter');

const PROTO_PATH = path.join(__dirname, '../../proto/service.proto');

function startChatServer(port = process.env.CHAT_SERVICE_PORT || 50056) {
  const express = require('express');
  const { Server } = require('socket.io');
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
  const aiClient = new protoDescriptor.enterprise.ai.AIOrchestrator(
    process.env.AI_GRPC_HOST || 'localhost:50053',
    grpc.credentials.createInsecure()
  );

  const allowedOrigins = (process.env.CORS_ALLOWED_ORIGINS || 'http://localhost:3000').split(',');
  const limiter = new TokenBucketRateLimiter({ capacity: 10, refillPerSec: 1.5 });

  const app = express();
  app.use(express.json());
  app.get('/healthz', (_req, res) => res.json({ status: 'ok' }));

  const httpServer = http.createServer(app);
  const io = new Server(httpServer, {
    cors: { origin: allowedOrigins },
  });

  io.on('connection', (socket) => {
    socket.on('join_chat_session', (sessionId) => {
      if (typeof sessionId === 'string' && sessionId.trim().length > 0 && sessionId.length <= 128) {
        socket.join(sessionId.trim());
      }
    });

    socket.on('send_message', (data = {}) => {
      const { sessionId, message, workspaceId = 'default-workspace', userId = 'anonymous' } = data;
      if (!sessionId || !message || typeof message !== 'string') {
        socket.emit('chat_error', { error: 'sessionId and message are required' });
        return;
      }

      if (!limiter.allow(`${socket.id}:${sessionId}`)) {
        socket.emit('chat_error', { error: 'rate limit exceeded; slow down query frequency' });
        return;
      }

      const stream = aiClient.ExecuteLangGraphWorkflow({
        session_id: sessionId,
        user_id: userId,
        prompt: message,
        workspace_id: workspaceId,
        agent_mode: 'MULTI_STEP_REASONING',
      });

      stream.on('data', (chunk) => {
        io.to(sessionId).emit('token_stream', {
          sender: 'assistant',
          nodeId: chunk.node_id,
          token: chunk.token_chunk,
          confidenceScore: chunk.confidence_score,
          isFinal: chunk.is_final,
        });
      });

      stream.on('error', (err) => {
        socket.emit('chat_error', { error: `orchestrator stream error: ${err.message}` });
      });
    });
  });

  httpServer.listen(port, () => {
    console.log(`[ChatService] WebSocket & gRPC streaming bridge listening on port ${port}`);
  });
  return httpServer;
}

if (require.main === module) {
  startChatServer();
}

module.exports = { startChatServer };
