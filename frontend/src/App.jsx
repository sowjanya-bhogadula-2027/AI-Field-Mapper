import React, { useState, useCallback } from 'react';
import axios from 'axios';
import { Upload, FileSpreadsheet, Loader2, AlertCircle, CheckCircle2 } from 'lucide-react';
import FieldMapper from './components/FieldMapper';
import Validator from './components/Validator';
import ChatBot from './components/ChatBot';
import './App.css';

const API = 'http://localhost:8000/api';

export default function App() {
  const [activeTab, setActiveTab] = useState('mapper');
  const [bordereaux, setBordereaux] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [dragOver, setDragOver] = useState(false);

  const handleFile = useCallback(async (file) => {
    setLoading(true);
    setError(null);
    try {
      const form = new FormData();
      form.append('file', file);
      const { data } = await axios.post(`${API}/upload`, form, {
        headers: { 'Content-Type': 'multipart/form-data' }
      });
      setBordereaux(data);
    } catch (e) {
      setError(e.response?.data?.detail || 'Failed to parse file.');
    }
    setLoading(false);
  }, []);

  const loadSample = async () => {
    setLoading(true);
    setError(null);
    try {
      const { data } = await axios.post(`${API}/load-sample`);
      setBordereaux(data);
    } catch (e) {
      setError('Failed to load sample file.');
    }
    setLoading(false);
  };

  const onDrop = (e) => {
    e.preventDefault();
    setDragOver(false);
    const file = e.dataTransfer.files[0];
    if (file) handleFile(file);
  };

  const tabs = [
    { id: 'mapper', label: 'Field Mapper', icon: '⟳' },
    { id: 'validator', label: 'Validation', icon: '✓' },
    { id: 'chat', label: 'Claims Chat', icon: '◎' },
  ];

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <div className="sidebar-brand">
          <span className="brand-dot" />
          <span className="brand-name">Claims AI Suite</span>
        </div>

        <nav className="sidebar-nav">
          {tabs.map(t => (
            <button
              key={t.id}
              className={`nav-item ${activeTab === t.id ? 'active' : ''}`}
              onClick={() => setActiveTab(t.id)}
            >
              <span className="nav-icon">{t.icon}</span>
              {t.label}
            </button>
          ))}
        </nav>

        <div className="sidebar-footer">
          <div className="file-section">
            <p className="file-label">Bordereaux file</p>
            {bordereaux ? (
              <div className="file-loaded">
                <CheckCircle2 size={14} className="icon-green" />
                <span>{bordereaux.total_claims} claims loaded</span>
                <button className="link-btn" onClick={() => setBordereaux(null)}>clear</button>
              </div>
            ) : (
              <>
                <div
                  className={`drop-zone ${dragOver ? 'drag-over' : ''}`}
                  onDragOver={e => { e.preventDefault(); setDragOver(true); }}
                  onDragLeave={() => setDragOver(false)}
                  onDrop={onDrop}
                  onClick={() => document.getElementById('file-input').click()}
                >
                  <Upload size={18} />
                  <span>Drop .xlsx / .csv</span>
                  <input
                    id="file-input"
                    type="file"
                    accept=".xlsx,.xls,.csv"
                    style={{ display: 'none' }}
                    onChange={e => e.target.files[0] && handleFile(e.target.files[0])}
                  />
                </div>
                <button className="sample-btn" onClick={loadSample} disabled={loading}>
                  <FileSpreadsheet size={14} />
                  Load sample file
                </button>
              </>
            )}

            {loading && (
              <div className="status-row">
                <Loader2 size={13} className="spin" />
                <span>Parsing file…</span>
              </div>
            )}
            {error && (
              <div className="status-row error">
                <AlertCircle size={13} />
                <span>{error}</span>
              </div>
            )}
          </div>

          {bordereaux?.metadata && (
            <div className="meta-block">
              {bordereaux.metadata.tpa_name && (
                <div className="meta-row">
                  <span className="meta-key">TPA</span>
                  <span className="meta-val">{bordereaux.metadata.tpa_name}</span>
                </div>
              )}
              {bordereaux.metadata.umr && (
                <div className="meta-row">
                  <span className="meta-key">UMR</span>
                  <span className="meta-val mono">{bordereaux.metadata.umr}</span>
                </div>
              )}
              {bordereaux.metadata.reporting_period && (
                <div className="meta-row">
                  <span className="meta-key">Period</span>
                  <span className="meta-val">{bordereaux.metadata.reporting_period}</span>
                </div>
              )}
              {bordereaux.metadata.currency && (
                <div className="meta-row">
                  <span className="meta-key">Currency</span>
                  <span className="meta-val">{bordereaux.metadata.currency}</span>
                </div>
              )}
            </div>
          )}
        </div>
      </aside>

      <main className="main-content">
        {!bordereaux && !loading && (
          <div className="empty-state">
            <div className="empty-icon">⊞</div>
            <h2>Load a bordereaux to begin</h2>
            <p>Upload an Excel or CSV file, or load the sample file to explore all three tools.</p>
          </div>
        )}

        {bordereaux && activeTab === 'mapper' && (
          <FieldMapper bordereaux={bordereaux} apiBase={API} />
        )}
        {bordereaux && activeTab === 'validator' && (
          <Validator bordereaux={bordereaux} apiBase={API} />
        )}
        {bordereaux && activeTab === 'chat' && (
          <ChatBot bordereaux={bordereaux} apiBase={API} />
        )}
      </main>
    </div>
  );
}
