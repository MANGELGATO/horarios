import { memo, useMemo, useState } from 'react'
import { GraduationCap, Users } from 'lucide-react'
import { DIAS, getBloqueById, consolidarClases } from '../../data/horarios'
import { getEmailPorDocente } from '../../firebase'
import { generarICS, descargarICS } from '../../utils/calendar'
import './TeacherSchedule.css'

const ES_TUTORIA = (materia = '') => /tutor[ií]a/i.test(materia)

function getColor(carrera) {
  if (!carrera) return 'default'
  const primera = carrera.split(' / ')[0].trim()
  const map = { DSM: 'dsm', EVND: 'evnd', IDGS: 'idgs', IEVND: 'ievnd' }
  return map[primera] || 'default'
}

function getHoraTexto(bloque, turno) {
  const b = getBloqueById(bloque, turno)
  return b ? `${b.inicio}–${b.fin}` : `B${bloque}`
}

function TeacherSchedule({ horarios }) {
  const [busquedaMaestro, setBusquedaMaestro] = useState('')
  const [soloTutores, setSoloTutores] = useState(false)
  const [expandidos, setExpandidos] = useState({})

  const maestros = useMemo(() => {
    const mapa = {}

    horarios.forEach((h) => {
      const nombre = (h.profesor || '').trim()
      if (!nombre) return

      if (!mapa[nombre]) {
        mapa[nombre] = {
          nombre,
          email: getEmailPorDocente(nombre),
          clases: [],
          gruposSet: new Set(),
          salonesSet: new Set(),
          turnosSet: new Set(),
          tutoriasMap: new Map(),
        }
      }

      const entry = mapa[nombre]
      entry.clases.push(h)
      if (h.carrera || h.grupo) {
        entry.gruposSet.add(`${h.carrera || ''} ${h.grupo || ''}`.trim())
      }
      if (h.salon) entry.salonesSet.add(h.salon)
      if (h.turno) entry.turnosSet.add(h.turno)

      if (ES_TUTORIA(h.materia)) {
        const key = `${h.carrera || ''}-${h.grupo || ''}-${h.salon || ''}`
        if (!entry.tutoriasMap.has(key)) {
          entry.tutoriasMap.set(key, {
            carrera: h.carrera || '',
            grupo: h.grupo || '',
            salon: h.salon || 'Por definir',
            turno: h.turno || '',
            dia: h.dia || '',
            hora: getHoraTexto(h.bloque, h.turno),
          })
        }
      }
    })

    return Object.values(mapa)
      .map((m) => ({
        nombre: m.nombre,
        email: m.email,
        clases: m.clases,
        grupos: [...m.gruposSet].sort(),
        salones: [...m.salonesSet].sort(),
        turnos: [...m.turnosSet],
        tutorias: [...m.tutoriasMap.values()],
      }))
      .sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'))
  }, [horarios])

  const maestrosFiltrados = useMemo(() => {
    const q = busquedaMaestro.trim().toLowerCase()
    return maestros.filter((m) => {
      if (soloTutores && m.tutorias.length === 0) return false
      if (!q) return true
      return (
        m.nombre.toLowerCase().includes(q) ||
        m.email.toLowerCase().includes(q) ||
        m.grupos.some((g) => g.toLowerCase().includes(q)) ||
        m.salones.some((s) => s.toLowerCase().includes(q)) ||
        m.tutorias.some(
          (t) =>
            `${t.carrera} ${t.grupo}`.toLowerCase().includes(q) ||
            t.salon.toLowerCase().includes(q)
        )
      )
    })
  }, [maestros, busquedaMaestro, soloTutores])

  const totalTutores = useMemo(
    () => maestros.filter((m) => m.tutorias.length > 0).length,
    [maestros]
  )

  const toggleExpandido = (nombre) => {
    setExpandidos((prev) => ({ ...prev, [nombre]: !prev[nombre] }))
  }

  return (
    <div className="teacher-view">
      <div className="teacher-toolbar">
        <div className="teacher-toolbar__meta">
          <strong>{maestrosFiltrados.length} docentes</strong>
          <span>·</span>
          <span>{totalTutores} con tutoría asignada</span>
        </div>

        <div className="teacher-toolbar__controls">
          <input
            type="text"
            className="teacher-search-input"
            placeholder="Buscar maestro, grupo o salón tutor..."
            value={busquedaMaestro}
            onChange={(e) => setBusquedaMaestro(e.target.value)}
          />
          <button
            type="button"
            className={`teacher-filter-btn ${soloTutores ? 'teacher-filter-btn--active' : ''}`}
            onClick={() => setSoloTutores((prev) => !prev)}
            style={{ display: 'inline-flex', alignItems: 'center', gap: '5px' }}
          >
            <GraduationCap size={14} /> Solo tutores ({totalTutores})
          </button>
        </div>
      </div>

      {maestrosFiltrados.length === 0 ? (
        <div className="weekly-empty">
          <span className="weekly-empty__icon"><Users size={20} /></span>
          <p>No se encontraron maestros con los filtros aplicados.</p>
        </div>
      ) : (
        <div className="teacher-grid">
          {maestrosFiltrados.map((m) => {
            const abierto = Boolean(expandidos[m.nombre])
            const iniciales = m.nombre
              .split(/\s+/)
              .slice(0, 2)
              .map((w) => w[0])
              .join('')
              .toUpperCase()

            return (
              <article key={m.nombre} className="teacher-card">
                <div className="teacher-card__header">
                  <div className="teacher-card__avatar">{iniciales}</div>
                  <div className="teacher-card__id">
                    <h3 className="teacher-card__name">{m.nombre}</h3>
                    {m.email && <p className="teacher-card__email">{m.email}</p>}
                  </div>
                  <span className="teacher-card__hours" title="Bloques semanales">
                    {m.clases.length} hrs
                  </span>
                </div>

                {/* Bloque de Tutoría (Salón y Grupo) */}
                <div className="teacher-card__tutoria">
                  {m.tutorias.length > 0 ? (
                    m.tutorias.map((t, i) => (
                      <div key={i} className="teacher-tutor-pill">
                        <span className="teacher-tutor-pill__tag" style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                          <GraduationCap size={14} /> Tutor
                        </span>
                        <strong>{t.carrera} {t.grupo}</strong>
                        <span className="teacher-tutor-pill__sep">·</span>
                        <span className="teacher-tutor-pill__salon">{t.salon}</span>
                        <span className="teacher-tutor-pill__when">({t.dia} {t.hora})</span>
                      </div>
                    ))
                  ) : (
                    <span className="teacher-no-tutor">Sin grupo de tutoría asignado</span>
                  )}
                </div>

                {/* Grupos que atiende */}
                <div className="teacher-card__section">
                  <span className="teacher-card__label">Grupos que imparte ({m.grupos.length})</span>
                  <div className="teacher-chips">
                    {m.grupos.map((g) => (
                      <span
                        key={g}
                        className={`room-chip room-chip--${getColor(g.split(' ')[0])}`}
                      >
                        {g}
                      </span>
                    ))}
                  </div>
                </div>

                {/* Turnos y salones */}
                <div className="teacher-card__meta-row">
                  <div className="teacher-turnos">
                    {m.turnos.map((t) => (
                      <span
                        key={t}
                        className={`badge ${t === 'Matutino' ? 'badge--matutino' : 'badge--vespertino'}`}
                      >
                        {t}
                      </span>
                    ))}
                  </div>
                  <span className="teacher-salones-count" title={m.salones.join(', ')}>
                    {m.salones.length} salón{m.salones.length !== 1 ? 'es' : ''}: {m.salones.slice(0, 3).join(', ')}
                    {m.salones.length > 3 ? ` +${m.salones.length - 3}` : ''}
                  </span>
                </div>

                {/* Acciones de la tarjeta */}
                <div className="teacher-card__actions">
                  <button
                    type="button"
                    className="teacher-expand-btn"
                    onClick={() => toggleExpandido(m.nombre)}
                  >
                    {abierto ? '▲ Ocultar horario' : `▼ Ver horario (${m.clases.length} bloques)`}
                  </button>
                  <button
                    type="button"
                    className="teacher-ics-btn"
                    onClick={() => descargarICS(generarICS(m.clases))}
                    title={`Exportar horario de ${m.nombre} (.ics)`}
                  >
                    .ics
                  </button>
                </div>

                {/* Horario desplegable por día */}
                {abierto && (
                  <div className="teacher-card__schedule">
                    {DIAS.map((dia) => {
                      const clasesDia = consolidarClases(
                        m.clases.filter((c) => c.dia === dia)
                      ).sort((a, b) => {
                        if (a.turno !== b.turno) return a.turno === 'Matutino' ? -1 : 1
                        return a.bloque - b.bloque
                      })
                      if (clasesDia.length === 0) return null

                      return (
                        <div key={dia} className="room-card__dia-group">
                          <p className="room-card__dia-label">{dia}</p>
                          <div className="room-card__clases">
                            {clasesDia.map((c, idx) => (
                              <div
                                key={idx}
                                className={`room-item room-item--${getColor(c.carrera)}`}
                              >
                                <span className="room-item__hora">
                                  {getHoraTexto(c.bloque, c.turno)}
                                </span>
                                <div className="room-item__info">
                                  <span className="room-item__materia" style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                                    {ES_TUTORIA(c.materia) && <GraduationCap size={13} />}
                                    {c.materia}
                                  </span>
                                  <span className="room-item__grupo">
                                    {c.carrera} {c.grupo} · {c.salon} · {c.turno}
                                  </span>
                                </div>
                              </div>
                            ))}
                          </div>
                        </div>
                      )
                    })}
                  </div>
                )}
              </article>
            )
          })}
        </div>
      )}
    </div>
  )
}

export default memo(TeacherSchedule)
