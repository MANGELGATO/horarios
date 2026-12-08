import { useMemo, useState } from 'react'
import { LifeBuoy, MessageSquare, Send, X } from 'lucide-react'
import { addDoc, collection, serverTimestamp } from 'firebase/firestore'
import { db } from '../../firebase'
import { notificarApp } from '../../utils/notifications'
import './DocenteSoporteModals.css'

export function SolicitudSoporteModal({ usuario, horarios = [], onClose }) {
  const salones = useMemo(
    () => [...new Set(horarios.map((h) => h.salon).filter(Boolean))].sort(),
    [horarios]
  )

  const [form, setForm] = useState({
    title: '',
    aula: '',
    category: 'Hardware',
    prioridad: 'Media',
    description: '',
  })
  const [enviando, setEnviando] = useState(false)

  const handleSubmit = async (e) => {
    e.preventDefault()
    if (!form.title.trim() || !form.description.trim()) return

    setEnviando(true)
    try {
      const fechaHoy = new Date().toLocaleDateString('es-MX')
      const nombreDocente = usuario?.preferencias?.profesorLabel || usuario?.nombre || usuario?.email || 'Docente'

      await addDoc(collection(db, 'soporte_tickets'), {
        title: form.title.trim(),
        aula: form.aula.trim() || 'Por definir',
        category: form.category,
        prioridad: form.prioridad,
        description: `${form.description.trim()} — Solicitado por: ${nombreDocente}`,
        status: 'TODO',
        assignee: '',
        origen: 'docente',
        fecha: fechaHoy,
        reportadoPor: nombreDocente,
        reportadoPorEmail: usuario?.email || '',
        reportadoPorUid: usuario?.uid || '',
        createdAtMs: Date.now(),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      })

      notificarApp(
        'Solicitud enviada a Soporte',
        'Tu solicitud ya aparece en la pizarra de tickets y asignaciones de Soporte Técnico.',
        'success'
      )
      onClose()
    } catch (err) {
      console.error('[SolicitudSoporteModal] Error:', err)
      notificarApp(
        'No se pudo enviar',
        'Verifica tu conexión o que las reglas de Firestore estén actualizadas.',
        'error'
      )
    } finally {
      setEnviando(false)
    }
  }

  return (
    <div className="ds-overlay" onClick={onClose} role="presentation">
      <div className="ds-modal" onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true">
        <div className="ds-modal__head">
          <div className="ds-modal__icon ds-modal__icon--blue">
            <LifeBuoy size={20} />
          </div>
          <div>
            <h3>Nueva Solicitud a Soporte Técnico</h3>
            <p>Reporta fallas en aulas, instalación de software, red o apoyo técnico.</p>
          </div>
          <button type="button" className="ds-modal__close" onClick={onClose} aria-label="Cerrar">
            <X size={18} />
          </button>
        </div>

        <datalist id="docente-soporte-salones">
          <option value="Oficina Admin" />
          {salones.map((s) => (
            <option key={s} value={s} />
          ))}
        </datalist>

        <form onSubmit={handleSubmit} className="ds-form">
          <div className="ds-field">
            <label>Asunto / Solicitud *</label>
            <input
              type="text"
              placeholder="Ej. Instalar Visual Studio Code en Lab M02, Proyector sin señal..."
              required
              value={form.title}
              onChange={(e) => setForm({ ...form, title: e.target.value })}
            />
          </div>

          <div className="ds-grid-2">
            <div className="ds-field">
              <label>Aula / Laboratorio *</label>
              <input
                type="text"
                list="docente-soporte-salones"
                placeholder="Ej. M02, 506, Aula 101..."
                required
                value={form.aula}
                onChange={(e) => setForm({ ...form, aula: e.target.value })}
              />
            </div>

            <div className="ds-field">
              <label>Categoría</label>
              <select
                value={form.category}
                onChange={(e) => setForm({ ...form, category: e.target.value })}
              >
                <option value="Hardware">Hardware / Proyector / PC</option>
                <option value="Software">Software / Programas</option>
                <option value="Redes">Internet / Redes</option>
                <option value="Mantenimiento">Mantenimiento</option>
                <option value="General">General / Apoyo Técnico</option>
              </select>
            </div>
          </div>

          <div className="ds-field">
            <label>Prioridad</label>
            <div className="ds-priority-row">
              {['Baja', 'Media', 'Alta'].map((p) => (
                <button
                  key={p}
                  type="button"
                  className={`ds-prio-btn ${form.prioridad === p ? `ds-prio-btn--active ds-prio-btn--${p.toLowerCase()}` : ''}`}
                  onClick={() => setForm({ ...form, prioridad: p })}
                >
                  {p}
                </button>
              ))}
            </div>
          </div>

          <div className="ds-field">
            <label>Descripción detallada *</label>
            <textarea
              rows="3"
              placeholder="Indica número de máquina, software requerido o detalles del problema..."
              required
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
            />
          </div>

          <div className="ds-actions">
            <button type="button" className="ds-btn ds-btn--ghost" onClick={onClose}>
              Cancelar
            </button>
            <button type="submit" className="ds-btn ds-btn--primary" disabled={enviando}>
              <Send size={15} />
              {enviando ? 'Enviando...' : 'Enviar a Soporte'}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}

export function QuejaSugerenciaModal({ usuario, horarios = [], onClose }) {
  const salones = useMemo(
    () => [...new Set(horarios.map((h) => h.salon).filter(Boolean))].sort(),
    [horarios]
  )

  const [form, setForm] = useState({
    tipo: 'Sugerencia',
    lugar: '',
    queja: '',
    anonimo: false,
  })
  const [enviando, setEnviando] = useState(false)

  const handleSubmit = async (e) => {
    e.preventDefault()
    if (!form.lugar.trim() || !form.queja.trim()) return

    setEnviando(true)
    try {
      const nombreDocente = usuario?.preferencias?.profesorLabel || usuario?.nombre || usuario?.email || 'Docente'
      await addDoc(collection(db, 'soporte_quejas'), {
        fecha: new Date().toLocaleDateString('es-MX'),
        queja: `[${form.tipo}] ${form.queja.trim()}`,
        lugar: form.lugar.trim(),
        reporta: form.anonimo ? 'Anónimo (Docente)' : `${nombreDocente} (Docente)`,
        fechaRevision: 'Pendiente',
        concluyo: 'No',
        observaciones: 'Enviado desde vista de docentes',
        origen: 'docente',
        createdAtMs: Date.now(),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      })

      notificarApp(
        `${form.tipo} registrada`,
        'Tu mensaje fue enviado al buzón de Quejas y Sugerencias de Soporte.',
        'success'
      )
      onClose()
    } catch (err) {
      console.error('[QuejaSugerenciaModal] Error:', err)
      notificarApp(
        'No se pudo enviar',
        'Verifica tu conexión o que las reglas de Firestore estén actualizadas.',
        'error'
      )
    } finally {
      setEnviando(false)
    }
  }

  return (
    <div className="ds-overlay" onClick={onClose} role="presentation">
      <div className="ds-modal" onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true">
        <div className="ds-modal__head">
          <div className="ds-modal__icon ds-modal__icon--pink">
            <MessageSquare size={20} />
          </div>
          <div>
            <h3>Quejas y Sugerencias</h3>
            <p>Tu comentario llega directo al buzón de seguimiento de Soporte UTJ-CCD.</p>
          </div>
          <button type="button" className="ds-modal__close" onClick={onClose} aria-label="Cerrar">
            <X size={18} />
          </button>
        </div>

        <datalist id="docente-quejas-salones">
          <option value="General / Campus" />
          <option value="Baños" />
          <option value="Oficina Soporte M09" />
          {salones.map((s) => (
            <option key={s} value={s} />
          ))}
        </datalist>

        <form onSubmit={handleSubmit} className="ds-form">
          <div className="ds-grid-2">
            <div className="ds-field">
              <label>Tipo de mensaje</label>
              <div className="ds-priority-row">
                {['Sugerencia', 'Queja'].map((t) => (
                  <button
                    key={t}
                    type="button"
                    className={`ds-prio-btn ${form.tipo === t ? 'ds-prio-btn--active ds-prio-btn--media' : ''}`}
                    onClick={() => setForm({ ...form, tipo: t })}
                  >
                    {t}
                  </button>
                ))}
              </div>
            </div>

            <div className="ds-field">
              <label>Lugar / Espacio *</label>
              <input
                type="text"
                list="docente-quejas-salones"
                placeholder="Ej. Lab M02, Aula 501, Campus..."
                required
                value={form.lugar}
                onChange={(e) => setForm({ ...form, lugar: e.target.value })}
              />
            </div>
          </div>

          <div className="ds-field">
            <label>Describe tu queja o sugerencia *</label>
            <textarea
              rows="4"
              placeholder="Cuéntanos qué podemos mejorar o qué situación ocurrió..."
              required
              value={form.queja}
              onChange={(e) => setForm({ ...form, queja: e.target.value })}
            />
          </div>

          <label className="ds-anon-check">
            <input
              type="checkbox"
              checked={form.anonimo}
              onChange={(e) => setForm({ ...form, anonimo: e.target.checked })}
            />
            <span>Enviar de forma anónima</span>
          </label>

          <div className="ds-actions">
            <button type="button" className="ds-btn ds-btn--ghost" onClick={onClose}>
              Cancelar
            </button>
            <button type="submit" className="ds-btn ds-btn--primary" disabled={enviando}>
              <Send size={15} />
              {enviando ? 'Enviando...' : 'Enviar a Soporte'}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}
