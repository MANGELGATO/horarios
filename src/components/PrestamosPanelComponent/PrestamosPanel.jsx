import { useState, useEffect, useRef, useMemo, useCallback } from 'react'
import { Pin, Clock, CheckCircle2, Building2, User, Calendar, Check } from 'lucide-react'
import { collection, query, onSnapshot, doc, deleteDoc, updateDoc, serverTimestamp } from 'firebase/firestore'
import { db } from '../../firebase'
import './PrestamosPanel.css'
import '../RoomCardComponent/RoomCard.css'
import { enviarNotificacion, notificarApp, solicitarPermiso, NOTIFICATION_TAG } from '../../utils/notifications'
import { appConfirm, appPrompt } from '../../utils/dialog'

let audioCtx = null

const getAudioCtx = () => {
  if (!audioCtx) {
    audioCtx = new (window.AudioContext || window.webkitAudioContext)()
  }
  if (audioCtx.state === 'suspended') {
    audioCtx.resume()
  }
  return audioCtx
}

const playAlarma = () => {
  try {
    const ctx = getAudioCtx()
    const tono = (freq, start, dur) => {
      const osc = ctx.createOscillator()
      const gain = ctx.createGain()
      osc.connect(gain)
      gain.connect(ctx.destination)
      osc.frequency.value = freq
      osc.type = 'sine'
      gain.gain.setValueAtTime(0.4, start)
      gain.gain.exponentialRampToValueAtTime(0.01, start + dur)
      osc.start(start)
      osc.stop(start + dur)
    }
    tono(880, ctx.currentTime, 0.15)
    tono(660, ctx.currentTime + 0.2, 0.15)
    tono(880, ctx.currentTime + 0.4, 0.3)
  } catch { /* audio not supported */ }
}

const DIAS_SEMANA = ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes']

function getRoomIcon(salon = '') {
  const s = salon.toUpperCase()
  const LABS_OFICIALES = ['503', '506', 'M14', 'M13', 'M12', 'M11', 'M02', 'M05', '102', '106', '109']

  if (s.includes('LABORATORIO') || s.includes('LAB') || LABS_OFICIALES.some(l => s.includes(l))) {
    return (
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
        <path d="M4.5 3h15M6 3v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V3M6 14h12M10 3v5M14 3v5" />
      </svg>
    )
  }
  if (s.includes('TALLER')) {
    return (
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
        <path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.7a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.7z" />
      </svg>
    )
  }
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
      <path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" />
      <polyline points="9 22 9 12 15 12 15 22" />
    </svg>
  )
}

function getDiaActual() {
  const dias = ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado']
  const hoy = dias[new Date().getDay()]
  return DIAS_SEMANA.includes(hoy) ? hoy : 'Lunes'
}

function normalizarTipo(p) {
  return p.tipo === 'temporal' ? 'temporal' : 'fijo'
}

function normalizarAprobacion(p) {
  return p.estadoAprobacion || 'aprobado'
}

function PrestamosPanel({ usuario }) {
  const [prestamos, setPrestamos] = useState([])
  const [seccion, setSeccion] = useState('fijos') // 'fijos' | 'temporales' | 'aprobaciones'
  const [diaActivo, setDiaActivo] = useState(getDiaActual)
  const [filtroTemp, setFiltroTemp] = useState('activos') // 'activos' | 'devueltos' | 'todos'
  const [busqueda, setBusqueda] = useState('')

  const hoyStr = new Date().toISOString().split('T')[0]
  const alertadas10 = useRef(new Set())
  const alertadasFin = useRef(new Set())

  const mostrarAviso = (txt, type = 'success') => {
    notificarApp('Préstamos de Equipo', txt, type)
  }

  useEffect(() => {
    const q = query(collection(db, 'prestamos_proyectores'))
    const unsubscribe = onSnapshot(q, (snapshot) => {
      const data = snapshot.docs.map(d => ({ id: d.id, ...d.data() }))
      setPrestamos(data)
    })
    return unsubscribe
  }, [])

  useEffect(() => {
    const handler = () => {
      getAudioCtx()
      solicitarPermiso()
    }
    document.addEventListener('click', handler, { once: true })
    document.addEventListener('touchstart', handler, { once: true })
    return () => {
      document.removeEventListener('click', handler)
      document.removeEventListener('touchstart', handler)
    }
  }, [])

  useEffect(() => {
    const checkNotificaciones = () => {
      const ahora = new Date()
      const hora10 = new Date(ahora.getTime() + 10 * 60000)
      const hrActualStr = `${String(ahora.getHours()).padStart(2, '0')}:${String(ahora.getMinutes()).padStart(2, '0')}`
      const hr10Str = `${String(hora10.getHours()).padStart(2, '0')}:${String(hora10.getMinutes()).padStart(2, '0')}`
      const diaHoy = getDiaActual()

      prestamos.forEach(p => {
        if (normalizarAprobacion(p) !== 'aprobado') return
        const tipo = normalizarTipo(p)
        if (tipo === 'temporal') {
          if (p.devuelto || p.fecha !== hoyStr) return
        } else {
          if (p.dia !== diaHoy) return
        }

        if (p.horaInicio === hr10Str && !alertadas10.current.has(p.id)) {
          alertadas10.current.add(p.id)
          playAlarma()
          enviarNotificacion('Préstamo en 10 min', `${p.material} · ${p.aula} · ${p.maestro}`, NOTIFICATION_TAG.PROXIMA_10)
        }
        if (p.horaFin === hrActualStr && !alertadasFin.current.has(p.id)) {
          alertadasFin.current.add(p.id)
          playAlarma()
          enviarNotificacion('Terminando Préstamo', `Retirar: ${p.material} · ${p.aula} · ${p.maestro}`, NOTIFICATION_TAG.TERMINANDO)
        }
      })
    }

    checkNotificaciones()
    const intervalo = setInterval(checkNotificaciones, 60000)
    return () => clearInterval(intervalo)
  }, [prestamos, hoyStr])

  const handleEditar = (p) => {
    window.dispatchEvent(new CustomEvent('abrir-prestamo-modal', { detail: p }))
  }

  const handleNuevo = () => {
    window.dispatchEvent(new CustomEvent('abrir-prestamo-modal'))
  }

  const handleEliminar = async (id) => {
    const ok = await appConfirm({
      title: 'Eliminar préstamo',
      message: '¿Seguro que deseas eliminar este préstamo permanentemente?',
      confirmText: 'Sí, eliminar',
      variant: 'danger',
    })
    if (!ok) return
    try {
      await deleteDoc(doc(db, 'prestamos_proyectores', id))
      mostrarAviso('Préstamo eliminado correctamente', 'info')
    } catch (error) {
      console.error('Error eliminando préstamo:', error)
      mostrarAviso('No se pudo eliminar el préstamo', 'error')
    }
  }

  const handleAprobar = async (p) => {
    try {
      await updateDoc(doc(db, 'prestamos_proyectores', p.id), {
        estadoAprobacion: 'aprobado',
        aprobadoPor: usuario?.nombre || usuario?.email || 'Soporte',
        aprobadoEn: serverTimestamp(),
      })
      mostrarAviso(`Solicitud de ${p.maestro} aprobada`, 'success')
    } catch (error) {
      console.error('Error aprobando solicitud:', error)
      mostrarAviso('Error al aprobar (verifica reglas Firestore)', 'error')
    }
  }

  const handleRechazar = async (p) => {
    const motivo = await appPrompt({
      title: 'Rechazar solicitud de préstamo',
      message: `Indica el motivo del rechazo para ${p.maestro} (opcional):`,
      defaultValue: 'Sin equipo disponible en ese horario',
      placeholder: 'Ej. Sin equipo disponible en ese horario...',
      confirmText: 'Rechazar solicitud',
      cancelText: 'Cancelar',
      variant: 'warning',
    })
    if (motivo === null) return
    try {
      await updateDoc(doc(db, 'prestamos_proyectores', p.id), {
        estadoAprobacion: 'rechazado',
        motivoRechazo: motivo.trim(),
        revisadoPor: usuario?.nombre || usuario?.email || 'Soporte',
        revisadoEn: serverTimestamp(),
      })
      mostrarAviso(`Solicitud de ${p.maestro} rechazada`, 'warning')
    } catch (error) {
      console.error('Error rechazando solicitud:', error)
      mostrarAviso('Error al rechazar solicitud', 'error')
    }
  }

  const handleToggleDevuelto = async (p) => {
    const nuevoEstado = !p.devuelto
    try {
      await updateDoc(doc(db, 'prestamos_proyectores', p.id), {
        devuelto: nuevoEstado,
        devueltoEn: nuevoEstado ? serverTimestamp() : null,
      })
      mostrarAviso(nuevoEstado ? 'Marcado como devuelto' : 'Préstamo reabierto')
    } catch (error) {
      console.error('Error actualizando devolución:', error)
    }
  }

  const matchBusqueda = useCallback((p) => {
    const q = busqueda.trim().toLowerCase()
    if (!q) return true
    return [p.maestro, p.aula, p.material, p.notas, p.fecha].some((v) =>
      String(v || '').toLowerCase().includes(q)
    )
  }, [busqueda])

  const prestamosFijos = useMemo(
    () =>
      prestamos
        .filter((p) => normalizarAprobacion(p) === 'aprobado' && normalizarTipo(p) === 'fijo')
        .filter(matchBusqueda),
    [prestamos, matchBusqueda]
  )

  const prestamosTemporales = useMemo(
    () =>
      prestamos
        .filter((p) => normalizarAprobacion(p) === 'aprobado' && normalizarTipo(p) === 'temporal')
        .filter(matchBusqueda)
        .sort((a, b) => (b.fecha || '').localeCompare(a.fecha || '') || (a.horaInicio || '').localeCompare(b.horaInicio || '')),
    [prestamos, matchBusqueda]
  )

  const solicitudesPendientes = useMemo(
    () =>
      prestamos
        .filter((p) => normalizarAprobacion(p) === 'pendiente')
        .filter(matchBusqueda),
    [prestamos, matchBusqueda]
  )

  const solicitudesRechazadas = useMemo(
    () =>
      prestamos
        .filter((p) => normalizarAprobacion(p) === 'rechazado')
        .filter(matchBusqueda),
    [prestamos, matchBusqueda]
  )

  const fijosDia = useMemo(
    () =>
      prestamosFijos
        .filter((p) => p.dia === diaActivo)
        .sort((a, b) => (a.horaInicio || '').localeCompare(b.horaInicio || '')),
    [prestamosFijos, diaActivo]
  )

  const fijosPorAula = useMemo(
    () =>
      fijosDia.reduce((acc, p) => {
        const key = p.aula || 'Sin aula'
        if (!acc[key]) acc[key] = []
        acc[key].push(p)
        return acc
      }, {}),
    [fijosDia]
  )

  const temporalesFiltrados = useMemo(() => {
    if (filtroTemp === 'activos') return prestamosTemporales.filter((p) => !p.devuelto)
    if (filtroTemp === 'devueltos') return prestamosTemporales.filter((p) => Boolean(p.devuelto))
    return prestamosTemporales
  }, [prestamosTemporales, filtroTemp])

  const temporalesActivosCount = prestamosTemporales.filter((p) => !p.devuelto).length

  return (
    <div className="prestamos-view">
      <div className="prestamos-header">
        <div>
          <h2 className="prestamos-title">Gestión de Préstamos</h2>
          <p className="prestamos-subtitle">
            Control de equipo fijo semanal, préstamos temporales por fecha y aprobación de solicitudes docentes.
          </p>
        </div>
        <button type="button" className="btn-nuevo-prestamo" onClick={handleNuevo}>
          + Nuevo Préstamo
        </button>
      </div>

      {/* KPIs de Préstamos */}
      <div className="prestamos-kpi-strip">
        <button type="button" className="prestamos-kpi-card prestamos-kpi-card--purple" onClick={() => setSeccion('fijos')}>
          <span>Préstamos Fijos</span>
          <strong>{prestamosFijos.length}</strong>
        </button>
        <button type="button" className="prestamos-kpi-card prestamos-kpi-card--blue" onClick={() => setSeccion('temporales')}>
          <span>Temporales Activos</span>
          <strong>{temporalesActivosCount}</strong>
        </button>
        <button type="button" className="prestamos-kpi-card prestamos-kpi-card--pink" onClick={() => setSeccion('aprobaciones')}>
          <span>Por Aprobar</span>
          <strong>{solicitudesPendientes.length}</strong>
        </button>
      </div>

      {/* Selector de subsecciones + búsqueda */}
      <div className="prestamos-toolbar">
        <div className="prestamos-section-tabs" role="tablist">
          <button
            type="button"
            role="tab"
            aria-selected={seccion === 'fijos'}
            className={`prestamos-section-btn ${seccion === 'fijos' ? 'prestamos-section-btn--active' : ''}`}
            onClick={() => setSeccion('fijos')}
          >
            <Pin size={15} /> Préstamos Fijos
            <span className="prestamos-pill-count">{prestamosFijos.length}</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={seccion === 'temporales'}
            className={`prestamos-section-btn ${seccion === 'temporales' ? 'prestamos-section-btn--active' : ''}`}
            onClick={() => setSeccion('temporales')}
          >
            <Clock size={15} /> Préstamos Temporales
            <span className="prestamos-pill-count">{temporalesActivosCount}</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={seccion === 'aprobaciones'}
            className={`prestamos-section-btn ${seccion === 'aprobaciones' ? 'prestamos-section-btn--active' : ''}`}
            onClick={() => setSeccion('aprobaciones')}
          >
            <CheckCircle2 size={15} /> Aprobaciones
            {solicitudesPendientes.length > 0 && (
              <span className="prestamos-pill-count prestamos-pill-count--alert">
                {solicitudesPendientes.length}
              </span>
            )}
          </button>
        </div>

        <input
          type="text"
          className="prestamos-search"
          placeholder="Buscar docente, aula o equipo..."
          value={busqueda}
          onChange={(e) => setBusqueda(e.target.value)}
        />
      </div>

      {/* ── SECCIÓN 1: PRÉSTAMOS FIJOS (RECURRENTES POR DÍA) ── */}
      {seccion === 'fijos' && (
        <>
          <div className="prestamos-tabs">
            {DIAS_SEMANA.map(dia => {
              const count = prestamosFijos.filter(p => p.dia === dia).length
              return (
                <button
                  key={dia}
                  type="button"
                  className={`prestamos-tab${diaActivo === dia ? ' prestamos-tab--active' : ''}`}
                  onClick={() => setDiaActivo(dia)}
                >
                  {dia}
                  {count > 0 && <span className="prestamos-tab-badge">{count}</span>}
                </button>
              )
            })}
          </div>

          {fijosDia.length === 0 ? (
            <div className="prestamos-empty">
              <p>No hay préstamos fijos registrados para el {diaActivo}.</p>
            </div>
          ) : (
            <div className="rooms-grid">
              {Object.entries(fijosPorAula).sort(([a], [b]) => a.localeCompare(b)).map(([aula, prestamosAula]) => (
                <article key={aula} className="room-card">
                  <div className="room-card__header">
                    <div className="room-card__salon-info">
                      {getRoomIcon(aula)}
                      <h3 className="room-card__name">{aula}</h3>
                    </div>
                    <span className="room-card__count">{prestamosAula.length} fijo{prestamosAula.length !== 1 ? 's' : ''}</span>
                  </div>

                  <div className="room-card__dias">
                    <div className="room-card__dia-group">
                      <div className="room-card__clases">
                        {prestamosAula.map(p => (
                          <div key={p.id} className="room-item room-item--prestamo">
                            <span className="room-item__hora">
                              {p.horaInicio}–{p.horaFin}
                            </span>
                            <div className="room-item__info">
                              <span className="room-item__materia">{p.material}</span>
                              <span className="room-item__grupo">{p.maestro}</span>
                              {p.notas && <span className="prestamo-notas">{p.notas}</span>}

                              <div className="prestamo-acciones-inline">
                                <button type="button" className="btn-edit" onClick={() => handleEditar(p)}>Editar</button>
                                <button type="button" className="btn-delete" onClick={() => handleEliminar(p.id)}>Eliminar</button>
                              </div>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                </article>
              ))}
            </div>
          )}
        </>
      )}

      {/* ── SECCIÓN 2: PRÉSTAMOS TEMPORALES (POR FECHA + DEVOLUCIÓN) ── */}
      {seccion === 'temporales' && (
        <div className="prestamos-temporales">
          <div className="prestamos-subfilter">
            <button
              type="button"
              className={`prestamos-chip-btn ${filtroTemp === 'activos' ? 'prestamos-chip-btn--active' : ''}`}
              onClick={() => setFiltroTemp('activos')}
            >
              Activos ({temporalesActivosCount})
            </button>
            <button
              type="button"
              className={`prestamos-chip-btn ${filtroTemp === 'devueltos' ? 'prestamos-chip-btn--active' : ''}`}
              onClick={() => setFiltroTemp('devueltos')}
            >
              Devueltos ({prestamosTemporales.length - temporalesActivosCount})
            </button>
            <button
              type="button"
              className={`prestamos-chip-btn ${filtroTemp === 'todos' ? 'prestamos-chip-btn--active' : ''}`}
              onClick={() => setFiltroTemp('todos')}
            >
              Todos ({prestamosTemporales.length})
            </button>
          </div>

          {temporalesFiltrados.length === 0 ? (
            <div className="prestamos-empty">
              <p>No hay préstamos temporales en esta categoría.</p>
            </div>
          ) : (
            <div className="prestamos-cards-grid">
              {temporalesFiltrados.map(p => {
                const esHoy = p.fecha === hoyStr
                const esPasado = p.fecha && p.fecha < hoyStr && !p.devuelto
                return (
                  <article key={p.id} className={`prestamo-temp-card ${p.devuelto ? 'prestamo-temp-card--done' : ''}`}>
                    <div className="prestamo-temp-card__top">
                      <span className="prestamo-tag prestamo-tag--blue">
                        {p.fecha || 'Sin fecha'} · {p.dia}
                      </span>
                      {p.devuelto ? (
                        <span className="prestamo-tag prestamo-tag--green">Devuelto</span>
                      ) : esHoy ? (
                        <span className="prestamo-tag prestamo-tag--yellow">Hoy</span>
                      ) : esPasado ? (
                        <span className="prestamo-tag prestamo-tag--red">Pendiente entrega</span>
                      ) : (
                        <span className="prestamo-tag prestamo-tag--purple">Programado</span>
                      )}
                    </div>

                    <h3 className="prestamo-temp-card__material">{p.material}</h3>
                    <div className="prestamo-temp-card__meta">
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: '5px' }}><Building2 size={13} /> <strong>{p.aula}</strong></span>
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: '5px' }}><Clock size={13} /> {p.horaInicio}–{p.horaFin}</span>
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: '5px' }}><User size={13} /> {p.maestro}</span>
                    </div>
                    {p.notas && <p className="prestamo-notas">{p.notas}</p>}

                    <div className="prestamo-card-footer">
                      <button
                        type="button"
                        className={p.devuelto ? 'btn-edit' : 'btn-approve'}
                        style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}
                        onClick={() => handleToggleDevuelto(p)}
                      >
                        {p.devuelto ? 'Reabrir' : <><Check size={13} /> Marcar devuelto</>}
                      </button>
                      <button type="button" className="btn-edit" onClick={() => handleEditar(p)}>Editar</button>
                      <button type="button" className="btn-delete" onClick={() => handleEliminar(p.id)}>Eliminar</button>
                    </div>
                  </article>
                )
              })}
            </div>
          )}
        </div>
      )}

      {/* ── SECCIÓN 3: APROBACIÓN DE SOLICITUDES DOCENTES ── */}
      {seccion === 'aprobaciones' && (
        <div className="prestamos-aprobaciones">
          {solicitudesPendientes.length === 0 ? (
            <div className="prestamos-empty">
              <p>No hay solicitudes de docentes pendientes por aprobar.</p>
            </div>
          ) : (
            <div className="prestamos-cards-grid">
              {solicitudesPendientes.map(p => (
                <article key={p.id} className="prestamo-temp-card prestamo-temp-card--pending">
                  <div className="prestamo-temp-card__top">
                    <span className={`prestamo-tag ${normalizarTipo(p) === 'fijo' ? 'prestamo-tag--purple' : 'prestamo-tag--blue'}`} style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                      {normalizarTipo(p) === 'fijo' ? <><Pin size={12} /> Solicitud Fija</> : <><Clock size={12} /> Temporal ({p.fecha})</>}
                    </span>
                    <span className="prestamo-tag prestamo-tag--yellow">Pendiente</span>
                  </div>

                  <h3 className="prestamo-temp-card__material">{p.material}</h3>
                  <div className="prestamo-temp-card__meta">
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: '5px' }}><User size={13} /> <strong>{p.maestro}</strong></span>
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: '5px' }}><Building2 size={13} /> {p.aula}</span>
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: '5px' }}><Calendar size={13} /> {p.dia} · {p.horaInicio}–{p.horaFin}</span>
                  </div>
                  {p.notas && <p className="prestamo-notas">Nota: {p.notas}</p>}
                  {p.solicitadoPorEmail && (
                    <span className="prestamo-requester">Enviado por: {p.solicitadoPorEmail}</span>
                  )}

                  <div className="prestamo-card-footer">
                    <button type="button" className="btn-approve" style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }} onClick={() => handleAprobar(p)}>
                      <Check size={13} /> Aprobar
                    </button>
                    <button type="button" className="btn-edit" onClick={() => handleEditar(p)}>
                      Ajustar
                    </button>
                    <button type="button" className="btn-delete" onClick={() => handleRechazar(p)}>
                      Rechazar
                    </button>
                  </div>
                </article>
              ))}
            </div>
          )}

          {solicitudesRechazadas.length > 0 && (
            <div className="prestamos-rechazadas">
              <h4>Solicitudes rechazadas ({solicitudesRechazadas.length})</h4>
              <div className="prestamos-cards-grid">
                {solicitudesRechazadas.map(p => (
                  <article key={p.id} className="prestamo-temp-card prestamo-temp-card--done">
                    <div className="prestamo-temp-card__top">
                      <span className="prestamo-tag prestamo-tag--red">Rechazada</span>
                      <span className="prestamo-tag">{p.dia} {p.horaInicio}–{p.horaFin}</span>
                    </div>
                    <h3 className="prestamo-temp-card__material">{p.material}</h3>
                    <div className="prestamo-temp-card__meta">
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: '5px' }}><User size={13} /> {p.maestro}</span>
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: '5px' }}><Building2 size={13} /> {p.aula}</span>
                    </div>
                    {p.motivoRechazo && <p className="prestamo-notas">Motivo: {p.motivoRechazo}</p>}
                    <div className="prestamo-card-footer">
                      <button type="button" className="btn-edit" onClick={() => handleAprobar(p)}>Aprobar ahora</button>
                      <button type="button" className="btn-delete" onClick={() => handleEliminar(p.id)}>Eliminar</button>
                    </div>
                  </article>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  )
}

export default PrestamosPanel
