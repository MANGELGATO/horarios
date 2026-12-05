import { useState, useMemo, useEffect } from 'react'
import { History, Building2, Monitor, Projector, Clock, AlertTriangle } from 'lucide-react'
import {
  BLOQUES,
  BLOQUES_VESPERTINO,
  DIAS,
  getPiso,
  getBloqueById,
  aMinutos,
  consolidarClases,
} from '../../data/horarios'
import './OcupacionView.css'

const LABS_OFICIALES = ['503', '506', 'M14', 'M13', 'M12', 'M11', 'M02', 'M05', '102', '106', '109']
const DIAS_SEMANA_FULL = ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado']

const ATAJOS_BLOQUES = [
  ...BLOQUES.map((b) => ({ label: `${b.inicio} (M·B${b.id})`, hora: b.inicio, turno: 'Matutino' })),
  ...BLOQUES_VESPERTINO.map((b) => ({ label: `${b.inicio} (V·B${b.id})`, hora: b.inicio, turno: 'Vespertino' })),
]

function esLaboratorio(salon = '') {
  const s = salon.toUpperCase()
  return s.includes('LABORATORIO') || s.includes('LAB') || LABS_OFICIALES.some((l) => s.includes(l))
}

function getTiempoReal() {
  const ahora = new Date()
  const dia = DIAS_SEMANA_FULL[ahora.getDay()]
  const hora = `${String(ahora.getHours()).padStart(2, '0')}:${String(ahora.getMinutes()).padStart(2, '0')}`
  return { dia, hora, esFinDeSemana: ahora.getDay() === 0 || ahora.getDay() === 6 }
}

export default function OcupacionView({
  horariosDinamicos = [],
  esSoporte = false,
  planModalidad = 'normal',
  onReportarFalla,
}) {
  const [tiempoReal, setTiempoReal] = useState(getTiempoReal)
  const [simulacion, setSimulacion] = useState({
    activo: false,
    dia: DIAS.includes(tiempoReal.dia) ? tiempoReal.dia : 'Lunes',
    hora: '09:10',
  })

  const [filtroEstado, setFiltroEstado] = useState('todos') // 'todos' | 'libre' | 'ocupado'
  const [filtroPiso, setFiltroPiso] = useState('Todos')
  const [filtroTipo, setFiltroTipo] = useState('Todos') // 'Todos' | 'Laboratorios' | 'Aulas'
  const [busqueda, setBusqueda] = useState('')

  useEffect(() => {
    const id = setInterval(() => setTiempoReal(getTiempoReal()), 60000)
    return () => clearInterval(id)
  }, [])

  const diaEval = simulacion.activo ? simulacion.dia : tiempoReal.dia
  const horaEval = simulacion.activo ? simulacion.hora : tiempoReal.hora
  const minEval = aMinutos(horaEval)
  const esFinde = !simulacion.activo && tiempoReal.esFinDeSemana

  const pisosDisponibles = useMemo(() => {
    const set = new Set()
    horariosDinamicos.forEach((h) => {
      if (h.salon) set.add(getPiso(h.salon))
    })
    return ['Todos', ...Array.from(set).sort()]
  }, [horariosDinamicos])

  const salonesDetalle = useMemo(() => {
    const todosSalones = [...new Set(horariosDinamicos.map((h) => h.salon).filter(Boolean))].sort()

    return todosSalones.map((salon) => {
      const clasesDia = horariosDinamicos
        .filter((h) => h.salon === salon && h.dia === diaEval)
        .map((h) => {
          const b = getBloqueById(h.bloque, h.turno)
          if (!b) return null
          return { ...h, inicio: b.inicio, fin: b.fin, minInicio: aMinutos(b.inicio), minFin: aMinutos(b.fin) }
        })
        .filter(Boolean)
        .sort((a, b) => a.minInicio - b.minInicio)

      const clasesEnCurso = esFinde
        ? []
        : consolidarClases(clasesDia.filter((c) => horaEval >= c.inicio && horaEval < c.fin))

      const ocupado = clasesEnCurso.length > 0

      // Calcular hora de salida continua o próxima clase si está libre
      let infoTiempo
      if (esFinde) {
        infoTiempo = 'Fin de semana · Sin clases'
      } else if (ocupado) {
        let finContinuo = clasesEnCurso[0]?.fin || ''
        let minFin = clasesEnCurso[0]?.minFin || minEval
        for (const c of clasesDia) {
          if (c.minInicio >= minEval - 50 && c.minInicio <= minFin + 5 && c.minFin > minFin) {
            minFin = c.minFin
            finContinuo = c.fin
          }
        }
        infoTiempo = finContinuo ? `Se desocupa a las ${finContinuo}` : 'En clase'
      } else {
        const proxima = clasesDia.find((c) => c.minInicio > minEval)
        infoTiempo = proxima
          ? `Libre hasta ${proxima.inicio} (${proxima.carrera} ${proxima.grupo})`
          : 'Libre el resto del día'
      }

      return {
        salon,
        piso: getPiso(salon),
        esLab: esLaboratorio(salon),
        ocupado,
        clases: clasesEnCurso,
        totalClasesDia: clasesDia.length,
        infoTiempo,
      }
    })
  }, [horariosDinamicos, diaEval, horaEval, minEval, esFinde])

  const salonesFiltrados = useMemo(() => {
    const q = busqueda.trim().toLowerCase()
    return salonesDetalle.filter((s) => {
      if (filtroEstado === 'libre' && s.ocupado) return false
      if (filtroEstado === 'ocupado' && !s.ocupado) return false
      if (filtroPiso !== 'Todos' && s.piso !== filtroPiso) return false
      if (filtroTipo === 'Laboratorios' && !s.esLab) return false
      if (filtroTipo === 'Aulas' && s.esLab) return false
      if (q) {
        const matchSalon = s.salon.toLowerCase().includes(q) || s.piso.toLowerCase().includes(q)
        const matchClase = s.clases.some(
          (c) =>
            (c.materia || '').toLowerCase().includes(q) ||
            (c.profesor || '').toLowerCase().includes(q) ||
            `${c.carrera} ${c.grupo}`.toLowerCase().includes(q)
        )
        if (!matchSalon && !matchClase) return false
      }
      return true
    })
  }, [salonesDetalle, filtroEstado, filtroPiso, filtroTipo, busqueda])

  const totalSalones = salonesDetalle.length
  const totalOcupados = salonesDetalle.filter((s) => s.ocupado).length
  const totalLibres = totalSalones - totalOcupados
  const porcentajeOcupacion = totalSalones > 0 ? Math.round((totalOcupados / totalSalones) * 100) : 0

  return (
    <div className="ocupacion-pro">
      {/* ── ENCABEZADO + BARRA DE PROGRESO ── */}
      <div className={`ocupacion-hero ${simulacion.activo ? 'ocupacion-hero--sim' : ''}`}>
        <div className="ocupacion-hero__top">
          <div>
            <div className="ocupacion-hero__title-row">
              <h2 className="ocupacion-hero__title">Ocupación de Salones y Laboratorios</h2>
              <span className={`ocupacion-mode-badge ${simulacion.activo ? 'ocupacion-mode-badge--sim' : ''}`} style={{ display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
                {simulacion.activo ? <><History size={13} /> Time Travel · {diaEval} {horaEval}</> : `● En vivo · ${diaEval} ${horaEval}`}
              </span>
            </div>
            <p className="ocupacion-hero__sub">
              {planModalidad === 'mixta' ? 'Modalidad Mixta' : 'Plan Normal'} · Consulta espacios disponibles al instante o viaja a cualquier día y bloque horario.
            </p>
          </div>

          <div className="ocupacion-pct-box">
            <span className="ocupacion-pct-value">{porcentajeOcupacion}%</span>
            <span className="ocupacion-pct-label">ocupado</span>
          </div>
        </div>

        <div className="ocupacion-progress-track" aria-label={`Ocupación ${porcentajeOcupacion}%`}>
          <div className="ocupacion-progress-fill" style={{ width: `${porcentajeOcupacion}%` }} />
        </div>

        <div className="ocupacion-kpi-row">
          <button
            type="button"
            className={`ocupacion-kpi ${filtroEstado === 'todos' ? 'ocupacion-kpi--active' : ''}`}
            onClick={() => setFiltroEstado('todos')}
          >
            <span>Total espacios</span>
            <strong>{totalSalones}</strong>
          </button>
          <button
            type="button"
            className={`ocupacion-kpi ocupacion-kpi--libre ${filtroEstado === 'libre' ? 'ocupacion-kpi--active' : ''}`}
            onClick={() => setFiltroEstado(filtroEstado === 'libre' ? 'todos' : 'libre')}
          >
            <span>Libres</span>
            <strong>{totalLibres}</strong>
          </button>
          <button
            type="button"
            className={`ocupacion-kpi ocupacion-kpi--ocupado ${filtroEstado === 'ocupado' ? 'ocupacion-kpi--active' : ''}`}
            onClick={() => setFiltroEstado(filtroEstado === 'ocupado' ? 'todos' : 'ocupado')}
          >
            <span>Ocupados</span>
            <strong>{totalOcupados}</strong>
          </button>
        </div>
      </div>

      {/* ── MODO SIMULACIÓN (TIME TRAVEL) EXCLUSIVO DE OCUPACIÓN ── */}
      <section className={`ocupacion-timetravel ${simulacion.activo ? 'ocupacion-timetravel--active' : ''}`}>
        <div className="ocupacion-timetravel__header">
          <div className="ocupacion-timetravel__title-group">
            <span className="ocupacion-timetravel__icon" aria-hidden="true"><History size={19} /></span>
            <div>
              <h3>Modo Simulación (Time Travel)</h3>
              <p>Explora qué salones o laboratorios estarán libres u ocupados en cualquier día y hora.</p>
            </div>
          </div>

          <div className="ocupacion-timetravel__toggle-wrap">
            {simulacion.activo && (
              <button
                type="button"
                className="ocupacion-reset-btn"
                onClick={() => setSimulacion((prev) => ({ ...prev, activo: false }))}
              >
                Volver a ahora
              </button>
            )}
            <label className="ocupacion-switch" title="Activar o desactivar Time Travel">
              <input
                type="checkbox"
                checked={simulacion.activo}
                onChange={(e) => setSimulacion((prev) => ({ ...prev, activo: e.target.checked }))}
              />
              <span className="ocupacion-switch__slider" />
            </label>
          </div>
        </div>

        {simulacion.activo && (
          <div className="ocupacion-timetravel__body">
            <div className="ocupacion-timetravel__controls">
              <div className="ocupacion-field">
                <label>Día</label>
                <div className="ocupacion-day-pills">
                  {DIAS.map((d) => (
                    <button
                      key={d}
                      type="button"
                      className={`ocupacion-pill-btn ${simulacion.dia === d ? 'ocupacion-pill-btn--active' : ''}`}
                      onClick={() => setSimulacion((prev) => ({ ...prev, dia: d }))}
                    >
                      {d}
                    </button>
                  ))}
                </div>
              </div>

              <div className="ocupacion-field ocupacion-field--time">
                <label htmlFor="ocupacion-time-input">Hora exacta</label>
                <input
                  id="ocupacion-time-input"
                  type="time"
                  className="ocupacion-time-input"
                  value={simulacion.hora}
                  onChange={(e) => setSimulacion((prev) => ({ ...prev, hora: e.target.value }))}
                />
              </div>
            </div>

            <div className="ocupacion-quick-blocks">
              <span className="ocupacion-quick-label">Saltar rápido a bloque:</span>
              <div className="ocupacion-quick-grid">
                {ATAJOS_BLOQUES.map((b) => (
                  <button
                    key={b.label}
                    type="button"
                    className={`ocupacion-block-btn ${simulacion.hora === b.hora ? 'ocupacion-block-btn--active' : ''}`}
                    onClick={() => setSimulacion((prev) => ({ ...prev, hora: b.hora }))}
                  >
                    {b.label}
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}
      </section>

      {/* ── FILTROS DE OCUPACIÓN ── */}
      <div className="ocupacion-filters">
        <input
          type="text"
          className="ocupacion-search"
          placeholder="Buscar salón, laboratorio, docente o materia..."
          value={busqueda}
          onChange={(e) => setBusqueda(e.target.value)}
        />

        <select
          className="ocupacion-select"
          value={filtroPiso}
          onChange={(e) => setFiltroPiso(e.target.value)}
          aria-label="Filtrar por piso"
        >
          {pisosDisponibles.map((p) => (
            <option key={p} value={p}>
              {p === 'Todos' ? 'Piso: Todos' : p}
            </option>
          ))}
        </select>

        <div className="ocupacion-type-tabs" role="group" aria-label="Tipo de espacio">
          {['Todos', 'Laboratorios', 'Aulas'].map((tipo) => (
            <button
              key={tipo}
              type="button"
              className={`ocupacion-pill-btn ${filtroTipo === tipo ? 'ocupacion-pill-btn--active' : ''}`}
              onClick={() => setFiltroTipo(tipo)}
            >
              {tipo}
            </button>
          ))}
        </div>
      </div>

      {/* ── GRID DE SALONES ── */}
      {salonesFiltrados.length === 0 ? (
        <div className="weekly-empty">
          <span className="weekly-empty__icon"><Building2 size={20} /></span>
          <p>No se encontraron salones con los filtros seleccionados.</p>
        </div>
      ) : (
        <div className="ocupacion-cards-grid">
          {salonesFiltrados.map((item) => (
            <article
              key={item.salon}
              className={`ocupacion-pro-card ${item.ocupado ? 'ocupacion-pro-card--ocupado' : 'ocupacion-pro-card--libre'}`}
            >
              <div className="ocupacion-pro-card__top">
                <div className="ocupacion-pro-card__title-wrap">
                  <span className={`ocupacion-dot ${item.ocupado ? 'ocupacion-dot--ocupado' : 'ocupacion-dot--libre'}`} />
                  <h3 className="ocupacion-pro-card__name">{item.salon}</h3>
                </div>
                <span className={`ocupacion-status-pill ${item.ocupado ? 'ocupacion-status-pill--ocupado' : 'ocupacion-status-pill--libre'}`}>
                  {item.ocupado ? 'Ocupado' : 'Libre'}
                </span>
              </div>

              <div className="ocupacion-pro-card__tags">
                <span className="ocupacion-mini-tag">{item.piso}</span>
                <span className="ocupacion-mini-tag" style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                  {item.esLab ? <><Monitor size={12} /> Laboratorio</> : <><Building2 size={12} /> Aula</>}
                </span>
              </div>

              {item.ocupado ? (
                <div className="ocupacion-pro-card__clases">
                  {item.clases.map((c, idx) => (
                    <div key={idx} className="ocupacion-pro-clase">
                      <span className="ocupacion-pro-clase__mat">{c.materia}</span>
                      <span className="ocupacion-pro-clase__prof">{c.profesor}</span>
                      <span className="ocupacion-pro-clase__meta" style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', flexWrap: 'wrap' }}>
                        {c.carrera} {c.grupo} · {c.inicio}–{c.fin}
                        {c.proyector && <span style={{ display: 'inline-flex', alignItems: 'center', gap: '3px' }}>· <Projector size={11} /> {c.proyector}</span>}
                      </span>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="ocupacion-pro-card__libre-box">
                  Disponible para clase, práctica o mantenimiento
                </div>
              )}

              <div className="ocupacion-pro-card__footer">
                <span className="ocupacion-pro-card__window" style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                  <Clock size={12} /> {item.infoTiempo}
                </span>
                {esSoporte && onReportarFalla && (
                  <button
                    type="button"
                    className="ocupacion-falla-btn"
                    style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}
                    onClick={() => onReportarFalla(item.salon, item.clases[0])}
                    title="Abrir ticket de falla en Soporte"
                  >
                    <AlertTriangle size={12} /> Falla
                  </button>
                )}
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  )
}
