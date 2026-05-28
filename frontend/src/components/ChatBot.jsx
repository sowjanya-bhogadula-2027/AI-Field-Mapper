import React, { useState, useRef, useEffect } from 'react';
import axios from 'axios';
import { Send, Loader2, Bot, User } from 'lucide-react';

const SUGGESTED = [
  'Summarize all claims',
  'Which claim has the highest incurred amount?',
  'Show all open and pending claims',
  'What is the total outstanding reserve?',
  'Break down claims by coverage type',
  'Which adjuster handles the most claims?',
  'Are there claims where paid amount is close to incurred?',
  'What is the average time between loss and notification?',
];

function Message({ msg }) {
  const isUser = msg.role === 'user';
  return (
    <div style={{
      display: 'flex',
      gap: 12,
      marginBottom: 16,
      flexDirection: isUser ? 'row-reverse' : 'row',
      alignItems: 'flex-start',
    }}>
      <div style={{
        width: 30, height: 30, borderRadius: '50%', flexShrink: 0,
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        background: isUser ? 'var(--accent-dim)' : 'var(--bg-4)',
        border: `1px solid ${isUser ? 'rgba(79,124,255,0.4)' : 'var(--border)'}`,
      }}>
        {isUser
          ? <User size={14} style={{ color: 'var(--accent)' }} />
          : <Bot  size={14} style={{ color: 'var(--text-3)' }} />
        }
      </div>
      <div style={{
        maxWidth: '78%',
        background: isUser ? 'var(--accent-dim)' : 'var(--bg-3)',
        border: `1px solid ${isUser ? 'rgba(79,124,255,0.3)' : 'var(--border)'}`,
        borderRadius: isUser ? '12px 4px 12px 12px' : '4px 12px 12px 12px',
        padding: '10px 14px',
        fontSize: 14,
        lineHeight: 1.65,
        color: isUser ? 'var(--accent)' : 'var(--text)',
        whiteSpace: 'pre-wrap',
        wordBreak: 'break-word',
      }}>
        {msg.content}
      </div>
    </div>
  );
}

function ThinkingIndicator() {
  return (
    <div style={{ display: 'flex', gap: 12, marginBottom: 16, alignItems: 'flex-start' }}>
      <div style={{
        width: 30, height: 30, borderRadius: '50%', flexShrink: 0,
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        background: 'var(--bg-4)', border: '1px solid var(--border)',
      }}>
        <Bot size={14} style={{ color: 'var(--text-3)' }} />
      </div>
      <div style={{
        background: 'var(--bg-3)',
        border: '1px solid var(--border)',
        borderRadius: '4px 12px 12px 12px',
        padding: '12px 16px',
        display: 'flex',
        gap: 5,
        alignItems: 'center',
      }}>
        {[0, 0.2, 0.4].map((d, i) => (
          <div key={i} style={{
            width: 6, height: 6, borderRadius: '50%',
            background: 'var(--text-3)',
            animation: `bounce 1.1s ${d}s infinite`,
          }} />
        ))}
      </div>
    </div>
  );
}

export default function ChatBot({ bordereaux, apiBase }) {
  const [messages, setMessages] = useState([{
    role: 'assistant',
    content: `Hello! I have access to your ${bordereaux.metadata?.reporting_period || 'current'} bordereaux from ${bordereaux.metadata?.tpa_name || 'the loaded TPA'} — ${bordereaux.total_claims} claims loaded. Ask me anything about the data.`,
  }]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const bottomRef = useRef(null);
  const inputRef = useRef(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, loading]);

  const send = async (text) => {
    const q = (text || input).trim();
    if (!q || loading) return;
    setInput('');
    setError(null);

    const newMessages = [...messages, { role: 'user', content: q }];
    setMessages(newMessages);
    setLoading(true);

    try {
      const { data } = await axios.post(`${apiBase}/chat`, {
        messages: newMessages,
        claims: bordereaux.claims,
        metadata: bordereaux.metadata,
      });
      setMessages(prev => [...prev, { role: 'assistant', content: data.response }]);
    } catch (e) {
      setError('Failed to get response. Please try again.');
      setMessages(prev => prev.slice(0, -1));
    }
    setLoading(false);
    inputRef.current?.focus();
  };

  const totalIncurred = bordereaux.claims.reduce((s, c) => s + (parseFloat(c.incurred_amount) || 0), 0);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: 'calc(100vh - 80px)', maxHeight: 820 }}>
      <div className="page-header">
        <h1>Claims Assistant</h1>
        <p>Conversational access to your bordereaux data — ask about individual claims, financials, comparisons, or trends.</p>
      </div>

      {/* Metrics strip */}
      <div className="metrics-grid" style={{ gridTemplateColumns: 'repeat(4, 1fr)' }}>
        <div className="metric-card">
          <div className="metric-label">Claims</div>
          <div className="metric-value">{bordereaux.total_claims}</div>
        </div>
        <div className="metric-card">
          <div className="metric-label">Total incurred</div>
          <div className="metric-value" style={{ fontSize: 16 }}>${Math.round(totalIncurred / 1000)}K</div>
        </div>
        <div className="metric-card">
          <div className="metric-label">TPA</div>
          <div className="metric-value" style={{ fontSize: 13, lineHeight: 1.3 }}>{bordereaux.metadata?.tpa_name || '—'}</div>
        </div>
        <div className="metric-card">
          <div className="metric-label">Currency</div>
          <div className="metric-value">{bordereaux.metadata?.currency || 'USD'}</div>
        </div>
      </div>

      {/* Chat window */}
      <div className="card" style={{ flex: 1, display: 'flex', flexDirection: 'column', overflow: 'hidden', padding: '16px 16px 0' }}>
        {/* Messages */}
        <div style={{ flex: 1, overflowY: 'auto', paddingRight: 4, paddingBottom: 8 }}>
          {messages.map((m, i) => <Message key={i} msg={m} />)}
          {loading && <ThinkingIndicator />}
          <div ref={bottomRef} />
        </div>

        {/* Suggestions */}
        {messages.length <= 2 && !loading && (
          <div style={{ padding: '10px 0', borderTop: '1px solid var(--border)' }}>
            <p style={{ fontSize: 11, color: 'var(--text-3)', textTransform: 'uppercase', letterSpacing: '0.06em', marginBottom: 8 }}>Suggested questions</p>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
              {SUGGESTED.map((q, i) => (
                <button
                  key={i}
                  onClick={() => send(q)}
                  style={{
                    background: 'var(--bg-3)',
                    border: '1px solid var(--border)',
                    borderRadius: 20,
                    padding: '5px 12px',
                    fontSize: 12,
                    color: 'var(--text-2)',
                    cursor: 'pointer',
                    transition: 'all 0.12s',
                  }}
                  onMouseEnter={e => { e.target.style.borderColor = 'var(--accent)'; e.target.style.color = 'var(--accent)'; }}
                  onMouseLeave={e => { e.target.style.borderColor = 'var(--border)'; e.target.style.color = 'var(--text-2)'; }}
                >
                  {q}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Input */}
        <div style={{
          borderTop: '1px solid var(--border)',
          padding: '12px 0 14px',
          display: 'flex',
          gap: 10,
        }}>
          <input
            ref={inputRef}
            value={input}
            onChange={e => setInput(e.target.value)}
            onKeyDown={e => e.key === 'Enter' && !e.shiftKey && send()}
            placeholder="Ask about your claims data…"
            disabled={loading}
            style={{ flex: 1 }}
          />
          <button
            className="btn-primary"
            onClick={() => send()}
            disabled={!input.trim() || loading}
            style={{ padding: '9px 16px' }}
          >
            {loading ? <Loader2 size={15} className="spin" /> : <Send size={15} />}
          </button>
        </div>
        {error && <p style={{ color: 'var(--red)', fontSize: 12, marginBottom: 8 }}>{error}</p>}
      </div>

      <style>{`
        @keyframes bounce {
          0%, 80%, 100% { transform: translateY(0); opacity: 0.4; }
          40% { transform: translateY(-5px); opacity: 1; }
        }
      `}</style>
    </div>
  );
}
