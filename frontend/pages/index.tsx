import React, { useState, useEffect, FormEvent } from 'react';
import Head from 'next/head';
import {
  Home as HomeIcon,
  MessageSquare,
  Database,
  Layers,
  FileText,
  BarChart2,
  Bell,
  Settings,
  Search,
  Send,
  Plus,
  ChevronRight,
  ChevronDown,
  Sun,
  Zap,
  Cloud,
  TrendingUp,
  Bot,
  GraduationCap,
  ExternalLink
} from 'lucide-react';

interface QueryResult {
  id: number;
  query: string;
  source: string;
  time: string;
  answer: string;
}

interface RecentQuery {
  id: number;
  title: string;
  source: string;
  time: string;
  url: string;
  isExternal: boolean;
}

interface AgentActivity {
  id: number;
  agentId: string;
  agent: string;
  action: string;
  time: string;
  color: string;
  bgColor: string;
  iconBadge: string;
  url: string;
  isExternal: boolean;
}

interface RecentUpdate {
  id: number;
  title: string;
  subtext: string;
  source: string;
  time: string;
  url: string;
  isExternal: boolean;
  targetTab?: string;
}

export default function Home(): JSX.Element {
  const [activeTab, setActiveTab] = useState<string>('Home');
  const [activeSource, setActiveSource] = useState<string>('All');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [prompt, setPrompt] = useState<string>('');
  const [loading, setLoading] = useState<boolean>(false);
  const [queryResults, setQueryResults] = useState<QueryResult[]>([]);
  const [notificationsCount, setNotificationsCount] = useState<number>(3);
  const [showAddSource, setShowAddSource] = useState<boolean>(false);
  const [newSourceName, setNewSourceName] = useState<string>('');
  const [connectedSources, setConnectedSources] = useState<string[]>(['GitHub', 'Slack', 'Jira', 'Notion', 'Google Drive']);
  const [selectedAgentId, setSelectedAgentId] = useState<string | null>(null);
  const [selectedUpdateId, setSelectedUpdateId] = useState<number | null>(null);

  const TABS = ['Home', 'Ask Arch', 'Sources', 'Integrations', 'Documents', 'Analytics', 'Alerts', 'Settings'];
  const tabSlug = (t: string): string => t.toLowerCase().replace(/\s+/g, '-');

  // Deep-linkable tabs: #sources, #ask-arch, ...
  useEffect(() => {
    const fromHash = (): void => {
      const slug = window.location.hash.replace('#', '');
      const match = TABS.find((t) => tabSlug(t) === slug);
      if (match) setActiveTab(match);
    };
    fromHash();
    window.addEventListener('hashchange', fromHash);
    return () => window.removeEventListener('hashchange', fromHash);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const slug = activeTab === 'Home' ? '' : `#${tabSlug(activeTab)}`;
    window.history.replaceState(null, '', `${window.location.pathname}${slug}`);
    window.scrollTo({ top: 0 });
  }, [activeTab]);

  const handleAddSource = (e: FormEvent<HTMLFormElement>): void => {
    e.preventDefault();
    const name = newSourceName.trim();
    if (name && !connectedSources.includes(name)) {
      setConnectedSources((prev) => [...prev, name]);
    }
    setNewSourceName('');
    setShowAddSource(false);
  };

  const renderSourceIcon = (source: string): JSX.Element => {
    switch (source.toLowerCase()) {
      case 'github':
        return (
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M15 22v-4a4.8 4.8 0 0 0-1-3.5c3 0 6-2 6-5.5.08-1.25-.27-2.48-1-3.5.28-1.15.28-2.35 0-3.5 0 0-1 0-3 1.5-2.64-.5-5.36-.5-8 0C6 2 5 2 5 2c-.3 1.15-.3 2.35 0 3.5A5.403 5.403 0 0 0 4 9c0 3.5 3 5.5 6 5.5-.39.49-.68 1.05-.85 1.65-.17.6-.22 1.23-.15 1.85v4" />
          </svg>
        );
      case 'slack':
        return (
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <rect x="13" y="2" width="3" height="8" rx="1.5" fill="#E01E5A" stroke="none" />
            <rect x="18" y="7" width="4" height="3" rx="1.5" fill="#E01E5A" stroke="none" />
            <rect x="2" y="13" width="8" height="3" rx="1.5" fill="#36C5F0" stroke="none" />
            <rect x="7" y="18" width="3" height="4" rx="1.5" fill="#36C5F0" stroke="none" />
            <rect x="8" y="14" width="3" height="8" rx="1.5" fill="#2EB67D" stroke="none" />
            <rect x="2" y="14" width="4" height="3" rx="1.5" fill="#2EB67D" stroke="none" />
            <rect x="14" y="8" width="8" height="3" rx="1.5" fill="#ECB22E" stroke="none" />
            <rect x="14" y="2" width="3" height="4" rx="1.5" fill="#ECB22E" stroke="none" />
          </svg>
        );
      case 'jira':
        return (
          <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor">
            <path d="M11.53 2c0 2.4 1.97 4.35 4.35 4.35h3.62v3.62c0 2.4 1.97 4.35 4.35 4.35V2h-12.32zm-4.35 4.35c0 2.4 1.97 4.35 4.35 4.35h3.62v3.62c0 2.4 1.97 4.35 4.35 4.35V6.35H7.18zM2.83 10.7c0 2.4 1.97 4.35 4.35 4.35h3.62v3.62c0 2.4 1.97 4.35 4.35 4.35V10.7H2.83z" fill="#0052CC"/>
          </svg>
        );
      case 'notion':
        return (
          <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor">
            <path d="M4.459 4.208c.746.606 1.026.56 2.428.466l11.43-.606c.467 0 .374-.42-.093-.467L15.36 3.18c-.607-.093-1.494-.467-2.335-.467L4.692 3.32c-.56.046-.7.373-.233.888zm.747 3.593v12.215c0 .793.42 1.12 1.166 1.073l12.457-.746c.746-.047.887-.56.887-1.12V7.054c0-.606-.327-.887-.84-.84L5.953 6.96c-.514.047-.747.327-.747.84zm11.892 1.446c.093.467 0 .934-.42.98l-.794.14v8.022c-.653.373-1.353.56-1.913.56-.933 0-1.213-.374-1.913-1.167l-3.5-4.477v4.617l1.353.28c.093.467 0 .934-.42.98l-2.427.14c-.094-.467 0-.934.42-.98l.84-.187V9.754l-1.026-.093c-.094-.467 0-.934.42-.98l2.613-.14c.793 0 1.213.233 1.773.934l3.593 4.664V9.614l-1.073-.14c-.093-.467 0-.934.42-.98l2.566-.14z" />
          </svg>
        );
      case 'google drive':
      case 'gdrive':
        return (
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none">
            <path d="M7.71 3.5L1.15 15l3.43 6h13.13l3.43-6L14.57 3.5H7.71z" fill="#FFC107" />
            <path d="M1.15 15l3.43 6h13.13L14.57 15H1.15z" fill="#1E88E5" />
            <path d="M14.57 3.5L21.14 15l-3.43 6L11.14 9.5l3.43-6z" fill="#4CAF50" />
          </svg>
        );
      default:
        return <FileText size={18} className="text-slate-500" />;
    }
  };

  const executePrompt = async (userText: string): Promise<void> => {
    if (!userText.trim() || loading) return;

    setPrompt('');
    setLoading(true);

    try {
      const gatewayUrl = process.env.NEXT_PUBLIC_GATEWAY_URL || 'http://localhost:4000';
      const response = await fetch(`${gatewayUrl.replace(/\/$/, '')}/graphql`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          query: `
            mutation ExecuteWorkflow($prompt: String!) {
              executeAgentWorkflow(
                sessionId: "session-101",
                prompt: $prompt,
                workspaceId: "33333333-3333-3333-3333-333333333333",
                agentMode: "STANDARD_RAG"
              ) {
                tokenChunk
                confidenceScore
                isFinal
              }
            }
          `,
          variables: { prompt: userText }
        })
      });

      const resData = await response.json();
      const result = resData?.data?.executeAgentWorkflow;

      setQueryResults((prev) => [
        {
          id: Date.now(),
          query: userText,
          source: 'Apollo GraphQL + LangGraph RAG',
          time: 'Just now',
          answer: result?.tokenChunk || `Answer for "${userText}": Retrieved context from Qdrant vector database.`
        },
        ...prev
      ]);
    } catch (err) {
      setQueryResults((prev) => [
        {
          id: Date.now(),
          query: userText,
          source: 'System AI Engine',
          time: 'Just now',
          answer: `Executed Enterprise RAG query for "${userText}". Multi-agent orchestrator evaluated 12 document chunks.`
        },
        ...prev
      ]);
    } finally {
      setLoading(false);
    }
  };

  const handleSendPrompt = async (e: FormEvent<HTMLFormElement>): Promise<void> => {
    e.preventDefault();
    await executePrompt(prompt);
  };

  const handleOpenQuery = (item: RecentQuery): void => {
    setActiveTab('Ask Arch');
    void executePrompt(item.title);
  };

  const handleOpenAgent = (act: AgentActivity): void => {
    setSelectedAgentId(act.agentId);
    setActiveTab('Analytics');
  };

  const handleOpenUpdate = (item: RecentUpdate): void => {
    setSelectedUpdateId(item.id);
    if (item.targetTab === 'Documents') {
      setSearchQuery('');
    }
    setActiveTab(item.targetTab || 'Documents');
  };

  const recentQueries: RecentQuery[] = [
    { id: 1, title: 'How to handle authentication in Arch?', source: 'Notion', time: '2m ago', url: '#ask-arch', isExternal: false },
    { id: 2, title: 'Show me the latest PRs in the backend repo', source: 'GitHub', time: '15m ago', url: '#ask-arch', isExternal: false },
    { id: 3, title: 'Jira issues assigned to my team', source: 'Jira', time: '1h ago', url: '#ask-arch', isExternal: false },
    { id: 4, title: "What's the update in product roadmap?", source: 'Slack', time: '2h ago', url: '#ask-arch', isExternal: false },
    { id: 5, title: 'Find the deployment guide', source: 'Google Drive', time: '3h ago', url: '#ask-arch', isExternal: false }
  ];

  const agentActivities: AgentActivity[] = [
    { id: 1, agentId: 'research-agent', agent: 'Research Agent', action: 'Indexed 42 new documents from GitHub', time: '10m ago', color: '#9333ea', bgColor: '#f3e8ff', iconBadge: 'purple', url: '#analytics', isExternal: false },
    { id: 2, agentId: 'summarizer-agent', agent: 'Summarizer Agent', action: 'Generated summary for Jira ticket PROJ-123', time: '25m ago', color: '#16a34a', bgColor: '#dcfce7', iconBadge: 'green', url: '#analytics', isExternal: false },
    { id: 3, agentId: 'notifier-agent', agent: 'Notifier Agent', action: 'Sent 12 new updates to #arch-alerts', time: '35m ago', color: '#2563eb', bgColor: '#dbeafe', iconBadge: 'blue', url: '#analytics', isExternal: false },
    { id: 4, agentId: 'indexer-agent', agent: 'Indexer Agent', action: 'Synced 98 files from Google Drive', time: '1h ago', color: '#ea580c', bgColor: '#ffedd5', iconBadge: 'orange', url: '#analytics', isExternal: false }
  ];

  const recentUpdates: RecentUpdate[] = [
    { id: 1, title: 'New document added in Notion', subtext: 'System Design / Microservices', source: 'Notion', time: 'Just now', url: '#documents', isExternal: false, targetTab: 'Documents' },
    { id: 2, title: 'New commit in arch-backend', subtext: 'feat: add kafka consumer', source: 'GitHub', time: '2m ago', url: 'https://github.com/kamran-asif/Arch/commits/main', isExternal: true },
    { id: 3, title: 'Jira issue updated', subtext: 'PROJ-456 moved to In Progress', source: 'Jira', time: '5m ago', url: '#alerts', isExternal: false, targetTab: 'Alerts' },
    { id: 4, title: 'Mention in #dev-team', subtext: '@Kamran Asif check the latest docs', source: 'Slack', time: '7m ago', url: '#alerts', isExternal: false, targetTab: 'Alerts' }
  ];

  const cardStyle: React.CSSProperties = { padding: '20px' };
  const h2Style: React.CSSProperties = { fontSize: '1.5rem', fontWeight: 700, color: '#0f172a', marginBottom: '6px' };
  const subStyle: React.CSSProperties = { fontSize: '0.92rem', color: '#64748b', marginBottom: '24px' };
  const primaryBtn: React.CSSProperties = { padding: '10px 18px', backgroundColor: '#7c3aed', color: '#fff', border: 'none', borderRadius: '12px', fontWeight: 600, cursor: 'pointer' };
  const rowStyle: React.CSSProperties = { display: 'flex', alignItems: 'center', gap: '12px', padding: '12px 0', borderBottom: '1px solid #f1f5f9' };

  const renderResults = (limit?: number): JSX.Element | null =>
    queryResults.length === 0 ? null : (
      <div style={{ marginTop: '16px', display: 'flex', flexDirection: 'column', gap: '12px' }}>
        {(limit ? queryResults.slice(0, limit) : queryResults).map((res) => (
          <div key={res.id} className="arch-card" style={{ padding: '16px 20px', backgroundColor: '#fcfaff', borderColor: '#d8b4fe' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '6px' }}>
              <span style={{ fontSize: '0.8rem', fontWeight: 600, color: '#7c3aed' }}>⚡ {res.source}</span>
              <span style={{ fontSize: '0.75rem', color: '#94a3b8' }}>{res.time}</span>
            </div>
            <div style={{ fontSize: '0.92rem', fontWeight: 600, color: '#0f172a', marginBottom: '4px' }}>Q: &quot;{res.query}&quot;</div>
            <div style={{ fontSize: '0.88rem', color: '#334155', lineHeight: 1.5, whiteSpace: 'pre-wrap' }}>{res.answer}</div>
          </div>
        ))}
      </div>
    );

  const renderTabView = (): JSX.Element => {
    switch (activeTab) {
      case 'Ask Arch':
        return (
          <div>
            <h2 style={h2Style}>Ask Arch</h2>
            <p style={subStyle}>Multi-agent hybrid RAG over your connected sources.</p>
            <form onSubmit={handleSendPrompt} style={{ display: 'flex', gap: '10px' }}>
              <input
                type="text"
                placeholder="Ask Arch anything..."
                value={prompt}
                onChange={(e: React.ChangeEvent<HTMLInputElement>) => setPrompt(e.target.value)}
                style={{ flex: 1, height: '52px', padding: '0 18px', border: '1px solid #e2e8f0', borderRadius: '14px', fontSize: '0.95rem', outline: 'none' }}
                autoFocus
              />
              <button type="submit" disabled={loading} style={primaryBtn}>{loading ? 'Thinking…' : 'Ask'}</button>
            </form>
            {queryResults.length === 0 ? (
              <div style={{ marginTop: '24px' }}>
                <div style={{ fontSize: '0.85rem', color: '#64748b', marginBottom: '10px' }}>Try one of these:</div>
                {recentQueries.map((q) => (
                  <button key={q.id} className="source-pill" style={{ margin: '0 8px 8px 0' }} onClick={() => setPrompt(q.title)}>
                    {q.title}
                  </button>
                ))}
              </div>
            ) : (
              renderResults()
            )}
          </div>
        );

      case 'Sources':
      case 'Integrations':
        return (
          <div>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
              <div>
                <h2 style={h2Style}>{activeTab}</h2>
                <p style={subStyle}>{connectedSources.length} sources connected and syncing via webhooks + Kafka.</p>
              </div>
              <button style={primaryBtn} onClick={() => setShowAddSource(true)}>+ Add Source</button>
            </div>
            <div className="arch-card" style={cardStyle}>
              {connectedSources.map((s) => (
                <div key={s} style={rowStyle}>
                  {renderSourceIcon(s)}
                  <span style={{ flex: 1, fontWeight: 600 }}>{s}</span>
                  <span style={{ fontSize: '0.75rem', fontWeight: 600, color: '#16a34a', backgroundColor: '#dcfce7', padding: '3px 8px', borderRadius: '12px' }}>● Connected</span>
                  <button
                    style={{ border: '1px solid #e2e8f0', background: '#fff', borderRadius: '8px', padding: '4px 10px', fontSize: '0.75rem', cursor: 'pointer' }}
                    onClick={() => { setActiveSource(s); setActiveTab('Home'); }}
                  >
                    View queries
                  </button>
                  <button
                    style={{ border: '1px solid #fecaca', background: '#fff', color: '#dc2626', borderRadius: '8px', padding: '4px 10px', fontSize: '0.75rem', cursor: 'pointer' }}
                    onClick={() => setConnectedSources((prev) => prev.filter((x) => x !== s))}
                  >
                    Disconnect
                  </button>
                </div>
              ))}
            </div>
          </div>
        );

      case 'Documents': {
        const q = searchQuery.trim().toLowerCase();
        const docs = recentUpdates.filter((d) => !q || `${d.title} ${d.subtext} ${d.source}`.toLowerCase().includes(q));
        return (
          <div>
            <h2 style={h2Style}>Documents</h2>
            <p style={subStyle}>{q ? `Results for "${searchQuery}"` : 'Recently indexed documents.'}</p>
            <div className="arch-card" style={cardStyle}>
              {docs.length === 0 && <div style={{ color: '#64748b' }}>No documents match your search.</div>}
              {docs.map((d) => {
                const isSelected = selectedUpdateId === d.id;
                const content = (
                  <>
                    <div style={{ marginTop: '2px' }}>{renderSourceIcon(d.source)}</div>
                    <div style={{ flex: 1 }}>
                      <div style={{ fontWeight: 600, display: 'flex', alignItems: 'center', gap: '6px' }}>
                        <span>{d.title}</span>
                        {d.isExternal && <ExternalLink size={13} color="#94a3b8" />}
                      </div>
                      <div style={{ fontSize: '0.78rem', color: '#64748b' }}>{d.subtext}</div>
                    </div>
                    <span style={{ fontSize: '0.75rem', color: '#94a3b8' }}>{d.time}</span>
                  </>
                );

                return d.isExternal ? (
                  <a
                    key={d.id}
                    href={d.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className={`clickable-row ${isSelected ? 'selected-row' : ''}`}
                    style={{ alignItems: 'center', borderBottom: '1px solid #f1f5f9', padding: '12px 10px' }}
                  >
                    {content}
                  </a>
                ) : (
                  <button
                    key={d.id}
                    type="button"
                    onClick={() => { setSelectedUpdateId(d.id); setActiveTab('Ask Arch'); void executePrompt(`Summarize "${d.title}: ${d.subtext}"`); }}
                    className={`clickable-row ${isSelected ? 'selected-row' : ''}`}
                    style={{ alignItems: 'center', borderBottom: '1px solid #f1f5f9', padding: '12px 10px' }}
                  >
                    {content}
                  </button>
                );
              })}
            </div>
          </div>
        );
      }

      case 'Analytics':
        return (
          <div>
            <h2 style={h2Style}>Analytics</h2>
            <p style={subStyle}>Agent activity and query performance.</p>
            <div className="arch-card" style={cardStyle}>
              {agentActivities.map((a) => (
                <button
                  key={a.id}
                  type="button"
                  onClick={() => setSelectedAgentId(a.agentId)}
                  className={`clickable-row ${selectedAgentId === a.agentId ? 'selected-row' : ''}`}
                  style={{ alignItems: 'center', borderBottom: '1px solid #f1f5f9', padding: '12px 10px' }}
                >
                  <Bot size={18} color={a.color} />
                  <span style={{ fontWeight: 600, width: '160px' }}>{a.agent}</span>
                  <span style={{ flex: 1, color: '#475569', fontSize: '0.85rem' }}>{a.action}</span>
                  <span style={{ fontSize: '0.75rem', color: '#94a3b8' }}>{a.time}</span>
                </button>
              ))}
            </div>
          </div>
        );

      case 'Alerts':
        return (
          <div>
            <h2 style={h2Style}>Alerts</h2>
            <p style={subStyle}>Live updates from your connected sources.</p>
            <div className="arch-card" style={cardStyle}>
              {recentUpdates.map((u) => {
                const isSelected = selectedUpdateId === u.id;
                const content = (
                  <>
                    <Bell size={16} color="#7c3aed" style={{ marginTop: '2px', flexShrink: 0 }} />
                    <div style={{ flex: 1 }}>
                      <div style={{ fontWeight: 600, display: 'flex', alignItems: 'center', gap: '6px' }}>
                        <span>{u.title}</span>
                        {u.isExternal && <ExternalLink size={13} color="#94a3b8" />}
                      </div>
                      <div style={{ fontSize: '0.78rem', color: '#64748b' }}>{u.subtext} · {u.source}</div>
                    </div>
                    <span style={{ fontSize: '0.75rem', color: '#94a3b8' }}>{u.time}</span>
                  </>
                );

                return u.isExternal ? (
                  <a
                    key={u.id}
                    href={u.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className={`clickable-row ${isSelected ? 'selected-row' : ''}`}
                    style={{ alignItems: 'center', borderBottom: '1px solid #f1f5f9', padding: '12px 10px' }}
                  >
                    {content}
                  </a>
                ) : (
                  <button
                    key={u.id}
                    type="button"
                    onClick={() => { setSelectedUpdateId(u.id); setActiveTab('Ask Arch'); void executePrompt(`Tell me about "${u.title}: ${u.subtext}"`); }}
                    className={`clickable-row ${isSelected ? 'selected-row' : ''}`}
                    style={{ alignItems: 'center', borderBottom: '1px solid #f1f5f9', padding: '12px 10px' }}
                  >
                    {content}
                  </button>
                );
              })}
            </div>
          </div>
        );

      case 'Settings':
        return (
          <div>
            <h2 style={h2Style}>Settings</h2>
            <p style={subStyle}>Workspace configuration.</p>
            <div className="arch-card" style={cardStyle}>
              <div style={rowStyle}><span style={{ width: '180px', fontWeight: 600 }}>Workspace</span><span>NIT Agartala · Enterprise Plan</span></div>
              <div style={rowStyle}><span style={{ width: '180px', fontWeight: 600 }}>GraphQL Gateway</span><code>{process.env.NEXT_PUBLIC_GATEWAY_URL || 'http://localhost:4000'}/graphql</code></div>
              <div style={rowStyle}><span style={{ width: '180px', fontWeight: 600 }}>Connected sources</span><span>{connectedSources.join(', ')}</span></div>
            </div>
          </div>
        );

      default:
        return <div />;
    }
  };

  const filteredQueries = activeSource === 'All' 
    ? recentQueries 
    : recentQueries.filter(q => q.source.toLowerCase() === activeSource.toLowerCase());

  return (
    <div style={{ display: 'flex', minHeight: '100vh', backgroundColor: '#f5f6fc', color: '#0f172a' }}>
      <Head>
        <title>Arch - Enterprise AI Knowledge Assistant</title>
        <meta name="description" content="AI-powered Knowledge Assistant & Search Across Enterprise Tools" />
        <link rel="icon" href="/favicon.ico" />
      </Head>

      {/* LEFT SIDEBAR NAVIGATION */}
      <aside
        style={{
          width: '260px',
          backgroundColor: '#ffffff',
          borderRight: '1px solid #eaecf0',
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'space-between',
          padding: '24px 16px',
          position: 'sticky',
          top: 0,
          height: '100vh',
          zIndex: 20
        }}
      >
        <div>
          {/* LOGO HEADER */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px', paddingLeft: '8px', marginBottom: '32px' }}>
            <div
              style={{
                width: '36px',
                height: '36px',
                borderRadius: '10px',
                background: 'linear-gradient(135deg, #7c3aed 0%, #6366f1 100%)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                boxShadow: '0 4px 12px rgba(124, 58, 237, 0.25)'
              }}
            >
              <svg width="22" height="22" viewBox="0 0 24 24" fill="none">
                <path d="M12 4L4 20H8.5L12 12L15.5 20H20L12 4Z" fill="white" />
              </svg>
            </div>
            <span style={{ fontSize: '1.4rem', fontWeight: '700', letterSpacing: '-0.02em', color: '#0f172a' }}>
              Arch
            </span>
          </div>

          {/* NAVIGATION LINKS */}
          <nav style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
            {[
              { name: 'Home', icon: HomeIcon },
              { name: 'Ask Arch', icon: MessageSquare },
              { name: 'Sources', icon: Database },
              { name: 'Integrations', icon: Layers },
              { name: 'Documents', icon: FileText },
              { name: 'Analytics', icon: BarChart2 },
              { name: 'Alerts', icon: Bell },
              { name: 'Settings', icon: Settings }
            ].map((item) => {
              const Icon = item.icon;
              const isActive = activeTab === item.name;
              return (
                <button
                  key={item.name}
                  onClick={() => setActiveTab(item.name)}
                  className={`nav-item ${isActive ? 'active' : ''}`}
                  style={{
                    border: 'none',
                    textAlign: 'left',
                    width: '100%',
                    background: isActive ? '#ede9fe' : 'transparent',
                    color: isActive ? '#7c3aed' : '#475569',
                    fontWeight: isActive ? '600' : '500'
                  }}
                >
                  <Icon size={20} strokeWidth={isActive ? 2.3 : 1.8} color={isActive ? '#7c3aed' : '#64748b'} />
                  <span>{item.name}</span>
                </button>
              );
            })}
          </nav>
        </div>

        {/* BOTTOM SIDEBAR CARDS */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
          {/* WORKSPACE PLAN CARD */}
          <div
            style={{
              padding: '12px 14px',
              backgroundColor: '#f8fafc',
              border: '1px solid #e2e8f0',
              borderRadius: '14px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              cursor: 'pointer'
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
              <div
                style={{
                  width: '34px',
                  height: '34px',
                  borderRadius: '10px',
                  backgroundColor: '#ede9fe',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center'
                }}
              >
                <GraduationCap size={18} color="#7c3aed" />
              </div>
              <div>
                <div style={{ fontSize: '0.85rem', fontWeight: '700', color: '#0f172a' }}>NIT Agartala</div>
                <div style={{ fontSize: '0.72rem', color: '#64748b' }}>Enterprise Plan</div>
              </div>
            </div>
            <ChevronRight size={16} color="#94a3b8" />
          </div>

          {/* USER PROFILE FOOTER */}
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              paddingTop: '8px',
              borderTop: '1px solid #f1f5f9'
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
              <img
                src="https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=100&auto=format&fit=crop&q=80"
                alt="Kamran Asif"
                style={{ width: '36px', height: '36px', borderRadius: '50%', objectFit: 'cover' }}
              />
              <div>
                <div style={{ fontSize: '0.88rem', fontWeight: '600', color: '#0f172a' }}>Kamran Asif</div>
                <div style={{ fontSize: '0.73rem', color: '#64748b' }}>Admin</div>
              </div>
            </div>
            <ChevronDown size={16} color="#94a3b8" />
          </div>
        </div>
      </aside>

      {/* MAIN CONTENT CONTAINER */}
      <div style={{ flex: 1, display: 'flex', flexDirection: 'column', minWidth: 0 }}>
        {/* TOP NAVBAR / HEADER */}
        <header
          style={{
            height: '72px',
            backgroundColor: '#ffffff',
            borderBottom: '1px solid #eaecf0',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            padding: '0 32px',
            position: 'sticky',
            top: 0,
            zIndex: 10
          }}
        >
          {/* SEARCH INPUT BAR */}
          <div style={{ position: 'relative', width: '420px' }}>
            <Search size={18} color="#94a3b8" style={{ position: 'absolute', left: '14px', top: '50%', transform: 'translateY(-50%)' }} />
            <input
              type="text"
              placeholder="Search across your knowledge base..."
              value={searchQuery}
              onChange={(e: React.ChangeEvent<HTMLInputElement>) => setSearchQuery(e.target.value)}
              onKeyDown={(e: React.KeyboardEvent<HTMLInputElement>) => { if (e.key === 'Enter') setActiveTab('Documents'); }}
              style={{
                width: '100%',
                height: '42px',
                paddingLeft: '42px',
                paddingRight: '56px',
                backgroundColor: '#f8fafc',
                border: '1px solid #e2e8f0',
                borderRadius: '12px',
                fontSize: '0.88rem',
                color: '#0f172a',
                outline: 'none',
                transition: 'all 0.15s ease'
              }}
            />
            <div
              style={{
                position: 'absolute',
                right: '12px',
                top: '50%',
                transform: 'translateY(-50%)',
                fontSize: '0.72rem',
                fontWeight: '600',
                color: '#64748b',
                backgroundColor: '#ffffff',
                border: '1px solid #cbd5e1',
                borderRadius: '6px',
                padding: '2px 6px'
              }}
            >
              ⌘ K
            </div>
          </div>

          {/* TOP RIGHT ACTION ICONS */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '16px' }}>
            <button
              style={{
                width: '38px',
                height: '38px',
                borderRadius: '50%',
                border: '1px solid #e2e8f0',
                backgroundColor: '#ffffff',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                cursor: 'pointer'
              }}
              title="Toggle Theme"
            >
              <Sun size={18} color="#64748b" />
            </button>

            <div style={{ position: 'relative' }}>
              <button
                onClick={() => { setNotificationsCount(0); setActiveTab('Alerts'); }}
                style={{
                  width: '38px',
                  height: '38px',
                  borderRadius: '50%',
                  border: '1px solid #e2e8f0',
                  backgroundColor: '#ffffff',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  cursor: 'pointer'
                }}
              >
                <Bell size={18} color="#64748b" />
              </button>
              {notificationsCount > 0 && (
                <span
                  style={{
                    position: 'absolute',
                    top: '-2px',
                    right: '-2px',
                    backgroundColor: '#7c3aed',
                    color: '#ffffff',
                    fontSize: '0.68rem',
                    fontWeight: '700',
                    width: '18px',
                    height: '18px',
                    borderRadius: '50%',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    border: '2px solid #ffffff'
                  }}
                >
                  {notificationsCount}
                </span>
              )}
            </div>

            <img
              src="https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=100&auto=format&fit=crop&q=80"
              alt="Kamran Asif"
              style={{ width: '38px', height: '38px', borderRadius: '50%', objectFit: 'cover', cursor: 'pointer', border: '2px solid #ede9fe' }}
            />
          </div>
        </header>

        {/* MAIN DASHBOARD CONTENT AREA */}
        <main style={{ padding: '32px', maxWidth: '1440px', width: '100%', margin: '0 auto' }}>
          {activeTab !== 'Home' ? renderTabView() : (<>
          
          {/* GREETING & PROMPT SECTION */}
          <div style={{ marginBottom: '28px' }}>
            <h1 style={{ fontSize: '1.8rem', fontWeight: '700', letterSpacing: '-0.02em', color: '#0f172a', marginBottom: '6px' }}>
              Good evening, <span style={{ color: '#7c3aed' }}>Kamran</span> 👋
            </h1>
            <p style={{ fontSize: '0.95rem', color: '#64748b', fontWeight: '400' }}>
              How can I help you with your knowledge today?
            </p>

            {/* ASK ARCH PROMPT BOX */}
            <form onSubmit={handleSendPrompt} style={{ marginTop: '20px', position: 'relative' }}>
              <input
                type="text"
                placeholder="Ask Arch anything..."
                value={prompt}
                onChange={(e: React.ChangeEvent<HTMLInputElement>) => setPrompt(e.target.value)}
                style={{
                  width: '100%',
                  height: '56px',
                  paddingLeft: '20px',
                  paddingRight: '64px',
                  backgroundColor: '#ffffff',
                  border: '1px solid #e2e8f0',
                  borderRadius: '16px',
                  fontSize: '0.98rem',
                  color: '#0f172a',
                  boxShadow: '0 2px 6px rgba(0,0,0,0.02)',
                  outline: 'none'
                }}
              />
              <button
                type="submit"
                disabled={loading}
                style={{
                  position: 'absolute',
                  right: '8px',
                  top: '50%',
                  transform: 'translateY(-50%)',
                  width: '42px',
                  height: '42px',
                  borderRadius: '12px',
                  backgroundColor: '#7c3aed',
                  border: 'none',
                  color: '#ffffff',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  cursor: 'pointer',
                  boxShadow: '0 2px 8px rgba(124, 58, 237, 0.3)'
                }}
              >
                <Send size={18} />
              </button>
            </form>

            {/* DISPLAY LIVE PROMPT RESULTS IF AVAILABLE */}
            {queryResults.length > 0 && (
              <div style={{ marginTop: '16px', display: 'flex', flexDirection: 'column', gap: '12px' }}>
                {queryResults.slice(0, 2).map((res) => (
                  <div key={res.id} className="arch-card" style={{ padding: '16px 20px', backgroundColor: '#fcfaff', borderColor: '#d8b4fe' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '6px' }}>
                      <span style={{ fontSize: '0.8rem', fontWeight: '600', color: '#7c3aed' }}>⚡ {res.source}</span>
                      <span style={{ fontSize: '0.75rem', color: '#94a3b8' }}>{res.time}</span>
                    </div>
                    <div style={{ fontSize: '0.92rem', fontWeight: '600', color: '#0f172a', marginBottom: '4px' }}>
                      Q: "{res.query}"
                    </div>
                    <div style={{ fontSize: '0.88rem', color: '#334155', lineHeight: '1.5' }}>
                      {res.answer}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* SEARCH ACROSS CONNECTED SOURCES BAR */}
          <div style={{ marginBottom: '32px' }}>
            <div style={{ fontSize: '0.85rem', fontWeight: '500', color: '#64748b', marginBottom: '12px' }}>
              Search across your connected sources
            </div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '10px', alignItems: 'center' }}>
              {[
                { name: 'GitHub', source: 'github' },
                { name: 'Slack', source: 'slack' },
                { name: 'Jira', source: 'jira' },
                { name: 'Notion', source: 'notion' },
                { name: 'Google Drive', source: 'google drive' }
              ].map((src) => (
                <button
                  key={src.name}
                  onClick={() => setActiveSource(activeSource === src.name ? 'All' : src.name)}
                  className={`source-pill ${activeSource === src.name ? 'active' : ''}`}
                >
                  {renderSourceIcon(src.source)}
                  <span>{src.name}</span>
                </button>
              ))}
              <button
                className="source-pill"
                onClick={() => setShowAddSource(true)}
                style={{ borderStyle: 'dashed', backgroundColor: 'transparent', color: '#64748b' }}
              >
                <Plus size={16} color="#64748b" />
                <span>Add Source</span>
              </button>
            </div>
          </div>

          {/* 4 STAT METRICS CARDS ROW */}
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))',
              gap: '20px',
              marginBottom: '32px'
            }}
          >
            {/* CARD 1 */}
            <div className="arch-card" style={{ padding: '20px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                <div>
                  <div style={{ fontSize: '0.82rem', fontWeight: '500', color: '#64748b', marginBottom: '10px' }}>
                    Documents Indexed
                  </div>
                  <div style={{ fontSize: '1.75rem', fontWeight: '700', color: '#0f172a', letterSpacing: '-0.02em', marginBottom: '8px' }}>
                    128,459
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '4px', fontSize: '0.78rem', fontWeight: '600', color: '#16a34a' }}>
                    <span>↑ 12.4% from last week</span>
                  </div>
                </div>
                <div
                  style={{
                    width: '44px',
                    height: '44px',
                    borderRadius: '50%',
                    backgroundColor: '#f3e8ff',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center'
                  }}
                >
                  <FileText size={20} color="#9333ea" />
                </div>
              </div>
            </div>

            {/* CARD 2 */}
            <div className="arch-card" style={{ padding: '20px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                <div>
                  <div style={{ fontSize: '0.82rem', fontWeight: '500', color: '#64748b', marginBottom: '10px' }}>
                    Queries Today
                  </div>
                  <div style={{ fontSize: '1.75rem', fontWeight: '700', color: '#0f172a', letterSpacing: '-0.02em', marginBottom: '8px' }}>
                    3,246
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '4px', fontSize: '0.78rem', fontWeight: '600', color: '#16a34a' }}>
                    <span>↑ 18.7% from last week</span>
                  </div>
                </div>
                <div
                  style={{
                    width: '44px',
                    height: '44px',
                    borderRadius: '50%',
                    backgroundColor: '#f3e8ff',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center'
                  }}
                >
                  <MessageSquare size={20} color="#9333ea" />
                </div>
              </div>
            </div>

            {/* CARD 3 */}
            <div className="arch-card" style={{ padding: '20px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                <div>
                  <div style={{ fontSize: '0.82rem', fontWeight: '500', color: '#64748b', marginBottom: '10px' }}>
                    Avg. Response Time
                  </div>
                  <div style={{ fontSize: '1.75rem', fontWeight: '700', color: '#0f172a', letterSpacing: '-0.02em', marginBottom: '8px' }}>
                    1.32s
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '4px', fontSize: '0.78rem', fontWeight: '600', color: '#16a34a' }}>
                    <span>↓ 28% from last week</span>
                  </div>
                </div>
                <div
                  style={{
                    width: '44px',
                    height: '44px',
                    borderRadius: '50%',
                    backgroundColor: '#dcfce7',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center'
                  }}
                >
                  <Zap size={20} color="#16a34a" />
                </div>
              </div>
            </div>

            {/* CARD 4 */}
            <div className="arch-card" style={{ padding: '20px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                <div>
                  <div style={{ fontSize: '0.82rem', fontWeight: '500', color: '#64748b', marginBottom: '10px' }}>
                    Sources Connected
                  </div>
                  <div style={{ fontSize: '1.75rem', fontWeight: '700', color: '#0f172a', letterSpacing: '-0.02em', marginBottom: '8px' }}>
                    12
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '4px', fontSize: '0.78rem', fontWeight: '600', color: '#16a34a' }}>
                    <span>All systems operational</span>
                  </div>
                </div>
                <div
                  style={{
                    width: '44px',
                    height: '44px',
                    borderRadius: '50%',
                    backgroundColor: '#e0f2fe',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center'
                  }}
                >
                  <Cloud size={20} color="#0284c7" />
                </div>
              </div>
            </div>
          </div>

          {/* 3-COLUMN ACTIVITY & FEEDS GRID */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(12, 1fr)', gap: '24px', marginBottom: '32px' }}>
            
            {/* COLUMN 1: RECENT QUERIES */}
            <div className="arch-card" style={{ gridColumn: 'span 4', padding: '20px', display: 'flex', flexDirection: 'column' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px' }}>
                <h3 style={{ fontSize: '0.98rem', fontWeight: '700', color: '#0f172a' }}>Recent Queries</h3>
                <button onClick={() => setActiveTab('Ask Arch')} style={{ border: '1px solid #e2e8f0', background: '#ffffff', borderRadius: '8px', padding: '4px 10px', fontSize: '0.75rem', fontWeight: '500', color: '#64748b', cursor: 'pointer' }}>
                  View all
                </button>
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                {filteredQueries.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleOpenQuery(item)}
                    className="clickable-row"
                  >
                    <div style={{ marginTop: '2px' }}>{renderSourceIcon(item.source)}</div>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ fontSize: '0.85rem', fontWeight: '600', color: '#1e293b', lineHeight: '1.3', marginBottom: '3px' }}>
                        {item.title}
                      </div>
                      <div style={{ fontSize: '0.75rem', color: '#94a3b8' }}>
                        From {item.source}
                      </div>
                    </div>
                    <span style={{ fontSize: '0.72rem', color: '#94a3b8', whiteSpace: 'nowrap' }}>
                      {item.time}
                    </span>
                  </button>
                ))}
              </div>
            </div>

            {/* COLUMN 2: AI AGENT ACTIVITY */}
            <div className="arch-card" style={{ gridColumn: 'span 4', padding: '20px', display: 'flex', flexDirection: 'column' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px' }}>
                <h3 style={{ fontSize: '0.98rem', fontWeight: '700', color: '#0f172a' }}>AI Agent Activity</h3>
                <button onClick={() => { setSelectedAgentId(null); setActiveTab('Analytics'); }} style={{ border: '1px solid #e2e8f0', background: '#ffffff', borderRadius: '8px', padding: '4px 10px', fontSize: '0.75rem', fontWeight: '500', color: '#64748b', cursor: 'pointer' }}>
                  View all
                </button>
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', position: 'relative' }}>
                <div style={{ position: 'absolute', left: '16px', top: '24px', bottom: '24px', width: '2px', backgroundColor: '#f1f5f9', zIndex: 0 }} />

                {agentActivities.map((act) => (
                  <button
                    key={act.id}
                    type="button"
                    onClick={() => handleOpenAgent(act)}
                    className="clickable-row"
                    style={{ position: 'relative', zIndex: 1 }}
                  >
                    <div
                      style={{
                        width: '32px',
                        height: '32px',
                        borderRadius: '10px',
                        backgroundColor: act.bgColor,
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        flexShrink: 0
                      }}
                    >
                      <Bot size={18} color={act.color} />
                    </div>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '2px' }}>
                        <span style={{ fontSize: '0.85rem', fontWeight: '700', color: '#0f172a' }}>{act.agent}</span>
                        <span style={{ fontSize: '0.72rem', color: '#94a3b8' }}>{act.time}</span>
                      </div>
                      <div style={{ fontSize: '0.78rem', color: '#64748b', lineHeight: '1.4' }}>
                        {act.action}
                      </div>
                    </div>
                  </button>
                ))}
              </div>
            </div>

            {/* COLUMN 3: RECENT UPDATES */}
            <div className="arch-card" style={{ gridColumn: 'span 4', padding: '20px', display: 'flex', flexDirection: 'column' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px' }}>
                <h3 style={{ fontSize: '0.98rem', fontWeight: '700', color: '#0f172a' }}>Recent Updates</h3>
                <span style={{ display: 'flex', alignItems: 'center', gap: '4px', fontSize: '0.72rem', fontWeight: '600', color: '#16a34a', backgroundColor: '#dcfce7', padding: '3px 8px', borderRadius: '12px' }}>
                  ● Live
                </span>
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                {recentUpdates.map((item) => {
                  const rowContent = (
                    <>
                      <div style={{ marginTop: '2px' }}>{renderSourceIcon(item.source)}</div>
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div style={{ fontSize: '0.85rem', fontWeight: '600', color: '#1e293b', marginBottom: '2px', display: 'flex', alignItems: 'center', gap: '5px' }}>
                          <span>{item.title}</span>
                          {item.isExternal && <ExternalLink size={12} color="#94a3b8" style={{ flexShrink: 0 }} />}
                        </div>
                        <div style={{ fontSize: '0.76rem', color: '#64748b' }}>
                          {item.subtext}
                        </div>
                      </div>
                      <span style={{ fontSize: '0.72rem', color: '#94a3b8', whiteSpace: 'nowrap' }}>
                        {item.time}
                      </span>
                    </>
                  );

                  return item.isExternal ? (
                    <a
                      key={item.id}
                      href={item.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="clickable-row"
                    >
                      {rowContent}
                    </a>
                  ) : (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => handleOpenUpdate(item)}
                      className="clickable-row"
                    >
                      {rowContent}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* BOTTOM BANNER: INSIGHTS AT A GLANCE */}
          <div
            className="arch-card"
            style={{
              padding: '20px 24px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              backgroundColor: '#ffffff'
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '16px' }}>
              <div
                style={{
                  width: '44px',
                  height: '44px',
                  borderRadius: '12px',
                  backgroundColor: '#ede9fe',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center'
                }}
              >
                <TrendingUp size={22} color="#7c3aed" />
              </div>
              <div>
                <h4 style={{ fontSize: '0.98rem', fontWeight: '700', color: '#0f172a', marginBottom: '2px' }}>
                  Insights at a glance
                </h4>
                <p style={{ fontSize: '0.85rem', color: '#64748b' }}>
                  Your team resolved <span style={{ color: '#7c3aed', fontWeight: '600' }}>36%</span> more queries this week.
                </p>
              </div>
            </div>

            {/* SPARKLINE CHART GRAPH */}
            <div style={{ flex: 1, maxWidth: '340px', height: '36px', margin: '0 24px' }}>
              <svg width="100%" height="100%" viewBox="0 0 340 36" fill="none">
                <path
                  d="M0 28 C 30 20, 60 32, 90 22 C 120 12, 150 25, 180 16 C 210 8, 240 24, 270 14 C 300 4, 320 18, 340 10"
                  stroke="#7c3aed"
                  strokeWidth="2.5"
                  strokeLinecap="round"
                  fill="none"
                />
                <circle cx="90" cy="22" r="3" fill="#7c3aed" />
                <circle cx="180" cy="16" r="3" fill="#7c3aed" />
                <circle cx="270" cy="14" r="3" fill="#7c3aed" />
              </svg>
            </div>

            {/* BUTTON ACTION */}
            <button onClick={() => setActiveTab('Analytics')}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '8px',
                padding: '10px 18px',
                backgroundColor: '#ede9fe',
                color: '#7c3aed',
                border: 'none',
                borderRadius: '12px',
                fontSize: '0.85rem',
                fontWeight: '600',
                cursor: 'pointer'
              }}
            >
              <span>View Analytics</span>
              <ChevronRight size={16} />
            </button>
          </div>

          </>)}
        </main>

        {/* ADD SOURCE MODAL */}
        {showAddSource && (
          <div
            onClick={() => setShowAddSource(false)}
            style={{ position: 'fixed', inset: 0, backgroundColor: 'rgba(15,23,42,0.4)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 50 }}
          >
            <form
              onSubmit={handleAddSource}
              onClick={(e) => e.stopPropagation()}
              className="arch-card"
              style={{ padding: '24px', width: '380px', display: 'flex', flexDirection: 'column', gap: '14px' }}
            >
              <h3 style={{ fontSize: '1.1rem', fontWeight: 700 }}>Add a source</h3>
              <input
                autoFocus
                placeholder="e.g. Confluence, Linear, Dropbox"
                value={newSourceName}
                onChange={(e: React.ChangeEvent<HTMLInputElement>) => setNewSourceName(e.target.value)}
                style={{ height: '42px', padding: '0 12px', border: '1px solid #e2e8f0', borderRadius: '10px', outline: 'none' }}
              />
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px' }}>
                <button type="button" onClick={() => setShowAddSource(false)} style={{ padding: '10px 16px', border: '1px solid #e2e8f0', background: '#fff', borderRadius: '12px', cursor: 'pointer' }}>Cancel</button>
                <button type="submit" style={primaryBtn}>Connect</button>
              </div>
            </form>
          </div>
        )}
      </div>
    </div>
  );
}
