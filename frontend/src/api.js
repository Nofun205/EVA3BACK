const RAW_API_URL = import.meta.env.VITE_API_URL || 'http://127.0.0.1:8000'
export const API_BASE_URL = RAW_API_URL.replace(/\/+$/, '')

const TOKEN_KEYS = {
  access: 'buildcorp_access_token',
  refresh: 'buildcorp_refresh_token',
  user: 'buildcorp_user',
}

export function getStoredSession() {
  const access = sessionStorage.getItem(TOKEN_KEYS.access)
  const refresh = sessionStorage.getItem(TOKEN_KEYS.refresh)
  const rawUser = sessionStorage.getItem(TOKEN_KEYS.user)
  let user = null
  try {
    user = rawUser ? JSON.parse(rawUser) : null
  } catch {
    user = null
  }
  return { access, refresh, user }
}

export function saveSession({ access, refresh, user }) {
  if (access) sessionStorage.setItem(TOKEN_KEYS.access, access)
  if (refresh) sessionStorage.setItem(TOKEN_KEYS.refresh, refresh)
  if (user) sessionStorage.setItem(TOKEN_KEYS.user, JSON.stringify(user))
}

export function clearSession() {
  sessionStorage.removeItem(TOKEN_KEYS.access)
  sessionStorage.removeItem(TOKEN_KEYS.refresh)
  sessionStorage.removeItem(TOKEN_KEYS.user)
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

