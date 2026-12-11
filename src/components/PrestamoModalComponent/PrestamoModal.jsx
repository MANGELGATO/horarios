import { useState } from 'react'
import { Clock, Pin } from 'lucide-react'
import { collection, addDoc, updateDoc, doc, serverTimestamp } from 'firebase/firestore'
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

const EQUIPOS_RECURRENTES = [
  'Proyector',
  'Cable HDMI',
  'Adaptador HDMI / VGA / Tipo-C',
  'Bocinas',
  'Micrófono',
  'Laptop',
  'Extensión eléctrica / Regleta',
  'Control remoto de proyector',
  'Pantalla / Tripie',
  'Kit completo (Proyector + Cable HDMI + Bocinas)',
  'Otro',
]

function getDiaActual() {
  const dias = ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado']
  const hoy = dias[new Date().getDay()]
  return DIAS_SEMANA.includes(hoy) ? hoy : 'Lunes'
}

function getDiaDeFecha(fechaStr) {
  if (!fechaStr) return getDiaActual()
  const [y, m, d] = fechaStr.split('-').map(Number)
  if (!y || !m || !d) return getDiaActual()
  const date = new Date(y, m - 1, d)
  const dias = ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado']
  const nombre = dias[date.getDay()]
  return DIAS_SEMANA.includes(nombre) ? nombre : 'Lunes'
}

export default function PrestamoModal({
  prestamoAEditar,
  onClose,
  defaultMaestro,
  usuario,
  esSoporte = false,
}) {
  const hoyStr = new Date().toISOString().split('T')[0]

  const materialInicial = prestamoAEditar?.material || ''
  const esPresetInicial = materialInicial && EQUIPOS_RECURRENTES.includes(materialInicial) && materialInicial !== 'Otro'

  const [equipoSelect, setEquipoSelect] = useState(
    !materialInicial ? '' : esPresetInicial ? materialInicial : 'Otro'
  )
  const [equipoOtro, setEquipoOtro] = useState(
    !materialInicial || esPresetInicial ? '' : materialInicial
  )

  const [form, setForm] = useState({
    tipo: prestamoAEditar?.tipo || (esSoporte ? 'fijo' : 'temporal'),
    maestro: prestamoAEditar?.maestro || defaultMaestro || '',
    aula: prestamoAEditar?.aula || '',
    material: materialInicial,
    dia: prestamoAEditar?.dia || getDiaActual(),
    fecha: prestamoAEditar?.fecha || hoyStr,
    horaInicio: prestamoAEditar?.horaInicio || TIEMPOS_UNIVERSIDAD[0],
    horaFin: prestamoAEditar?.horaFin || TIEMPOS_UNIVERSIDAD[1],
    notas: prestamoAEditar?.notas || '',
  })

  const [mostrarExito, setMostrarExito] = useState(false)
  const [guardando, setGuardando] = useState(false)
  const [errorMensaje, setErrorMensaje] = useState('')

  const esSolicitudDocente = !esSoporte && !prestamoAEditar
  const esEdicionDocente = !esSoporte && Boolean(prestamoAEditar)

  const handleFechaChange = (nuevaFecha) => {
    setForm((prev) => ({
      ...prev,
      fecha: nuevaFecha,
      dia: prev.tipo === 'temporal' ? getDiaDeFecha(nuevaFecha) : prev.dia,
    }))
  }

  const handleGuardar = async (e) => {
    e.preventDefault()
    const materialFinal = (equipoSelect === 'Otro' ? equipoOtro : equipoSelect).trim()
    if (!form.maestro || !form.aula || !materialFinal) return

    setErrorMensaje('')
    setGuardando(true)
    try {
      const diaFinal = form.tipo === 'temporal' ? getDiaDeFecha(form.fecha) : form.dia
      const payloadBase = {
        tipo: form.tipo,
        maestro: form.maestro,
        aula: form.aula,
        material: materialFinal,
        dia: diaFinal,
        fecha: form.tipo === 'temporal' ? form.fecha : (prestamoAEditar?.fecha || hoyStr),
        horaInicio: form.horaInicio,
        horaFin: form.horaFin,
        notas: form.notas.trim(),
      }

      if (prestamoAEditar) {
        const updatePayload = {
          ...payloadBase,
          updatedAt: serverTimestamp(),
        }
        if (esEdicionDocente) {
          updatePayload.estadoAprobacion = 'pendiente'
          updatePayload.motivoRechazo = ''
        }
        await updateDoc(doc(db, 'prestamos_proyectores', prestamoAEditar.id), updatePayload)
      } else {
        await addDoc(collection(db, 'prestamos_proyectores'), {
          ...payloadBase,
          usuarioId: auth.currentUser?.uid || usuario?.uid || 'anon',
          solicitadoPorNombre: usuario?.nombre || form.maestro,
          solicitadoPorEmail: usuario?.email || '',
          solicitadoPorRol: usuario?.rol || (esSoporte ? 'soporte' : 'docente'),
          estadoAprobacion: esSoporte ? 'aprobado' : 'pendiente',
          devuelto: false,
          createdAt: serverTimestamp(),
        })
      }

      setMostrarExito(true)
      setTimeout(() => {
        onClose()
      }, 1500)
    } catch (error) {
      console.error('Error al guardar préstamo:', error)
      setErrorMensaje('No tienes permisos suficientes o hubo un error al guardar.')
    } finally {
      setGuardando(false)
    }
  }

  if (mostrarExito) {
    return (
      <div className="prestamo-modal-overlay">
        <div className="prestamo-modal" style={{ textAlign: 'center', padding: 'var(--space-6) var(--space-4)' }}>
          <div style={{ color: 'var(--mc-green)', marginBottom: 'var(--space-4)', display: 'flex', justifyContent: 'center' }}>
            <svg width="56" height="56" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M22 11.08V12a10 10 0 1 1-5.93-9.14" />
              <polyline points="22 4 12 14.01 9 11.01" />
            </svg>
          </div>
          <h3 style={{ marginBottom: 'var(--space-2)' }}>
            {esSolicitudDocente
              ? '¡Solicitud enviada!'
              : esEdicionDocente
                ? '¡Solicitud actualizada!'
                : '¡Préstamo guardado!'}
          </h3>
          <p style={{ color: 'var(--color-text-muted)', fontSize: 'var(--text-sm)' }}>
            {esSolicitudDocente
              ? 'Tu solicitud quedó pendiente de aprobación por el área de Soporte Técnico.'
              : esEdicionDocente
                ? 'Tus cambios fueron guardados y enviados nuevamente a revisión de Soporte Técnico.'
                : 'El registro se actualizó en la lista de préstamos.'}
          </p>
        </div>
      </div>
    )
  }

  return (
    <div className="prestamo-modal-overlay" onClick={onClose}>
      <div className="prestamo-modal" onClick={(e) => e.stopPropagation()}>
        <h3>
          {prestamoAEditar
            ? 'Editar Préstamo'
            : esSolicitudDocente
              ? 'Solicitar Préstamo de Equipo'
              : 'Registrar Nuevo Préstamo'}
        </h3>

        {esSolicitudDocente && (
          <p style={{ fontSize: 'var(--text-xs)', color: 'var(--mc-blue)', marginBottom: 'var(--space-3)' }}>
            Tu solicitud pasará a la bandeja de aprobación de Soporte Técnico.
          </p>
        )}

        {esEdicionDocente && (
          <p style={{ fontSize: 'var(--text-xs)', color: 'var(--mc-blue)', marginBottom: 'var(--space-3)' }}>
            Al modificar tu préstamo, la solicitud volverá a revisión de Soporte Técnico.
          </p>
        )}

        {errorMensaje && (
          <div style={{ padding: 'var(--space-2)', marginBottom: 'var(--space-4)', backgroundColor: 'rgba(225,29,72,0.14)', color: 'var(--mc-danger)', borderRadius: 'var(--radius-md)', fontSize: 'var(--text-sm)' }}>
            {errorMensaje}
          </div>
        )}

        <form onSubmit={handleGuardar} className="prestamo-form">
          <div className="form-group">
            <label>Tipo de préstamo</label>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.5rem' }}>
              <button
                type="button"
                onClick={() => setForm({ ...form, tipo: 'temporal' })}
                style={{
                  padding: '0.5rem 0.75rem',
                  borderRadius: 'var(--radius-sm)',
                  border: `1.5px solid ${form.tipo === 'temporal' ? 'var(--mc-blue)' : 'var(--color-border)'}`,
                  background: form.tipo === 'temporal' ? 'rgba(0, 187, 203, 0.15)' : 'var(--color-bg)',
                  color: form.tipo === 'temporal' ? 'var(--mc-blue)' : 'var(--color-text-muted)',
                  fontWeight: 700,
                  fontSize: 'var(--text-xs)',
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '5px',
                }}
              >
                <Clock size={14} /> Temporal (1 día)
              </button>
              <button
                type="button"
                onClick={() => setForm({ ...form, tipo: 'fijo' })}
                style={{
                  padding: '0.5rem 0.75rem',
                  borderRadius: 'var(--radius-sm)',
                  border: `1.5px solid ${form.tipo === 'fijo' ? 'var(--mc-primary)' : 'var(--color-border)'}`,
                  background: form.tipo === 'fijo' ? 'var(--color-primary-soft)' : 'var(--color-bg)',
                  color: form.tipo === 'fijo' ? 'var(--mc-primary)' : 'var(--color-text-muted)',
                  fontWeight: 700,
                  fontSize: 'var(--text-xs)',
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '5px',
                }}
              >
                <Pin size={14} /> Fijo (Semanal)
              </button>
            </div>
          </div>

          <div className="form-group">
            <label>Solicitante / Maestro</label>
            <select
              className="form-select"
              value={form.maestro}
              onChange={(e) => setForm({ ...form, maestro: e.target.value })}
              required
            >
              <option value="" disabled>Selecciona un solicitante...</option>
              {form.maestro && !LISTA_MAESTROS.includes(form.maestro) && (
                <option value={form.maestro}>{form.maestro}</option>
              )}
              {LISTA_MAESTROS.map(m => (
                <option key={m} value={m}>{m}</option>
              ))}
            </select>
          </div>

          <div className="form-group">
            <label>Aula / Laboratorio</label>
            <select
              className="form-select"
              value={form.aula}
              onChange={(e) => setForm({ ...form, aula: e.target.value })}
              required
            >
              <option value="" disabled>Selecciona un aula...</option>
              {form.aula && !LISTA_SALONES.includes(form.aula) && (
                <option value={form.aula}>{form.aula}</option>
              )}
              {LISTA_SALONES.map(s => (
                <option key={s} value={s}>{s}</option>
              ))}
            </select>
          </div>

          <div className="form-group">
            <label>Equipo / Material</label>
            <select
              className="form-select"
              value={equipoSelect}
              onChange={(e) => {
                const val = e.target.value
                setEquipoSelect(val)
                if (val !== 'Otro') {
                  setEquipoOtro('')
                  setForm((prev) => ({ ...prev, material: val }))
                } else {
                  setForm((prev) => ({ ...prev, material: equipoOtro }))
                }
              }}
              required
            >
              <option value="" disabled>Selecciona el equipo o material...</option>
              {EQUIPOS_RECURRENTES.map((eq) => (
                <option key={eq} value={eq}>{eq}</option>
              ))}
            </select>
            {equipoSelect === 'Otro' && (
              <input
                type="text"
                className="form-input"
                style={{ marginTop: '0.5rem' }}
                value={equipoOtro}
                onChange={(e) => {
                  setEquipoOtro(e.target.value)
                  setForm((prev) => ({ ...prev, material: e.target.value }))
                }}
                required
                autoFocus
                placeholder="Especifica exactamente qué equipo o material requieres..."
              />
            )}
          </div>

          {form.tipo === 'temporal' ? (
            <div className="form-group">
              <label>Fecha del préstamo ({getDiaDeFecha(form.fecha)})</label>
              <input
                type="date"
                className="form-input"
                value={form.fecha}
                onChange={(e) => handleFechaChange(e.target.value)}
                required
              />
            </div>
          ) : (
            <div className="form-group">
              <label>Día de la semana (recurrente)</label>
              <select
                className="form-select"
                value={form.dia}
                onChange={(e) => setForm({ ...form, dia: e.target.value })}
              >
                {DIAS_SEMANA.map(d => (
                  <option key={d} value={d}>{d}</option>
                ))}
              </select>
            </div>
          )}

          <div className="form-group-row">
            <div className="form-group">
              <label>Hora Inicio</label>
              <select
                className="form-select"
                value={form.horaInicio}
                onChange={(e) => setForm({ ...form, horaInicio: e.target.value })}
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
                onChange={(e) => setForm({ ...form, horaFin: e.target.value })}
              >
                {TIEMPOS_UNIVERSIDAD.map(t => (
                  <option key={t} value={t}>{t}</option>
                ))}
              </select>
            </div>
          </div>

          <div className="form-group">
            <label>Motivo / Notas (Opcional)</label>
            <input
              type="text"
              className="form-input"
              value={form.notas}
              onChange={(e) => setForm({ ...form, notas: e.target.value })}
              placeholder="Ej. Exposición de proyectos, requiere extensión..."
            />
          </div>

          <div className="prestamo-form-actions">
            <button type="button" className="btn-cancel" onClick={onClose}>Cancelar</button>
            <button type="submit" className="btn-save" disabled={guardando}>
              {guardando
                ? 'Guardando...'
                : esSolicitudDocente
                  ? 'Enviar Solicitud'
                  : 'Guardar Préstamo'}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}
