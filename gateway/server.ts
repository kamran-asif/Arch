import { ApolloServer } from '@apollo/server';
import { expressMiddleware } from '@apollo/server/express4';
import express, { Request, Response } from 'express';
import http from 'http';
import cors from 'cors';
import * as grpc from '@grpc/grpc-js';
import * as protoLoader from '@grpc/proto-loader';
import path from 'path';

// TypeScript Interfaces for Gateway Context & Schemas
interface GatewayContext {
  token: string;
  userId: string;
  requestId: string;
}

interface UserType {
  id: string;
  email: string;
  role: string;
  tenantId: string;
}

interface SearchMatchResult {
  chunkId: string;
  score: number;
  textSnippet: string;
  documentTitle: string;
  sourceUrl: string;
}

interface SearchResponseResult {
  matches: SearchMatchResult[];
  latencyMs: number;
}

interface ChatChunkResult {
  nodeId: string;
  stepType: string;
  tokenChunk: string;
  confidenceScore: number;
  isFinal: boolean;
}

// Load gRPC Proto definitions
const PROTO_PATH = process.env.PROTO_PATH || path.join(__dirname, '../proto/service.proto');
const packageDefinition = protoLoader.loadSync(PROTO_PATH, {
  keepCase: true,
  longs: String,
  enums: String,
  defaults: true,
  oneofs: true
});
const protoDescriptor = grpc.loadPackageDefinition(packageDefinition) as any;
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

const GRPC_DEADLINE_MS = Number(process.env.GRPC_DEADLINE_MS || 4000);

function buildGrpcCallOptions(requestId: string): { metadata: grpc.Metadata; deadline: Date } {
  const metadata = new grpc.Metadata();
  if (requestId) {
    metadata.set('x-request-id', requestId);
  }
  return {
    metadata,
    deadline: new Date(Date.now() + GRPC_DEADLINE_MS),
  };
}

// Typed Resolvers
const resolvers = {
  Query: {
    me: async (_: any, __: any, context: GatewayContext): Promise<UserType> => {
      return new Promise((resolve) => {
        const token = context.token || 'sample-bearer-token';
        authClient.ValidateToken({ token }, (err: any, response: any) => {
          if (err || !response?.is_valid) {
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

    hybridSearch: async (
      _: any,
      { query, workspaceId, topK = 5 }: { query: string; workspaceId: string; topK?: number },
      context: GatewayContext
    ): Promise<SearchResponseResult> => {
      return new Promise((resolve, reject) => {
        const opts = buildGrpcCallOptions(context.requestId);
        searchClient.HybridSearch(
          { query, workspace_id: workspaceId, top_k: topK },
          opts.metadata,
          { deadline: opts.deadline },
          (err: any, response: any) => {
            if (err) return reject(err);
            resolve({
              matches: response.matches.map((m: any) => ({
                chunkId: m.chunk_id,
                score: m.score,
                textSnippet: m.text_snippet,
                documentTitle: m.document_title,
                sourceUrl: m.source_url
              })),
              latencyMs: response.latency_ms
            });
          }
        );
      });
    }
  },

  Mutation: {
    executeAgentWorkflow: async (
      _: any,
      { sessionId, prompt, workspaceId, agentMode = 'STANDARD_RAG' }: { sessionId: string; prompt: string; workspaceId: string; agentMode?: string },
      context: GatewayContext
    ): Promise<ChatChunkResult> => {
      return new Promise((resolve, reject) => {
        const call = aiClient.ExecuteLangGraphWorkflow({
          session_id: sessionId,
          user_id: context.userId || 'user-123',
          prompt,
          workspace_id: workspaceId,
          agent_mode: agentMode
        });

        let accumulatedToken = '';

        call.on('data', (chunk: any) => {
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

        call.on('error', (err: any) => reject(err));
      });
    }
  }
};

// Start Gateway
async function startGateway(): Promise<void> {
  const app = express();
  const httpServer = http.createServer(app);

  const server = new ApolloServer<GatewayContext>({
    typeDefs,
    resolvers,
  });

  await server.start();

  app.get(['/', '/health', '/healthz'], (_req: Request, res: Response) => {
    res.status(200).json({ status: 'ok', service: 'arch-gateway', graphql: '/graphql' });
  });

  app.use(
    '/graphql',
    cors<cors.CorsRequest>(),
    express.json(),
    expressMiddleware(server, {
      context: async ({ req }: { req: Request }): Promise<GatewayContext> => ({
        token: req.headers.authorization ? req.headers.authorization.replace('Bearer ', '') : '',
        userId: (req.headers['x-user-id'] as string) || 'anonymous',
        requestId: (req.headers['x-request-id'] as string) || `req_${Date.now()}`
      }),
    }),
  );

  const PORT = process.env.PORT || 4000;
  httpServer.listen(PORT, () => {
    console.log(`🚀 Apollo TypeScript GraphQL Gateway listening on http://localhost:${PORT}/graphql`);
  });
}

startGateway();
