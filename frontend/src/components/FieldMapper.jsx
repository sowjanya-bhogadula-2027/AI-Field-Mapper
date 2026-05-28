import React, { useState } from 'react';
import axios from 'axios';
import { ArrowRight, Loader2, RefreshCw, ChevronDown, ChevronUp } from 'lucide-react';

export default function FieldMapper({ bordereaux, apiBase }) {
  const [result, setResult] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [customHeaders, setCustomHeaders] = useState('');
  const [useCustom, setUseCustom] = useState(false);
  const [showRaw, setShowRaw] = useState(false);

  const runMapping = async () => {
    setLoading(true);
    setError(null);
    try {
      const headers = useCustom && customHeaders.trim()
        ? customHeaders.split(',').map(h => h.trim()).filter(Boolean)
        : bordereaux.raw_headers.filter(Boolean);

      const { data } = await axios.post(`${apiBase}/map-fields`, { headers });
      setResult(data);
    } catch (e) {
      setError(e.response?.data?.detail || 'Mapping failed.');
    }
    setLoading(false);
  };

  const confColor = (c) => {
    if (c >= 0.85) return 'var(--green)';
    if (c >= 0.60) return 'var(--amber)';
    return 'var(--red)';
  };

  const confBadge = (c) => {
    if (c >= 0.85) return 'badge-success';
    if (c >= 0.60) return 'badge-warning';
    return 'badge-danger';
  };

  const mapped = result?.mappings?.filter(m => m.db_field && m.db_field !== 'null').length ?? 0;
  const total  = result?.mappings?.length ?? 0;

  return (
    <div>
      <div className="page-header">
        <h1>AI Field Mapper</h1>
        <p>Semantically maps bordereaux column headers to your database schema — handles aliases, abbreviations, and variations.</p>
      </div>

      {/* Source headers */}
      <div className="card">
        <div className="card-title">Source headers</div>
        <div style={{ marginBottom: 14 }}>
          <label style={{ display: 'flex', alignItems: 'center', gap: 8, cursor: 'pointer', fontSize: 13, color: 'var(--text-2)', marginBottom: 10 }}>
            <input
              type="checkbox"
              checked={useCustom}
              onChange={e => setUseCustom(e.target.checked)}
              style={{ width: 'auto', accentColor: 'var(--accent)' }}
            />
            Use custom headers instead of file headers
          </label>

          {useCustom ? (
            <textarea
              rows={3}
              value={customHeaders}
              onChange={e => setCustomHeaders(e.target.value)}
              placeholder="Third Party Administrator, Unique Market Ref, Name of Insured, Date of Loss, ..."
            />
          ) : (
            <>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginBottom: 10 }}>
                {bordereaux.raw_headers.filter(Boolean).map((h, i) => (
                  <span key={i} style={{
                    background: 'var(--bg-3)',
                    border: '1px solid var(--border)',
                    borderRadius: 4,
                    padding: '3px 8px',
                    fontSize: 12,
                    fontFamily: 'var(--mono)',
                    color: 'var(--text-2)'
                  }}>{h}</span>
                ))}
              </div>
              <p style={{ fontSize: 12, color: 'var(--text-3)' }}>
                {bordereaux.raw_headers.filter(Boolean).length} headers detected from <span style={{ fontFamily: 'var(--mono)' }}>{bordereaux.sheet_name}</span>
              </p>
            </>
          )}
        </div>

        <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
          <button className="btn-primary" onClick={runMapping} disabled={loading}>
            {loading ? <Loader2 size={15} className="spin" /> : <ArrowRight size={15} />}
            {loading ? 'Mapping…' : 'Run AI Mapping'}
          </button>
          {result && (
            <button className="btn-secondary" onClick={runMapping} disabled={loading}>
              <RefreshCw size={14} /> Re-run
            </button>
          )}
        </div>
        {error && <p style={{ color: 'var(--red)', fontSize: 13, marginTop: 10 }}>{error}</p>}
      </div>

      {/* Results */}
      {result && (
        <>
          {/* Summary metrics */}
          <div className="metrics-grid">
            <div className="metric-card">
              <div className="metric-label">Mapped</div>
              <div className="metric-value">{mapped}/{total}</div>
              <div className="metric-sub">{Math.round(mapped/total*100)}% match rate</div>
            </div>
            <div className="metric-card">
              <div className="metric-label">High confidence</div>
              <div className="metric-value">{result.mappings.filter(m => m.confidence >= 0.85).length}</div>
              <div className="metric-sub">≥85% confidence</div>
            </div>
            <div className="metric-card">
              <div className="metric-label">Review needed</div>
              <div className="metric-value">{result.mappings.filter(m => m.confidence < 0.85 && m.confidence >= 0.5).length}</div>
              <div className="metric-sub">60–84% confidence</div>
            </div>
            <div className="metric-card">
              <div className="metric-label">Unmatched</div>
              <div className="metric-value">{result.mappings.filter(m => !m.db_field || m.db_field === 'null' || m.confidence < 0.5).length}</div>
              <div className="metric-sub">No DB match</div>
            </div>
          </div>

          {/* Mapping table */}
          <div className="card">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
              <div className="card-title" style={{ margin: 0 }}>Field mappings</div>
              <span className={`badge ${mapped/total >= 0.8 ? 'badge-success' : mapped/total >= 0.5 ? 'badge-warning' : 'badge-danger'}`}>
                {mapped}/{total} mapped
              </span>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 24px 1fr 90px', gap: '8px', fontSize: 11, fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.06em', color: 'var(--text-3)', marginBottom: 10, padding: '0 4px' }}>
              <span>Source header</span><span></span><span>Database field</span><span style={{ textAlign: 'right' }}>Confidence</span>
            </div>

            {result.mappings.map((m, i) => {
              const conf = m.db_field && m.db_field !== 'null' ? m.confidence : 0;
              const pct = Math.round(conf * 100);
              return (
                <div key={i} style={{
                  display: 'grid',
                  gridTemplateColumns: '1fr 24px 1fr 90px',
                  gap: 8,
                  alignItems: 'center',
                  padding: '10px 4px',
                  borderBottom: '1px solid var(--border)',
                }}>
                  <div style={{
                    background: 'var(--bg-3)',
                    borderRadius: 6,
                    padding: '6px 10px',
                    fontSize: 12,
                    fontFamily: 'var(--mono)',
                    color: 'var(--text-2)',
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                    whiteSpace: 'nowrap',
                  }} title={m.source}>{m.source}</div>

                  <ArrowRight size={14} style={{ color: 'var(--text-3)', justifySelf: 'center' }} />

                  <div style={{
                    background: m.db_field && m.db_field !== 'null' ? 'var(--accent-dim)' : 'var(--red-dim)',
                    border: `1px solid ${m.db_field && m.db_field !== 'null' ? 'rgba(79,124,255,0.3)' : 'rgba(240,80,80,0.3)'}`,
                    borderRadius: 6,
                    padding: '6px 10px',
                    fontSize: 12,
                    fontFamily: 'var(--mono)',
                    color: m.db_field && m.db_field !== 'null' ? 'var(--accent)' : 'var(--red)',
                  }}>
                    {m.db_field && m.db_field !== 'null' ? m.db_field : 'no match'}
                  </div>

                  <div style={{ textAlign: 'right' }}>
                    <span className={`badge ${confBadge(conf)}`}>{pct}%</span>
                    <div className="conf-bar">
                      <div className="conf-fill" style={{ width: `${pct}%`, background: confColor(conf) }} />
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {/* AI Observations */}
          {result.observations && (
            <div className="card">
              <div className="card-title">AI observations</div>
              <p style={{ fontSize: 14, color: 'var(--text-2)', lineHeight: 1.7 }}>{result.observations}</p>
            </div>
          )}

          {/* Raw result toggle */}
          <button
            className="btn-secondary"
            onClick={() => setShowRaw(r => !r)}
            style={{ marginBottom: 12 }}
          >
            {showRaw ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
            {showRaw ? 'Hide' : 'Show'} raw JSON
          </button>
          {showRaw && (
            <pre style={{
              background: 'var(--bg-2)',
              border: '1px solid var(--border)',
              borderRadius: 8,
              padding: 16,
              fontSize: 11,
              fontFamily: 'var(--mono)',
              color: 'var(--text-2)',
              overflow: 'auto',
              maxHeight: 400,
            }}>{JSON.stringify(result, null, 2)}</pre>
          )}
        </>
      )}
    </div>
  );
}
