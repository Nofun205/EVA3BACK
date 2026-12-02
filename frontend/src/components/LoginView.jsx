import React, { useState } from 'react'
import { ShieldCheck, Lock, User, AlertTriangle, Server } from 'lucide-react'
import { API_BASE_URL, loginJWT } from '../api'

export default function LoginView({ onLoginSuccess }) {
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  const handleSubmit = async (e) => {
    e.preventDefault()
    setError('')
    setLoading(true)
    try {
      const session = await loginJWT(username.trim(), password)
      onLoginSuccess(session.user)
    } catch (err) {
      setError(err.message || 'Credenciales inválidas o error de conexión con la API.')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-slate-950 via-slate-900 to-slate-950 p-4">
      <div className="w-full max-w-md bg-slate-900/90 border border-slate-800 rounded-2xl shadow-2xl p-8 backdrop-blur">
        <div className="flex items-center gap-3 mb-6">
          <div className="w-12 h-12 rounded-xl bg-amber-500/15 border border-amber-500/30 flex items-center justify-center text-amber-400">
            <ShieldCheck className="w-7 h-7" />
          </div>
          <div>
            <h1 className="text-xl font-extrabold tracking-tight text-white">BUILDCORP</h1>
            <p className="text-xs text-slate-400">Control de Maquinaria · API RESTful + JWT</p>
          </div>
        </div>

        <div className="mb-6 rounded-xl bg-slate-950/70 border border-slate-800 p-3 flex items-center gap-2 text-xs text-slate-400">
          <Server className="w-4 h-4 text-emerald-400 shrink-0" />
          <span className="truncate">
            Endpoint API: <code className="text-emerald-300">{API_BASE_URL}</code>
          </span>
        </div>

        {error && (
          <div className="mb-4 rounded-xl bg-rose-500/10 border border-rose-500/30 p-3 text-sm text-rose-300 flex items-start gap-2">
            <AlertTriangle className="w-4 h-4 mt-0.5 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold uppercase tracking-wider text-slate-400 mb-1.5">
              Usuario
            </label>
            <div className="relative">
              <User className="w-4 h-4 text-slate-500 absolute left-3.5 top-3.5" />
              <input
                type="text"
                required
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="admin o bodeguero"
                className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-white placeholder-slate-500 focus:outline-none focus:border-amber-500 transition"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold uppercase tracking-wider text-slate-400 mb-1.5">
              Contraseña
            </label>
            <div className="relative">
              <Lock className="w-4 h-4 text-slate-500 absolute left-3.5 top-3.5" />
              <input
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-white placeholder-slate-500 focus:outline-none focus:border-amber-500 transition"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full py-3 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-sm transition disabled:opacity-50"
          >
            {loading ? 'Autenticando con JWT...' : 'Iniciar Sesión (JWT Bearer)'}
          </button>
        </form>

        <div className="mt-6 pt-5 border-t border-slate-800 text-xs text-slate-500 space-y-1">
          <p className="font-semibold text-slate-400">Arquitectura Distribuida en AWS Cloud</p>
          <p>EC2 Frontend → Amazon API Gateway → EC2 Backend DRF → RDS PostgreSQL &amp; S3</p>
        </div>
      </div>
    </div>
  )
}

