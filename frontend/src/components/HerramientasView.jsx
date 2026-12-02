import React, { useEffect, useState } from 'react'
import {
  Plus,
  Pencil,
  Trash2,
  Search,
  RefreshCw,
  ArrowLeftRight,
  AlertTriangle,
  History,
  CheckCircle2,
} from 'lucide-react'
import { apiRequest, unwrapList } from '../api'

const ESTADO_STYLES = {
  DISPONIBLE: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30',
  EN_USO: 'bg-sky-500/15 text-sky-300 border-sky-500/30',
  MANTENIMIENTO: 'bg-amber-500/15 text-amber-300 border-amber-500/30',
  DADO_DE_BAJA: 'bg-rose-500/15 text-rose-300 border-rose-500/30',
}

const EMPTY_FORM = {
  codigo: '',
  nombre: '',
  categoria: '',
  marca: '',
  modelo: '',
  tarifa_diaria: '15000',
  umbral_horas_mantenimiento: '100',
  ubicacion_bodega: 'Bodega Central BuildCorp',
}

function getHorometroBar(usadas, umbral) {
  const u = Number(usadas) || 0
  const max = Number(umbral) || 100
  const pct = Math.min(Math.round((u / max) * 100), 100)
  let color = 'bg-emerald-500'
  if (pct >= 100) color = 'bg-rose-500'
  else if (pct >= 75) color = 'bg-amber-400'
  return { pct, color }
}

export default function HerramientasView({ user }) {
  const [herramientas, setHerramientas] = useState([])
  const [categorias, setCategorias] = useState([])
  const [busqueda, setBusqueda] = useState('')
  const [filtroEstado, setFiltroEstado] = useState('')
  const [loading, setLoading] = useState(true)
  const [feedback, setFeedback] = useState({ type: '', text: '' })

  const [modalOpen, setModalOpen] = useState(false)
  const [editId, setEditId] = useState(null)
  const [form, setForm] = useState(EMPTY_FORM)

  const [estadoModal, setEstadoModal] = useState(null)
  const [nuevoEstado, setNuevoEstado] = useState('MANTENIMIENTO')
  const [motivoEstado, setMotivoEstado] = useState('')

  const [historialModal, setHistorialModal] = useState(null)

  const cargar = async () => {
    setLoading(true)
    try {
      const params = new URLSearchParams()
      if (busqueda.trim()) params.set('search', busqueda.trim())
      if (filtroEstado) params.set('estado', filtroEstado)
      const qs = params.toString() ? `?${params.toString()}` : ''

      const [hData, cData] = await Promise.all([
        apiRequest(`/api/herramientas/${qs}`),
        apiRequest('/api/categorias/'),
      ])
      setHerramientas(unwrapList(hData))
      setCategorias(unwrapList(cData))
    } catch (err) {
      setFeedback({ type: 'error', text: err.message })
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    cargar()
  }, [filtroEstado])

  const abrirCrear = () => {
    setEditId(null)
    setForm({
      ...EMPTY_FORM,
      categoria: categorias[0]?.id ? String(categorias[0].id) : '',
    })
    setModalOpen(true)
  }

  const abrirEditar = (h) => {
    setEditId(h.id)
    setForm({
      codigo: h.codigo,
      nombre: h.nombre,
      categoria: String(h.categoria),
      marca: h.marca,
      modelo: h.modelo,
      tarifa_diaria: String(h.tarifa_diaria),
      umbral_horas_mantenimiento: String(h.umbral_horas_mantenimiento),
      ubicacion_bodega: h.ubicacion_bodega || '',
    })
    setModalOpen(true)
  }

  const guardarHerramienta = async (e) => {
    e.preventDefault()
    setFeedback({ type: '', text: '' })
    const payload = {
      ...form,
      categoria: Number(form.categoria),
    }
    try {
      if (editId) {
        await apiRequest(`/api/herramientas/${editId}/`, { method: 'PATCH', body: payload })
        setFeedback({ type: 'ok', text: `Herramienta ${form.codigo} actualizada en PostgreSQL (PATCH 200).` })
      } else {
        await apiRequest('/api/herramientas/', { method: 'POST', body: payload })
        setFeedback({ type: 'ok', text: `Herramienta ${form.codigo} creada en PostgreSQL (POST 201).` })
      }
      setModalOpen(false)
      cargar()
    } catch (err) {
      setFeedback({ type: 'error', text: err.message })
    }
  }

  const eliminarHerramienta = async (h) => {
    if (!window.confirm(`¿Eliminar definitivamente la herramienta ${h.codigo} (${h.nombre})?`)) return
    setFeedback({ type: '', text: '' })
    try {
      await apiRequest(`/api/herramientas/${h.id}/`, { method: 'DELETE' })
      setFeedback({ type: 'ok', text: `Herramienta ${h.codigo} eliminada de PostgreSQL (DELETE 204).` })
      cargar()
    } catch (err) {
      setFeedback({ type: 'error', text: err.message })
    }
  }

  const confirmarCambioEstado = async (e) => {
    e.preventDefault()
    if (!estadoModal) return
    setFeedback({ type: '', text: '' })
    try {
      const res = await apiRequest(`/api/herramientas/${estadoModal.id}/cambiar_estado/`, {
        method: 'POST',
        body: { estado: nuevoEstado, motivo: motivoEstado || 'Actualización desde Frontend React' },
      })
      setFeedback({ type: 'ok', text: res.mensaje })
      setEstadoModal(null)
      setMotivoEstado('')
      cargar()
    } catch (err) {
      setFeedback({ type: 'error', text: err.message })
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-extrabold text-white">Catálogo de Herramientas (CRUD)</h2>
          <p className="text-sm text-slate-400">
            Operaciones GET, POST, PATCH, DELETE, horómetro preventivo e historial inmutable sincronizados con RDS PostgreSQL.
          </p>
        </div>
        <button
          onClick={abrirCrear}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-sm transition"
        >
          <Plus className="w-4 h-4" />
          Nueva Herramienta
        </button>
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

      <div className="flex flex-wrap gap-3 items-center bg-slate-900 border border-slate-800 p-4 rounded-2xl">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="w-4 h-4 text-slate-500 absolute left-3 top-3" />
          <input
            type="text"
            value={busqueda}
            onChange={(e) => setBusqueda(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && cargar()}
            placeholder="Buscar por código, nombre, marca o modelo..."
            className="w-full pl-9 pr-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-sm text-white focus:outline-none focus:border-amber-500"
          />
        </div>
        <select
          value={filtroEstado}
          onChange={(e) => setFiltroEstado(e.target.value)}
          className="px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-sm text-white focus:outline-none focus:border-amber-500"
        >
          <option value="">Todos los estados</option>
          <option value="DISPONIBLE">Disponible</option>
          <option value="EN_USO">En Uso</option>
          <option value="MANTENIMIENTO">En Mantenimiento</option>
          <option value="DADO_DE_BAJA">Dado de Baja</option>
        </select>
        <button
          onClick={cargar}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-sm font-semibold text-white"
        >
          <RefreshCw className="w-4 h-4" />
          Buscar
        </button>
      </div>

      <div className="rounded-2xl bg-slate-900 border border-slate-800 overflow-x-auto">
        <table className="w-full text-sm text-left">
          <thead className="bg-slate-950/70 text-xs uppercase text-slate-400 border-b border-slate-800">
            <tr>
              <th className="px-4 py-3">Código</th>
              <th className="px-4 py-3">Herramienta</th>
              <th className="px-4 py-3">Categoría</th>
              <th className="px-4 py-3">Estado</th>
              <th className="px-4 py-3">Tarifa/Día</th>
              <th className="px-4 py-3">Horómetro</th>
              <th className="px-4 py-3 text-right">Acciones</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-800">
            {loading ? (
              <tr>
                <td colSpan={7} className="px-4 py-10 text-center text-slate-400">
                  Cargando inventario desde la API...
                </td>
              </tr>
            ) : herramientas.length === 0 ? (
              <tr>
                <td colSpan={7} className="px-4 py-10 text-center text-slate-500">
                  No se encontraron herramientas.
                </td>
              </tr>
            ) : (
              herramientas.map((h) => {
                const bar = getHorometroBar(h.horas_uso_acumuladas, h.umbral_horas_mantenimiento)
                return (
                  <tr key={h.id} className="hover:bg-slate-800/40 transition">
                    <td className="px-4 py-3 font-mono font-bold text-amber-400">{h.codigo}</td>
                    <td className="px-4 py-3">
                      <div className="font-semibold text-white">{h.nombre}</div>
                      <div className="text-xs text-slate-400">
                        {h.marca} · {h.modelo}
                      </div>
                    </td>
                    <td className="px-4 py-3 text-slate-300">{h.categoria_nombre}</td>
                    <td className="px-4 py-3">
                      <span
                        className={`px-2.5 py-1 rounded-full text-xs font-semibold border ${
                          ESTADO_STYLES[h.estado] || 'bg-slate-800 text-slate-300 border-slate-700'
                        }`}
                      >
                        {h.estado_display}
                      </span>
                    </td>
                    <td className="px-4 py-3 font-mono text-slate-200">
                      ${Number(h.tarifa_diaria).toLocaleString('es-CL')}
                    </td>
                    <td className="px-4 py-3 min-w-[150px]">
                      <div className="flex items-center justify-between text-xs font-mono text-slate-300 mb-1">
                        <span>
                          {h.horas_uso_acumuladas} / {h.umbral_horas_mantenimiento}h
                        </span>
                        <span className="text-slate-400">{bar.pct}%</span>
                      </div>
                      <div className="w-full h-1.5 rounded-full bg-slate-800 overflow-hidden">
                        <div className={`h-full rounded-full ${bar.color}`} style={{ width: `${bar.pct}%` }} />
                      </div>
                      {h.requiere_mantenimiento && (
                        <div className="text-[11px] font-bold text-rose-400 mt-1">Requiere preventivo</div>
                      )}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          title="Ver historial de trazabilidad"
                          onClick={() => setHistorialModal(h)}
                          className="p-2 rounded-lg bg-slate-800 hover:bg-purple-500/20 text-purple-300 transition"
                        >
                          <History className="w-4 h-4" />
                        </button>
                        <button
                          title="Cambiar estado con auditoría"
                          onClick={() => {
                            setEstadoModal(h)
                            setNuevoEstado(h.estado === 'DISPONIBLE' ? 'MANTENIMIENTO' : 'DISPONIBLE')
                          }}
                          className="p-2 rounded-lg bg-slate-800 hover:bg-amber-500/20 text-amber-400 transition"
                        >
                          <ArrowLeftRight className="w-4 h-4" />
                        </button>
                        <button
                          title="Editar (PATCH)"
                          onClick={() => abrirEditar(h)}
                          className="p-2 rounded-lg bg-slate-800 hover:bg-sky-500/20 text-sky-400 transition"
                        >
                          <Pencil className="w-4 h-4" />
                        </button>
                        <button
                          title={
                            user?.is_staff
                              ? 'Eliminar (DELETE)'
                              : 'Eliminar (solo ADMIN - prueba autorización 403)'
                          }
                          onClick={() => eliminarHerramienta(h)}
                          className="p-2 rounded-lg bg-slate-800 hover:bg-rose-500/20 text-rose-400 transition"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                )
              })
            )}
          </tbody>
        </table>
      </div>

      {/* Modal Crear / Editar */}
      {modalOpen && (
        <div className="fixed inset-0 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4 z-50">
          <div className="bg-slate-900 border border-slate-800 rounded-2xl w-full max-w-lg p-6">
            <h3 className="text-lg font-extrabold text-white mb-4">
              {editId ? 'Editar Herramienta (PATCH)' : 'Nueva Herramienta (POST)'}
            </h3>
            <form onSubmit={guardarHerramienta} className="space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs text-slate-400 mb-1">Código Interno *</label>
                  <input
                    required
                    value={form.codigo}
                    onChange={(e) => setForm({ ...form, codigo: e.target.value })}
                    placeholder="TAL-205"
                    className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-sm text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs text-slate-400 mb-1">Categoría *</label>
                  <select
                    required
                    value={form.categoria}
                    onChange={(e) => setForm({ ...form, categoria: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-sm text-white"
                  >
                    <option value="">Seleccione...</option>
                    {categorias.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.nombre}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <div>
                <label className="block text-xs text-slate-400 mb-1">Nombre / Descripción *</label>
                <input
                  required
                  value={form.nombre}
                  onChange={(e) => setForm({ ...form, nombre: e.target.value })}
                  placeholder="Esmeril Angular 9 pulgadas"
                  className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-sm text-white"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs text-slate-400 mb-1">Marca *</label>
                  <input
                    required
                    value={form.marca}
                    onChange={(e) => setForm({ ...form, marca: e.target.value })}
                    placeholder="Makita"
                    className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-sm text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs text-slate-400 mb-1">Modelo *</label>
                  <input
                    required
                    value={form.modelo}
                    onChange={(e) => setForm({ ...form, modelo: e.target.value })}
                    placeholder="GA9020"
                    className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-sm text-white"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs text-slate-400 mb-1">Tarifa Diaria ($CLP) *</label>
                  <input
                    type="number"
                    required
                    min="1"
                    value={form.tarifa_diaria}
                    onChange={(e) => setForm({ ...form, tarifa_diaria: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-sm text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs text-slate-400 mb-1">Umbral Mantención (hrs) *</label>
                  <input
                    type="number"
                    required
                    min="1"
                    value={form.umbral_horas_mantenimiento}
                    onChange={(e) =>
                      setForm({ ...form, umbral_horas_mantenimiento: e.target.value })
                    }
                    className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-sm text-white"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs text-slate-400 mb-1">Ubicación en Bodega</label>
                <input
                  value={form.ubicacion_bodega}
                  onChange={(e) => setForm({ ...form, ubicacion_bodega: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-sm text-white"
                />
              </div>

              <div className="flex justify-end gap-2 pt-3">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2 rounded-xl bg-slate-800 text-sm font-semibold text-slate-300"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-sm font-bold"
                >
                  Guardar en RDS
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Cambiar Estado */}
      {estadoModal && (
        <div className="fixed inset-0 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4 z-50">
          <div className="bg-slate-900 border border-slate-800 rounded-2xl w-full max-w-md p-6">
            <h3 className="text-lg font-extrabold text-white mb-2">
              Cambiar Estado · {estadoModal.codigo}
            </h3>
            <p className="text-xs text-slate-400 mb-4">
              Esta acción genera un registro inmutable en el historial de auditoría.
            </p>
            <form onSubmit={confirmarCambioEstado} className="space-y-3">
              <div>
                <label className="block text-xs text-slate-400 mb-1">Nuevo Estado</label>
                <select
                  value={nuevoEstado}
                  onChange={(e) => setNuevoEstado(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-sm text-white"
                >
                  <option value="DISPONIBLE">Disponible</option>
                  <option value="EN_USO">En Uso</option>
                  <option value="MANTENIMIENTO">En Mantenimiento</option>
                  <option value="DADO_DE_BAJA">Dado de Baja</option>
                </select>
              </div>
              <div>
                <label className="block text-xs text-slate-400 mb-1">Motivo de Auditoría</label>
                <input
                  required
                  value={motivoEstado}
                  onChange={(e) => setMotivoEstado(e.target.value)}
                  placeholder="Ej: Revisión preventiva en taller"
                  className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-sm text-white"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setEstadoModal(null)}
                  className="px-4 py-2 rounded-xl bg-slate-800 text-sm text-slate-300"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-xl bg-amber-500 text-slate-950 text-sm font-bold"
                >
                  Confirmar Cambio
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Historial Inmutable de Trazabilidad */}
      {historialModal && (
        <div className="fixed inset-0 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4 z-50">
          <div className="bg-slate-900 border border-slate-800 rounded-2xl w-full max-w-lg p-6 max-h-[80vh] flex flex-col">
            <h3 className="text-lg font-extrabold text-white mb-1">
              Trazabilidad de Estados · {historialModal.codigo}
            </h3>
            <p className="text-xs text-slate-400 mb-4">{historialModal.nombre}</p>
            <div className="overflow-y-auto space-y-2.5 flex-1 pr-1">
              {historialModal.historial_estados && historialModal.historial_estados.length > 0 ? (
                historialModal.historial_estados.map((ev) => (
                  <div
                    key={ev.id}
                    className="rounded-xl bg-slate-950 border border-slate-800 p-3 text-xs space-y-1"
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-mono font-bold text-amber-400">
                        {ev.estado_anterior} → {ev.estado_nuevo}
                      </span>
                      <span className="text-slate-500 font-mono">{ev.fecha_cambio}</span>
                    </div>
                    <p className="text-slate-300">{ev.motivo}</p>
                    <p className="text-slate-500">Usuario: {ev.usuario_nombre || 'Sistema'}</p>
                  </div>
                ))
              ) : (
                <p className="text-sm text-slate-500 text-center py-6">
                  Aún no existen cambios de estado registrados para esta herramienta.
                </p>
              )}
            </div>
            <div className="flex justify-end pt-4">
              <button
                type="button"
                onClick={() => setHistorialModal(null)}
                className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-sm font-semibold text-white"
              >
                Cerrar
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
