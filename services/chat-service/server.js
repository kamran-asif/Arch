const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const grpc = require('@grpc/grpc-js');

const app = express();
const httpServer = http.createServer(app);
const io = new Server(httpServer, {
  cors: { origin: '*' }
});

app.use(express.json());

// Real-time Chat WebSocket Connection Handler
io.on('connection', (socket) => {
  console.log(`💬 Client connected to Chat Service WebSocket: ${socket.id}`);

  socket.on('join_chat_session', (sessionId) => {
    socket.join(sessionId);
    console.log(`Client ${socket.id} joined chat session ${sessionId}`);
  });

  socket.on('send_message', (data) => {
    const { sessionId, message } = data;
    console.log(`Received message in session ${sessionId}: "${message}"`);
    
    // Broadcast token stream updates
    io.to(sessionId).emit('token_stream', {
      sender: 'assistant',
      token: 'Processing via gRPC -> AI Orchestrator...',
      isFinal: false
    });
  });

  socket.on('disconnect', () => {
    console.log(`Client disconnected: ${socket.id}`);
  });
});

const PORT = process.env.CHAT_SERVICE_PORT || 50056;
httpServer.listen(PORT, () => {
  console.log(`💬 Chat Service WebSocket & Streaming API running on port ${PORT}`);
});
