import { FormEvent, useEffect, useMemo, useRef, useState } from "react";
import {
  Activity,
  Bot,
  CheckCircle2,
  FileUp,
  Loader2,
  RefreshCw,
  Send,
  Trash2,
  Upload,
  XCircle,
} from "lucide-react";
import {
  createDevToken,
  getHealth,
  getIndexStats,
  HealthResponse,
  IndexStats,
  IngestResult,
  Source,
  streamQuery,
  uploadDocuments,
} from "./api";

type ChatMessage = {
  id: string;
  role: "user" | "assistant";
  content: string;
  sources?: Source[];
};

const TOKEN_STORAGE_KEY = "rag-console-token";
const supportedTypes = ".pdf,.txt,.docx,.md";

export default function App() {
  const [token, setToken] = useState<string | null>(() =>
    localStorage.getItem(TOKEN_STORAGE_KEY),
  );
  const [health, setHealth] = useState<HealthResponse | null>(null);
  const [stats, setStats] = useState<IndexStats | null>(null);
  const [question, setQuestion] = useState("");
  const [filterSource, setFilterSource] = useState("");
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [isQuerying, setIsQuerying] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [forceUpload, setForceUpload] = useState(false);
  const [selectedFiles, setSelectedFiles] = useState<File[]>([]);
  const [ingestResults, setIngestResults] = useState<IngestResult[]>([]);
  const [error, setError] = useState<string | null>(null);
  const endRef = useRef<HTMLDivElement | null>(null);

  const apiReady = Boolean(token);
  const indexedChunks = stats?.points_count ?? health?.indexed_chunks ?? 0;

  const sourceOptions = useMemo(() => {
    const names = new Set<string>();
    for (const message of messages) {
      message.sources?.forEach((source) => names.add(source.source));
    }
    ingestResults.forEach((result) => names.add(result.file));
    return Array.from(names).sort();
  }, [ingestResults, messages]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, isQuerying]);

  useEffect(() => {
    let ignore = false;

    async function initialize() {
      try {
        const activeToken = await getOrCreateToken(token);
        if (ignore) return;

        setToken(activeToken);
        localStorage.setItem(TOKEN_STORAGE_KEY, activeToken);

        try {
          await refreshSystem(activeToken, { throwOnError: true });
        } catch (err) {
          if (!isAuthError(err)) throw err;

          const renewedToken = await getOrCreateToken(null, true);
          if (ignore) return;

          setToken(renewedToken);
          localStorage.setItem(TOKEN_STORAGE_KEY, renewedToken);
          await refreshSystem(renewedToken, { throwOnError: true });
        }
      } catch (err) {
        if (!ignore) setError(toErrorMessage(err));
      }
    }

    initialize();
    return () => {
      ignore = true;
    };
  }, []);

  async function refreshSystem(
    activeToken = token,
    options?: { throwOnError?: boolean },
  ) {
    try {
      setError(null);
      const nextHealth = await getHealth();
      setHealth(nextHealth);
      if (activeToken) {
        const nextStats = await getIndexStats(activeToken);
        setStats(nextStats);
      }
    } catch (err) {
      if (options?.throwOnError) {
        throw err;
      }
      setError(toErrorMessage(err));
    }
  }

  async function getOrCreateToken(
    currentToken: string | null,
    forceRenew = false,
  ): Promise<string> {
    if (currentToken && !forceRenew) {
      return currentToken;
    }

    const nextToken = await createDevToken();
    setToken(nextToken);
    localStorage.setItem(TOKEN_STORAGE_KEY, nextToken);
    return nextToken;
  }

  function isAuthError(error: unknown): boolean {
    const message = toErrorMessage(error);
    return /could not validate credentials|not authenticated|invalid token|401/i.test(
      message,
    );
  }

  async function handleUpload() {
    if (!token || selectedFiles.length === 0) return;

    try {
      setError(null);
      setIsUploading(true);
      const response = await uploadDocuments(selectedFiles, forceUpload, token);
      setIngestResults(response.results);
      setSelectedFiles([]);
      await refreshSystem(token);
    } catch (err) {
      setError(toErrorMessage(err));
    } finally {
      setIsUploading(false);
    }
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    const trimmed = question.trim();
    if (!trimmed || !token || isQuerying) return;

    const userMessage: ChatMessage = {
      id: crypto.randomUUID(),
      role: "user",
      content: trimmed,
    };
    const assistantId = crypto.randomUUID();
    const assistantMessage: ChatMessage = {
      id: assistantId,
      role: "assistant",
      content: "",
      sources: [],
    };

    setMessages((current) => [...current, userMessage, assistantMessage]);
    setQuestion("");
    setError(null);
    setIsQuerying(true);

    try {
      await streamQuery(
        trimmed,
        token,
        {
          onToken: (nextToken) => {
            setMessages((current) =>
              current.map((message) =>
                message.id === assistantId
                  ? { ...message, content: message.content + nextToken }
                  : message,
              ),
            );
          },
          onSources: (sources) => {
            setMessages((current) =>
              current.map((message) =>
                message.id === assistantId ? { ...message, sources } : message,
              ),
            );
          },
        },
        filterSource.trim(),
      );
    } catch (err) {
      setError(toErrorMessage(err));
      setMessages((current) =>
        current.map((message) =>
          message.id === assistantId && !message.content
            ? {
                ...message,
                content: "The query failed. Check the backend services and try again.",
              }
            : message,
        ),
      );
    } finally {
      setIsQuerying(false);
    }
  }

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <div className="brand">
          <div className="brand-mark">
            <Bot size={22} aria-hidden="true" />
          </div>
          <div>
            <h1>RAG Console</h1>
            <p>Local document assistant</p>
          </div>
        </div>

        <section className="panel">
          <div className="panel-header">
            <h2>System</h2>
            <button
              className="icon-button"
              type="button"
              title="Refresh status"
              onClick={() => refreshSystem()}
            >
              <RefreshCw size={16} aria-hidden="true" />
            </button>
          </div>
          <StatusRow label="API" active={health?.status === "ok"} />
          <StatusRow label="Ollama" active={Boolean(health?.ollama)} />
          <StatusRow label="Qdrant" active={Boolean(health?.qdrant)} />
          <div className="metric-row">
            <span>Indexed chunks</span>
            <strong>{indexedChunks.toLocaleString()}</strong>
          </div>
          {stats?.status && (
            <div className="metric-row">
              <span>Collection</span>
              <strong>{stats.status}</strong>
            </div>
          )}
          <div className="token-state">
            <Activity size={15} aria-hidden="true" />
            {apiReady ? "Dev token ready" : "Connecting"}
          </div>
        </section>

        <section className="panel">
          <div className="panel-header">
            <h2>Documents</h2>
          </div>
          <label className="drop-zone">
            <FileUp size={24} aria-hidden="true" />
            <span>{selectedFiles.length ? fileSummary(selectedFiles) : "Choose files"}</span>
            <input
              type="file"
              multiple
              accept={supportedTypes}
              onChange={(event) =>
                setSelectedFiles(Array.from(event.currentTarget.files ?? []))
              }
            />
          </label>

          <label className="toggle-row">
            <input
              type="checkbox"
              checked={forceUpload}
              onChange={(event) => setForceUpload(event.currentTarget.checked)}
            />
            <span>Force re-ingest</span>
          </label>

          <button
            className="primary-button"
            type="button"
            disabled={!token || selectedFiles.length === 0 || isUploading}
            onClick={handleUpload}
          >
            {isUploading ? (
              <Loader2 className="spin" size={17} aria-hidden="true" />
            ) : (
              <Upload size={17} aria-hidden="true" />
            )}
            Upload
          </button>

          {ingestResults.length > 0 && (
            <div className="result-list">
              {ingestResults.map((result) => (
                <div className="result-item" key={`${result.file}-${result.status}`}>
                  <span>{result.file}</span>
                  <strong data-status={result.status}>{result.status}</strong>
                </div>
              ))}
            </div>
          )}
        </section>
      </aside>

      <main className="workspace">
        <header className="topbar">
          <div>
            <p className="eyebrow">Ask your indexed documents</p>
            <h2>Chat</h2>
          </div>
          <button
            className="secondary-button"
            type="button"
            onClick={() => setMessages([])}
            disabled={messages.length === 0 || isQuerying}
          >
            <Trash2 size={16} aria-hidden="true" />
            Clear
          </button>
        </header>

        {error && <div className="error-banner">{error}</div>}

        <section className="chat-window" aria-live="polite">
          {messages.length === 0 ? (
            <div className="empty-state">
              <Bot size={32} aria-hidden="true" />
              <h3>Ready for a question</h3>
              <p>Upload documents or ask against the current index.</p>
            </div>
          ) : (
            messages.map((message) => (
              <article className={`message ${message.role}`} key={message.id}>
                <div className="message-role">
                  {message.role === "user" ? "You" : "Assistant"}
                </div>
                <p>{message.content || (isQuerying ? "Thinking..." : "")}</p>
                {message.sources && message.sources.length > 0 && (
                  <div className="sources">
                    {message.sources.map((source, index) => (
                      <span className="source-chip" key={`${source.source}-${index}`}>
                        {source.source}
                        {source.page ? ` p.${source.page}` : ""}
                        {typeof source.score === "number"
                          ? ` ${source.score.toFixed(2)}`
                          : ""}
                      </span>
                    ))}
                  </div>
                )}
              </article>
            ))
          )}
          <div ref={endRef} />
        </section>

        <form className="composer" onSubmit={handleSubmit}>
          <select
            aria-label="Filter source"
            value={filterSource}
            onChange={(event) => setFilterSource(event.currentTarget.value)}
          >
            <option value="">All sources</option>
            {sourceOptions.map((source) => (
              <option value={source} key={source}>
                {source}
              </option>
            ))}
          </select>
          <textarea
            value={question}
            onChange={(event) => setQuestion(event.currentTarget.value)}
            placeholder="Ask a question..."
            rows={1}
            onKeyDown={(event) => {
              if (event.key === "Enter" && !event.shiftKey) {
                event.preventDefault();
                event.currentTarget.form?.requestSubmit();
              }
            }}
          />
          <button
            className="send-button"
            type="submit"
            title="Send question"
            disabled={!question.trim() || !token || isQuerying}
          >
            {isQuerying ? (
              <Loader2 className="spin" size={18} aria-hidden="true" />
            ) : (
              <Send size={18} aria-hidden="true" />
            )}
          </button>
        </form>
      </main>
    </div>
  );
}

function StatusRow({ label, active }: { label: string; active: boolean }) {
  return (
    <div className="status-row">
      <span>{label}</span>
      <strong className={active ? "ok" : "down"}>
        {active ? (
          <CheckCircle2 size={15} aria-hidden="true" />
        ) : (
          <XCircle size={15} aria-hidden="true" />
        )}
        {active ? "Online" : "Offline"}
      </strong>
    </div>
  );
}

function fileSummary(files: File[]) {
  if (files.length === 1) return files[0].name;
  return `${files.length} files selected`;
}

function toErrorMessage(error: unknown): string {
  if (error instanceof Error) return error.message;
  return "Something went wrong.";
}
