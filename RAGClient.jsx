import { useState, useRef, useEffect, useCallback } from "react";

// ─── Theme ───────────────────────────────────────────────────────────────────
const CSS = `
  @import url('https://fonts.googleapis.com/css2?family=Syne:wght@400;500;600;700;800&family=JetBrains+Mono:ital,wght@0,300;0,400;0,500;1,300&display=swap');

  *, *::before, *::after { box-sizing: border-box; margin: 0; padding: 0; }

  :root {
    --bg:        #0a0a0f;
    --surface:   #111118;
    --surface2:  #18181f;
    --border:    #1e1e2a;
    --border2:   #2a2a38;
    --accent:    #6c63ff;
    --accent2:   #a78bfa;
    --accent3:   #38bdf8;
    --success:   #34d399;
    --warn:      #fbbf24;
    --danger:    #f87171;
    --text:      #e8e8f0;
    --text2:     #8888a0;
    --text3:     #4a4a60;
    --mono:      'JetBrains Mono', monospace;
    --sans:      'Syne', sans-serif;
    --radius:    10px;
    --radius-lg: 16px;
  }

  body { background: var(--bg); color: var(--text); font-family: var(--sans); }

  ::-webkit-scrollbar { width: 4px; }
  ::-webkit-scrollbar-track { background: transparent; }
  ::-webkit-scrollbar-thumb { background: var(--border2); border-radius: 4px; }

  .app {
    display: grid;
    grid-template-columns: 260px 1fr;
    grid-template-rows: 100vh;
    height: 100vh;
    overflow: hidden;
  }

  /* ── Sidebar ── */
  .sidebar {
    background: var(--surface);
    border-right: 1px solid var(--border);
    display: flex;
    flex-direction: column;
    overflow: hidden;
  }

  .sidebar-header {
    padding: 20px 18px 14px;
    border-bottom: 1px solid var(--border);
  }

  .logo {
    display: flex;
    align-items: center;
    gap: 10px;
    margin-bottom: 18px;
  }

  .logo-mark {
    width: 32px; height: 32px;
    background: linear-gradient(135deg, var(--accent), var(--accent3));
    border-radius: 8px;
    display: grid; place-items: center;
    flex-shrink: 0;
  }

  .logo-mark svg { width: 18px; height: 18px; }

  .logo-text {
    font-size: 14px;
    font-weight: 700;
    letter-spacing: 0.05em;
    text-transform: uppercase;
    color: var(--text);
  }
  .logo-sub {
    font-size: 10px;
    color: var(--text3);
    font-family: var(--mono);
    letter-spacing: 0.08em;
    margin-top: 1px;
  }

  .new-chat-btn {
    width: 100%;
    padding: 9px 14px;
    background: var(--accent);
    border: none;
    border-radius: var(--radius);
    color: #fff;
    font-family: var(--sans);
    font-size: 13px;
    font-weight: 600;
    cursor: pointer;
    display: flex; align-items: center; gap: 8px;
    transition: background 0.15s, transform 0.1s;
    letter-spacing: 0.02em;
  }
  .new-chat-btn:hover { background: #7c73ff; }
  .new-chat-btn:active { transform: scale(0.98); }

  /* ── Upload zone ── */
  .upload-zone {
    margin: 14px 18px 0;
    border: 1px dashed var(--border2);
    border-radius: var(--radius);
    padding: 14px;
    text-align: center;
    cursor: pointer;
    transition: border-color 0.2s, background 0.2s;
    position: relative;
  }
  .upload-zone:hover, .upload-zone.drag-over {
    border-color: var(--accent);
    background: rgba(108,99,255,0.06);
  }
  .upload-zone input { position: absolute; inset: 0; opacity: 0; cursor: pointer; }
  .upload-icon { font-size: 22px; margin-bottom: 6px; color: var(--text3); }
  .upload-label { font-size: 12px; color: var(--text2); line-height: 1.5; }
  .upload-label span { color: var(--accent2); font-weight: 600; }

  /* ── Upload list ── */
  .doc-list {
    flex: 1;
    overflow-y: auto;
    padding: 10px 12px;
  }

  .doc-list-title {
    font-size: 10px;
    font-weight: 600;
    letter-spacing: 0.1em;
    text-transform: uppercase;
    color: var(--text3);
    padding: 4px 6px 8px;
  }

  .doc-item {
    display: flex;
    align-items: center;
    gap: 10px;
    padding: 8px 10px;
    border-radius: 8px;
    cursor: pointer;
    transition: background 0.12s;
    position: relative;
  }
  .doc-item:hover { background: var(--surface2); }
  .doc-item.active { background: rgba(108,99,255,0.12); }

  .doc-icon {
    width: 28px; height: 28px;
    background: var(--surface2);
    border-radius: 6px;
    display: grid; place-items: center;
    flex-shrink: 0;
    font-size: 14px;
  }
  .doc-item.active .doc-icon {
    background: rgba(108,99,255,0.2);
  }

  .doc-info { flex: 1; min-width: 0; }
  .doc-name {
    font-size: 12px;
    font-weight: 500;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
    color: var(--text);
  }
  .doc-meta {
    font-size: 10px;
    color: var(--text3);
    font-family: var(--mono);
    margin-top: 1px;
  }

  .doc-status {
    width: 6px; height: 6px;
    border-radius: 50%;
    flex-shrink: 0;
  }
  .status-indexed { background: var(--success); }
  .status-indexing { background: var(--warn); animation: pulse 1s ease-in-out infinite; }
  .status-error { background: var(--danger); }

  @keyframes pulse {
    0%, 100% { opacity: 1; }
    50% { opacity: 0.3; }
  }

  /* ── Sidebar footer ── */
  .sidebar-footer {
    padding: 12px 18px;
    border-top: 1px solid var(--border);
  }

  .health-bar {
    display: flex;
    align-items: center;
    gap: 8px;
    font-size: 11px;
    color: var(--text3);
    font-family: var(--mono);
  }
  .health-dot {
    width: 6px; height: 6px; border-radius: 50%;
    flex-shrink: 0;
  }
  .health-dot.ok { background: var(--success); }
  .health-dot.err { background: var(--danger); }

  /* ── Main ── */
  .main {
    display: flex;
    flex-direction: column;
    overflow: hidden;
    background: var(--bg);
  }

  /* ── Topbar ── */
  .topbar {
    height: 54px;
    border-bottom: 1px solid var(--border);
    display: flex;
    align-items: center;
    padding: 0 24px;
    gap: 12px;
    flex-shrink: 0;
  }

  .topbar-title {
    font-size: 13px;
    font-weight: 600;
    color: var(--text);
    flex: 1;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  .model-badge {
    display: flex;
    align-items: center;
    gap: 6px;
    padding: 4px 10px;
    background: var(--surface);
    border: 1px solid var(--border);
    border-radius: 20px;
    font-size: 11px;
    font-family: var(--mono);
    color: var(--text2);
  }
  .model-dot {
    width: 5px; height: 5px; border-radius: 50%;
    background: var(--success);
  }

  .chunk-badge {
    padding: 4px 10px;
    background: var(--surface);
    border: 1px solid var(--border);
    border-radius: 20px;
    font-size: 11px;
    font-family: var(--mono);
    color: var(--text3);
  }

  /* ── Messages ── */
  .messages {
    flex: 1;
    overflow-y: auto;
    padding: 24px;
    display: flex;
    flex-direction: column;
    gap: 24px;
  }

  /* ── Empty state ── */
  .empty-state {
    flex: 1;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 12px;
    padding: 40px;
    text-align: center;
  }

  .empty-grid {
    display: grid;
    grid-template-columns: repeat(2, 1fr);
    gap: 10px;
    margin-top: 20px;
    max-width: 480px;
    width: 100%;
  }

  .suggestion-card {
    padding: 14px 16px;
    background: var(--surface);
    border: 1px solid var(--border);
    border-radius: var(--radius);
    cursor: pointer;
    text-align: left;
    transition: border-color 0.15s, background 0.15s, transform 0.1s;
  }
  .suggestion-card:hover {
    border-color: var(--accent);
    background: rgba(108,99,255,0.07);
    transform: translateY(-1px);
  }
  .suggestion-card:active { transform: translateY(0); }
  .suggestion-icon { font-size: 18px; margin-bottom: 6px; }
  .suggestion-text { font-size: 12px; color: var(--text2); line-height: 1.5; }

  .empty-headline {
    font-size: 22px;
    font-weight: 700;
    color: var(--text);
    letter-spacing: -0.01em;
  }
  .empty-sub {
    font-size: 13px;
    color: var(--text3);
    max-width: 340px;
    line-height: 1.6;
  }

  /* ── Message rows ── */
  .msg-row {
    display: flex;
    gap: 14px;
    animation: fadeUp 0.25s ease both;
  }
  @keyframes fadeUp {
    from { opacity: 0; transform: translateY(8px); }
    to { opacity: 1; transform: translateY(0); }
  }

  .msg-row.user { flex-direction: row-reverse; }

  .msg-avatar {
    width: 32px; height: 32px;
    border-radius: 8px;
    display: grid; place-items: center;
    flex-shrink: 0;
    font-size: 14px;
  }
  .msg-avatar.ai {
    background: linear-gradient(135deg, var(--accent), var(--accent3));
  }
  .msg-avatar.user {
    background: var(--surface2);
    border: 1px solid var(--border2);
    font-size: 12px;
    font-weight: 700;
    color: var(--text2);
  }

  .msg-body { flex: 1; min-width: 0; max-width: 640px; }
  .msg-row.user .msg-body { display: flex; flex-direction: column; align-items: flex-end; }

  .msg-bubble {
    padding: 14px 18px;
    border-radius: 12px;
    line-height: 1.7;
    font-size: 14px;
  }

  .msg-bubble.ai {
    background: var(--surface);
    border: 1px solid var(--border);
    border-radius: 4px 12px 12px 12px;
    color: var(--text);
  }

  .msg-bubble.user {
    background: var(--accent);
    color: #fff;
    border-radius: 12px 4px 12px 12px;
    font-weight: 500;
    font-size: 14px;
  }

  .msg-bubble p { margin-bottom: 10px; }
  .msg-bubble p:last-child { margin-bottom: 0; }

  /* ── Streaming cursor ── */
  .cursor {
    display: inline-block;
    width: 2px; height: 14px;
    background: var(--accent2);
    border-radius: 1px;
    vertical-align: middle;
    margin-left: 2px;
    animation: blink 0.7s step-end infinite;
  }
  @keyframes blink { 50% { opacity: 0; } }

  /* ── Sources ── */
  .sources {
    margin-top: 12px;
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
  }

  .source-chip {
    display: flex;
    align-items: center;
    gap: 5px;
    padding: 4px 10px;
    background: rgba(56,189,248,0.08);
    border: 1px solid rgba(56,189,248,0.2);
    border-radius: 20px;
    font-size: 11px;
    font-family: var(--mono);
    color: var(--accent3);
    cursor: default;
    transition: background 0.15s;
  }
  .source-chip:hover { background: rgba(56,189,248,0.14); }

  /* ── Latency tag ── */
  .latency-tag {
    font-size: 10px;
    font-family: var(--mono);
    color: var(--text3);
    margin-top: 8px;
    display: flex;
    align-items: center;
    gap: 5px;
  }

  /* ── Thinking ── */
  .thinking {
    display: flex;
    gap: 5px;
    align-items: center;
    padding: 14px 18px;
    background: var(--surface);
    border: 1px solid var(--border);
    border-radius: 4px 12px 12px 12px;
  }
  .dot-bounce {
    width: 6px; height: 6px;
    border-radius: 50%;
    background: var(--accent2);
    animation: bounce 1.2s ease-in-out infinite;
  }
  .dot-bounce:nth-child(2) { animation-delay: 0.15s; }
  .dot-bounce:nth-child(3) { animation-delay: 0.3s; }
  @keyframes bounce {
    0%, 80%, 100% { transform: translateY(0); opacity: 0.5; }
    40% { transform: translateY(-6px); opacity: 1; }
  }

  /* ── Input bar ── */
  .input-area {
    padding: 16px 24px 20px;
    border-top: 1px solid var(--border);
    flex-shrink: 0;
    background: var(--bg);
  }

  .input-wrap {
    display: flex;
    gap: 10px;
    align-items: flex-end;
    background: var(--surface);
    border: 1px solid var(--border2);
    border-radius: var(--radius-lg);
    padding: 10px 12px;
    transition: border-color 0.15s;
  }
  .input-wrap:focus-within {
    border-color: var(--accent);
    box-shadow: 0 0 0 3px rgba(108,99,255,0.1);
  }

  .input-wrap textarea {
    flex: 1;
    background: transparent;
    border: none;
    outline: none;
    resize: none;
    font-family: var(--sans);
    font-size: 14px;
    color: var(--text);
    line-height: 1.6;
    max-height: 160px;
    min-height: 24px;
    overflow-y: auto;
  }
  .input-wrap textarea::placeholder { color: var(--text3); }

  .send-btn {
    width: 34px; height: 34px;
    background: var(--accent);
    border: none;
    border-radius: 8px;
    cursor: pointer;
    display: grid; place-items: center;
    flex-shrink: 0;
    transition: background 0.15s, transform 0.1s;
  }
  .send-btn:hover:not(:disabled) { background: #7c73ff; }
  .send-btn:active:not(:disabled) { transform: scale(0.94); }
  .send-btn:disabled { background: var(--border2); cursor: not-allowed; }
  .send-btn svg { width: 16px; height: 16px; }

  .input-hint {
    font-size: 11px;
    color: var(--text3);
    font-family: var(--mono);
    margin-top: 8px;
    padding: 0 4px;
  }

  /* ── Filter pill ── */
  .filter-pill {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    padding: 3px 10px;
    background: rgba(108,99,255,0.12);
    border: 1px solid rgba(108,99,255,0.3);
    border-radius: 20px;
    font-size: 11px;
    font-family: var(--mono);
    color: var(--accent2);
    margin-bottom: 8px;
  }
  .filter-pill button {
    background: none; border: none; cursor: pointer;
    color: var(--accent2); font-size: 13px; line-height: 1;
    padding: 0; opacity: 0.7;
  }
  .filter-pill button:hover { opacity: 1; }

  /* ── Toast ── */
  .toast {
    position: fixed;
    bottom: 24px; right: 24px;
    padding: 12px 18px;
    background: var(--surface2);
    border: 1px solid var(--border2);
    border-radius: var(--radius);
    font-size: 13px;
    color: var(--text);
    box-shadow: 0 8px 32px rgba(0,0,0,0.4);
    z-index: 1000;
    animation: slideIn 0.25s ease;
    display: flex; align-items: center; gap: 8px;
  }
  @keyframes slideIn {
    from { transform: translateY(12px); opacity: 0; }
    to { transform: translateY(0); opacity: 1; }
  }

  /* ── Auth screen ── */
  .auth-screen {
    position: fixed; inset: 0;
    background: var(--bg);
    display: flex;
    align-items: center;
    justify-content: center;
    z-index: 100;
  }

  .auth-card {
    background: var(--surface);
    border: 1px solid var(--border);
    border-radius: var(--radius-lg);
    padding: 36px;
    width: 360px;
    animation: fadeUp 0.3s ease;
  }

  .auth-logo { margin-bottom: 24px; }

  .auth-title { font-size: 20px; font-weight: 700; margin-bottom: 6px; }
  .auth-sub { font-size: 13px; color: var(--text3); margin-bottom: 28px; line-height: 1.5; }

  .field { margin-bottom: 16px; }
  .field label {
    display: block;
    font-size: 11px;
    font-weight: 600;
    letter-spacing: 0.06em;
    text-transform: uppercase;
    color: var(--text3);
    margin-bottom: 6px;
    font-family: var(--mono);
  }
  .field input {
    width: 100%;
    padding: 10px 14px;
    background: var(--surface2);
    border: 1px solid var(--border2);
    border-radius: var(--radius);
    color: var(--text);
    font-family: var(--mono);
    font-size: 13px;
    outline: none;
    transition: border-color 0.15s;
  }
  .field input:focus { border-color: var(--accent); }

  .auth-btn {
    width: 100%;
    padding: 12px;
    background: var(--accent);
    border: none;
    border-radius: var(--radius);
    color: #fff;
    font-family: var(--sans);
    font-size: 14px;
    font-weight: 600;
    cursor: pointer;
    transition: background 0.15s;
    margin-top: 8px;
  }
  .auth-btn:hover { background: #7c73ff; }

  .auth-error {
    background: rgba(248,113,113,0.1);
    border: 1px solid rgba(248,113,113,0.3);
    border-radius: var(--radius);
    padding: 10px 14px;
    font-size: 12px;
    color: var(--danger);
    margin-top: 12px;
    font-family: var(--mono);
  }
`;

// ─── Constants ───────────────────────────────────────────────────────────────
const API_BASE = "http://localhost:8000/api/v1";

const SUGGESTIONS = [
  { icon: "📋", text: "Summarize the key points from uploaded documents" },
  { icon: "🔍", text: "Find all mentions of compliance requirements" },
  { icon: "📊", text: "Compare the data across different reports" },
  { icon: "⚖️", text: "What are the contract termination clauses?" },
];

// ─── API helpers ─────────────────────────────────────────────────────────────
async function fetchToken(username) {
  const res = await fetch(`${API_BASE}/token?subject=${encodeURIComponent(username)}`, {
    method: "POST",
  });
  if (!res.ok) throw new Error("Auth failed");
  const data = await res.json();
  return data.access_token;
}

async function fetchHealth(token) {
  const res = await fetch(`${API_BASE}/health`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok) return null;
  return res.json();
}

async function uploadFile(file, token, onResult) {
  const form = new FormData();
  form.append("files", file);
  const res = await fetch(`${API_BASE}/ingest/upload`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}` },
    body: form,
  });
  if (!res.ok) throw new Error("Upload failed");
  const data = await res.json();
  onResult(data.results?.[0]);
}

// ─── Components ──────────────────────────────────────────────────────────────

function SourceChip({ source, page }) {
  return (
    <span className="source-chip">
      📄 {source}{page ? `, p.${page}` : ""}
    </span>
  );
}

function ThinkingBubble() {
  return (
    <div className="thinking">
      <div className="dot-bounce" />
      <div className="dot-bounce" />
      <div className="dot-bounce" />
    </div>
  );
}

function MessageBubble({ msg }) {
  if (msg.role === "user") {
    return (
      <div className="msg-row user">
        <div className="msg-avatar user">U</div>
        <div className="msg-body">
          <div className="msg-bubble user">{msg.content}</div>
        </div>
      </div>
    );
  }

  return (
    <div className="msg-row">
      <div className="msg-avatar ai">
        <svg viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2">
          <path d="M12 2L2 7l10 5 10-5-10-5zM2 17l10 5 10-5M2 12l10 5 10-5" />
        </svg>
      </div>
      <div className="msg-body">
        {msg.thinking ? (
          <ThinkingBubble />
        ) : (
          <>
            <div className="msg-bubble ai">
              {msg.content}
              {msg.streaming && <span className="cursor" />}
            </div>
            {msg.sources?.length > 0 && (
              <div className="sources">
                {msg.sources.map((s, i) => (
                  <SourceChip key={i} source={s.source} page={s.page} />
                ))}
              </div>
            )}
            {msg.latency_ms && (
              <div className="latency-tag">
                <span>⚡</span> {msg.latency_ms}ms
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}

// ─── Auth screen ─────────────────────────────────────────────────────────────
function AuthScreen({ onAuth }) {
  const [username, setUsername] = useState("enterprise-user");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const handleLogin = async () => {
    if (!username.trim()) return;
    setLoading(true);
    setError("");
    try {
      const token = await fetchToken(username.trim());
      onAuth(token, username.trim());
    } catch (e) {
      setError("Could not connect to RAG API. Is the server running on :8000?");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="auth-screen">
      <div className="auth-card">
        <div className="auth-logo">
          <div className="logo">
            <div className="logo-mark">
              <svg viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2">
                <path d="M12 2L2 7l10 5 10-5-10-5zM2 17l10 5 10-5M2 12l10 5 10-5" />
              </svg>
            </div>
            <div>
              <div className="logo-text">RAG System</div>
              <div className="logo-sub">Llama 3 · Qdrant · Ollama</div>
            </div>
          </div>
        </div>
        <div className="auth-title">Sign in</div>
        <div className="auth-sub">Enter your username to connect to the enterprise document system.</div>
        <div className="field">
          <label>Username</label>
          <input
            value={username}
            onChange={e => setUsername(e.target.value)}
            onKeyDown={e => e.key === "Enter" && handleLogin()}
            placeholder="e.g. alice"
          />
        </div>
        <button className="auth-btn" onClick={handleLogin} disabled={loading}>
          {loading ? "Connecting…" : "Connect →"}
        </button>
        {error && <div className="auth-error">{error}</div>}
      </div>
    </div>
  );
}

// ─── Main App ─────────────────────────────────────────────────────────────────
export default function App() {
  const [token, setToken] = useState(null);
  const [username, setUsername] = useState("");
  const [messages, setMessages] = useState([]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [docs, setDocs] = useState([]);
  const [filterSource, setFilterSource] = useState(null);
  const [health, setHealth] = useState(null);
  const [toast, setToast] = useState(null);
  const [dragOver, setDragOver] = useState(false);
  const [chatTitle, setChatTitle] = useState("New conversation");

  const bottomRef = useRef(null);
  const textareaRef = useRef(null);
  const toastTimer = useRef(null);

  // Auto-scroll
  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  // Health poll
  useEffect(() => {
    if (!token) return;
    const poll = async () => {
      const h = await fetchHealth(token).catch(() => null);
      setHealth(h);
    };
    poll();
    const id = setInterval(poll, 15000);
    return () => clearInterval(id);
  }, [token]);

  const showToast = useCallback((msg) => {
    setToast(msg);
    clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(null), 3000);
  }, []);

  const handleAuth = useCallback((t, u) => {
    setToken(t);
    setUsername(u);
  }, []);

  // Textarea auto-resize
  const handleInputChange = (e) => {
    setInput(e.target.value);
    const ta = textareaRef.current;
    if (ta) {
      ta.style.height = "auto";
      ta.style.height = Math.min(ta.scrollHeight, 160) + "px";
    }
  };

  // File upload
  const handleFiles = async (files) => {
    for (const file of files) {
      const ext = file.name.split(".").pop().toLowerCase();
      if (!["pdf", "txt", "docx", "md"].includes(ext)) {
        showToast(`⚠️ Unsupported: ${file.name}`);
        continue;
      }

      const docEntry = {
        name: file.name,
        size: (file.size / 1024).toFixed(1) + " KB",
        status: "indexing",
        id: Date.now() + file.name,
      };
      setDocs(prev => [docEntry, ...prev]);

      try {
        await uploadFile(file, token, (result) => {
          setDocs(prev =>
            prev.map(d =>
              d.id === docEntry.id
                ? { ...d, status: result?.status === "ingested" ? "indexed" : "skipped", chunks: result?.chunks }
                : d
            )
          );
          showToast(
            result?.status === "ingested"
              ? `✅ ${file.name} — ${result.chunks} chunks`
              : `⏭ ${file.name} — already indexed`
          );
        });
      } catch {
        setDocs(prev =>
          prev.map(d => d.id === docEntry.id ? { ...d, status: "error" } : d)
        );
        showToast(`❌ Failed: ${file.name}`);
      }
    }
  };

  const handleDrop = (e) => {
    e.preventDefault();
    setDragOver(false);
    handleFiles(Array.from(e.dataTransfer.files));
  };

  // Send query
  const sendMessage = async (question) => {
    if (!question.trim() || loading) return;

    const q = question.trim();
    setInput("");
    if (textareaRef.current) textareaRef.current.style.height = "auto";

    if (messages.length === 0) setChatTitle(q.slice(0, 48));

    setMessages(prev => [...prev, { role: "user", content: q, id: Date.now() }]);

    const aiId = Date.now() + 1;
    setMessages(prev => [...prev, { role: "ai", content: "", thinking: true, id: aiId }]);
    setLoading(true);

    try {
      const res = await fetch(`${API_BASE}/query`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ question: q, filter_source: filterSource, stream: true }),
      });

      if (!res.ok) throw new Error(await res.text());

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let sources = [];
      let fullText = "";

      // Mark as streaming (not thinking)
      setMessages(prev =>
        prev.map(m => m.id === aiId ? { ...m, thinking: false, streaming: true, content: "" } : m)
      );

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        const raw = decoder.decode(value);
        const lines = raw.split("\n");

        for (const line of lines) {
          if (line.startsWith("event: sources")) continue;
          if (line.startsWith("data: ")) {
            const payload = line.slice(6).trim();
            if (payload === "[DONE]") break;

            // Sources event
            if (payload.startsWith("[{") || payload.startsWith("[]")) {
              try { sources = JSON.parse(payload); } catch {}
              continue;
            }

            try {
              const parsed = JSON.parse(payload);
              if (parsed.token) {
                fullText += parsed.token;
                setMessages(prev =>
                  prev.map(m =>
                    m.id === aiId ? { ...m, content: fullText, sources } : m
                  )
                );
              }
            } catch {}
          }
        }
      }

      // Finalise
      setMessages(prev =>
        prev.map(m =>
          m.id === aiId
            ? { ...m, streaming: false, sources, latency_ms: null }
            : m
        )
      );
    } catch (e) {
      setMessages(prev =>
        prev.map(m =>
          m.id === aiId
            ? {
                ...m,
                thinking: false,
                streaming: false,
                content: `Error: ${e.message}. Make sure the RAG API is running.`,
              }
            : m
        )
      );
    } finally {
      setLoading(false);
    }
  };

  const handleKeyDown = (e) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      sendMessage(input);
    }
  };

  if (!token) return (
    <>
      <style>{CSS}</style>
      <AuthScreen onAuth={handleAuth} />
    </>
  );

  return (
    <>
      <style>{CSS}</style>
      <div className="app">

        {/* ── Sidebar ── */}
        <div className="sidebar">
          <div className="sidebar-header">
            <div className="logo">
              <div className="logo-mark">
                <svg viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2">
                  <path d="M12 2L2 7l10 5 10-5-10-5zM2 17l10 5 10-5M2 12l10 5 10-5" />
                </svg>
              </div>
              <div>
                <div className="logo-text">DocRAG</div>
                <div className="logo-sub">Llama 3 · Local</div>
              </div>
            </div>
            <button className="new-chat-btn" onClick={() => { setMessages([]); setChatTitle("New conversation"); setFilterSource(null); }}>
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
                <path d="M12 5v14M5 12h14" />
              </svg>
              New Chat
            </button>
          </div>

          {/* Upload zone */}
          <div
            className={`upload-zone${dragOver ? " drag-over" : ""}`}
            onDragOver={e => { e.preventDefault(); setDragOver(true); }}
            onDragLeave={() => setDragOver(false)}
            onDrop={handleDrop}
          >
            <input
              type="file"
              multiple
              accept=".pdf,.txt,.docx,.md"
              onChange={e => handleFiles(Array.from(e.target.files))}
            />
            <div className="upload-icon">⬆</div>
            <div className="upload-label">
              <span>Upload documents</span><br />
              PDF, DOCX, TXT, MD
            </div>
          </div>

          {/* Doc list */}
          <div className="doc-list">
            {docs.length > 0 && <div className="doc-list-title">Documents</div>}
            {docs.map(doc => (
              <div
                key={doc.id}
                className={`doc-item${filterSource === doc.name ? " active" : ""}`}
                onClick={() => setFilterSource(filterSource === doc.name ? null : doc.name)}
                title={filterSource === doc.name ? "Click to remove filter" : "Click to filter by this document"}
              >
                <div className="doc-icon">
                  {doc.name.endsWith(".pdf") ? "📄" : doc.name.endsWith(".docx") ? "📝" : "📃"}
                </div>
                <div className="doc-info">
                  <div className="doc-name">{doc.name}</div>
                  <div className="doc-meta">
                    {doc.status === "indexed" ? `${doc.chunks} chunks · ${doc.size}` : doc.status}
                  </div>
                </div>
                <div className={`doc-status status-${doc.status}`} />
              </div>
            ))}
          </div>

          <div className="sidebar-footer">
            <div className="health-bar">
              <div className={`health-dot ${health?.ollama ? "ok" : "err"}`} />
              Ollama
              <span style={{ margin: "0 4px", color: "var(--border2)" }}>·</span>
              <div className={`health-dot ${health?.qdrant ? "ok" : "err"}`} />
              Qdrant
              {health?.indexed_chunks != null && (
                <>
                  <span style={{ margin: "0 4px", color: "var(--border2)" }}>·</span>
                  {health.indexed_chunks} chunks
                </>
              )}
            </div>
          </div>
        </div>

        {/* ── Main ── */}
        <div className="main">
          <div className="topbar">
            <div className="topbar-title">{chatTitle}</div>
            <div className="model-badge">
              <div className="model-dot" />
              llama3
            </div>
            {health?.indexed_chunks != null && (
              <div className="chunk-badge">{health.indexed_chunks} indexed</div>
            )}
          </div>

          {/* Messages */}
          {messages.length === 0 ? (
            <div className="empty-state">
              <div style={{ fontSize: 36 }}>🔍</div>
              <div className="empty-headline">Ask your documents anything</div>
              <div className="empty-sub">Upload PDFs or documents in the sidebar, then ask questions. Answers are grounded in your documents with source citations.</div>
              <div className="empty-grid">
                {SUGGESTIONS.map((s, i) => (
                  <button key={i} className="suggestion-card" onClick={() => sendMessage(s.text)}>
                    <div className="suggestion-icon">{s.icon}</div>
                    <div className="suggestion-text">{s.text}</div>
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <div className="messages">
              {messages.map(msg => (
                <MessageBubble key={msg.id} msg={msg} />
              ))}
              <div ref={bottomRef} />
            </div>
          )}

          {/* Input */}
          <div className="input-area">
            {filterSource && (
              <div className="filter-pill">
                🔎 Searching in: {filterSource}
                <button onClick={() => setFilterSource(null)}>×</button>
              </div>
            )}
            <div className="input-wrap">
              <textarea
                ref={textareaRef}
                rows={1}
                value={input}
                onChange={handleInputChange}
                onKeyDown={handleKeyDown}
                placeholder="Ask a question about your documents…"
                disabled={loading}
              />
              <button
                className="send-btn"
                onClick={() => sendMessage(input)}
                disabled={!input.trim() || loading}
              >
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
                  <path d="M22 2L11 13M22 2L15 22l-4-9-9-4 20-7z" />
                </svg>
              </button>
            </div>
            <div className="input-hint">↵ send · shift+↵ newline · click a doc to filter search</div>
          </div>
        </div>
      </div>

      {toast && (
        <div className="toast">{toast}</div>
      )}
    </>
  );
}