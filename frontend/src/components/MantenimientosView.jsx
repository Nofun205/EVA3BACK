import React, { useEffect, useState } from 'react'
import { Plus, CheckCircle2, AlertTriangle, Wrench, RefreshCw } from 'lucide-react'
import { apiRequest, unwrapList } from '../api'

const ESTADO_BADGE = {
  PROGRAMADO: 'bg-amber-500/15 text-amber-300 border-amber-500/30',
  EN_PROCESO: 'bg-sky-500/15 text-sky-300 border-sky-500/30',
  COMPLETADO: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30',
  CANCELADO: 'bg-slate-700/40 text-slate-400 border-slate-700',
}

export default function MantenimientosView() {
  const [mantenimientos, setMantenimientos] = useState([])
  const [herramientas, setHerramientas] = useState([])
  const [loading, setLoading] = useState(true)
  const [feedback, setFeedback] = useState({ type: '', text: '' })

  const [modalCrear, setModalCrear] = useState(false)
  const hoy = new Date().toISOString().slice(0, 10)
  const [form, setForm] = useState({
    herramienta: '',
    tipo: 'PREVENTIVO',
    fecha_programada: hoy,
    tecnico_responsable: '',
    descripcion_trabajo: '',
    costo: '0',
  })

  const [modalCompletar, setModalCompletar] = useState(null)
  const [compCosto, setCompCosto] = useState('25000')
  const [compRepuestos, setCompRepuestos] = useState('Cambio de carbones, lubricación y calibración')

  const cargar = async () => {
    setLoading(true)
    try {
      const mData = await apiRequest('/api/mantenimientos/')
      setMantenimientos(unwrapList(mData))
    } catch (err) {
      setFeedback({ type: 'error', text: err.message })
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    cargar()
  }, [])

  const abrirModalCrear = async () => {
    setFeedback({ type: '', text: '' })
    try {
      if (herramientas.length === 0) {
        const hData = await apiRequest('/api/herramientas/')
        setHerramientas(unwrapList(hData))
      }
      setModalCrear(true)
    } catch (err) {
      setFeedback({ type: 'error', text: err.message })
    }
  }

  const crearMantenimiento = async (e) => {
    e.preventDefault()
    setFeedback({ type: '', text: '' })
    try {
      await apiRequest('/api/mantenimientos/', {
        method: 'POST',
        body: {
          ...form,
          herramienta: Number(form.herramienta),
        },
      })
      setFeedback({
        type: 'ok',
        text: 'Mantenimiento programado y guardado en RDS PostgreSQL (POST 201).',
      })
      setModalCrear(false)
      setForm({
        herramienta: '',
        tipo: 'PREVENTIVO',
        fecha_programada: hoy,
        tecnico_responsable: '',
        descripcion_trabajo: '',
        costo: '0',
      })
      cargar()
    } catch (err) {
      setFeedback({ type: 'error', text: err.message })
    }
  }

  const completarMantenimiento = async (e) => {
    e.preventDefault()
    if (!modalCompletar) return
    setFeedback({ type: '', text: '' })
    try {
      const res = await apiRequest(`/api/mantenimientos/${modalCompletar.id}/completar/`, {
        method: 'POST',
        body: { costo: compCosto, repuestos_utilizados: compRepuestos },
      })
      setFeedback({ type: 'ok', text: res.mensaje })
      setModalCompletar(null)
      cargar()
    } catch (err) {
      setFeedback({ type: 'error', text: err.message })
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-extrabold text-white">Mantenimientos Preventivos y Correctivos</h2>
          <p className="text-sm text-slate-400">
            Control de ciclos por horómetro y calibración técnica. Al completar, la herramienta vuelve a estado DISPONIBLE.
          </p>
        </div>
        <div className="flex gap-2">
          <button
            onClick={cargar}
            className="inline-flex items-center gap-2 px-3.5 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-sm font-semibold text-white"
          >
            <RefreshCw className="w-4 h-4" />
            Actualizar
          </button>
          <button
            onClick={abrirModalCrear}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-sm transition"
          >
            <Plus className="w-4 h-4" />
            Programar Mantenimiento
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
              <th className="px-4 py-3">Herramienta</th>
              <th className="px-4 py-3">Tipo</th>
              <th className="px-4 py-3">Fecha Programada</th>
              <th className="px-4 py-3">Técnico</th>
              <th className="px-4 py-3">Estado</th>
              <th className="px-4 py-3">Costo</th>
              <th className="px-4 py-3 text-right">Acciones</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-800">
            {loading ? (
              <tr>
                <td colSpan={7} className="px-4 py-10 text-center text-slate-400">
                  Cargando mantenimientos...
                </td>
              </tr>
            ) : mantenimientos.length === 0 ? (
              <tr>
                <td colSpan={7} className="px-4 py-10 text-center text-slate-500">
                  No hay mantenimientos registrados.
                </td>
              </tr>
            ) : (
              mantenimientos.map((m) => (
                <tr key={m.id} className="hover:bg-slate-800/40 transition">
                  <td className="px-4 py-3">
                    <div className="font-mono font-bold text-amber-400">{m.herramienta_codigo}</div>
                    <div className="text-xs text-slate-300">{m.herramienta_nombre}</div>
                  </td>
                  <td className="px-4 py-3 text-slate-200 font-medium">{m.tipo_display}</td>
                  <td className="px-4 py-3 font-mono text-xs text-slate-300">{m.fecha_programada}</td>
                  <td className="px-4 py-3 text-slate-300">{m.tecnico_responsable}</td>
                  <td className="px-4 py-3">
                    <span
                      className={`px-2.5 py-1 rounded-full text-xs font-semibold border ${
                        ESTADO_BADGE[m.estado] || 'bg-slate-800 text-slate-300 border-slate-700'
                      }`}
                    >
                      {m.estado_display}
                    </span>
                  </td>
                  <td className="px-4 py-3 font-mono text-slate-200">
                    ${Number(m.costo || 0).toLocaleString('es-CL')}
                  </td>
                  <td className="px-4 py-3 text-right">
                    {m.estado !== 'COMPLETADO' && m.estado !== 'CANCELADO' ? (
                      <button
                        onClick={() => setModalCompletar(m)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/30 text-emerald-300 text-xs font-bold transition"
                      >
                        <Wrench className="w-3.5 h-3.5" />
                        Completar
                      </button>
                    ) : (
                      <span className="text-xs text-slate-500">Finalizado</span>
                    )}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* Modal Programar Mantenimiento */}
      {modalCrear && (
        <div className="fixed inset-0 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4 z-50">
          <div className="bg-slate-900 border border-slate-800 rounded-2xl w-full max-w-lg p-6">
            <h3 className="text-lg font-extrabold text-white mb-4">Programar Mantenimiento (POST)</h3>
            <form onSubmit={crearMantenimiento} className="space-y-3">
              <div>
                <label className="block text-xs text-slate-400 mb-1">Herramienta *</label>
                <select
                  required
                  value={form.herramienta}
                  onChange={(e) => setForm({ ...form, herramienta: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-sm text-white"
                >
                  <option value="">Seleccione herramienta...</option>
                  {herramientas.map((h) => (
                    <option key={h.id} value={h.id}>
                      [{h.codigo}] {h.nombre} ({h.horas_uso_acumuladas}/{h.umbral_horas_mantenimiento} hrs)
                    </option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs text-slate-400 mb-1">Tipo *</label>
                  <select
                    value={form.tipo}
                    onChange={(e) => setForm({ ...form, tipo: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-sm text-white"
                  >
                    <option value="PREVENTIVO">Preventivo</option>
                    <option value="CORRECTIVO">Correctivo</option>
                    <option value="CALIBRACION">Calibración</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs text-slate-400 mb-1">Fecha Programada *</label>
                  <input
                    type="date"
                    required
                    value={form.fecha_programada}
                    onChange={(e) => setForm({ ...form, fecha_programada: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-sm text-white"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs text-slate-400 mb-1">Técnico Responsable *</label>
                <input
                  required
                  value={form.tecnico_responsable}
                  onChange={(e) => setForm({ ...form, tecnico_responsable: e.target.value })}
                  placeholder="Ej: Taller Central - Roberto Díaz"
                  className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-sm text-white"
                />
              </div>
              <div>
                <label className="block text-xs text-slate-400 mb-1">Descripción del Trabajo *</label>
                <textarea
                  required
                  rows={3}
                  value={form.descripcion_trabajo}
                  onChange={(e) => setForm({ ...form, descripcion_trabajo: e.target.value })}
                  placeholder="Inspección eléctrica, cambio de aceite y revisión de rodamientos..."
                  className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-sm text-white"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setModalCrear(false)}
                  className="px-4 py-2 rounded-xl bg-slate-800 text-sm text-slate-300"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-xl bg-amber-500 text-slate-950 text-sm font-bold"
                >
                  Programar en RDS
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Completar Mantenimiento */}
      {modalCompletar && (
        <div className="fixed inset-0 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4 z-50">
          <div className="bg-slate-900 border border-slate-800 rounded-2xl w-full max-w-md p-6">
            <h3 className="text-lg font-extrabold text-white mb-1">
              Completar Mantención · {modalCompletar.herramienta_codigo}
            </h3>
            <p className="text-xs text-slate-400 mb-4">
              Al finalizar, se actualiza el ciclo preventivo y la herramienta queda DISPONIBLE.
            </p>
            <form onSubmit={completarMantenimiento} className="space-y-3">
              <div>
                <label className="block text-xs text-slate-400 mb-1">Costo Final ($CLP)</label>
                <input
                  type="number"
                  min="0"
                  required
                  value={compCosto}
                  onChange={(e) => setCompCosto(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-sm text-white"
                />
              </div>
              <div>
                <label className="block text-xs text-slate-400 mb-1">Repuestos / Observaciones</label>
                <textarea
                  rows={3}
                  required
                  value={compRepuestos}
                  onChange={(e) => setCompRepuestos(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-sm text-white"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setModalCompletar(null)}
                  className="px-4 py-2 rounded-xl bg-slate-800 text-sm text-slate-300"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-xl bg-emerald-500 text-slate-950 text-sm font-bold"
                >
                  Certificar y Liberar
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}
