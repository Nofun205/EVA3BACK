import React, { useEffect, useState } from 'react'
import { AlertTriangle, CheckCircle2, ShieldAlert, Plus, PenTool, Eye } from 'lucide-react'
import { apiRequest, unwrapList } from '../api'
import SignatureCanvas from './SignatureCanvas'

export default function AlquileresView() {
  const [alquileres, setAlquileres] = useState([])
  const [alertas, setAlertas] = useState([])
  const [contratistas, setContratistas] = useState([])
  const [obras, setObras] = useState([])
  const [herramientasDisp, setHerramientasDisp] = useState([])
  const [loading, setLoading] = useState(true)
  const [feedback, setFeedback] = useState({ type: '', text: '' })
  const [modalOpen, setModalOpen] = useState(false)

  // Modal de Entrega con Firma Digital -> Amazon S3
  const [entregaModal, setEntregaModal] = useState(null)
  const [entregaForm, setEntregaForm] = useState({
    responsable_obra_nombre: '',
    responsable_obra_rut: '',
    observaciones_entrega: 'Equipos entregados operativos en terreno',
    firma_digital_base64: '',
  })

  // Modal para ver firma PNG almacenada en Amazon S3 (URL Prefirmada)
  const [verFirmaModal, setVerFirmaModal] = useState(null)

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
      // Solo 2 peticiones al abrir la pestaña (respetuoso con Rate Limit de API Gateway)
      const [alq, ale] = await Promise.all([
        apiRequest('/api/alquileres/'),
        apiRequest('/api/alertas/'),
      ])
      setAlquileres(unwrapList(alq))
      setAlertas(unwrapList(ale))
    } catch (err) {
      setFeedback({ type: 'error', text: err.message })
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    cargar()
  }, [])

  const abrirModalNuevoAlquiler = async () => {
    setFeedback({ type: '', text: '' })
    try {
      const [con, obr, disp] = await Promise.all([
        apiRequest('/api/contratistas/'),
        apiRequest('/api/obras/'),
        apiRequest('/api/herramientas/disponibles/'),
      ])
      setContratistas(unwrapList(con))
      setObras(unwrapList(obr))
      setHerramientasDisp(unwrapList(disp))
      setForm((prev) => ({ ...prev, codigo: `ALQ-${Math.floor(1000 + Math.random() * 9000)}` }))
      setModalOpen(true)
    } catch (err) {
      setFeedback({ type: 'error', text: err.message })
    }
  }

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

  const resolverAlerta = async (alerta) => {
    setFeedback({ type: '', text: '' })
    try {
      const res = await apiRequest(`/api/alertas/${alerta.id}/resolver/`, {
        method: 'POST',
        body: { motivo: 'Regularización confirmada desde plataforma web' },
      })
      setFeedback({ type: 'ok', text: res.mensaje })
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

  const enviarEntregaConFirma = async (e) => {
    e.preventDefault()
    if (!entregaModal) return
    if (!entregaForm.firma_digital_base64) {
      setFeedback({ type: 'error', text: 'Por favor dibuja la firma digital antes de confirmar la entrega.' })
      return
    }
    setFeedback({ type: '', text: '' })
    try {
      const res = await apiRequest(`/api/alquileres/${entregaModal.id}/registrar_entrega/`, {
        method: 'POST',
        body: entregaForm,
      })
      setFeedback({ type: 'ok', text: `${res.mensaje} Firma PNG subida a Amazon S3 privado.` })
      setEntregaModal(null)
      setEntregaForm({
        responsable_obra_nombre: '',
        responsable_obra_rut: '',
        observaciones_entrega: 'Equipos entregados operativos en terreno',
        firma_digital_base64: '',
      })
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
          <h2 className="text-2xl font-extrabold text-white">Alquileres, Firma Digital S3 &amp; Morosidad</h2>
          <p className="text-sm text-slate-400">
            Validaciones relacionales en RDS, firma digital Canvas subida a Amazon S3 privado y bloqueo preventivo.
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
            onClick={abrirModalNuevoAlquiler}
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
              <th className="px-4 py-3">Costo / Mora</th>
              <th className="px-4 py-3 text-right">Firma Digital (S3)</th>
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
                  <td className="px-4 py-3 font-mono text-xs">
                    <div className="text-slate-200">
                      Est: ${Number(a.costo_estimado || 0).toLocaleString('es-CL')}
                    </div>
                    {Number(a.recargo_mora || 0) > 0 && (
                      <div className="text-rose-400 font-bold">
                        Mora: ${Number(a.recargo_mora).toLocaleString('es-CL')}
                      </div>
                    )}
                  </td>
                  <td className="px-4 py-3 text-right">
                    {a.entrega?.firma_digital ? (
                      <button
                        onClick={() => setVerFirmaModal(a)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/30 text-emerald-300 text-xs font-bold transition"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        Ver Firma S3
                      </button>
                    ) : !a.entrega ? (
                      <button
                        onClick={() => setEntregaModal(a)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/30 text-amber-300 text-xs font-bold transition"
                      >
                        <PenTool className="w-3.5 h-3.5" />
                        Firmar Entrega
                      </button>
                    ) : (
                      <span className="text-xs text-slate-500">Entregado</span>
                    )}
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
                className="rounded-xl bg-slate-950 border border-slate-800 p-3.5 text-xs flex items-center justify-between gap-3"
              >
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <span className="font-bold text-white">{al.contratista_nombre}</span>
                    <span className={al.resuelta ? 'text-emerald-400 font-bold' : 'text-rose-400 font-bold'}>
                      {al.resuelta ? 'RESUELTA' : 'ACTIVA'}
                    </span>
                  </div>
                  <p className="text-slate-400">
                    Alquiler {al.alquiler_codigo} · {al.dias_vencido} días vencido · Multa: $
                    {Number(al.monto_multa_calculada || 0).toLocaleString('es-CL')}
                  </p>
                </div>
                {!al.resuelta && (
                  <button
                    onClick={() => resolverAlerta(al)}
                    className="px-3 py-1.5 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/30 text-emerald-300 font-bold shrink-0"
                  >
                    Resolver
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Modal Crear Alquiler */}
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

      {/* Modal Firma Digital Entrega -> S3 */}
      {entregaModal && (
        <div className="fixed inset-0 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4 z-50">
          <div className="bg-slate-900 border border-slate-800 rounded-2xl w-full max-w-lg p-6">
            <h3 className="text-lg font-extrabold text-white mb-1">
              Registrar Entrega con Firma Digital · {entregaModal.codigo}
            </h3>
            <p className="text-xs text-slate-400 mb-4">
              La imagen PNG se almacena cifrada (SSE-S3) en Amazon S3 privado y cambia las herramientas a EN USO.
            </p>
            <form onSubmit={enviarEntregaConFirma} className="space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs text-slate-400 mb-1">Nombre Responsable Obra *</label>
                  <input
                    required
                    value={entregaForm.responsable_obra_nombre}
                    onChange={(e) =>
                      setEntregaForm({ ...entregaForm, responsable_obra_nombre: e.target.value })
                    }
                    placeholder="Ej: Carlos Muñoz"
                    className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-sm text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs text-slate-400 mb-1">RUT Responsable *</label>
                  <input
                    required
                    value={entregaForm.responsable_obra_rut}
                    onChange={(e) =>
                      setEntregaForm({ ...entregaForm, responsable_obra_rut: e.target.value })
                    }
                    placeholder="15.432.198-7"
                    className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-sm text-white"
                  />
                </div>
              </div>
              <SignatureCanvas
                onChange={(b64) => setEntregaForm((prev) => ({ ...prev, firma_digital_base64: b64 }))}
              />
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setEntregaModal(null)}
                  className="px-4 py-2 rounded-xl bg-slate-800 text-sm text-slate-300"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-xl bg-amber-500 text-slate-950 text-sm font-bold"
                >
                  Confirmar Entrega y Subir a S3
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Ver Firma Digital desde Amazon S3 (URL Prefirmada) */}
      {verFirmaModal && (
        <div className="fixed inset-0 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4 z-50">
          <div className="bg-slate-900 border border-slate-800 rounded-2xl w-full max-w-md p-6 space-y-4">
            <div>
              <h3 className="text-lg font-extrabold text-white">
                Comprobante de Firma Digital · {verFirmaModal.codigo}
              </h3>
              <p className="text-xs text-slate-400">
                Recibido por: {verFirmaModal.entrega?.responsable_obra_nombre} (
                {verFirmaModal.entrega?.responsable_obra_rut})
              </p>
            </div>
            <div className="rounded-xl bg-white p-3 border border-slate-700 flex items-center justify-center">
              <img
                src={verFirmaModal.entrega?.firma_digital}
                alt="Firma digital almacenada en Amazon S3"
                className="max-h-44 object-contain"
              />
            </div>
            <p className="text-[11px] text-emerald-300 font-mono break-all">
              Recurso cargado mediante URL prefirmada desde Amazon S3 privado (SSE-S3).
            </p>
            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => setVerFirmaModal(null)}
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
