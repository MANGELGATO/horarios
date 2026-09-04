import { useState, useEffect } from 'react'
import { collection, addDoc, updateDoc, doc } from 'firebase/firestore'
import { db, auth } from '../../firebase'
import './PrestamoModal.css'
import { horarios as horariosEstaticos } from '../../data/horarios'

const DIAS_SEMANA = ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes']

const TIEMPOS_UNIVERSIDAD = [
  '07:00', '07:50', '08:40', '09:10', '10:00', '10:50', '11:40', '12:30', '13:20', '14:10',
  '15:30', '16:20', '17:10', '18:00', '18:50', '19:40', '20:30', '21:20'
]

const LISTA_MAESTROS = [...new Set(horariosEstaticos.map(h => h.profesor))].filter(Boolean).sort()
const LISTA_SALONES = [...new Set(horariosEstaticos.map(h => h.salon))].filter(Boolean).sort()

function getDiaActual() {
  const dias = ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado']
  const hoy = dias[new Date().getDay()]
  return DIAS_SEMANA.includes(hoy) ? hoy : 'Lunes'
}

export default function PrestamoModal({ prestamoAEditar, onClose, defaultMaestro }) {
  const hoyStr = new Date().toISOString().split('T')[0]

  const [form, setForm] = useState({
    maestro: prestamoAEditar?.maestro || defaultMaestro || '',
    aula: prestamoAEditar?.aula || '',
    material: prestamoAEditar?.material || '',
    dia: prestamoAEditar?.dia || getDiaActual(),
    horaInicio: prestamoAEditar?.horaInicio || TIEMPOS_UNIVERSIDAD[0],
    horaFin: prestamoAEditar?.horaFin || TIEMPOS_UNIVERSIDAD[1]
  })

  const [mostrarExito, setMostrarExito] = useState(false)
  const [errorMensaje, setErrorMensaje] = useState('')

  const handleGuardar = async (e) => {
    e.preventDefault()
    if (!form.maestro || !form.aula || !form.material) return

    setErrorMensaje('')
    try {
      if (prestamoAEditar) {
        await updateDoc(doc(db, 'prestamos_proyectores', prestamoAEditar.id), {
          ...form
        })
      } else {
        await addDoc(collection(db, 'prestamos_proyectores'), {
          fecha: hoyStr,
          usuarioId: auth.currentUser?.uid || 'anon',
          ...form
        })
      }
      setMostrarExito(true)
      setTimeout(() => {
        onClose()
      }, 1500)
    } catch (error) {
      console.error("Error al guardar préstamo:", error)
      setErrorMensaje("No tienes permisos suficientes o hubo un error al guardar.")
    }
  }

  if (mostrarExito) {
    return (
      <div className="prestamo-modal-overlay">
        <div className="prestamo-modal" style={{ textAlign: 'center', padding: 'var(--space-6) var(--space-4)' }}>
          <div style={{ color: 'var(--color-success)', marginBottom: 'var(--space-4)' }}>
            <svg width="64" height="64" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M22 11.08V12a10 10 0 1 1-5.93-9.14" />
              <polyline points="22 4 12 14.01 9 11.01" />
            </svg>
          </div>
          <h3 style={{ marginBottom: 'var(--space-2)' }}>¡Préstamo Solicitado!</h3>
          <p style={{ color: 'var(--color-text-muted)' }}>El préstamo se guardó exitosamente.</p>
        </div>
      </div>
    )
  }

  return (
    <div className="prestamo-modal-overlay">
      <div className="prestamo-modal">
        <h3>{prestamoAEditar ? 'Editar Préstamo' : 'Pedir / Prestar Equipo'}</h3>
        {errorMensaje && (
          <div style={{ padding: 'var(--space-2)', marginBottom: 'var(--space-4)', backgroundColor: 'rgba(239,68,68,0.1)', color: 'var(--color-danger)', borderRadius: 'var(--radius-md)', fontSize: 'var(--text-sm)' }}>
            {errorMensaje}
          </div>
        )}
        <form onSubmit={handleGuardar} className="prestamo-form">
          <div className="form-group">
            <label>Nombre del maestro</label>
            <select
              className="form-select"
              value={form.maestro}
              onChange={(e) => setForm({...form, maestro: e.target.value})}
              required
            >
              <option value="" disabled>Selecciona un maestro...</option>
              {LISTA_MAESTROS.map(m => (
                <option key={m} value={m}>{m}</option>
              ))}
            </select>
          </div>
          <div className="form-group">
            <label>Aula</label>
            <select
              className="form-select"
              value={form.aula}
              onChange={(e) => setForm({...form, aula: e.target.value})}
              required
            >
              <option value="" disabled>Selecciona un aula...</option>
              {LISTA_SALONES.map(s => (
                <option key={s} value={s}>{s}</option>
              ))}
            </select>
          </div>
          <div className="form-group">
            <label>Material</label>
            <input
              type="text"
              className="form-input"
              value={form.material}
              onChange={(e) => setForm({...form, material: e.target.value})}
              required
              placeholder="Ej. Proyector Epson, Pantalla 3, Cable HDMI..."
            />
          </div>
          <div className="form-group">
            <label>Día</label>
            <select
              className="form-select"
              value={form.dia}
              onChange={(e) => setForm({...form, dia: e.target.value})}
            >
              {DIAS_SEMANA.map(d => (
                <option key={d} value={d}>{d}</option>
              ))}
            </select>
          </div>
          <div className="form-group-row">
            <div className="form-group">
              <label>Hora Inicio</label>
              <select
                className="form-select"
                value={form.horaInicio}
                onChange={(e) => setForm({...form, horaInicio: e.target.value})}
              >
                {TIEMPOS_UNIVERSIDAD.map(t => (
                  <option key={t} value={t}>{t}</option>
                ))}
              </select>
            </div>
            <div className="form-group">
              <label>Hora Fin</label>
              <select
                className="form-select"
                value={form.horaFin}
                onChange={(e) => setForm({...form, horaFin: e.target.value})}
              >
                {TIEMPOS_UNIVERSIDAD.map(t => (
                  <option key={t} value={t}>{t}</option>
                ))}
              </select>
            </div>
          </div>
          <div className="prestamo-form-actions">
            <button type="button" className="btn-cancel" onClick={onClose}>Cancelar</button>
            <button type="submit" className="btn-save">Guardar Préstamo</button>
          </div>
        </form>
      </div>
    </div>
  )
}
