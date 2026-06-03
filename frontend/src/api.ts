export type HealthResponse = {
  status: string;
  ollama: boolean;
  qdrant: boolean;
  indexed_chunks: number;
};

export type Source = {
  source: string;
  page?: number | null;
  score?: number | null;
};

export type IngestResult = {
  file: string;
  status: "ingested" | "skipped" | "error" | string;
  chunks?: number;
  latency_ms?: number;
  reason?: string;
};

export type IngestResponse = {
  results: IngestResult[];
};

export type IndexStats = {
  vector_count?: number | null;
  points_count?: number | null;
  status?: string;
};

export type StreamHandlers = {
  onToken: (token: string) => void;
  onSources: (sources: Source[]) => void;
};

const API_BASE_URL =
  import.meta.env.VITE_API_BASE_URL ?? "http://localhost:8000/api/v1";

async function request<T>(
  path: string,
  options: RequestInit = {},
  token?: string | null,
): Promise<T> {
  const headers = new Headers(options.headers);
  if (token) {
    headers.set("Authorization", `Bearer ${token}`);
  }

  const response = await fetch(`${API_BASE_URL}${path}`, {
    ...options,
    headers,
  });

  if (!response.ok) {
    const detail = await response.text();
    throw new Error(detail || `Request failed with ${response.status}`);
  }

  return response.json() as Promise<T>;
}

export async function createDevToken(subject = "dev-user"): Promise<string> {
  const response = await request<{ access_token: string }>(
    `/token?subject=${encodeURIComponent(subject)}`,
    { method: "POST" },
  );
  return response.access_token;
}

export function getHealth(): Promise<HealthResponse> {
  return request<HealthResponse>("/health");
}

export function getIndexStats(token: string): Promise<IndexStats> {
  return request<IndexStats>("/ingest/stats", undefined, token);
}

export async function uploadDocuments(
  files: File[],
  force: boolean,
  token: string,
): Promise<IngestResponse> {
  const body = new FormData();
  files.forEach((file) => body.append("files", file));

  return request<IngestResponse>(
    `/ingest/upload?force=${force}`,
    {
      method: "POST",
      body,
    },
    token,
  );
}

export async function streamQuery(
  question: string,
  token: string,
  handlers: StreamHandlers,
  filterSource?: string,
): Promise<void> {
  const response = await fetch(`${API_BASE_URL}/query`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({
      question,
      filter_source: filterSource || null,
      stream: true,
    }),
  });

  if (!response.ok || !response.body) {
    const detail = await response.text();
    throw new Error(detail || `Query failed with ${response.status}`);
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";

  while (true) {
    const { value, done } = await reader.read();
    if (done) break;

    buffer += decoder.decode(value, { stream: true });
    const events = buffer.split("\n\n");
    buffer = events.pop() ?? "";

    for (const event of events) {
      parseServerEvent(event, handlers);
    }
  }

  if (buffer.trim()) {
    parseServerEvent(buffer, handlers);
  }
}

function parseServerEvent(event: string, handlers: StreamHandlers): void {
  const lines = event.split("\n").map((line) => line.trimEnd());
  const eventType = lines
    .find((line) => line.startsWith("event:"))
    ?.replace("event:", "")
    .trim();
  const data = lines
    .filter((line) => line.startsWith("data:"))
    .map((line) => line.replace("data:", "").trimStart())
    .join("\n");

  if (!data || data === "[DONE]") return;

  if (eventType === "sources") {
    try {
      handlers.onSources(JSON.parse(data) as Source[]);
    } catch {
      handlers.onSources([]);
    }
    return;
  }

  try {
    const payload = JSON.parse(data) as { token?: string };
    handlers.onToken(payload.token ?? "");
  } catch {
    handlers.onToken(data);
  }
}
