import { useState, useMemo } from 'react'
import {
  ShieldCheck,
  AlertTriangle,
  Building2,
  Users,
  UserCheck,
  Projector,
  Clock,
  Search,
  Download,
  Copy,
  Check,
  Lightbulb,
  ExternalLink,
  Wrench,
} from 'lucide-react'
import { DIAS } from '../../data/horarios'
import { descargarCSV, fechaHoyArchivo } from '../AdminPanelComponent/exportUtils'
import './ConflictosView.css'

const TIPO_META = {
  salon_ocupado: { label: 'Salón ocupado', icon: Building2, color: 'pink' },
  grupo_duplicado: { label: 'Grupo duplicado', icon: Users, color: 'red' },
  profesor_duplicado: { label: 'Profesor duplicado', icon: UserCheck, color: 'yellow' },
  proyector_duplicado: { label: 'Proyector duplicado', icon: Projector, color: 'blue' },
}

export default function ConflictosView({
  conflictos = [],
  totalClasesAnalizadas = 0,
  planModalidad = 'normal',
  esAdmin = false,
  onIrAdminHorarios,
  onReportarTicket,
}) {
  const [filtroTipo, setFiltroTipo] = useState('todos')
  const [filtroDia, setFiltroDia] = useState('Todos')
  const [filtroTurno, setFiltroTurno] = useState('Todos')
  const [busqueda, setBusqueda] = useState('')
  const [copiado, setCopiado] = useState(false)

  const conteos = useMemo(() => ({
    total: conflictos.length,
    alta: conflictos.filter((c) => c.gravedad === 'alta').length,
    salon_ocupado: conflictos.filter((c) => c.tipo === 'salon_ocupado').length,
    grupo_duplicado: conflictos.filter((c) => c.tipo === 'grupo_duplicado').length,
    profesor_duplicado: conflictos.filter((c) => c.tipo === 'profesor_duplicado').length,
    proyector_duplicado: conflictos.filter((c) => c.tipo === 'proyector_duplicado').length,
  }), [conflictos])

  const conflictosFiltrados = useMemo(() => {
    const q = busqueda.trim().toLowerCase()
    return conflictos.filter((conf) => {
      if (filtroTipo !== 'todos' && conf.tipo !== filtroTipo) return false
      if (filtroDia !== 'Todos' && conf.dia !== filtroDia) return false
      if (filtroTurno !== 'Todos' && conf.turno !== filtroTurno) return false
      if (q) {
        const matchBase =
          (conf.mensaje || '').toLowerCase().includes(q) ||
          (conf.recurso || '').toLowerCase().includes(q) ||
          (conf.dia || '').toLowerCase().includes(q)
        const matchClases = (conf.clases || []).some(
          (c) =>
            (c.materia || '').toLowerCase().includes(q) ||
            (c.profesor || '').toLowerCase().includes(q) ||
            (c.salon || '').toLowerCase().includes(q) ||
            `${c.carrera || ''} ${c.grupo || ''}`.toLowerCase().includes(q)
        )
        if (!matchBase && !matchClases) return false
      }
      return true
    })
  }, [conflictos, filtroTipo, filtroDia, filtroTurno, busqueda])

  const handleExportarCSV = () => {
    descargarCSV(
      conflictosFiltrados,
      [
        { label: 'Tipo', get: (c) => TIPO_META[c.tipo]?.label || c.tipo },
        { label: 'Gravedad', get: (c) => c.gravedad },
        { label: 'Día', get: (c) => c.dia || '' },
        { label: 'Horario', get: (c) => c.horaTexto || '' },
        { label: 'Turno', get: (c) => c.turno || '' },
        { label: 'Recurso', get: (c) => c.recurso || '' },
        { label: 'Descripción', get: (c) => c.mensaje || '' },
        {
          label: 'Clases involucradas',
          get: (c) =>
            (c.clases || [])
              .map((cl) => `${cl.materia} (${cl.profesor} - ${cl.carrera} ${cl.grupo} - ${cl.salon || 'S/S'})`)
              .join(' | '),
        },
        {
          label: 'Salones libres sugeridos',
          get: (c) => (c.salonesLibresSugeridos || []).join(', '),
        },
      ],
      `conflictos-horarios-${planModalidad}-${fechaHoyArchivo()}.csv`
    )
  }

  const handleCopiarResumen = async () => {
    const lineas = [
      `Reporte de Conflictos (${planModalidad === 'mixta' ? 'Modalidad Mixta' : 'Plan Normal'}) — ${conflictosFiltrados.length} detectado(s):`,
      '',
      ...conflictosFiltrados.map((c, idx) => {
        const meta = TIPO_META[c.tipo]?.label || c.tipo
        const sugerencia =
          c.salonesLibresSugeridos?.length > 0
            ? ` | Libres: ${c.salonesLibresSugeridos.slice(0, 3).join(', ')}`
            : ''
        return `${idx + 1}. [${meta.toUpperCase()}] ${c.mensaje}${sugerencia}`
      }),
    ]
    try {
      await navigator.clipboard.writeText(lineas.join('\n'))
      setCopiado(true)
      setTimeout(() => setCopiado(false), 2500)
    } catch {
      // Clipboard blocked
    }
  }

  return (
    <div className="conflictos-pro">
      {/* ── HERO / ESTADO DE SALUD ── */}
      <div className={`conflictos-hero ${conteos.total === 0 ? 'conflictos-hero--ok' : 'conflictos-hero--warn'}`}>
        <div className="conflictos-hero__top">
          <div className="conflictos-hero__title-group">
            <div className={`conflictos-hero__icon ${conteos.total === 0 ? 'conflictos-hero__icon--ok' : ''}`}>
              {conteos.total === 0 ? <ShieldCheck size={24} /> : <AlertTriangle size={24} />}
            </div>
            <div>
              <h2 className="conflictos-hero__title">
                {conteos.total === 0
                  ? 'Sin conflictos de horario'
                  : `${conteos.total} conflicto${conteos.total !== 1 ? 's' : ''} detectado${conteos.total !== 1 ? 's' : ''}`}
              </h2>
              <p className="conflictos-hero__sub">
                {totalClasesAnalizadas} clases analizadas en{' '}
                <strong>{planModalidad === 'mixta' ? 'Modalidad Mixta' : 'Plan Normal'}</strong>
                {conteos.alta > 0 ? ` · ${conteos.alta} de prioridad alta` : ' · Auditoría limpia'}
              </p>
            </div>
          </div>

          {conteos.total > 0 && (
            <div className="conflictos-hero__actions">
              <button type="button" className="conflictos-btn-outline" onClick={handleCopiarResumen}>
                {copiado ? <Check size={14} /> : <Copy size={14} />}
                {copiado ? 'Copiado' : 'Copiar resumen'}
              </button>
              <button type="button" className="conflictos-btn-primary" onClick={handleExportarCSV}>
                <Download size={14} />
                Exportar CSV
              </button>
            </div>
          )}
        </div>

        {/* KPIs clickeables */}
        <div className="conflictos-kpi-grid">
          <button
            type="button"
            className={`conflictos-kpi ${filtroTipo === 'todos' ? 'conflictos-kpi--active' : ''}`}
            onClick={() => setFiltroTipo('todos')}
          >
            <span>Total</span>
            <strong>{conteos.total}</strong>
          </button>
          <button
            type="button"
            className={`conflictos-kpi conflictos-kpi--pink ${filtroTipo === 'salon_ocupado' ? 'conflictos-kpi--active' : ''}`}
            onClick={() => setFiltroTipo(filtroTipo === 'salon_ocupado' ? 'todos' : 'salon_ocupado')}
          >
            <span><Building2 size={13} /> Salón ocupado</span>
            <strong>{conteos.salon_ocupado}</strong>
          </button>
          <button
            type="button"
            className={`conflictos-kpi conflictos-kpi--red ${filtroTipo === 'grupo_duplicado' ? 'conflictos-kpi--active' : ''}`}
            onClick={() => setFiltroTipo(filtroTipo === 'grupo_duplicado' ? 'todos' : 'grupo_duplicado')}
          >
            <span><Users size={13} /> Grupo duplicado</span>
            <strong>{conteos.grupo_duplicado}</strong>
          </button>
          <button
            type="button"
            className={`conflictos-kpi conflictos-kpi--yellow ${filtroTipo === 'profesor_duplicado' ? 'conflictos-kpi--active' : ''}`}
            onClick={() => setFiltroTipo(filtroTipo === 'profesor_duplicado' ? 'todos' : 'profesor_duplicado')}
          >
            <span><UserCheck size={13} /> Prof. duplicado</span>
            <strong>{conteos.profesor_duplicado}</strong>
          </button>
          <button
            type="button"
            className={`conflictos-kpi conflictos-kpi--blue ${filtroTipo === 'proyector_duplicado' ? 'conflictos-kpi--active' : ''}`}
            onClick={() => setFiltroTipo(filtroTipo === 'proyector_duplicado' ? 'todos' : 'proyector_duplicado')}
          >
            <span><Projector size={13} /> Proyector</span>
            <strong>{conteos.proyector_duplicado}</strong>
          </button>
        </div>
      </div>

      {/* ── ESTADO LIMPIO ── */}
      {conteos.total === 0 ? (
        <div className="conflictos-clean-card">
          <ShieldCheck size={36} className="conflictos-clean-icon" />
          <h3>Todo en orden</h3>
          <p>
            No se encontraron choques de salones, grupos, docentes ni proyectores asignados en el vaciado actual.
          </p>
        </div>
      ) : (
        <>
          {/* ── BARRA DE FILTROS ── */}
          <div className="conflictos-filters">
            <div className="conflictos-search-wrap">
              <Search size={15} className="conflictos-search-icon" />
              <input
                type="text"
                className="conflictos-search"
                placeholder="Buscar salón, docente, materia o grupo..."
                value={busqueda}
                onChange={(e) => setBusqueda(e.target.value)}
              />
            </div>

            <select
              className="conflictos-select"
              value={filtroDia}
              onChange={(e) => setFiltroDia(e.target.value)}
              aria-label="Filtrar por día"
            >
              <option value="Todos">Día: Todos</option>
              {DIAS.map((d) => (
                <option key={d} value={d}>{d}</option>
              ))}
            </select>

            <select
              className="conflictos-select"
              value={filtroTurno}
              onChange={(e) => setFiltroTurno(e.target.value)}
              aria-label="Filtrar por turno"
            >
              <option value="Todos">Turno: Todos</option>
              <option value="Matutino">Matutino</option>
              <option value="Vespertino">Vespertino</option>
            </select>

            {(filtroTipo !== 'todos' || filtroDia !== 'Todos' || filtroTurno !== 'Todos' || busqueda) && (
              <button
                type="button"
                className="conflictos-clear-btn"
                onClick={() => {
                  setFiltroTipo('todos')
                  setFiltroDia('Todos')
                  setFiltroTurno('Todos')
                  setBusqueda('')
                }}
              >
                Limpiar
              </button>
            )}
          </div>

          {/* ── LISTA DE CONFLICTOS ── */}
          {conflictosFiltrados.length === 0 ? (
            <div className="weekly-empty">
              <Search size={20} />
              <p>Ningún conflicto coincide con los filtros actuales.</p>
            </div>
          ) : (
            <div className="conflictos-list">
              {conflictosFiltrados.map((conf) => {
                const meta = TIPO_META[conf.tipo] || { label: conf.tipo, icon: AlertTriangle, color: 'pink' }
                const Icon = meta.icon

                return (
                  <article
                    key={conf.id}
                    className={`conflicto-pro-card conflicto-pro-card--${conf.gravedad}`}
                  >
                    <div className="conflicto-pro-card__top">
                      <div className="conflicto-pro-card__type">
                        <Icon size={16} />
                        <span>{meta.label}</span>
                        {conf.recurso && <span className="conflicto-recurso-pill">{conf.recurso}</span>}
                      </div>

                      <div className="conflicto-pro-card__meta-right">
                        <span className="conflicto-time-pill">
                          <Clock size={12} /> {conf.dia} · {conf.horaTexto} · {conf.turno}
                        </span>
                        <span className={`conflicto-sev-badge conflicto-sev-badge--${conf.gravedad}`}>
                          {conf.gravedad === 'alta' ? 'Prioridad Alta' : 'Prioridad Media'}
                        </span>
                      </div>
                    </div>

                    <p className="conflicto-pro-card__msg">{conf.mensaje}</p>

                    <div className="conflicto-pro-clases">
                      {conf.clases.map((c, idx) => (
                        <div key={idx} className="conflicto-pro-clase">
                          <div className="conflicto-pro-clase__main">
                            <span className="conflicto-pro-clase__mat">{c.materia}</span>
                            <span className="conflicto-pro-clase__prof">{c.profesor}</span>
                          </div>
                          <div className="conflicto-pro-clase__tags">
                            {c.carrera && c.grupo && (
                              <span className="conflicto-mini-tag">{c.carrera} {c.grupo}</span>
                            )}
                            {c.salon && (
                              <span className="conflicto-mini-tag conflicto-mini-tag--blue">{c.salon}</span>
                            )}
                            {c.proyector && (
                              <span className="conflicto-mini-tag conflicto-mini-tag--purple">{c.proyector}</span>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>

                    {/* Sugerencia inteligente de salones libres */}
                    {conf.salonesLibresSugeridos && conf.salonesLibresSugeridos.length > 0 && (
                      <div className="conflicto-sugerencia">
                        <div className="conflicto-sugerencia__label">
                          <Lightbulb size={14} />
                          <span>Salones libres sugeridos el {conf.dia} ({conf.horaTexto}):</span>
                        </div>
                        <div className="conflicto-sugerencia__pills">
                          {conf.salonesLibresSugeridos.map((s) => (
                            <span key={s} className="conflicto-free-pill">{s}</span>
                          ))}
                        </div>
                      </div>
                    )}

                    <div className="conflicto-pro-card__footer">
                      {esAdmin && onIrAdminHorarios && (
                        <button
                          type="button"
                          className="conflictos-action-btn"
                          onClick={onIrAdminHorarios}
                        >
                          <ExternalLink size={13} /> Corregir en Admin Horarios
                        </button>
                      )}
                      {onReportarTicket && (
                        <button
                          type="button"
                          className="conflictos-action-btn"
                          onClick={() => onReportarTicket(conf)}
                        >
                          <Wrench size={13} /> Enviar a Tickets Soporte
                        </button>
                      )}
                    </div>
                  </article>
                )
              })}
            </div>
          )}
        </>
      )}
    </div>
  )
}
