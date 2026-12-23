export class ApiError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

export async function api(path, { token, method = 'GET', body, signal } = {}) {
  const headers = { Accept: 'application/json' };
  if (token) headers.Authorization = `Bearer ${token}`;
  if (body && !(body instanceof FormData) && !(body instanceof URLSearchParams)) {
    headers['Content-Type'] = 'application/json';
    body = JSON.stringify(body);
  }
  let response;
  try {
    response = await fetch('/api' + path, { method, headers, body, signal, cache: 'no-store' });
  } catch (error) {
    if (error.name === 'AbortError') throw error;
    throw new ApiError(0, 'Could not reach HireIQ. Check that the backend is running on port 8001.');
  }
  if (response.status === 204) return null;
  let data;
  try {
    data = await response.json();
  } catch {
    throw new ApiError(response.status, 'The backend returned an unexpected response. Check its PowerShell window.');
  }
  if (!response.ok) {
    const detail = typeof data.detail === 'string' ? data.detail :
      response.status === 422 ? 'Please check your input and try again.' :
      'Something went wrong. Please try again.';
    throw new ApiError(response.status, detail);
  }
  return data;
}

export function login(email, password, signal) {
  return api('/auth/login', {
    method: 'POST', body: new URLSearchParams({ username: email.trim(), password }), signal,
  });
}
