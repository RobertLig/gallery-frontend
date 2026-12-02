const configuredApiUrl = (process.env.REACT_APP_API_URL || "http://localhost:8080").replace(/\/+$/, "");
const API_BASE = configuredApiUrl.endsWith("/api/v1") ? configuredApiUrl : `${configuredApiUrl}/api/v1`;
const TOKEN_KEY = "nurt.accessToken";
const USER_KEY = "nurt.user";
let refreshPromise;
let refreshPromiseVersion;
let sessionVersion = 0;

export function getAccessToken() {
  return window.sessionStorage.getItem(TOKEN_KEY) || "";
}

export function getStoredUser() {
  try {
    return JSON.parse(window.sessionStorage.getItem(USER_KEY) || "null");
  } catch {
    return null;
  }
}

export function saveSession(accessToken, user) {
  sessionVersion += 1;
  window.sessionStorage.setItem(TOKEN_KEY, accessToken);
  if (user) window.sessionStorage.setItem(USER_KEY, JSON.stringify(user));
  window.dispatchEvent(new CustomEvent("nurt:session", { detail: { accessToken, user } }));
}

export function clearSession() {
  sessionVersion += 1;
  window.sessionStorage.removeItem(TOKEN_KEY);
  window.sessionStorage.removeItem(USER_KEY);
  window.dispatchEvent(new Event("nurt:session-expired"));
}

function tokenExpiresAt(token) {
  try {
    const encoded = token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/");
    const payload = JSON.parse(window.atob(encoded.padEnd(Math.ceil(encoded.length / 4) * 4, "=")));
    return typeof payload.exp === "number" ? payload.exp * 1000 : null;
  } catch {
    return null;
  }
}

async function readResponse(response) {
  const text = await response.text();
  if (!text) return null;
  try {
    return JSON.parse(text);
  } catch {
    return text;
  }
}

function responseError(result, status) {
  if (typeof result === "string" && result) return result;
  if (result?.message) return result.message;
  if (result?.detail) return result.detail;
  if (Array.isArray(result?.violations) && result.violations.length) {
    return result.violations.map((item) => item.message).filter(Boolean).join(" ");
  }
  return `Request failed (${status})`;
}

export async function refreshSession() {
  const versionAtStart = sessionVersion;
  if (!refreshPromise || refreshPromiseVersion !== versionAtStart) {
    const pending = (async () => {
      const response = await fetch(`${API_BASE}/auth/refresh`, {
        method: "POST",
        credentials: "include",
        headers: {
          Accept: "application/json",
          "Accept-Language": navigator.language || "en",
        },
      });
      const result = await readResponse(response);
      if (!response.ok || !result?.accessToken) {
        const error = new Error(responseError(result, response.status));
        error.status = response.status;
        throw error;
      }
      saveSession(result.accessToken, result.user || getStoredUser());
      return result;
    })();
    refreshPromise = pending;
    refreshPromiseVersion = versionAtStart;
    pending.finally(() => {
      if (refreshPromise === pending) {
        refreshPromise = null;
        refreshPromiseVersion = null;
      }
    }).catch(() => {});
  }
  return refreshPromise;
}

export async function apiRequest(path, { method = "GET", body, headers = {}, token } = {}, retry = true) {
  let currentToken = token === undefined ? getAccessToken() : token;
  const expiry = currentToken ? tokenExpiresAt(currentToken) : null;
  if (currentToken && expiry !== null && expiry <= Date.now() + 30_000 && retry && path !== "/auth/refresh") {
    try {
      currentToken = (await refreshSession()).accessToken;
    } catch (error) {
      if (error.status === 401) clearSession();
      throw error;
    }
  }

  const requestHeaders = {
    Accept: "application/json",
    "Accept-Language": navigator.language || "en",
    ...headers,
  };
  if (body !== undefined) requestHeaders["Content-Type"] = "application/json";
  if (currentToken) requestHeaders.Authorization = `Bearer ${currentToken}`;

  const response = await fetch(`${API_BASE}${path.startsWith("/") ? path : `/${path}`}`, {
    method,
    credentials: "include",
    headers: requestHeaders,
    ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
  });
  const result = await readResponse(response);

  if (response.status === 401 && currentToken && retry && path !== "/auth/refresh") {
    try {
      const refreshed = await refreshSession();
      return apiRequest(path, { method, body, headers, token: refreshed.accessToken }, false);
    } catch (error) {
      if (error.status === 401) clearSession();
      throw error;
    }
  }
  if (response.status === 401 && currentToken && !retry) {
    clearSession();
  }
  if (!response.ok) {
    const error = new Error(responseError(result, response.status));
    error.status = response.status;
    error.payload = result;
    throw error;
  }
  return result;
}

export async function uploadPhoto(uploadUrl, file, requiredHeaders = {}) {
  const response = await fetch(uploadUrl, {
    method: "PUT",
    headers: { "Content-Type": file.type, ...requiredHeaders },
    body: file,
  });
  if (!response.ok) throw new Error(`Photo upload failed (${response.status})`);
}

export async function downloadAccountExport() {
  const data = await apiRequest("/users/me/export");
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = "nurt-gallery-account.json";
  anchor.click();
  URL.revokeObjectURL(url);
}
