import React, { useEffect, useState } from 'react'
import {
  Wrench,
  Building2,
  ClipboardList,
  AlertOctagon,
  Database,
  HardDrive,
  Shield,
  RefreshCw,
  CheckCircle2,
} from 'lucide-react'
import { API_BASE_URL, apiRequest } from '../api'

export default function DashboardView() {
  const [stats, setStats] = useState(null)
  const [health, setHealth] = useState(null)
  const [profile, setProfile] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const cargarDatos = async () => {
    setLoading(true)
    setError('')
    try {
      const [s, h, p] = await Promise.all([
        apiRequest('/api/dashboard/stats/'),
        apiRequest('/api/health/', { auth: false }),
        apiRequest('/api/me/'),
      ])
      setStats(s)
      setHealth(h)
      setProfile(p)
    } catch (err) {
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    cargarDatos()
  }, [])

  if (loading) {
    return (
      <div className="text-center py-16 text-slate-400">
        Consultando métricas desde la API RESTful...
      </div>
    )
  }

  if (error) {
    return (
      <div className="rounded-2xl bg-rose-500/10 border border-rose-500/30 p-6 text-rose-300">
        <p className="font-bold mb-1">No se pudieron cargar las métricas</p>
        <p className="text-sm">{error}</p>
        <button
          onClick={cargarDatos}
          className="mt-4 px-4 py-2 rounded-lg bg-rose-500/20 hover:bg-rose-500/30 text-sm font-semibold"
        >
          Reintentar
        </button>
      </div>
    )
  }

  const cards = [
    {
      label: 'Herramientas Totales',
      value: stats?.herramientas?.total ?? 0,
      sub: `${stats?.herramientas?.disponibles ?? 0} disponibles · ${stats?.herramientas?.en_uso ?? 0} en uso`,
      icon: Wrench,
      color: 'text-amber-400 bg-amber-500/10 border-amber-500/20',
    },
    {
      label: 'Alquileres Activos',
      value: stats?.alquileres?.activos ?? 0,
      sub: `${stats?.alquileres?.vencidos ?? 0} vencidos · ${stats?.alquileres?.total ?? 0} históricos`,
      icon: ClipboardList,
      color: 'text-sky-400 bg-sky-500/10 border-sky-500/20',
    },
    {
      label: 'Contratistas',
      value: stats?.contratistas?.total ?? 0,
      sub: `${stats?.contratistas?.bloqueados ?? 0} bloqueados · ${stats?.obras?.activas ?? 0} obras activas`,
      icon: Building2,
      color: 'text-emerald-400 bg-emerald-500/10 border-emerald-500/20',
    },
    {
      label: 'Alertas Pendientes',
      value: stats?.alertas_pendientes ?? 0,
      sub: `${stats?.herramientas?.requieren_preventivo ?? 0} equipos requieren preventivo`,
      icon: AlertOctagon,
      color: 'text-rose-400 bg-rose-500/10 border-rose-500/20',
    },
  ]

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-extrabold text-white">Panel Operativo &amp; Telemetría AWS</h2>
          <p className="text-sm text-slate-400">
            Datos en tiempo real obtenidos por JSON autenticado mediante JWT Bearer.
          </p>
        </div>
        <button
          onClick={cargarDatos}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-sm font-semibold text-white transition"
        >
          <RefreshCw className="w-4 h-4" />
          Actualizar
        </button>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {cards.map((c) => {
          const Icon = c.icon
          return (
            <div
              key={c.label}
              className="rounded-2xl bg-slate-900 border border-slate-800 p-5 hover:border-slate-700 transition"
            >
              <div className="flex items-center justify-between mb-3">
                <span className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                  {c.label}
                </span>
                <div className={`p-2 rounded-xl border ${c.color}`}>
                  <Icon className="w-4 h-4" />
                </div>
              </div>
              <div className="text-3xl font-extrabold text-white">{c.value}</div>
              <p className="text-xs text-slate-400 mt-1">{c.sub}</p>
            </div>
          )
        })}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="rounded-2xl bg-slate-900 border border-slate-800 p-6 space-y-4">
          <div className="flex items-center gap-2 text-amber-400 font-bold text-sm uppercase tracking-wider">
            <Database className="w-4 h-4" />
            Estado de Infraestructura Distribuida
          </div>
          <div className="space-y-3 text-sm">
            <div className="flex justify-between py-2 border-b border-slate-800">
              <span className="text-slate-400">API Gateway / Backend URL</span>
              <code className="text-emerald-300 text-xs">{API_BASE_URL}</code>
            </div>
            <div className="flex justify-between py-2 border-b border-slate-800">
              <span className="text-slate-400">Estado Servicio Backend</span>
              <span className="inline-flex items-center gap-1 text-emerald-400 font-semibold">
                <CheckCircle2 className="w-4 h-4" />
                {health?.status?.toUpperCase() || 'OK'}
              </span>
            </div>
            <div className="flex justify-between py-2 border-b border-slate-800">
              <span className="text-slate-400">Motor Base de Datos (RDS)</span>
              <span className="font-mono text-sky-300 uppercase">{health?.database_engine}</span>
            </div>
            <div className="flex justify-between py-2">
              <span className="text-slate-400">Almacenamiento de Archivos</span>
              <span className="inline-flex items-center gap-2 font-semibold text-amber-300">
                <HardDrive className="w-4 h-4" />
                {stats?.storage_backend}
                {stats?.s3_presigned_sample_url && (
                  <a
                    href={stats.s3_presigned_sample_url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-xs px-2 py-0.5 rounded-lg bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/30 text-amber-200 transition"
                  >
                    Abrir URL Prefirmada
                  </a>
                )}
              </span>
            </div>
          </div>
        </div>

        <div className="rounded-2xl bg-slate-900 border border-slate-800 p-6 space-y-4">
          <div className="flex items-center gap-2 text-emerald-400 font-bold text-sm uppercase tracking-wider">
            <Shield className="w-4 h-4" />
            Seguridad de Sesión &amp; Criptografía
          </div>
          <div className="space-y-3 text-sm">
            <div className="flex justify-between py-2 border-b border-slate-800">
              <span className="text-slate-400">Usuario Autenticado</span>
              <span className="font-semibold text-white">{profile?.username}</span>
            </div>
            <div className="flex justify-between py-2 border-b border-slate-800">
              <span className="text-slate-400">Rol / Autorización</span>
              <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-amber-500/15 text-amber-300 border border-amber-500/30">
                {profile?.role}
              </span>
            </div>
            <div className="flex justify-between py-2 border-b border-slate-800">
              <span className="text-slate-400">Mecanismo de Autenticación</span>
              <span className="font-mono text-emerald-300">JWT Bearer (HS256 + Blacklist)</span>
            </div>
            <div className="flex justify-between py-2">
              <span className="text-slate-400">Algoritmo Hash Contraseña en BD</span>
              <span className="font-mono text-purple-300">{profile?.hash_algorithm} (+ salt)</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}

