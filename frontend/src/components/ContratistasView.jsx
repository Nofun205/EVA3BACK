import React, { useEffect, useState } from 'react'
import { Plus, Pencil, Trash2, ShieldAlert, ShieldCheck, AlertTriangle, CheckCircle2 } from 'lucide-react'
import { apiRequest, unwrapList } from '../api'

const EMPTY_CONTRACTOR = {
  rut_empresa: '',
  razon_social: '',
  contacto_nombre: '',
  contacto_telefono: '+56 9 ',
  contacto_email: '',
  direccion: '',
}

export default function ContratistasView() {
  const [contratistas, setContratistas] = useState([])
  const [loading, setLoading] = useState(true)
  const [feedback, setFeedback] = useState({ type: '', text: '' })
  const [modalOpen, setModalOpen] = useState(false)
  const [editId, setEditId] = useState(null)
  const [form, setForm] = useState(EMPTY_CONTRACTOR)

  const cargar = async () => {
    setLoading(true)
    try {
      const data = await apiRequest('/api/contratistas/')
      setContratistas(unwrapList(data))
    } catch (err) {
      setFeedback({ type: 'error', text: err.message })
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    cargar()
  }, [])

  const abrirCrear = () => {
    setEditId(null)
    setForm(EMPTY_CONTRACTOR)
    setModalOpen(true)
  }

  const abrirEditar = (c) => {
    setEditId(c.id)
    setForm({
      rut_empresa: c.rut_empresa || '',
      razon_social: c.razon_social || '',
      contacto_nombre: c.contacto_nombre || '',
      contacto_telefono: c.contacto_telefono || '',
      contacto_email: c.contacto_email || '',
      direccion: c.direccion || '',
    })
    setModalOpen(true)
  }

  const guardarContratista = async (e) => {
    e.preventDefault()
    setFeedback({ type: '', text: '' })
    try {
      if (editId) {
        await apiRequest(`/api/contratistas/${editId}/`, { method: 'PATCH', body: form })
        setFeedback({ type: 'ok', text: `Contratista ${form.razon_social} actualizado en RDS (PATCH 200).` })
      } else {
        await apiRequest('/api/contratistas/', { method: 'POST', body: form })
        setFeedback({ type: 'ok', text: `Contratista ${form.razon_social} registrado en RDS (POST 201).` })
      }
      setModalOpen(false)
      setForm(EMPTY_CONTRACTOR)
      cargar()
    } catch (err) {
      setFeedback({ type: 'error', text: err.message })
    }
  }

  const eliminarContratista = async (c) => {
    if (!window.confirm(`¿Eliminar al contratista ${c.razon_social}?`)) return
    setFeedback({ type: '', text: '' })
    try {
      await apiRequest(`/api/contratistas/${c.id}/`, { method: 'DELETE' })
      setFeedback({ type: 'ok', text: `Contratista ${c.razon_social} eliminado de RDS (DELETE 204).` })
      cargar()
    } catch (err) {
      setFeedback({ type: 'error', text: err.message })
    }
  }

  const toggleBloqueo = async (c) => {
    setFeedback({ type: '', text: '' })
    const endpoint = c.bloqueado
      ? `/api/contratistas/${c.id}/desbloquear/`
      : `/api/contratistas/${c.id}/bloquear/`
    try {
      const res = await apiRequest(endpoint, {
        method: 'POST',
        body: c.bloqueado ? {} : { motivo: 'Bloqueo preventivo desde panel frontend' },
      })
      setFeedback({ type: 'ok', text: res.mensaje })
      cargar()
    } catch (err) {
      setFeedback({ type: 'error', text: err.message })
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-extrabold text-white">Contratistas &amp; Bloqueo Preventivo</h2>
          <p className="text-sm text-slate-400">
            CRUD completo de empresas subcontratistas y autorización por rol (bloquear, desbloquear y eliminar solo ADMIN).
          </p>
        </div>
        <button
          onClick={abrirCrear}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-sm transition"
        >
          <Plus className="w-4 h-4" />
          Nuevo Contratista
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

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {loading ? (
          <p className="text-slate-400">Cargando contratistas...</p>
        ) : (
          contratistas.map((c) => (
            <div
              key={c.id}
              className="rounded-2xl bg-slate-900 border border-slate-800 p-5 flex flex-col justify-between gap-4"
            >
              <div>
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <span className="font-mono text-xs text-amber-400">{c.rut_empresa}</span>
                    <h3 className="text-lg font-bold text-white">{c.razon_social}</h3>
                  </div>
                  <span
                    className={`px-2.5 py-1 rounded-full text-xs font-bold border ${
                      c.bloqueado
                        ? 'bg-rose-500/15 text-rose-300 border-rose-500/30'
                        : 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
                    }`}
                  >
                    {c.bloqueado ? 'BLOQUEADO' : 'HABILITADO'}
                  </span>
                </div>
                <p className="text-xs text-slate-400 mt-2">
                  Contacto: {c.contacto_nombre} · {c.contacto_email} · {c.contacto_telefono}
                </p>
                {c.bloqueado && c.motivo_bloqueo && (
                  <p className="text-xs text-rose-300 mt-2 bg-rose-500/10 rounded-lg p-2 border border-rose-500/20">
                    Motivo: {c.motivo_bloqueo}
                  </p>
                )}
              </div>

              <div className="flex items-center justify-between pt-3 border-t border-slate-800 gap-2">
                <span className="text-xs text-slate-400">
                  Obras asociadas: <strong className="text-white">{c.obras?.length || 0}</strong>
                </span>
                <div className="flex items-center gap-1.5">
                  <button
                    title="Editar (PATCH)"
                    onClick={() => abrirEditar(c)}
                    className="p-2 rounded-xl bg-slate-800 hover:bg-sky-500/20 text-sky-400 transition"
                  >
                    <Pencil className="w-3.5 h-3.5" />
                  </button>
                  <button
                    title="Eliminar (DELETE)"
                    onClick={() => eliminarContratista(c)}
                    className="p-2 rounded-xl bg-slate-800 hover:bg-rose-500/20 text-rose-400 transition"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                  <button
                    onClick={() => toggleBloqueo(c)}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold transition ${
                      c.bloqueado
                        ? 'bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-300 border border-emerald-500/30'
                        : 'bg-rose-500/15 hover:bg-rose-500/25 text-rose-300 border border-rose-500/30'
                    }`}
                  >
                    {c.bloqueado ? (
                      <>
                        <ShieldCheck className="w-3.5 h-3.5" /> Desbloquear
                      </>
                    ) : (
                      <>
                        <ShieldAlert className="w-3.5 h-3.5" /> Bloquear
                      </>
                    )}
                  </button>
                </div>
              </div>
            </div>
          ))
        )}
      </div>

      {modalOpen && (
        <div className="fixed inset-0 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4 z-50">
          <div className="bg-slate-900 border border-slate-800 rounded-2xl w-full max-w-lg p-6">
            <h3 className="text-lg font-extrabold text-white mb-4">
              {editId ? 'Editar Contratista (PATCH)' : 'Registrar Contratista (POST)'}
            </h3>
            <form onSubmit={guardarContratista} className="space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs text-slate-400 mb-1">RUT Empresa *</label>
                  <input
                    required
                    value={form.rut_empresa}
                    onChange={(e) => setForm({ ...form, rut_empresa: e.target.value })}
                    placeholder="76.543.210-K"
                    className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-sm text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs text-slate-400 mb-1">Razón Social *</label>
                  <input
                    required
                    value={form.razon_social}
                    onChange={(e) => setForm({ ...form, razon_social: e.target.value })}
                    placeholder="Constructora Andes SpA"
                    className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-sm text-white"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs text-slate-400 mb-1">Nombre Contacto *</label>
                  <input
                    required
                    value={form.contacto_nombre}
                    onChange={(e) => setForm({ ...form, contacto_nombre: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-sm text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs text-slate-400 mb-1">Teléfono *</label>
                  <input
                    required
                    value={form.contacto_telefono}
                    onChange={(e) => setForm({ ...form, contacto_telefono: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-sm text-white"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs text-slate-400 mb-1">Email *</label>
                <input
                  type="email"
                  required
                  value={form.contacto_email}
                  onChange={(e) => setForm({ ...form, contacto_email: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-sm text-white"
                />
              </div>
              <div>
                <label className="block text-xs text-slate-400 mb-1">Dirección</label>
                <input
                  value={form.direccion}
                  onChange={(e) => setForm({ ...form, direccion: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-sm text-white"
                />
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
                  Guardar en RDS
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}
