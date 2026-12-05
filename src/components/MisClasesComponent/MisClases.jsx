import { useMemo, useState } from 'react'
import {
  BookOpen,
  CalendarDays,
  Clock,
  Download,
  GraduationCap,
  LayoutGrid,
  MapPin,
  Monitor,
  Moon,
  Sun,
  Users,
} from 'lucide-react'
import {
  DIAS,
  getBloqueById,
  consolidarClases,
  aMinutos,
} from '../../data/horarios'
import { getEmailPorDocente } from '../../firebase'
import { generarICS, descargarICS } from '../../utils/calendar'
import './MisClases.css'

const ES_TUTORIA = (materia = '') => /tutor[ií]a/i.test(materia)

function getCarreraClass(carrera) {
  if (!carrera) return 'color-default'
  const primera = carrera.split(' / ')[0].trim().toUpperCase()
  const map = {
    DSM: 'color-dsm',
    EVND: 'color-evnd',
    IDGS: 'color-idgs',
    IEVND: 'color-ievnd',
  }
  return map[primera] || 'color-default'
}

function getDiaHoy() {
  const diasSemana = ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado']
  return diasSemana[new Date().getDay()]
}

function getMinutosAhora() {
  const ahora = new Date()
  return ahora.getHours() * 60 + ahora.getMinutes()
}

// Fusiona bloques consecutivos de la misma materia, grupo, salón y turno en una sola tarjeta
function agruparBloquesConsecutivos(clasesOrdenadas) {
  const resultado = []

  clasesOrdenadas.forEach((c) => {
    const bloqueInfo = getBloqueById(c.bloque, c.turno)
    const inicio = bloqueInfo?.inicio || ''
    const fin = bloqueInfo?.fin || ''
    const anterior = resultado[resultado.length - 1]

    const esContinuacion =
      anterior &&
      anterior.turno === c.turno &&
      anterior.materia === c.materia &&
      anterior.carrera === c.carrera &&
      anterior.grupo === c.grupo &&
      anterior.salon === c.salon &&
      anterior.bloqueFin + 1 === c.bloque &&
      (anterior.diaVirtual || '') === (c.diaVirtual || '')

    if (esContinuacion) {
      anterior.bloqueFin = c.bloque
      anterior.bloquesCount += 1
      if (fin) anterior.horaFin = fin
    } else {
      resultado.push({
        ...c,
        bloqueInicio: c.bloque,
        bloqueFin: c.bloque,
        bloquesCount: 1,
        horaInicio: inicio,
        horaFin: fin,
      })
    }
  })

  return resultado
}

function MisClases({ horarios = [], profesorNombre = '' }) {
  const diaHoy = getDiaHoy()
  const diaInicial = DIAS.includes(diaHoy) ? diaHoy : 'Lunes'

  const [vista, setVista] = useState('semana') // 'semana' | 'dia'
  const [diaSeleccionado, setDiaSeleccionado] = useState(diaInicial)
  const [turnoFiltro, setTurnoFiltro] = useState('Todos')

  const emailDocente = useMemo(
    () => (profesorNombre ? getEmailPorDocente(profesorNombre) : ''),
    [profesorNombre]
  )

  const turnosDisponibles = useMemo(() => {
    const set = new Set(horarios.map((h) => h.turno).filter(Boolean))
    return ['Matutino', 'Vespertino'].filter((t) => set.has(t))
  }, [horarios])

  const horariosFiltrados = useMemo(() => {
    if (turnoFiltro === 'Todos') return horarios
    return horarios.filter((h) => h.turno === turnoFiltro)
  }, [horarios, turnoFiltro])

  const { clasesPorDia, diasConClases, gruposUnicos, tutorias } = useMemo(() => {
    const mapa = {}
    DIAS.forEach((d) => {
      mapa[d] = []
    })

    const gruposSet = new Set()
    const tutoriasMap = new Map()

    horariosFiltrados.forEach((h) => {
      if (mapa[h.dia]) mapa[h.dia].push(h)
      if (h.carrera || h.grupo) {
        gruposSet.add(`${h.carrera || ''} ${h.grupo || ''}`.trim())
      }
      if (ES_TUTORIA(h.materia)) {
        const key = `${h.carrera || ''}-${h.grupo || ''}-${h.salon || ''}`
        if (!tutoriasMap.has(key)) {
          tutoriasMap.set(key, {
            carrera: h.carrera || '',
            grupo: h.grupo || '',
            salon: h.salon || 'Por definir',
            dia: h.dia || '',
          })
        }
      }
    })

    DIAS.forEach((dia) => {
      const consolidadas = consolidarClases(mapa[dia])
      consolidadas.sort((a, b) => {
        if (a.turno !== b.turno) return a.turno === 'Matutino' ? -1 : 1
        return a.bloque - b.bloque
      })
      mapa[dia] = agruparBloquesConsecutivos(consolidadas)
    })

    return {
      clasesPorDia: mapa,
      diasConClases: DIAS.filter((d) => mapa[d].length > 0),
      gruposUnicos: [...gruposSet].sort(),
      tutorias: [...tutoriasMap.values()],
    }
  }, [horariosFiltrados])

  const iniciales = useMemo(() => {
    if (!profesorNombre) return '?'
    return profesorNombre
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((w) => w[0])
      .join('')
      .toUpperCase()
  }, [profesorNombre])

  const minutosAhora = getMinutosAhora()
  const tieneAmbosTurnos = turnosDisponibles.length > 1

  const esClaseEnCurso = (clase, dia) => {
    if (dia !== diaHoy || !clase.horaInicio || !clase.horaFin) return false
    return minutosAhora >= aMinutos(clase.horaInicio) && minutosAhora < aMinutos(clase.horaFin)
  }

  if (horarios.length === 0) {
    return (
      <div className="mc-empty">
        <div className="mc-empty__icon">
          <BookOpen size={28} />
        </div>
        <h3>Sin clases asignadas</h3>
        <p>No se encontraron clases asignadas a tu perfil en el plan activo.</p>
      </div>
    )
  }

  const renderClaseCard = (c, idx, dia) => {
    const enCurso = esClaseEnCurso(c, dia)
    const esVirtual = Boolean(c.diaVirtual && c.diaVirtual === dia)
    const esTutoria = ES_TUTORIA(c.materia)
    const carreraClass = getCarreraClass(c.carrera)
    const rangoHora = c.horaInicio && c.horaFin
      ? `${c.horaInicio} – ${c.horaFin}`
      : `Bloque ${c.bloqueInicio}`

    return (
      <article
        key={`${c.dia}-${c.turno}-${c.bloqueInicio}-${c.salon}-${idx}`}
        className={`mc-card ${carreraClass} ${enCurso ? 'mc-card--live' : ''} ${esVirtual ? 'mc-card--virtual' : ''}`}
      >
        <div className="mc-card__top">
          <span className="mc-card__hora">
            <Clock size={12} />
            {rangoHora}
          </span>
          <div className="mc-card__badges">
            {enCurso && <span className="mc-pill mc-pill--live">En curso</span>}
            {c.bloquesCount > 1 && (
              <span className="mc-pill mc-pill--blocks">{c.bloquesCount} hrs</span>
            )}
            {tieneAmbosTurnos && (
              <span className={`mc-pill mc-pill--${c.turno === 'Vespertino' ? 'vesp' : 'mat'}`}>
                {c.turno === 'Vespertino' ? 'Vesp' : 'Mat'}
              </span>
            )}
            {esVirtual && (
              <span className="mc-pill mc-pill--virtual">
                <Monitor size={11} /> Virtual
              </span>
            )}
            {esTutoria && (
              <span className="mc-pill mc-pill--tutoria">
                <GraduationCap size={11} /> Tutoría
              </span>
            )}
          </div>
        </div>

        <h4 className="mc-card__materia">{c.materia}</h4>

        <div className="mc-card__footer">
          <span className="mc-card__salon">
            <MapPin size={12} />
            {c.salon || 'Por definir'}
          </span>
          <span className="mc-card__grupo">
            <Users size={12} />
            {c.carrera} {c.grupo}
          </span>
        </div>
      </article>
    )
  }

  return (
    <section className="mc-container">
      {/* ── HERO DEL DOCENTE ── */}
      <header className="mc-hero">
        <div className="mc-hero__left">
          <div className="mc-hero__avatar">{iniciales}</div>
          <div className="mc-hero__info">
            <div className="mc-hero__title-row">
              <h2 className="mc-hero__nombre">{profesorNombre || 'Mi horario docente'}</h2>
              {tutorias.map((t, i) => (
                <span key={i} className="mc-tutor-badge">
                  <GraduationCap size={13} />
                  Tutor {t.carrera} {t.grupo} · {t.salon}
                </span>
              ))}
            </div>
            {emailDocente && <p className="mc-hero__email">{emailDocente}</p>}
            <div className="mc-hero__stats">
              <span className="mc-stat-chip">
                <Clock size={13} /> {horariosFiltrados.length} bloque{horariosFiltrados.length !== 1 ? 's' : ''} / semana
              </span>
              <span className="mc-stat-chip">
                <CalendarDays size={13} /> {diasConClases.length} día{diasConClases.length !== 1 ? 's' : ''}
              </span>
              <span className="mc-stat-chip">
                <Users size={13} /> {gruposUnicos.length} grupo{gruposUnicos.length !== 1 ? 's' : ''}
              </span>
            </div>
          </div>
        </div>

        <div className="mc-hero__actions">
          <div className="mc-segmented" role="tablist" aria-label="Modo de visualización">
            <button
              type="button"
              role="tab"
              aria-selected={vista === 'semana'}
              className={`mc-segmented__btn ${vista === 'semana' ? 'mc-segmented__btn--active' : ''}`}
              onClick={() => setVista('semana')}
            >
              <LayoutGrid size={14} /> Semana
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={vista === 'dia'}
              className={`mc-segmented__btn ${vista === 'dia' ? 'mc-segmented__btn--active' : ''}`}
              onClick={() => setVista('dia')}
            >
              <CalendarDays size={14} /> Por día
            </button>
          </div>

          <button
            type="button"
            className="mc-export-btn"
            onClick={() => descargarICS(generarICS(horariosFiltrados))}
            title="Exportar mis clases a calendario (.ics)"
          >
            <Download size={14} />
            Exportar .ics
          </button>
        </div>
      </header>

      {/* ── FILTRO DE TURNO (solo si imparte en ambos turnos) ── */}
      {tieneAmbosTurnos && (
        <div className="mc-subbar">
          <div className="mc-turno-pills" role="group" aria-label="Filtrar por turno">
            <button
              type="button"
              className={`mc-turno-pill ${turnoFiltro === 'Todos' ? 'mc-turno-pill--active' : ''}`}
              onClick={() => setTurnoFiltro('Todos')}
            >
              Todos los turnos ({horarios.length})
            </button>
            <button
              type="button"
              className={`mc-turno-pill ${turnoFiltro === 'Matutino' ? 'mc-turno-pill--active' : ''}`}
              onClick={() => setTurnoFiltro('Matutino')}
            >
              <Sun size={13} /> Matutino ({horarios.filter((h) => h.turno === 'Matutino').length})
            </button>
            <button
              type="button"
              className={`mc-turno-pill ${turnoFiltro === 'Vespertino' ? 'mc-turno-pill--active' : ''}`}
              onClick={() => setTurnoFiltro('Vespertino')}
            >
              <Moon size={13} /> Vespertino ({horarios.filter((h) => h.turno === 'Vespertino').length})
            </button>
          </div>
        </div>
      )}

      {/* ── VISTA SEMANAL ── */}
      {vista === 'semana' && (
        <div className="mc-semana">
          {DIAS.map((dia) => {
            const clasesDia = clasesPorDia[dia]
            const tieneClases = clasesDia.length > 0
            const esHoy = dia === diaHoy
            const totalBloquesDia = clasesDia.reduce((acc, c) => acc + c.bloquesCount, 0)

            return (
              <div
                key={dia}
                className={`mc-dia ${esHoy ? 'mc-dia--hoy' : ''} ${!tieneClases ? 'mc-dia--vacio' : ''}`}
              >
                <div className="mc-dia__header">
                  <div className="mc-dia__title-wrap">
                    <span className="mc-dia__nombre">{dia}</span>
                    {esHoy && <span className="mc-dia__hoy-pill">Hoy</span>}
                  </div>
                  {tieneClases && (
                    <span className="mc-dia__count" title={`${totalBloquesDia} bloque(s)`}>
                      {totalBloquesDia}h
                    </span>
                  )}
                </div>

                {!tieneClases ? (
                  <div className="mc-dia__libre">Día libre</div>
                ) : (
                  <div className="mc-dia__clases">
                    {clasesDia.map((c, i) => renderClaseCard(c, i, dia))}
                  </div>
                )}
              </div>
            )
          })}
        </div>
      )}

      {/* ── VISTA POR DÍA ── */}
      {vista === 'dia' && (
        <div className="mc-day-view">
          <div className="mc-day-pills" role="tablist" aria-label="Elegir día">
            {DIAS.map((dia) => {
              const count = clasesPorDia[dia].length
              const esHoy = dia === diaHoy
              return (
                <button
                  key={dia}
                  type="button"
                  role="tab"
                  aria-selected={diaSeleccionado === dia}
                  className={`mc-day-pill ${diaSeleccionado === dia ? 'mc-day-pill--active' : ''}`}
                  onClick={() => setDiaSeleccionado(dia)}
                >
                  {esHoy && <span className="mc-day-pill__dot" aria-hidden="true" />}
                  <span>{dia}</span>
                  <span className="mc-day-pill__num">{count}</span>
                </button>
              )
            })}
          </div>

          {clasesPorDia[diaSeleccionado].length === 0 ? (
            <div className="mc-day-empty">
              <CalendarDays size={22} />
              <p>No tienes clases programadas para el {diaSeleccionado}.</p>
            </div>
          ) : (
            <div className="mc-day-list">
              {clasesPorDia[diaSeleccionado].map((c, i) => renderClaseCard(c, i, diaSeleccionado))}
            </div>
          )}
        </div>
      )}
    </section>
  )
}

export default MisClases
