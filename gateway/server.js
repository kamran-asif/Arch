const { ApolloServer } = require('@apollo/server');
const { expressMiddleware } = require('@apollo/server/express4');
const express = require('express');
const http = require('http');
const cors = require('cors');
const grpc = require('@grpc/grpc-js');
const protoLoader = require('@grpc/proto-loader');
const path = require('path');

// Load gRPC Proto definitions
const PROTO_PATH = path.join(__dirname, '../proto/service.proto');
const packageDefinition = protoLoader.loadSync(PROTO_PATH, {
  keepCase: true,
  longs: String,
  enums: String,
  defaults: true,
  oneofs: true
});
const protoDescriptor = grpc.loadPackageDefinition(packageDefinition);
const enterpriseAi = protoDescriptor.enterprise.ai;

// Instantiate gRPC Client Stubs
const authClient = new enterpriseAi.AuthService(
  process.env.AUTH_GRPC_HOST || 'localhost:50051',
  grpc.credentials.createInsecure()
);
const searchClient = new enterpriseAi.SearchService(
  process.env.SEARCH_GRPC_HOST || 'localhost:50052',
  grpc.credentials.createInsecure()
);
const aiClient = new enterpriseAi.AIOrchestrator(
  process.env.AI_GRPC_HOST || 'localhost:50053',
  grpc.credentials.createInsecure()
);

// GraphQL SDL Schema
const typeDefs = `#graphql
  type User {
    id: ID!
    email: String!
    role: String!
    tenantId: String!
  }

  type SearchMatch {
    chunkId: ID!
    score: Float!
    textSnippet: String!
    documentTitle: String!
    sourceUrl: String!
  }

  type SearchResult {
    matches: [SearchMatch!]!
    latencyMs: Int!
  }

  type ChatResponseChunk {
    nodeId: String!
    stepType: String!
    tokenChunk: String!
    confidenceScore: Float!
    isFinal: Boolean!
  }

  type Query {
    me: User!
    hybridSearch(query: String!, workspaceId: String!, topK: Int): SearchResult!
  }

  type Mutation {
    executeAgentWorkflow(
      sessionId: String!
      prompt: String!
      workspaceId: String!
      agentMode: String
    ): ChatResponseChunk!
  }
`;

// Resolvers connecting GraphQL to gRPC Services
const resolvers = {
  Query: {
    me: async (_, __, context) => {
      return new Promise((resolve, reject) => {
        const token = context.token || 'sample-bearer-token';
        authClient.ValidateToken({ token }, (err, response) => {
          if (err || !response.is_valid) {
            return resolve({
              id: 'guest',
              email: 'guest@enterprise-ai.io',
              role: 'VIEWER',
              tenantId: 'default'
            });
          }
          resolve({
            id: response.user_id,
            email: response.email,
            role: response.role,
            tenantId: response.tenant_id
          });
        });
      });
    },

    hybridSearch: async (_, { query, workspaceId, topK = 5 }) => {
      return new Promise((resolve, reject) => {
        searchClient.HybridSearch({ query, workspace_id: workspaceId, top_k: topK }, (err, response) => {
          if (err) return reject(err);
          resolve({
            matches: response.matches.map(m => ({
              chunkId: m.chunk_id,
              score: m.score,
              textSnippet: m.text_snippet,
              documentTitle: m.document_title,
              sourceUrl: m.source_url
            })),
            latencyMs: response.latency_ms
          });
        });
      });
    }
  },

  Mutation: {
    executeAgentWorkflow: async (_, { sessionId, prompt, workspaceId, agentMode = 'STANDARD_RAG' }, context) => {
      return new Promise((resolve, reject) => {
        const call = aiClient.ExecuteLangGraphWorkflow({
          session_id: sessionId,
          user_id: context.userId || 'user-123',
          prompt,
          workspace_id: workspaceId,
          agent_mode: agentMode
        });

        let accumulatedToken = '';

        call.on('data', (chunk) => {
          accumulatedToken += chunk.token_chunk;
          if (chunk.is_final) {
            resolve({
              nodeId: chunk.node_id,
              stepType: chunk.step_type,
              tokenChunk: accumulatedToken,
              confidenceScore: chunk.confidence_score,
              isFinal: true
            });
          }
        });

        call.on('error', (err) => reject(err));
      });
    }
  }
};

// Initialize Express + Apollo Server
async function startGateway() {
  const app = express();
  const httpServer = http.createServer(app);

  const server = new ApolloServer({
    typeDefs,
    resolvers,
  });

  await server.start();

  app.use(
    '/graphql',
    cors(),
    express.json(),
    expressMiddleware(server, {
      context: async ({ req }) => ({
        token: req.headers.authorization ? req.headers.authorization.replace('Bearer ', '') : '',
        userId: req.headers['x-user-id'] || 'anonymous'
      }),
    }),
  );

  const PORT = process.env.PORT || 4000;
  httpServer.listen(PORT, () => {
    console.log(`🚀 Apollo GraphQL Gateway ready at http://localhost:${PORT}/graphql`);
  });
}

startGateway();
