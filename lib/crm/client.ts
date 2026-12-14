/**
 * Browser-side helper for calling the admin API. Sends the CSRF token the server
 * set in the readable crm_csrf cookie, and sends you to the login page if the
 * session has ended.
 */
export class ApiError extends Error {
  constructor(
    message: string,
    public status: number,
    public fieldErrors?: Record<string, string[] | undefined>,
  ) {
    super(message);
  }
}

function csrfToken() {
  const c = document.cookie.split("; ").find((x) => x.startsWith("crm_csrf="));
  return c ? decodeURIComponent(c.slice("crm_csrf=".length)) : "";
}

type Options = { method?: "GET" | "POST" | "PATCH" | "PUT" | "DELETE"; body?: unknown; form?: FormData };

export async function api<T = Record<string, any>>(url: string, { method = "GET", body, form }: Options = {}): Promise<T> {
  const headers: Record<string, string> = {};
  if (method !== "GET") headers["x-csrf-token"] = csrfToken();
  if (body !== undefined) headers["content-type"] = "application/json";

  let res: Response;
  try {
    res = await fetch(url, {
      method,
      headers,
      credentials: "same-origin",
      body: form ?? (body !== undefined ? JSON.stringify(body) : undefined),
    });
  } catch {
    throw new ApiError("Network error. Check your connection and try again.", 0);
  }

  if (res.status === 401) {
    window.location.href = `/admin/login?next=${encodeURIComponent(window.location.pathname + window.location.search)}`;
    throw new ApiError("Your session has ended. Please sign in again.", 401);
  }

  const data = await res.json().catch(() => null);
  if (!res.ok || !data?.ok) {
    const err = new ApiError(data?.error ?? `Request failed (${res.status}).`, res.status, data?.fieldErrors);
    // Keep extra details the server sent (for example the matching contact on a duplicate).
    if (data && typeof data === "object") {
      for (const [k, v] of Object.entries(data)) if (!["ok", "error", "fieldErrors"].includes(k)) (err as unknown as Record<string, unknown>)[k] = v;
    }
    throw err;
  }
  return data as T;
}
