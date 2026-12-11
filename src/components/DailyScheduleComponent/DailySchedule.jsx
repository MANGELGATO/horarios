import { memo, useState, useMemo, useEffect } from 'react'
import { Calendar, Sun, Moon, Projector } from 'lucide-react'
import { BLOQUES, BLOQUES_VESPERTINO, DIAS, consolidarClases, getTurnoActual } from '../../data/horarios'
import './DailySchedule.css'

const DIAS_SEMANA = ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado']

function getTiempoActual() {
  const ahora = new Date()
  const nombre = DIAS_SEMANA[ahora.getDay()]
  const hora = `${String(ahora.getHours()).padStart(2, '0')}:${String(ahora.getMinutes()).padStart(2, '0')}`
  const turnoAuto = getTurnoActual() || 'Matutino'
  if (DIAS.includes(nombre)) {
    return { dia: nombre, esFinDeSemana: false, hora, turnoAuto }
  }
  return { dia: 'Lunes', esFinDeSemana: true, hora, turnoAuto }
}

function getColor(carrera) {
  if (!carrera) return 'color-default'
  const primera = carrera.split(' / ')[0].trim()
  const map = { DSM: 'color-dsm', EVND: 'color-evnd', IDGS: 'color-idgs', IEVND: 'color-ievnd' }
  return map[primera] || 'color-default'
}

function DailySchedule({
  horarios,
  diaFiltroExterno,
  turnoFiltroExterno,
  planModalidad,
  bloquearControles = false,
  turnoFijo = null,
}) {
  const [ahoraInfo, setAhoraInfo] = useState(getTiempoActual)
  const [diaManual, setDiaManual] = useState(null)
  const [turnoManual, setTurnoManual] = useState(null) // null = automático (06:00 Mat / 14:30 Vesp), 'Matutino', 'Vespertino', 'Ambos'

  // Actualizar cada minuto para cambiar automáticamente a las 06:30 y 14:11 sin recargar
  useEffect(() => {
    const id = setInterval(() => {
      setAhoraInfo(getTiempoActual())
    }, 60000)
    return () => clearInterval(id)
  }, [])

  const { dia: diaHoy, esFinDeSemana, hora: horaActual, turnoAuto } = ahoraInfo

  const diaActivo = bloquearControles
    ? diaHoy
    : (diaFiltroExterno && diaFiltroExterno !== 'Todos'
        ? diaFiltroExterno
        : diaManual || diaHoy)

  const turnoActivo = bloquearControles
    ? (turnoFijo || turnoAuto)
    : (turnoFiltroExterno && turnoFiltroExterno !== 'Todos'
        ? turnoFiltroExterno
        : turnoManual || turnoAuto)

  const clasesDelDia = useMemo(() => {
    return horarios.filter((h) => {
      if (h.dia !== diaActivo) return false
      if (turnoActivo !== 'Ambos' && h.turno !== turnoActivo) return false
      return true
    })
  }, [horarios, diaActivo, turnoActivo])

  const turnosData = useMemo(() => {
    const buildTurno = (turno, bloques) => {
      const clasesTurno = clasesDelDia.filter((h) => h.turno === turno)
      if (clasesTurno.length === 0) return null

      const filas = bloques
        .map((b) => {
          const clasesBloque = consolidarClases(
            clasesTurno.filter((h) => h.bloque === b.id)
          ).sort((a, c) => (a.salon || '').localeCompare(c.salon || ''))

          const enCurso =
            diaActivo === diaHoy &&
            !esFinDeSemana &&
            horaActual >= b.inicio &&
            horaActual < b.fin

          return { bloque: b, clases: clasesBloque, enCurso }
        })
        .filter((row) => row.clases.length > 0)

      if (filas.length === 0) return null
      return { turno, filas, total: clasesTurno.length }
    }

    // Ordenar poniendo primero el turno activo automático cuando se elige "Ambos"
    const orden =
      turnoAuto === 'Vespertino'
        ? [
            ['Vespertino', BLOQUES_VESPERTINO],
            ['Matutino', BLOQUES],
          ]
        : [
            ['Matutino', BLOQUES],
            ['Vespertino', BLOQUES_VESPERTINO],
          ]

    return orden
      .filter(([t]) => turnoActivo === 'Ambos' || turnoActivo === t)
      .map(([t, bloques]) => buildTurno(t, bloques))
      .filter(Boolean)
  }, [clasesDelDia, diaActivo, diaHoy, esFinDeSemana, horaActual, turnoActivo, turnoAuto])

  return (
    <div className="daily-schedule">
      <div className="daily-schedule__header">
        <div>
          <div className="daily-schedule__title-row">
            <h2 className="daily-schedule__title">
              Horario del día · <span>{diaActivo}</span>
            </h2>
            {diaActivo === diaHoy && !esFinDeSemana && (
              <span className="daily-schedule__today-pill">Hoy</span>
            )}
            {esFinDeSemana && !diaManual && (
              <span className="daily-schedule__weekend-pill">Fin de semana · Mostrando Lunes</span>
            )}
          </div>
          <p className="daily-schedule__sub">
            {clasesDelDia.length} clase{clasesDelDia.length !== 1 ? 's' : ''} en vista · {planModalidad === 'mixta' ? 'Modalidad Mixta' : 'Plan Normal'}
          </p>
        </div>

        {bloquearControles ? (
          <div className="daily-schedule__controls">
            <span className="daily-day-pill daily-day-pill--active" style={{ cursor: 'default' }}>
              {turnoActivo === 'Matutino' ? <Sun size={13} /> : <Moon size={13} />}
              Contraturno automático · {turnoActivo}
            </span>
          </div>
        ) : (
          <div className="daily-schedule__controls">
            <div className="daily-schedule__turnos" role="group" aria-label="Selector de turno">
              <button
                type="button"
                className={`daily-day-pill ${turnoActivo === 'Matutino' ? 'daily-day-pill--active' : ''}`}
                onClick={() => setTurnoManual(turnoAuto === 'Matutino' ? null : 'Matutino')}
              >
                <Sun size={13} /> Matutino
              </button>
              <button
                type="button"
                className={`daily-day-pill ${turnoActivo === 'Vespertino' ? 'daily-day-pill--active' : ''}`}
                onClick={() => setTurnoManual(turnoAuto === 'Vespertino' ? null : 'Vespertino')}
              >
                <Moon size={13} /> Vespertino
              </button>
              <button
                type="button"
                className={`daily-day-pill ${turnoActivo === 'Ambos' ? 'daily-day-pill--active' : ''}`}
                onClick={() => setTurnoManual('Ambos')}
              >
                Ambos
              </button>
            </div>

            <div className="daily-schedule__days" role="tablist" aria-label="Seleccionar día">
              {DIAS.map((d) => {
                const esActivo = d === diaActivo
                const esHoy = d === diaHoy && !esFinDeSemana
                return (
                  <button
                    key={d}
                    type="button"
                    role="tab"
                    aria-selected={esActivo}
                    className={`daily-day-pill ${esActivo ? 'daily-day-pill--active' : ''}`}
                    onClick={() => setDiaManual(d)}
                  >
                    {d.slice(0, 3)}
                    {esHoy && <span className="daily-day-pill__dot" title="Hoy" />}
                  </button>
                )
              })}
            </div>
          </div>
        )}
      </div>

      {turnosData.length === 0 ? (
        <div className="weekly-empty">
          <span className="weekly-empty__icon"><Calendar size={20} /></span>
          <p>
            {planModalidad === 'mixta' && horarios.length === 0
              ? 'Aún no hay clases cargadas en el vaciado de Modalidad Mixta.'
              : `No hay clases en turno ${turnoActivo} para el ${diaActivo} con los filtros actuales.`}
          </p>
        </div>
      ) : (
        <div className="daily-turnos">
          {turnosData.map(({ turno, filas }) => (
            <section key={turno} className="daily-turno-block">
              <div className={`turno-block__label turno-block__label--${turno === 'Matutino' ? 'mat' : 'ves'}`}>
                <span>{turno === 'Matutino' ? <Sun size={16} /> : <Moon size={16} />}</span>
                <span>Turno {turno} · {diaActivo}</span>
              </div>

              <div className="daily-timeline">
                {filas.map(({ bloque, clases, enCurso }) => (
                  <div
                    key={bloque.id}
                    className={`daily-block-row ${enCurso ? 'daily-block-row--live' : ''}`}
                  >
                    <div className="daily-block-time">
                      <span className="daily-block-time__range">
                        {bloque.inicio}–{bloque.fin}
                      </span>
                      <span className="daily-block-time__label">Bloque {bloque.id}</span>
                      {enCurso && <span className="daily-live-badge">En curso</span>}
                    </div>

                    <div className="daily-block-cards">
                      {clases.map((c, idx) => {
                        const esVirtual = c.diaVirtual === diaActivo
                        return (
                          <article
                            key={`${c.salon}-${c.grupo}-${idx}`}
                            className={`daily-class-card ${getColor(c.carrera)} ${esVirtual ? 'clase-chip--virtual' : ''}`}
                          >
                            {esVirtual && <span className="clase-chip__virtual-badge">Virtual</span>}
                            <div className="daily-class-card__top">
                              <span className="daily-class-card__salon">{c.salon || 'Sin salón'}</span>
                              <span className="daily-class-card__grupo">
                                {c.carrera} {c.grupo}
                              </span>
                            </div>
                            <h4 className="daily-class-card__materia">{c.materia}</h4>
                            <p className="daily-class-card__prof">{c.profesor}</p>
                            {c.proyector && (
                              <span className="daily-class-card__proyector" style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                                <Projector size={12} /> {c.proyector}
                              </span>
                            )}
                          </article>
                        )
                      })}
                    </div>
                  </div>
                ))}
              </div>
            </section>
          ))}
        </div>
      )}
    </div>
  )
}

export default memo(DailySchedule)
