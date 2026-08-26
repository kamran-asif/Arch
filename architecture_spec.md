# Enterprise AI & RAG Platform Architecture Specifications

## 1. Executive Summary & System Overview

This specification details a scalable, event-driven, microservices-based Enterprise AI Knowledge & RAG Platform. The system enables real-time document sync, vector indexing, multi-agent AI orchestration via LangGraph, low-latency hybrid search, and streaming AI chat capabilities for enterprise teams.

```
                                    Users
                                      │
                                      ▼
                           Next.js + React Frontend
                                      │
                     GraphQL Gateway (Apollo Server)
                                      │
                 ┌────────────────────┼────────────────────┐
                 │                    │                    │
           Auth Service         Search Service      Chat Service
                 │                    │                    │
                 └───────────────┬────┴────────────────────┘
                                 │
                          gRPC Communication
                                 │
      ┌───────────────┬──────────┼──────────────┬──────────────┐
      │               │          │              │              │
Document Service  AI Orchestrator  Analytics  Notification  User Service
                      (LangGraph)
      │               │          │              │
      └───────────────┴──────────┴──────────────┘
                          │
                    Apache Kafka
                          │
 ┌────────────┬───────────────┬──────────────┬──────────────┐
 │            │               │              │
GitHub     Slack          Jira         Google Drive
Webhook    Webhook        Webhook        Webhook
 │            │               │              │
 └────────────┴───────────────┴──────────────┘
                     AWS Lambda
                          │
            Chunking + Embedding Generation
                          │
            ┌─────────────┴─────────────┐
            │                           │
       Qdrant (Vector DB)      PostgreSQL (AWS RDS)
            │                           │
            └─────────────┬─────────────┘
                          │
                      Redis Cache
                          │
                     AWS S3 Storage
                          │
 Docker → GitHub Actions → AWS EC2
                          │
 Prometheus + Grafana
```

---

## 2. API Gateway & Communication Fabric

### 2.1 GraphQL Gateway Schema (Apollo Server)

```graphql
type Query {
  me: User!
  search(query: String!, filters: SearchFilters, limit: Int = 10): SearchResult!
  chatSession(sessionId: ID!): ChatSession
  listDocumentMetadata(workspaceId: ID!): [DocumentMetadata!]!
}

type Mutation {
  createChatSession(title: String, agentMode: AgentMode): ChatSession!
  sendChatMessage(sessionId: ID!, message: String!): ChatMessageDelta!
  triggerDocumentSync(source: IntegrationSource!): SyncJobStatus!
}

type Subscription {
  chatStream(sessionId: ID!): ChatTokenStream!
  syncProgress(jobId: ID!): SyncProgressUpdate!
}

enum AgentMode {
  STANDARD_RAG
  MULTI_STEP_REASONING
  DEEP_RESEARCH
}

type SearchResult {
  matches: [SearchMatch!]!
  totalCount: Int!
  executionTimeMs: Float!
}

type SearchMatch {
  chunkId: ID!
  score: Float!
  textSnippet: String!
  documentTitle: String!
  sourceUrl: String!
}
```

### 2.2 gRPC Protocol Definitions (`ai_service.proto`)

```protobuf
syntax = "proto3";

package enterprise.ai;

option go_package = "github.com/kamran-asif/Arch/proto/v1";

service AIOrchestrator {
  rpc ExecuteLangGraphWorkflow(WorkflowRequest) returns (stream WorkflowResponse);
  rpc GenerateRAGContext(RAGContextRequest) returns (RAGContextResponse);
}

service SearchService {
  rpc HybridSearch(SearchRequest) returns (SearchResponse);
}

message WorkflowRequest {
  string session_id = 1;
  string user_id = 2;
  string prompt = 3;
  repeated string workspace_ids = 4;
  map<string, string> parameters = 5;
}

message WorkflowResponse {
  string node_id = 1;
  string step_type = 2;
  string token_chunk = 3;
  float confidence_score = 4;
  bool is_final = 5;
}

message SearchRequest {
  string query = 1;
  int32 top_k = 2;
  repeated float dense_vector = 3;
  string filter_json = 4;
}

message SearchResponse {
  repeated Match matches = 1;
  int64 latency_us = 2;
}

message Match {
  string chunk_id = 1;
  float similarity = 2;
  string payload_json = 3;
}
```

---

## 3. LangGraph AI Orchestration State Machine

The AI Orchestrator uses **LangGraph** to execute a cyclic state graph for multi-agent RAG:

```
[Start] ──> [Query Intent Classifier] ──> Is RAG Needed?
                                             ├── YES ──> [Qdrant Hybrid Retrieval] ──> [Re-ranker & Context Compression]
                                             └── NO  ──> [Direct LLM Dispatch]               │
                                                                                            ▼
[Final Token Stream] <── [Fact Check & Guardrails] <── [LangChain Tool Execution] <── [Synthesize Answer]
```

---

## 4. Webhooks, Event Streaming & Data Pipeline

### 4.1 Apache Kafka Topics
- `webhook.events.raw`: Ingests payload events from GitHub, Slack, Jira, and Google Drive webhooks.
- `document.ingestion.tasks`: Partitioned topic for document processing tasks dispatched to AWS Lambda.
- `vector.indexing.events`: Notifies Qdrant and Postgres of newly embedded vector chunks.
- `user.activity.audit`: Telemetry stream sent to Analytics Service and Prometheus.

### 4.2 AWS Lambda Chunking & Embedding Worker

```python
import json
import boto3
import requests

qdrant_client = QdrantClient(url="http://qdrant.internal:6333")

def lambda_handler(event, context):
    for record in event['Records']:
        payload = json.loads(record['body'])
        raw_text = payload['text']
        doc_id = payload['doc_id']
        
        # 1. Semantic Chunking (Overlapping Window)
        chunks = semantic_split(raw_text, max_tokens=512, overlap=64)
        
        # 2. Embedding Generation (OpenAI / AWS Bedrock Titan)
        embeddings = generate_embeddings(chunks)
        
        # 3. Upsert to Qdrant & RDS Postgres
        upsert_qdrant_vectors("enterprise_kb", doc_id, chunks, embeddings)
        store_postgres_metadata(doc_id, len(chunks))
        
    return {"status": "SUCCESS", "processed_records": len(event['Records'])}
```

---

## 5. Storage & Caching Layer

### 5.1 Qdrant Vector DB Collection Schema
- **Collection**: `enterprise_knowledge_base`
- **Vector Spec**: `1536` dimensions (Cosine distance), HNSW Index (`m=16`, `ef_construct=100`).
- **Payload Indexing**: `workspace_id` (Keyword), `document_type` (Keyword), `created_at` (Integer timestamp).

### 5.2 PostgreSQL DDL (Core Relational Metadata)

```sql
CREATE TABLE users (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    email VARCHAR(255) UNIQUE NOT NULL,
    organization_id UUID NOT NULL,
    role VARCHAR(50) DEFAULT 'MEMBER',
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE TABLE documents (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    title VARCHAR(512) NOT NULL,
    source_type VARCHAR(50) NOT NULL, -- 'GITHUB', 'SLACK', 'JIRA', 'GDRIVE'
    source_url TEXT NOT NULL,
    s3_uri TEXT NOT NULL,
    chunk_count INT DEFAULT 0,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE TABLE chat_sessions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID REFERENCES users(id),
    title VARCHAR(255) NOT NULL,
    model_name VARCHAR(100) DEFAULT 'gpt-4o',
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);
```

---

## 6. Observability & Infrastructure

- **Prometheus Scrape Targets**: `apollo-gateway:9090`, `grpc-services:9091`, `kafka-exporter:9308`, `qdrant:6333`.
- **Key Metrics**:
  - `grpc_server_handling_seconds_bucket` (p95 / p99 RPC latency)
  - `kafka_consumergroup_lag` (Event processing delay)
  - `qdrant_search_vector_latency_ms` (Vector query speed)
  - `llm_token_generation_rate` (Tokens/sec per session)
