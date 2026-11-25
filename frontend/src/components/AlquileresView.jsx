import React, { useEffect, useState } from 'react'
import { AlertTriangle, CheckCircle2, ShieldAlert, Plus } from 'lucide-react'
import { apiRequest, unwrapList } from '../api'

export default function AlquileresView() {
  const [alquileres, setAlquileres] = useState([])
  const [alertas, setAlertas] = useState([])
  const [contratistas, setContratistas] = useState([])
  const [obras, setObras] = useState([])
  const [herramientasDisp, setHerramientasDisp] = useState([])
  const [loading, setLoading] = useState(true)
  const [feedback, setFeedback] = useState({ type: '', text: '' })
  const [modalOpen, setModalOpen] = useState(false)

  const hoy = new Date().toISOString().slice(0, 10)
  const [form, setForm] = useState({
    codigo: `ALQ-${Math.floor(1000 + Math.random() * 9000)}`,
    contratista: '',
    obra: '',
    fecha_inicio: hoy,
    fecha_fin_estimada: hoy,
    herramienta_id: '',
    observaciones: '',
  })

  const cargar = async () => {
    setLoading(true)
    try {
      const [alq, ale, con, obr, disp] = await Promise.all([
        apiRequest('/api/alquileres/'),
        apiRequest('/api/alertas/'),
        apiRequest('/api/contratistas/'),
        apiRequest('/api/obras/'),
        apiRequest('/api/herramientas/disponibles/'),
      ])
      setAlquileres(unwrapList(alq))
      setAlertas(unwrapList(ale))
      setContratistas(unwrapList(con))
      setObras(unwrapList(obr))
      setHerramientasDisp(unwrapList(disp))
    } catch (err) {
      setFeedback({ type: 'error', text: err.message })
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    cargar()
  }, [])

  const verificarMorosidadGlobal = async () => {
    setFeedback({ type: '', text: '' })
    try {
      const res = await apiRequest('/api/alquileres/verificar_morosidades/', { method: 'POST' })
      setFeedback({
        type: 'ok',
        text: `${res.mensaje} Bloqueados detectados: ${res.total_contratistas_bloqueados}.`,
      })
      cargar()
    } catch (err) {
      setFeedback({ type: 'error', text: err.message })
    }
  }

  const crearAlquiler = async (e) => {
    e.preventDefault()
    setFeedback({ type: '', text: '' })
    try {
      const payload = {
        codigo: form.codigo,
        contratista: Number(form.contratista),
        obra: Number(form.obra),
        fecha_inicio: form.fecha_inicio,
        fecha_fin_estimada: form.fecha_fin_estimada,
        observaciones: form.observaciones,
        herramientas_ids: form.herramienta_id ? [Number(form.herramienta_id)] : [],
      }
      await apiRequest('/api/alquileres/', { method: 'POST', body: payload })
      setFeedback({ type: 'ok', text: `Alquiler ${form.codigo} registrado en PostgreSQL (POST 201).` })
      setModalOpen(false)
      cargar()
    } catch (err) {
      setFeedback({ type: 'error', text: err.message })
    }
  }

  const obrasFiltradas = form.contratista
    ? obras.filter((o) => String(o.contratista) === String(form.contratista))
    : obras

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-extrabold text-white">Alquileres &amp; Alertas de Morosidad</h2>
          <p className="text-sm text-slate-400">
            Validaciones relacionales entre Contratista, Obra y Herramientas + bloqueo preventivo automático.
          </p>
        </div>
        <div className="flex gap-2">
          <button
            onClick={verificarMorosidadGlobal}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/30 text-rose-300 font-bold text-sm transition"
          >
            <ShieldAlert className="w-4 h-4" />
            Auditar Morosidades
          </button>
          <button
            onClick={() => setModalOpen(true)}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-sm transition"
          >
            <Plus className="w-4 h-4" />
            Nuevo Alquiler
          </button>
        </div>
      </div>

      {feedback.text && (
        <div
          className={`rounded-xl p-3.5 text-sm border flex items-center gap-2 ${
            feedback.type === 'error'
              ? 'bg-rose-500/10 border-rose-500/30 text-rose-300'
              : 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300'
          }`}
        >
          {feedback.type === 'error' ? (
            <AlertTriangle className="w-4 h-4 shrink-0" />
          ) : (
            <CheckCircle2 className="w-4 h-4 shrink-0" />
          )}
          <span>{feedback.text}</span>
        </div>
      )}

      <div className="rounded-2xl bg-slate-900 border border-slate-800 overflow-x-auto">
        <table className="w-full text-sm text-left">
          <thead className="bg-slate-950/70 text-xs uppercase text-slate-400 border-b border-slate-800">
            <tr>
              <th className="px-4 py-3">Código</th>
              <th className="px-4 py-3">Contratista / Obra</th>
              <th className="px-4 py-3">Periodo</th>
              <th className="px-4 py-3">Estado</th>
              <th className="px-4 py-3">Costo Estimado</th>
              <th className="px-4 py-3">Multa Mora</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-800">
            {loading ? (
              <tr>
                <td colSpan={6} className="px-4 py-8 text-center text-slate-400">
                  Cargando alquileres...
                </td>
              </tr>
            ) : (
              alquileres.map((a) => (
                <tr key={a.id} className="hover:bg-slate-800/40">
                  <td className="px-4 py-3 font-mono font-bold text-amber-400">{a.codigo}</td>
                  <td className="px-4 py-3">
                    <div className="font-semibold text-white">{a.contratista_nombre}</div>
                    <div className="text-xs text-slate-400">{a.obra_nombre}</div>
                  </td>
                  <td className="px-4 py-3 font-mono text-xs text-slate-300">
                    {a.fecha_inicio} → {a.fecha_fin_estimada}
                  </td>
                  <td className="px-4 py-3">
                    <span className="px-2.5 py-1 rounded-full text-xs font-bold bg-slate-800 text-slate-200 border border-slate-700">
                      {a.estado_display}
                    </span>
                  </td>
                  <td className="px-4 py-3 font-mono text-slate-200">
                    ${Number(a.costo_estimado || 0).toLocaleString('es-CL')}
                  </td>
                  <td className="px-4 py-3 font-mono text-rose-400">
                    ${Number(a.recargo_mora || 0).toLocaleString('es-CL')}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {alertas.length > 0 && (
        <div className="rounded-2xl bg-slate-900 border border-slate-800 p-5 space-y-3">
          <h3 className="text-sm font-bold uppercase tracking-wider text-rose-400">
            Alertas de Morosidad Registradas ({alertas.length})
          </h3>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {alertas.map((al) => (
              <div
                key={al.id}
                className="rounded-xl bg-slate-950 border border-slate-800 p-3.5 text-xs space-y-1"
              >
                <div className="flex justify-between">
                  <span className="font-bold text-white">{al.contratista_nombre}</span>
                  <span className={al.resuelta ? 'text-emerald-400' : 'text-rose-400 font-bold'}>
                    {al.resuelta ? 'RESUELTA' : 'ACTIVA'}
                  </span>
                </div>
                <p className="text-slate-400">
                  Alquiler {al.alquiler_codigo} · {al.dias_vencido} días vencido · Multa: $
                  {Number(al.monto_multa_calculada || 0).toLocaleString('es-CL')}
                </p>
              </div>
            ))}
          </div>
        </div>
      )}

      {modalOpen && (
        <div className="fixed inset-0 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4 z-50">
          <div className="bg-slate-900 border border-slate-800 rounded-2xl w-full max-w-lg p-6">
            <h3 className="text-lg font-extrabold text-white mb-4">Crear Alquiler (POST /api/alquileres/)</h3>
            <form onSubmit={crearAlquiler} className="space-y-3">
              <div>
                <label className="block text-xs text-slate-400 mb-1">Código Alquiler *</label>
                <input
                  required
                  value={form.codigo}
                  onChange={(e) => setForm({ ...form, codigo: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-sm text-white"
                />
              </div>
              <div>
                <label className="block text-xs text-slate-400 mb-1">Contratista *</label>
                <select
                  required
                  value={form.contratista}
                  onChange={(e) => setForm({ ...form, contratista: e.target.value, obra: '' })}
                  className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-sm text-white"
                >
                  <option value="">Seleccione...</option>
                  {contratistas.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.razon_social} {c.bloqueado ? '(BLOQUEADO)' : ''}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs text-slate-400 mb-1">Obra / Faena *</label>
                <select
                  required
                  value={form.obra}
                  onChange={(e) => setForm({ ...form, obra: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-sm text-white"
                >
                  <option value="">Seleccione...</option>
                  {obrasFiltradas.map((o) => (
                    <option key={o.id} value={o.id}>
                      [{o.codigo}] {o.nombre}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs text-slate-400 mb-1">Herramienta Disponible</label>
                <select
                  value={form.herramienta_id}
                  onChange={(e) => setForm({ ...form, herramienta_id: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-sm text-white"
                >
                  <option value="">Opcional...</option>
                  {herramientasDisp.map((h) => (
                    <option key={h.id} value={h.id}>
                      [{h.codigo}] {h.nombre} (${Number(h.tarifa_diaria).toLocaleString('es-CL')}/día)
                    </option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs text-slate-400 mb-1">Fecha Inicio *</label>
                  <input
                    type="date"
                    required
                    value={form.fecha_inicio}
                    onChange={(e) => setForm({ ...form, fecha_inicio: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-sm text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs text-slate-400 mb-1">Devolución Estimada *</label>
                  <input
                    type="date"
                    required
                    value={form.fecha_fin_estimada}
                    onChange={(e) => setForm({ ...form, fecha_fin_estimada: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-sm text-white"
                  />
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-3">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2 rounded-xl bg-slate-800 text-sm text-slate-300"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-xl bg-amber-500 text-slate-950 text-sm font-bold"
                >
                  Crear Alquiler
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}

