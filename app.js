// Enterprise System Architecture Visualizer & Live Flow Simulator Engine

document.addEventListener('DOMContentLoaded', () => {

  // --- ARCHITECTURE NODES DATA MODEL ---
  const nodes = [
    {
      id: 'users',
      name: 'Users / React Frontend',
      sub: 'Client Devices & React App',
      layer: 'Presentation Layer',
      protocol: 'HTTPS / WSS',
      stack: 'React 18, Next.js 14, TypeScript',
      latency: '2.1 ms',
      scaling: 'Global End-User Clients',
      desc: 'End users submitting questions or uploading documents via Next.js + React frontend portal.',
      code: `const CHAT_SUBSCRIPTION = gql\`
  subscription OnChatToken($sessionId: ID!) {
    chatStream(sessionId: $sessionId) { token confidence }
  }
\`;`,
      x: 330, y: 30, w: 220, h: 55
    },
    {
      id: 'apollo',
      name: 'GraphQL Gateway (Apollo Server)',
      sub: 'Schema Federation & Query Router',
      layer: 'API Gateway',
      protocol: 'GraphQL / HTTP/2',
      stack: 'Apollo Server 4, Node.js 20',
      latency: '8.4 ms',
      scaling: '16 Auto-scaled Containers',
      desc: 'Single entry point performing query validation, authentication, and gRPC routing.',
      code: `const server = new ApolloServer({ schema: federatedSchema });`,
      x: 310, y: 115, w: 260, h: 55
    },

    // Edge Services
    {
      id: 'auth',
      name: 'Auth Service',
      sub: 'OAuth2 / OIDC / JWT',
      layer: 'Edge Microservices',
      protocol: 'gRPC / JSON',
      stack: 'Go, Keycloak, Redis',
      latency: '4.1 ms',
      scaling: '6 Pods',
      desc: 'Handles token issuance, session verification, and tenant validation.',
      code: `rpc ValidateToken(TokenRequest) returns (TokenResponse);`,
      x: 120, y: 200, w: 170, h: 50
    },
    {
      id: 'search',
      name: 'Search Service',
      sub: 'Hybrid BM25 + Dense Search',
      layer: 'Edge Microservices',
      protocol: 'gRPC IPC',
      stack: 'Rust, Qdrant Client, BM25',
      latency: '11.6 ms',
      scaling: '10 Pods',
      desc: 'Routes search queries to Qdrant vector database and Postgres text search.',
      code: `rpc HybridSearch(SearchRequest) returns (SearchResponse);`,
      x: 350, y: 200, w: 180, h: 50
    },
    {
      id: 'chat',
      name: 'Chat Service',
      sub: 'Session & Stream Dispatcher',
      layer: 'Edge Microservices',
      protocol: 'gRPC / WebSocket',
      stack: 'Node.js, Express, Socket.io',
      latency: '9.2 ms',
      scaling: '14 Pods',
      desc: 'Manages chat sessions and streams tokens to the frontend.',
      code: `rpc StreamChat(ChatStreamRequest) returns (stream ChatToken);`,
      x: 590, y: 200, w: 170, h: 50
    },

    // gRPC Fabric Banner
    {
      id: 'grpc-fabric',
      name: '⚡ gRPC Inter-Service Communication Fabric ⚡',
      sub: 'HTTP/2 Multiplexed Binary IPC with Protobuf Contracts',
      layer: 'IPC Backbone',
      protocol: 'gRPC / Protobuf',
      stack: 'Envoy Proxy, gRPC Load Balancers',
      latency: '< 1.2 ms',
      scaling: 'Mesh Topology',
      desc: 'Low-latency binary RPC communication channel.',
      code: `syntax = "proto3";\npackage enterprise.ai;`,
      x: 100, y: 275, w: 680, h: 32,
      isBanner: true
    },

    // Internal Services / LangGraph Multi-Agent Planner
    {
      id: 'doc-service',
      name: 'Document Service',
      sub: 'Upload & S3 Presigned URLs',
      layer: 'Domain Microservices',
      protocol: 'gRPC / Kafka',
      stack: 'Python 3.11, FastAPI, Boto3',
      latency: '15.4 ms',
      scaling: '6 Pods',
      desc: 'Handles document uploads, generating S3 pre-signed URLs, and publishing ingestion events to Kafka.',
      code: `producer.send("document.ingestion.tasks", event_payload)`,
      x: 40, y: 335, w: 165, h: 52
    },
    {
      id: 'ai-orchestrator',
      name: 'LangGraph Planner & Multi-Agent Engine',
      sub: 'Retriever, Search & Reasoning Agents',
      layer: 'Core AI Engine',
      protocol: 'gRPC / LangGraph',
      stack: 'Python 3.11, LangChain, LangGraph',
      latency: '42.8 ms',
      scaling: '12 GPU/CPU Pods',
      desc: 'Executes cyclic graph workflows for LangGraph Planner, Retriever Agent, Search Agent, Reasoning Agent, and Hybrid Reranker.',
      code: `workflow.add_node("planner", langgraph_planner_node)
workflow.add_node("retriever", retriever_agent_node)
workflow.add_node("search", search_agent_node)
workflow.add_node("reasoning", reasoning_agent_node)
workflow.add_node("reranker", hybrid_reranker_node)`,
      x: 230, y: 335, w: 260, h: 58
    },
    {
      id: 'analytics',
      name: 'Analytics Service',
      sub: 'Telemetry & Audit Logs',
      layer: 'Domain Microservices',
      protocol: 'Kafka Consumer',
      stack: 'Go, ClickHouse, Prometheus',
      latency: '3.2 ms',
      scaling: '4 Pods',
      desc: 'Collects user telemetry and model latency breakdowns.',
      code: `type MetricEvent struct { UserID string; Tokens int }`,
      x: 515, y: 335, w: 140, h: 52
    },
    {
      id: 'notification',
      name: 'Notification Service',
      sub: 'Alerts & Webhooks Dispatcher',
      layer: 'Domain Microservices',
      protocol: 'Kafka / WSS',
      stack: 'Node.js, BullMQ, Redis',
      latency: '5.6 ms',
      scaling: '4 Pods',
      desc: 'Dispatches alerts when document ingestion & vector embedding finishes.',
      code: `await dispatchNotification({ type: 'INGEST_COMPLETE' });`,
      x: 675, y: 335, w: 165, h: 52
    },

    // Apache Kafka
    {
      id: 'kafka',
      name: 'Apache Kafka Event Stream',
      sub: 'Ingestion Queue for GitHub, Slack, Jira & Google Drive Webhooks',
      layer: 'Event Streaming Fabric',
      protocol: 'Kafka Binary Protocol',
      stack: 'Kafka 3.6, KRaft',
      latency: '1.8 ms',
      scaling: '3 Broker Cluster',
      desc: 'High-throughput event streaming queue decoupling webhooks and Lambda consumers.',
      code: `Topic: document.ingestion.tasks [Partitions: 12]`,
      x: 100, y: 425, w: 680, h: 45,
      isBanner: true
    },

    // Webhooks Row
    {
      id: 'github-wh',
      name: 'GitHub PR Webhook',
      sub: 'Push & PR Diffs',
      layer: 'External Webhook Sources',
      protocol: 'HTTPS POST',
      stack: 'GitHub API v3',
      latency: '--',
      scaling: 'External Service',
      desc: 'Receives real-time repository commits and PR diffs.',
      code: `POST /api/webhooks/github HTTP/1.1`,
      x: 40, y: 500, w: 150, h: 48
    },
    {
      id: 'slack-wh',
      name: 'Slack Message Webhook',
      sub: 'Channel Sync',
      layer: 'External Webhook Sources',
      protocol: 'HTTPS POST',
      stack: 'Slack Event API',
      latency: '--',
      scaling: 'External Service',
      desc: 'Streams channel conversations into Kafka event queue.',
      code: `POST /api/webhooks/slack HTTP/1.1`,
      x: 210, y: 500, w: 165, h: 48
    },
    {
      id: 'jira-wh',
      name: 'Jira Webhook',
      sub: 'Issue Tickets',
      layer: 'External Webhook Sources',
      protocol: 'HTTPS POST',
      stack: 'Atlassian Jira REST API',
      latency: '--',
      scaling: 'External Service',
      desc: 'Ingests project tickets into the RAG pipeline.',
      code: `POST /api/webhooks/jira HTTP/1.1`,
      x: 395, y: 500, w: 150, h: 48
    },
    {
      id: 'gdrive-wh',
      name: 'Google Drive Webhook',
      sub: 'Doc & PDF Sync',
      layer: 'External Webhook Sources',
      protocol: 'HTTPS Push',
      stack: 'Google Drive API v3',
      latency: '--',
      scaling: 'External Service',
      desc: 'Monitors file changes in designated folders.',
      code: `POST /api/webhooks/gdrive HTTP/1.1`,
      x: 565, y: 500, w: 165, h: 48
    },

    // AWS Lambda Serverless Worker
    {
      id: 'lambda',
      name: 'AWS Lambda Consumer (Extraction + Chunking + Embeddings)',
      sub: 'Text Extraction ➔ Semantic Chunking ➔ HuggingFace/OpenAI Embeddings',
      layer: 'Serverless Data Processing',
      protocol: 'Kafka Event Trigger',
      stack: 'Python 3.11, HuggingFace, OpenAI',
      latency: '120 ms',
      scaling: 'Auto-concurrency (0-1000)',
      desc: 'Extracts raw text, executes semantic chunking, and generates vector embeddings.',
      code: `def lambda_handler(event, context):
    text = extract_text(event)
    chunks = semantic_chunking(text)
    embeddings = generate_openai_embeddings(chunks)
    store_qdrant_and_postgres(chunks, embeddings)`,
      x: 140, y: 580, w: 600, h: 58
    },

    // Data Stores Row
    {
      id: 'qdrant',
      name: 'Qdrant (Vector DB)',
      sub: 'Store Embeddings & Dense HNSW Index',
      layer: 'Data Storage Layer',
      protocol: 'gRPC / HTTP REST',
      stack: 'Qdrant 1.7 (Rust)',
      latency: '3.8 ms',
      scaling: 'Distributed Cluster',
      desc: 'Stores vector embeddings for dense similarity search.',
      code: `qdrant_client.upsert(collection_name="enterprise_kb", points=points)`,
      x: 170, y: 670, w: 250, h: 55
    },
    {
      id: 'postgres',
      name: 'PostgreSQL (RDS)',
      sub: 'Store Metadata & BM25 Sparse Search',
      layer: 'Data Storage Layer',
      protocol: 'PostgreSQL Protocol',
      stack: 'PostgreSQL 16 (AWS RDS Multi-AZ)',
      latency: '2.4 ms',
      scaling: 'Primary + 2 Read Replicas',
      desc: 'Stores relational document metadata, chunks, and tsvector text indexes.',
      code: `INSERT INTO documents (title, s3_uri, chunk_count) VALUES ($1, $2, $3);`,
      x: 460, y: 670, w: 250, h: 55
    },

    // Cache & Object Store Row
    {
      id: 'redis',
      name: 'Redis Cache',
      sub: 'Session Store & Hybrid Search Cache',
      layer: 'Caching Layer',
      protocol: 'RESP3 Protocol',
      stack: 'Redis 7.2 Cluster',
      latency: '0.6 ms',
      scaling: '6 Node Sharded Cluster',
      desc: 'Caches query results and active session state.',
      code: `redis.set(\`cache:\${queryHash}\`, JSON.stringify(results));`,
      x: 320, y: 760, w: 240, h: 50
    },
    {
      id: 's3',
      name: 'AWS S3 Storage',
      sub: 'Raw Document Storage',
      layer: 'Object Storage',
      protocol: 'HTTPS S3 API',
      stack: 'AWS S3 Standard',
      latency: '25 ms',
      scaling: 'Unlimited Cloud Storage',
      desc: 'Stores original uploaded PDFs and markdown files.',
      code: `s3_client.upload_file(file, bucket, key)`,
      x: 320, y: 835, w: 240, h: 48
    }
  ];

  // --- CONNECTING CABLE WIRES ---
  const connections = [
    { from: 'users', to: 'apollo' },
    { from: 'apollo', to: 'auth' },
    { from: 'apollo', to: 'search' },
    { from: 'apollo', to: 'chat' },

    { from: 'auth', to: 'grpc-fabric' },
    { from: 'search', to: 'grpc-fabric' },
    { from: 'chat', to: 'grpc-fabric' },

    { from: 'grpc-fabric', to: 'doc-service' },
    { from: 'grpc-fabric', to: 'ai-orchestrator' },
    { from: 'grpc-fabric', to: 'analytics' },

    { from: 'doc-service', to: 'kafka' },
    { from: 'github-wh', to: 'kafka' },
    { from: 'slack-wh', to: 'kafka' },
    { from: 'jira-wh', to: 'kafka' },
    { from: 'gdrive-wh', to: 'kafka' },

    { from: 'kafka', to: 'lambda' },
    { from: 'kafka', to: 'notification' },

    { from: 'lambda', to: 'qdrant' },
    { from: 'lambda', to: 'postgres' },

    { from: 'qdrant', to: 'redis' },
    { from: 'postgres', to: 'redis' },
    { from: 'redis', to: 's3' }
  ];

  // --- WORKFLOW PATH DEFINITIONS MATCHING THE 2 DIAGRAMS ---
  const workflows = {
    'ingestion-pipeline': ['github-wh', 'slack-wh', 'jira-wh', 'gdrive-wh', 'kafka', 'lambda', 'notification', 'qdrant', 'postgres', 's3'],
    'multi-agent-rag': ['users', 'apollo', 'chat', 'grpc-fabric', 'ai-orchestrator', 'search', 'qdrant', 'postgres', 'redis'],
    'hybrid-search': ['users', 'apollo', 'search', 'grpc-fabric', 'qdrant', 'postgres', 'redis'],
    'telemetry-scrape': ['doc-service', 'ai-orchestrator', 'analytics', 'kafka', 'redis']
  };

  // --- SCHEMAS DEFINITIONS FOR SPECS TAB ---
  const specSnippets = {
    graphql: `type Query {
  me: User!
  search(query: String!, filters: SearchFilters, limit: Int = 10): SearchResult!
  chatSession(sessionId: ID!): ChatSession
}

type Mutation {
  executeAgentWorkflow(
    sessionId: String!
    prompt: String!
    workspaceId: String!
    agentMode: String
  ): ChatResponseChunk!
}`,
    proto: `syntax = "proto3";
package enterprise.ai;

service AIOrchestrator {
  rpc ExecuteLangGraphWorkflow(WorkflowRequest) returns (stream WorkflowResponse);
}`,
    kafka: `{
  "topic": "document.ingestion.tasks",
  "partitions": 12,
  "replication_factor": 3
}`,
    qdrant: `{
  "collection_name": "enterprise_knowledge_base",
  "vectors": { "size": 1536, "distance": "Cosine" }
}`,
    postgres: `CREATE TABLE documents (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    title VARCHAR(512) NOT NULL,
    chunk_count INT DEFAULT 0
);`,
    lambda: `def lambda_handler(event, context):
    chunks = semantic_chunking(text)
    embeddings = generate_openai_embeddings(chunks)
    store_qdrant_and_postgres(chunks, embeddings)`
  };

  // --- RENDER SVG DIAGRAM ---
  const nodesGroup = document.getElementById('nodes-group');
  const connectionsGroup = document.getElementById('connections-group');
  const particlesGroup = document.getElementById('particles-group');

  function renderNodes() {
    nodesGroup.innerHTML = '';
    connectionsGroup.innerHTML = '';

    connections.forEach(conn => {
      const sourceNode = nodes.find(n => n.id === conn.from);
      const targetNode = nodes.find(n => n.id === conn.to);
      if (!sourceNode || !targetNode) return;

      const x1 = sourceNode.x + sourceNode.w / 2;
      const y1 = sourceNode.y + sourceNode.h;
      const x2 = targetNode.x + targetNode.w / 2;
      const y2 = targetNode.y;

      const line = document.createElementNS('http://www.w3.org/2000/svg', 'line');
      line.setAttribute('x1', x1);
      line.setAttribute('y1', y1);
      line.setAttribute('x2', x2);
      line.setAttribute('y2', y2);
      line.setAttribute('class', 'cable-line');
      line.setAttribute('id', `wire-${conn.from}-${conn.to}`);
      connectionsGroup.appendChild(line);
    });

    nodes.forEach(node => {
      const g = document.createElementNS('http://www.w3.org/2000/svg', 'g');
      g.setAttribute('class', `node-card ${node.isBanner ? 'banner-node' : ''}`);
      g.setAttribute('id', `node-${node.id}`);
      g.setAttribute('transform', `translate(${node.x}, ${node.y})`);

      const rect = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
      rect.setAttribute('width', node.w);
      rect.setAttribute('height', node.h);
      rect.setAttribute('class', 'node-rect');
      if (node.isBanner) {
        rect.setAttribute('fill', 'url(#grad-grpc)');
        rect.setAttribute('stroke', '#3b82f6');
      }
      g.appendChild(rect);

      const title = document.createElementNS('http://www.w3.org/2000/svg', 'text');
      title.setAttribute('x', node.w / 2);
      title.setAttribute('y', node.isBanner ? 20 : 22);
      title.setAttribute('text-anchor', 'middle');
      title.setAttribute('class', 'node-title');
      title.textContent = node.name;
      g.appendChild(title);

      if (node.sub && !node.isBanner) {
        const sub = document.createElementNS('http://www.w3.org/2000/svg', 'text');
        sub.setAttribute('x', node.w / 2);
        sub.setAttribute('y', 38);
        sub.setAttribute('text-anchor', 'middle');
        sub.setAttribute('class', 'node-sub');
        sub.textContent = node.sub;
        g.appendChild(sub);
      }

      g.addEventListener('click', () => selectNode(node));
      nodesGroup.appendChild(g);
    });
  }

  const inspector = document.getElementById('node-inspector');
  const btnCloseInspector = document.getElementById('btn-close-inspector');

  function selectNode(node) {
    document.querySelectorAll('.node-card').forEach(n => n.classList.remove('selected'));
    const selectedEl = document.getElementById(`node-${node.id}`);
    if (selectedEl) selectedEl.classList.add('selected');

    document.getElementById('inspector-name').textContent = node.name;
    document.getElementById('inspector-badge').textContent = node.layer.toUpperCase();
    document.getElementById('inspector-layer').textContent = node.layer;
    document.getElementById('inspector-protocol').textContent = node.protocol;
    document.getElementById('inspector-stack').textContent = node.stack;
    document.getElementById('inspector-latency').textContent = node.latency;
    document.getElementById('inspector-scaling').textContent = node.scaling;
    document.getElementById('inspector-desc').textContent = node.desc;
    document.getElementById('inspector-code').textContent = node.code;

    inspector.classList.remove('hidden');
  }

  btnCloseInspector.addEventListener('click', () => {
    inspector.classList.add('hidden');
    document.querySelectorAll('.node-card').forEach(n => n.classList.remove('selected'));
  });

  // --- PARTICLE FLOW SIMULATOR ENGINE ---
  let isSimulating = false;
  let simInterval = null;

  const btnToggleSim = document.getElementById('btn-toggle-sim');
  const btnResetSim = document.getElementById('btn-reset-sim');
  const workflowSelect = document.getElementById('workflow-select');
  const simBtnText = document.getElementById('sim-btn-text');

  btnToggleSim.addEventListener('click', () => {
    if (isSimulating) stopSimulation();
    else startSimulation();
  });

  btnResetSim.addEventListener('click', () => {
    stopSimulation();
    particlesGroup.innerHTML = '';
    document.querySelectorAll('.cable-line').forEach(l => l.classList.remove('active-flow'));
  });

  function startSimulation() {
    isSimulating = true;
    simBtnText.textContent = 'Pause Simulation';
    btnToggleSim.classList.replace('btn-primary', 'btn-secondary');

    const selectedFlow = workflowSelect.value;
    const activeNodes = workflows[selectedFlow] || [];

    document.querySelectorAll('.cable-line').forEach(l => l.classList.remove('active-flow'));
    for (let i = 0; i < activeNodes.length - 1; i++) {
      const wire = document.getElementById(`wire-${activeNodes[i]}-${activeNodes[i+1]}`) ||
                   document.getElementById(`wire-${activeNodes[i+1]}-${activeNodes[i]}`);
      if (wire) wire.classList.add('active-flow');
    }

    simInterval = setInterval(() => {
      spawnParticleStream(activeNodes);
    }, 600);
  }

  function stopSimulation() {
    isSimulating = false;
    simBtnText.textContent = 'Start Simulation';
    btnToggleSim.classList.replace('btn-secondary', 'btn-primary');
    clearInterval(simInterval);
  }

  function spawnParticleStream(nodePath) {
    if (nodePath.length < 2) return;

    for (let i = 0; i < nodePath.length - 1; i++) {
      const startNode = nodes.find(n => n.id === nodePath[i]);
      const endNode = nodes.find(n => n.id === nodePath[i+1]);
      if (!startNode || !endNode) continue;

      const p = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
      p.setAttribute('r', '4');
      p.setAttribute('class', 'flow-particle');

      const x1 = startNode.x + startNode.w / 2;
      const y1 = startNode.y + startNode.h / 2;
      const x2 = endNode.x + endNode.w / 2;
      const y2 = endNode.y + endNode.h / 2;

      p.setAttribute('cx', x1);
      p.setAttribute('cy', y1);
      particlesGroup.appendChild(p);

      const startTime = performance.now();
      const duration = 1200;

      function animateParticle(now) {
        const elapsed = now - startTime;
        const progress = Math.min(elapsed / duration, 1);

        const currentX = x1 + (x2 - x1) * progress;
        const currentY = y1 + (y2 - y1) * progress;

        p.setAttribute('cx', currentX);
        p.setAttribute('cy', currentY);

        if (progress < 1) {
          requestAnimationFrame(animateParticle);
        } else {
          p.remove();
        }
      }

      setTimeout(() => {
        requestAnimationFrame(animateParticle);
      }, i * 150);
    }
  }

  // --- TICKER SIMULATOR ---
  setInterval(() => {
    const qps = Math.floor(1400 + Math.random() * 200);
    const latency = (16.5 + Math.random() * 4).toFixed(1);
    const kafkaLag = Math.floor(10 + Math.random() * 15);
    const qdrantP95 = (3.8 + Math.random() * 1.2).toFixed(1);

    document.getElementById('metric-qps').textContent = `${qps.toLocaleString()} req/s`;
    document.getElementById('metric-latency').textContent = `${latency} ms`;
    document.getElementById('metric-kafka').textContent = `${kafkaLag * 25} msgs/s`;
    document.getElementById('metric-qdrant').textContent = `${qdrantP95} ms`;
  }, 2500);

  // --- TAB NAVIGATION MANAGER ---
  const navTabs = document.querySelectorAll('.nav-tab');
  const tabPages = document.querySelectorAll('.tab-page');

  navTabs.forEach(tab => {
    tab.addEventListener('click', () => {
      const targetTab = tab.getAttribute('data-tab');
      navTabs.forEach(t => t.classList.remove('active'));
      tabPages.forEach(p => p.classList.remove('active'));

      tab.classList.add('active');
      document.getElementById(`tab-${targetTab}`).classList.add('active');
    });
  });

  const specBtns = document.querySelectorAll('.spec-btn');
  const specTitle = document.getElementById('spec-title');
  const specCodeDisplay = document.getElementById('spec-code-display');

  specBtns.forEach(btn => {
    btn.addEventListener('click', () => {
      specBtns.forEach(b => b.classList.remove('active'));
      btn.classList.add('active');

      const specKey = btn.getAttribute('data-spec');
      specTitle.textContent = btn.textContent;
      specCodeDisplay.textContent = specSnippets[specKey] || '// Schema unavailable';
    });
  });

  renderNodes();
  specCodeDisplay.textContent = specSnippets['graphql'];

});
