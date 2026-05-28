import React, { useState } from 'react';
import axios from 'axios';
import { Loader2, CheckCircle2, XCircle, AlertTriangle, Info, ShieldCheck } from 'lucide-react';

const STATUS_CONFIG = {
  pass:    { icon: CheckCircle2,  cls: 'v-pass',  label: 'Pass'    },
  fail:    { icon: XCircle,       cls: 'v-fail',  label: 'Fail'    },
  warning: { icon: AlertTriangle, cls: 'v-warn',  label: 'Warning' },
};

const SEVERITY_CONFIG = {
  critical: { icon: XCircle,       cls: 'v-fail', label: 'Critical' },
  warning:  { icon: AlertTriangle, cls: 'v-warn', label: 'Warning'  },
  info:     { icon: Info,          cls: 'v-info', label: 'Info'     },
};

function ValidationItem({ item, type }) {
  const config = type === 'deterministic'
    ? STATUS_CONFIG[item.status] || STATUS_CONFIG.warning
    : SEVERITY_CONFIG[item.severity] || SEVERITY_CONFIG.info;
  const Icon = config.icon;

  return (
    <div className={`v-item ${config.cls}`}>
      <div className="v-item-header">
        <Icon size={15} />
        <span className="v-item-title">{type === 'deterministic' ? item.rule : item.type}</span>
        {type === 'anomaly' && item.claim_id && item.claim_id !== 'null' && (
          <span style={{ fontFamily: 'var(--mono)', fontSize: 11, marginLeft: 'auto', opacity: 0.8 }}>
            {item.claim_id}
          </span>
        )}
      </div>
      <p className="v-item-msg">{item.message}</p>
      {item.affected_claims?.length > 0 && (
        <div className="v-affected">
          {item.affected_claims.map((c, i) => (
            <span key={i} className="v-chip">{c}</span>
          ))}
        </div>
      )}
    </div>
  );
}

export default function Validator({ bordereaux, apiBase }) {
  const [result, setResult] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  const runValidation = async () => {
    setLoading(true);
    setError(null);
    try {
      const { data } = await axios.post(`${apiBase}/validate`, {
        claims: bordereaux.claims,
        metadata: bordereaux.metadata,
      });
      setResult(data);
    } catch (e) {
      setError(e.response?.data?.detail || 'Validation failed.');
    }
    setLoading(false);
  };

  const totalIncurred = bordereaux.claims.reduce((s, c) => s + (parseFloat(c.incurred_amount) || 0), 0);
  const totalPaid     = bordereaux.claims.reduce((s, c) => s + (parseFloat(c.paid_amount) || 0), 0);
  const totalReserve  = bordereaux.claims.reduce((s, c) => s + (parseFloat(c.outstanding_reserve) || 0), 0);
  const openCount     = bordereaux.claims.filter(c => ['open','pending'].includes(String(c.status).toLowerCase())).length;

  const fmt = (n) => '$' + Math.round(n).toLocaleString();

  return (
    <div>
      <div className="page-header">
        <h1>AI Validation</h1>
        <p>Deterministic rule checks combined with AI-powered anomaly detection and portfolio insights.</p>
      </div>

      {/* Portfolio snapshot */}
      <div className="metrics-grid">
        <div className="metric-card">
          <div className="metric-label">Total claims</div>
          <div className="metric-value">{bordereaux.total_claims}</div>
          <div className="metric-sub">{openCount} open / pending</div>
        </div>
        <div className="metric-card">
          <div className="metric-label">Total incurred</div>
          <div className="metric-value" style={{ fontSize: 18 }}>{fmt(totalIncurred)}</div>
          <div className="metric-sub">Avg {fmt(totalIncurred / bordereaux.total_claims)}</div>
        </div>
        <div className="metric-card">
          <div className="metric-label">Total paid</div>
          <div className="metric-value" style={{ fontSize: 18 }}>{fmt(totalPaid)}</div>
          <div className="metric-sub">{Math.round(totalPaid / totalIncurred * 100)}% of incurred</div>
        </div>
        <div className="metric-card">
          <div className="metric-label">Outstanding reserve</div>
          <div className="metric-value" style={{ fontSize: 18 }}>{fmt(totalReserve)}</div>
          <div className="metric-sub">{Math.round(totalReserve / totalIncurred * 100)}% of incurred</div>
        </div>
      </div>

      {/* Action */}
      <div className="card">
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <button className="btn-primary" onClick={runValidation} disabled={loading}>
            {loading ? <Loader2 size={15} className="spin" /> : <ShieldCheck size={15} />}
            {loading ? 'Running validation…' : 'Run AI Validation'}
          </button>
          {result && (
            <div style={{ display: 'flex', gap: 8 }}>
              <span className="badge badge-success">{result.summary.pass} pass</span>
              <span className="badge badge-danger">{result.summary.fail} fail</span>
              <span className="badge badge-warning">{result.summary.warning} warning</span>
            </div>
          )}
        </div>
        {error && <p style={{ color: 'var(--red)', fontSize: 13, marginTop: 10 }}>{error}</p>}
      </div>

      {result && (
        <>
          {/* Deterministic checks */}
          <div className="card">
            <div className="card-title">Deterministic rules</div>
            {result.deterministic.map((item, i) => (
              <ValidationItem key={i} item={item} type="deterministic" />
            ))}
          </div>

          {/* AI anomalies */}
          {result.anomalies?.length > 0 && (
            <div className="card">
              <div className="card-title">AI anomaly detection</div>
              {result.anomalies.map((item, i) => (
                <ValidationItem key={i} item={item} type="anomaly" />
              ))}
            </div>
          )}

          {/* Portfolio insights */}
          {result.portfolio_insights && (
            <div className="card">
              <div className="card-title">Portfolio insights</div>
              <p style={{ fontSize: 14, color: 'var(--text-2)', lineHeight: 1.7 }}>{result.portfolio_insights}</p>
            </div>
          )}
        </>
      )}

      <style>{`
        .v-item {
          border-radius: var(--radius);
          padding: 12px 14px;
          margin-bottom: 8px;
          border-left: 3px solid;
        }
        .v-pass { background: var(--green-dim);  border-color: var(--green); }
        .v-fail { background: var(--red-dim);    border-color: var(--red);   }
        .v-warn { background: var(--amber-dim);  border-color: var(--amber); }
        .v-info { background: var(--blue-dim);   border-color: var(--blue);  }
        .v-item-header {
          display: flex;
          align-items: center;
          gap: 8px;
          font-size: 13px;
          font-weight: 500;
          color: var(--text);
          margin-bottom: 4px;
        }
        .v-pass .v-item-header { color: var(--green); }
        .v-fail .v-item-header { color: var(--red);   }
        .v-warn .v-item-header { color: var(--amber); }
        .v-info .v-item-header { color: var(--blue);  }
        .v-item-msg {
          font-size: 13px;
          color: var(--text-2);
          line-height: 1.6;
          margin-left: 23px;
        }
        .v-affected {
          display: flex;
          flex-wrap: wrap;
          gap: 6px;
          margin-top: 8px;
          margin-left: 23px;
        }
        .v-chip {
          background: rgba(0,0,0,0.25);
          border-radius: 4px;
          padding: 2px 8px;
          font-size: 11px;
          font-family: var(--mono);
          color: var(--text-2);
        }
      `}</style>
    </div>
  );
}
