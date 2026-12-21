// Small wrapper around fetch for calling the API. The login cookie is sent automatically.

export class ApiError extends Error {
  constructor(status, message, details) {
    super(message);
    this.status = status;
    this.details = details;
  }
}

async function request(method, path, body) {
  const res = await fetch(`/api${path}`, {
    method,
    credentials: "include",
    headers: body !== undefined ? { "Content-Type": "application/json" } : undefined,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  if (res.status === 204) return null;
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    // Turn field errors into a readable sentence, e.g. "password: Must be at least 8 characters".
    const fields = data.details ? Object.entries(data.details).map(([k, v]) => `${k}: ${v.join(", ")}`).join("; ") : "";
    throw new ApiError(res.status, fields || data.error || `Request failed (${res.status})`, data.details);
  }
  return data;
}

export const api = {
  get: (path) => request("GET", path),
  post: (path, body = {}) => request("POST", path, body),
  put: (path) => request("PUT", path),
  patch: (path, body) => request("PATCH", path, body),
  delete: (path, body) => request("DELETE", path, body),
};
