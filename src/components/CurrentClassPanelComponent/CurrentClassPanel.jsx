import { useState } from 'react'
import { Calendar, Clock } from 'lucide-react'
import './CurrentClassPanel.css'
import { consolidarClases } from '../../data/horarios'

const HORAS_MAT = {
  1: '7:00–7:50',
  2: '7:50–8:40',
  3: '9:10–10:00',
  4: '10:00–10:50',
  5: '10:50–11:40',
  6: '11:40–12:30',
  7: '12:30–13:20',
  8: '13:20–14:10',
}

const HORAS_VES = {
  1: '15:30–16:20',
  2: '16:20–17:10',
  3: '17:10–18:00',
  4: '18:00–18:50',
  5: '18:50–19:40',
  6: '19:40–20:30',
  7: '20:30–21:20',
}

function getHora(bloque, turno) {
  const mapa = turno === 'Vespertino' ? HORAS_VES : HORAS_MAT
  return mapa[bloque] || `B${bloque}`
}

function CurrentClassPanel({ clases }) {
  const clasesConsolidadas = consolidarClases(clases)
  const [expandido, setExpandido] = useState(false)
  const ahora = new Date()
  const dias = ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado']
  const diaActual = dias[ahora.getDay()]
  const horaActual = ahora.toLocaleTimeString('es-MX', { hour: '2-digit', minute: '2-digit' })
  const esFindeSemana = ahora.getDay() === 0 || ahora.getDay() === 6

  return (
    <section className={`current-panel${expandido ? ' current-panel--open' : ''}`}>
      <button className="current-panel__header" onClick={() => setExpandido(e => !e)}>
        <div className="current-panel__title-group">
          <span className="current-panel__dot" aria-hidden="true" />
          <h2 className="current-panel__title">Clases en curso</h2>
          {!expandido && <span className="current-panel__hint">Despliega para ver clases en curso</span>}
        </div>
        <div className="current-panel__tiempo">
          <span className="current-panel__dia">{diaActual}</span>
          <span className="current-panel__hora">{horaActual}</span>
          <span className={`current-panel__chevron-wrapper${expandido ? ' current-panel__chevron-wrapper--open' : ''}`}>
            <svg className="current-panel__chevron" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" aria-hidden="true">
              <polyline points="6 9 12 15 18 9" />
            </svg>
          </span>
        </div>
      </button>

      {expandido && (
        <div className="current-panel__body">
          {esFindeSemana ? (
            <div className="current-panel__empty">
              <span className="current-panel__empty-icon"><Calendar size={22} /></span>
              <p>Es fin de semana — no hay clases programadas</p>
            </div>
          ) : clases.length === 0 ? (
            <div className="current-panel__empty">
              <span className="current-panel__empty-icon"><Clock size={22} /></span>
              <p>No hay clases activas en este momento</p>
            </div>
          ) : (
            <div className="current-panel__grid">
              {clasesConsolidadas.map((clase, i) => (
                <div key={i} className={`current-card current-card--${clase.turno === 'Matutino' ? 'mat' : 'ves'}`}>
                  <div className="current-card__top">
                    <span className={`current-card__badge ${clase.turno === 'Matutino' ? 'badge--matutino' : 'badge--vespertino'}`}>
                      {clase.carrera} · {clase.grupo}
                    </span>
                    <span className="current-card__salon">{clase.salon}</span>
                  </div>
                  <p className="current-card__materia">{clase.materia}</p>
                  <div className="current-card__footer">
                    <span className="current-card__profesor">{clase.profesor}</span>
                    <span className="current-card__hora-tag">
                      <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" style={{ marginRight: '4.5px', display: 'inline-block', verticalAlign: 'middle' }}>
                        <circle cx="12" cy="12" r="10" />
                        <polyline points="12 6 12 12 16 14" />
                      </svg>
                      {getHora(clase.bloque, clase.turno)}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </section>
  )
}

export default CurrentClassPanel
