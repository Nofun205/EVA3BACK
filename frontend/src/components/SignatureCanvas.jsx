import React, { useEffect, useRef, useState } from 'react'
import { Eraser } from 'lucide-react'

export default function SignatureCanvas({ onChange }) {
  const canvasRef = useRef(null)
  const [drawing, setDrawing] = useState(false)
  const [hasStroke, setHasStroke] = useState(false)

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    ctx.fillStyle = '#ffffff'
    ctx.fillRect(0, 0, canvas.width, canvas.height)
    ctx.strokeStyle = '#0f172a'
    ctx.lineWidth = 2.4
    ctx.lineCap = 'round'
    ctx.lineJoin = 'round'
  }, [])

  const getCoords = (e) => {
    const canvas = canvasRef.current
    const rect = canvas.getBoundingClientRect()
    const scaleX = canvas.width / rect.width
    const scaleY = canvas.height / rect.height
    const clientX = e.touches ? e.touches[0].clientX : e.clientX
    const clientY = e.touches ? e.touches[0].clientY : e.clientY
    return {
      x: (clientX - rect.left) * scaleX,
      y: (clientY - rect.top) * scaleY,
    }
  }

  const startDrawing = (e) => {
    if (e.touches) e.preventDefault()
    const canvas = canvasRef.current
    const ctx = canvas.getContext('2d')
    const { x, y } = getCoords(e)
    ctx.beginPath()
    ctx.moveTo(x, y)
    setDrawing(true)
    setHasStroke(true)
  }

  const draw = (e) => {
    if (!drawing) return
    if (e.touches) e.preventDefault()
    const canvas = canvasRef.current
    const ctx = canvas.getContext('2d')
    const { x, y } = getCoords(e)
    ctx.lineTo(x, y)
    ctx.stroke()
  }

  const endDrawing = () => {
    if (!drawing) return
    setDrawing(false)
    if (canvasRef.current && onChange) {
      onChange(canvasRef.current.toDataURL('image/png'))
    }
  }

  const limpiar = () => {
    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    ctx.fillStyle = '#ffffff'
    ctx.fillRect(0, 0, canvas.width, canvas.height)
    setHasStroke(false)
    if (onChange) onChange('')
  }

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between">
        <span className="text-xs text-slate-400">
          Firma Digital del Responsable (se guarda como PNG cifrado en Amazon S3)
        </span>
        <button
          type="button"
          onClick={limpiar}
          className="inline-flex items-center gap-1 text-xs px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300"
        >
          <Eraser className="w-3.5 h-3.5" />
          Limpiar
        </button>
      </div>
      <canvas
        ref={canvasRef}
        width={460}
        height={160}
        onMouseDown={startDrawing}
        onMouseMove={draw}
        onMouseUp={endDrawing}
        onMouseLeave={endDrawing}
        onTouchStart={startDrawing}
        onTouchMove={draw}
        onTouchEnd={endDrawing}
        className="w-full h-36 rounded-xl border-2 border-dashed border-slate-700 bg-white cursor-crosshair touch-none"
      />
      {!hasStroke && (
        <p className="text-[11px] text-amber-400">
          Dibuja la firma dentro del recuadro blanco usando el mouse o pantalla táctil.
        </p>
      )}
    </div>
  )
}
