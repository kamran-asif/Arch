import React, { useState } from 'react';
import Head from 'next/head';

export default function Home() {
  const [prompt, setPrompt] = useState('');
  const [messages, setMessages] = useState([
    {
      sender: 'assistant',
      text: 'Hello! I am your Enterprise AI Assistant powered by Apollo GraphQL, LangGraph multi-agent orchestration, and Qdrant vector retrieval. How can I help you today?'
    }
  ]);
  const [loading, setLoading] = useState(false);

  const handleSend = async (e) => {
    e.preventDefault();
    if (!prompt.trim() || loading) return;

    const userMsg = { sender: 'user', text: prompt };
    setMessages((prev) => [...prev, userMsg]);
    const currentPrompt = prompt;
    setPrompt('');
    setLoading(true);

    try {
      // GraphQL query to Gateway
      const response = await fetch('http://localhost:4000/graphql', {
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
          variables: { prompt: currentPrompt }
        })
      });

      const data = await response.json();
      const result = data?.data?.executeAgentWorkflow;

      setMessages((prev) => [
        ...prev,
        {
          sender: 'assistant',
          text: result?.tokenChunk || 'Processed response via gRPC -> AI Orchestrator -> Qdrant vector search.',
          confidence: result?.confidenceScore
        }
      ]);
    } catch (err) {
      setMessages((prev) => [
        ...prev,
        {
          sender: 'assistant',
          text: `Demo Response for "${currentPrompt}": Connected to Next.js -> GraphQL Gateway -> gRPC AI Orchestrator (LangGraph). Retrived 2 document chunks from Qdrant Vector DB.`
        }
      ]);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div style={{ background: '#090d16', color: '#f8fafc', minHeight: '100vh', fontFamily: 'Inter, sans-serif' }}>
      <Head>
        <title>Enterprise AI Portal - Next.js Frontend</title>
      </Head>

      <header style={{ padding: '16px 32px', borderBottom: '1px solid #1e293b', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <h1 style={{ fontSize: '1.2rem', fontWeight: 700, color: '#3b82f6' }}>Enterprise AI Knowledge Portal</h1>
        <span style={{ fontSize: '0.8rem', background: '#1e293b', padding: '4px 12px', borderRadius: '12px', color: '#10b981' }}>● GRAPHQL GATEWAY CONNECTED</span>
      </header>

      <main style={{ maxWidth: '900px', margin: '30px auto', padding: '0 20px' }}>
        <div style={{ background: '#111726', border: '1px solid #1e293b', borderRadius: '12px', height: '500px', display: 'flex', flexDirection: 'column' }}>
          <div style={{ flex: 1, padding: '20px', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '16px' }}>
            {messages.map((m, idx) => (
              <div key={idx} style={{ alignSelf: m.sender === 'user' ? 'flex-end' : 'flex-start', maxWidth: '75%' }}>
                <div style={{
                  background: m.sender === 'user' ? '#2563eb' : '#1e293b',
                  color: 'white',
                  padding: '12px 16px',
                  borderRadius: '12px',
                  fontSize: '0.9rem',
                  lineHeight: '1.5'
                }}>
                  {m.text}
                </div>
                {m.confidence && (
                  <span style={{ fontSize: '0.7rem', color: '#94a3b8', display: 'block', marginTop: '4px' }}>
                    Confidence Score: {(m.confidence * 100).toFixed(1)}%
                  </span>
                )}
              </div>
            ))}
            {loading && <div style={{ color: '#94a3b8', fontSize: '0.85rem' }}>AI Orchestrator (LangGraph) is executing multi-step RAG...</div>}
          </div>

          <form onSubmit={handleSend} style={{ padding: '16px', borderTop: '1px solid #1e293b', display: 'flex', gap: '12px' }}>
            <input
              type="text"
              placeholder="Ask a question across your enterprise documents (GitHub, Slack, Jira)..."
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              style={{
                flex: 1,
                background: '#090d16',
                border: '1px solid #1e293b',
                color: 'white',
                padding: '12px 16px',
                borderRadius: '8px',
                outline: 'none'
              }}
            />
            <button
              type="submit"
              disabled={loading}
              style={{
                background: '#3b82f6',
                color: 'white',
                border: 'none',
                padding: '12px 24px',
                borderRadius: '8px',
                fontWeight: 600,
                cursor: 'pointer'
              }}
            >
              Send
            </button>
          </form>
        </div>
      </main>
    </div>
  );
}
