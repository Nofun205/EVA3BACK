const RAW_API_URL = import.meta.env.VITE_API_URL || 'http://127.0.0.1:8000'
export const API_BASE_URL = RAW_API_URL.replace(/\/+$/, '')

// Mitigación SAST (SonarQube / OWASP): almacenamiento de tokens JWT exclusivamente
// en memoria del módulo (evita Browser Storage Poisoning y robo de tokens por XSS).
const JWT_PATTERN = /^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/

let memorySession = {
  access: null,
  refresh: null,
  user: null,
}

function isValidJwt(token) {
  return typeof token === 'string' && token.length <= 2048 && JWT_PATTERN.test(token)
}

function sanitizeUser(user) {
  if (!user || typeof user !== 'object') return null
  return {
    id: Number(user.id) || 0,
    username: String(user.username || ''),
    email: String(user.email || ''),
    first_name: String(user.first_name || ''),
    last_name: String(user.last_name || ''),
    is_staff: Boolean(user.is_staff),
    is_superuser: Boolean(user.is_superuser),
    role: user.role === 'ADMIN' ? 'ADMIN' : 'OPERADOR',
  }
}

export function getStoredSession() {
  return { ...memorySession }
}

export function saveSession({ access, refresh, user }) {
  if (isValidJwt(access)) memorySession.access = access
  if (isValidJwt(refresh)) memorySession.refresh = refresh
  if (user) memorySession.user = sanitizeUser(user)
}

export function clearSession() {
  memorySession = { access: null, refresh: null, user: null }
}

function extractErrorMessage(data, status) {
  if (status === 429) {
    return 'HTTP 429 Too Many Requests: Límite de solicitudes (Rate Limit) alcanzado en Amazon API Gateway. Espere unos segundos.'
  }
  if (status === 403) {
    return data?.detail || 'HTTP 403 Forbidden: Tu rol de usuario no tiene permisos para esta operación.'
  }
  if (!data) return `Error HTTP ${status}`
  if (typeof data === 'string') return data
  if (data.detail) return data.detail
  if (data.error) return data.error
  const entries = Object.entries(data)
    .map(([key, val]) => `${key}: ${Array.isArray(val) ? val.join(', ') : val}`)
    .join(' | ')
  return entries || `Error HTTP ${status}`
}

async function refreshAccessToken() {
  const { refresh } = getStoredSession()
  if (!refresh) return null

  const res = await fetch(`${API_BASE_URL}/api/token/refresh/`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ refresh }),
  })
  if (!res.ok) {
    clearSession()
    return null
  }
  const data = await res.json()
  saveSession({ access: data.access, refresh: data.refresh || refresh })
  return data.access
}

export async function apiRequest(path, { method = 'GET', body = null, auth = true } = {}) {
  const headers = { Accept: 'application/json' }
  if (body !== null) {
    headers['Content-Type'] = 'application/json'
  }
  if (auth) {
    const { access } = getStoredSession()
    if (access) {
      headers.Authorization = `Bearer ${access}`
    }
  }

  let response = await fetch(`${API_BASE_URL}${path}`, {
    method,
    headers,
    body: body !== null ? JSON.stringify(body) : undefined,
  })

  // Intento único de refresco automático si expiró el Access Token JWT
  if (response.status === 401 && auth) {
    const newAccess = await refreshAccessToken()
    if (newAccess) {
      headers.Authorization = `Bearer ${newAccess}`
      response = await fetch(`${API_BASE_URL}${path}`, {
        method,
        headers,
        body: body !== null ? JSON.stringify(body) : undefined,
      })
    }
  }

  if (response.status === 204) {
    return null
  }

  let data = null
  try {
    data = await response.json()
  } catch {
    data = null
  }

  if (!response.ok) {
    const err = new Error(extractErrorMessage(data, response.status))
    err.status = response.status
    err.data = data
    throw err
  }

  return data
}

export async function loginJWT(username, password) {
  const data = await apiRequest('/api/token/', {
    method: 'POST',
    body: { username, password },
    auth: false,
  })
  saveSession({
    access: data.access,
    refresh: data.refresh,
    user: data.user,
  })
  return data
}

export async function logoutJWT() {
  const { refresh } = getStoredSession()
  try {
    if (refresh) {
      await apiRequest('/api/token/logout/', {
        method: 'POST',
        body: { refresh },
      })
    }
  } catch {
    // Aunque el token ya haya expirado, limpiamos la sesión local
  } finally {
    clearSession()
  }
}

export function unwrapList(payload) {
  if (Array.isArray(payload)) return payload
  if (payload && Array.isArray(payload.results)) return payload.results
  return []
}

