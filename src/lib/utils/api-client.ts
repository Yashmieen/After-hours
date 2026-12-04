export interface ApiEnvelope<T> {
  ok: boolean;
  data?: T;
  error?: {
    code: string;
    message: string;
    details?: unknown;
  };
}

export async function apiFetch<T>(
  url: string,
  init?: RequestInit
): Promise<T> {
  const res = await fetch(url, {
    ...init,
    headers: {
      "Content-Type": "application/json",
      ...(init?.headers || {}),
    },
  });

  const json = (await res.json().catch(() => ({}))) as ApiEnvelope<T>;
  if (!res.ok || !json.ok) {
    const errMsg = json.error?.message || `Request failed (${res.status})`;
    const error = new Error(errMsg) as Error & { code?: string; status?: number };
    error.code = json.error?.code;
    error.status = res.status;
    throw error;
  }

  return json.data as T;
}
