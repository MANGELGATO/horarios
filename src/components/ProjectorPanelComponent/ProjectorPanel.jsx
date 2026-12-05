import { useState, useEffect, useRef } from 'react'
import { collection, query, onSnapshot } from 'firebase/firestore'
import { db } from '../../firebase'
import './ProjectorPanel.css'
import { enviarNotificacion, solicitarPermiso, NOTIFICATION_TAG } from '../../utils/notifications'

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

function ProjectorPanel({ clases, proximas, proximas10, terminando }) {
  const [expandido, setExpandido] = useState(false)
  const [prestamos, setPrestamos] = useState([])
  const alertadas = useRef(new Set())
  const alertadas10 = useRef(new Set())
  const alertadasTerminando = useRef(new Set())
  const alertadasP10 = useRef(new Set())
  const alertadasPFin = useRef(new Set())

  const ahora = new Date()
  const dias  = ['Domingo','Lunes','Martes','Miércoles','Jueves','Viernes','Sábado']
  const diaActual  = dias[ahora.getDay()]
  const horaActual = ahora.toLocaleTimeString('es-MX', { hour: '2-digit', minute: '2-digit' })
  const esFindeSemana = ahora.getDay() === 0 || ahora.getDay() === 6

  const hrStr = `${String(ahora.getHours()).padStart(2,'0')}:${String(ahora.getMinutes()).padStart(2,'0')}`
  const hora10 = new Date(ahora.getTime() + 10 * 60000)
  const hr10Str = `${String(hora10.getHours()).padStart(2,'0')}:${String(hora10.getMinutes()).padStart(2,'0')}`
  const hoyStr = ahora.toISOString().split('T')[0]

  useEffect(() => {
    const q = query(collection(db, 'prestamos_proyectores'))
    const unsubscribe = onSnapshot(q, (snapshot) => {
      const data = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }))
      setPrestamos(data)
    })
    return unsubscribe
  }, [])

  // Filtrar préstamos aprobados aplicables al día de hoy (fijos semanales + temporales de hoy no devueltos)
  const prestamosDiaActual = prestamos.filter(p => {
    if ((p.estadoAprobacion || 'aprobado') !== 'aprobado') return false
    if (p.tipo === 'temporal') {
      return !p.devuelto && p.fecha === hoyStr
    }
    return p.dia === diaActual
  })
  const prestamosActivos   = prestamosDiaActual.filter(p => p.horaInicio <= hrStr && hrStr < p.horaFin)
  const prestamosPor10     = prestamosDiaActual.filter(p => p.horaInicio === hr10Str)
  const prestamosPorFin    = prestamosDiaActual.filter(p => p.horaFin === hrStr)

  const clasesConProyector = clases.filter(c => c.proyector)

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

  // Alerta de 5 minutos redundante desactivada para evitar doble pitido molesto.
  // La alerta de 10 minutos (proximas10) se encarga de notificar y pitar de manera única y oportuna.

  useEffect(() => {
    (proximas10 || []).forEach(c => {
      const key = `10-${c.carrera}-${c.grupo}-${c.bloque}-${c.turno}`
      if (!alertadas10.current.has(key) && c._firstBlock !== false) {
        alertadas10.current.add(key)
        playAlarma()
        enviarNotificacion(
          'Proyector en 10 min',
          `${c.materia} · ${c.salon} · ${c.proyector}`,
          NOTIFICATION_TAG.PROXIMA_10,
        )
      }
    })
    // Préstamos próximos
    prestamosPor10.forEach(p => {
      if (!alertadasP10.current.has(p.id)) {
        alertadasP10.current.add(p.id)
        playAlarma()
        enviarNotificacion('Préstamo en 10 min', `${p.material} · ${p.aula} · ${p.maestro}`, NOTIFICATION_TAG.PROXIMA_10)
      }
    })
  }, [proximas10, prestamosPor10.length])

  useEffect(() => {
    (terminando || []).forEach(c => {
      const key = `fin-${c.carrera}-${c.grupo}-${c.bloque}-${c.turno}`
      if (!alertadasTerminando.current.has(key) && c._lastBlock !== false) {
        alertadasTerminando.current.add(key)
        playAlarma()
        enviarNotificacion(
          'Retirar proyector',
          `${c.materia} · ${c.salon} · ${c.proyector}`,
          NOTIFICATION_TAG.TERMINANDO,
        )
      }
    })
    // Préstamos por retirar
    prestamosPorFin.forEach(p => {
      if (!alertadasPFin.current.has(p.id)) {
        alertadasPFin.current.add(p.id)
        playAlarma()
        enviarNotificacion('Retirar préstamo', `${p.material} · ${p.aula} · ${p.maestro}`, NOTIFICATION_TAG.TERMINANDO)
      }
    })
  }, [terminando, prestamosPorFin.length])

  return (
    <section className={`proyector-panel${expandido ? ' proyector-panel--open' : ''}`}>
      <button className="proyector-panel__header" onClick={() => setExpandido(e => !e)}>
        <div className="proyector-panel__title-group">
          <span className="proyector-panel__dot" aria-hidden="true" />
          <h2 className="proyector-panel__title">Proyectores / pantallas</h2>
          {!expandido && (
            <>
              {terminando && terminando.length > 0 && (
                <span className="proyector-panel__hint proyector-panel__hint--terminando">
                  {terminando.length} por retirar
                </span>
              )}
              {proximas10 && proximas10.length > 0 && (
                <span className="proyector-panel__hint proyector-panel__hint--alerta">
                  {proximas10.length} por comenzar
                </span>
              )}
              {clasesConProyector.length > 0 && (
                <span className="proyector-panel__hint">{clasesConProyector.length} activo{clasesConProyector.length !== 1 ? 's' : ''}</span>
              )}
              {prestamosActivos.length > 0 && (
                <span className="proyector-panel__hint proyector-panel__hint--prestamo">
                  {prestamosActivos.length} préstamo{prestamosActivos.length !== 1 ? 's' : ''}
                </span>
              )}
            </>
          )}
        </div>
        <div className="proyector-panel__tiempo">
          <span className="proyector-panel__dia">{diaActual}</span>
          <span className="proyector-panel__hora">{horaActual}</span>
          <span className={`proyector-panel__chevron-wrapper${expandido ? ' proyector-panel__chevron-wrapper--open' : ''}`}>
            <svg className="proyector-panel__chevron" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" aria-hidden="true">
              <polyline points="6 9 12 15 18 9" />
            </svg>
          </span>
        </div>
      </button>

      {expandido && (
        <div className="proyector-panel__body">
          {esFindeSemana ? (
            <div className="proyector-panel__empty">
              <p>Es fin de semana — no hay proyecciones programadas</p>
            </div>
          ) : clasesConProyector.length === 0 && (!proximas10 || proximas10.length === 0) && (!terminando || terminando.length === 0) && prestamosActivos.length === 0 && prestamosPor10.length === 0 && prestamosPorFin.length === 0 ? (
            <div className="proyector-panel__empty">
              <p>No hay proyecciones activas ni próximas</p>
            </div>
          ) : (
            <>
              {proximas10 && proximas10.length > 0 && (
                <div className="proyector-panel__seccion">
                  <h3 className="proyector-panel__seccion-titulo proyector-panel__seccion-titulo--alerta">
                    Por comenzar
                  </h3>
                  <div className="proyector-panel__grid">
                    {proximas10.map((clase, i) => (
                      <div key={i} className={`proyector-card proyector-card--upcoming${clase.webcam ? ' proyector-card--webcam' : clase.abrir ? ' proyector-card--abrir' : ''}`}>
                        <div className="proyector-card__top">
                          <span className={`proyector-card__proyector${clase.webcam ? ' proyector-card__proyector--webcam' : clase.abrir ? ' proyector-card__proyector--abrir' : ''}`}>
                            {clase.webcam ? 'Webcam' : clase.abrir ? 'Abrir' : clase.proyector}
                          </span>
                          <span className="proyector-card__salon">{clase.salon}</span>
                        </div>
                        <div className="proyector-card__countdown">
                          Inicia a las {clase._inicio}
                        </div>
                        <div className="proyector-card__info">
                          <span className={`proyector-card__badge ${clase.turno === 'Matutino' ? 'badge--matutino' : 'badge--vespertino'}`}>
                            {clase.carrera} · {clase.grupo}
                          </span>
                          <p className="proyector-card__materia">{clase.materia}</p>
                          <p className="proyector-card__profesor">{clase.profesor}</p>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
              {/* Préstamos próximos (en 10 min) */}
              {prestamosPor10.length > 0 && (
                <div className="proyector-panel__seccion">
                  <h3 className="proyector-panel__seccion-titulo proyector-panel__seccion-titulo--alerta">Préstamos por comenzar</h3>
                  <div className="proyector-panel__grid">
                    {prestamosPor10.map(p => (
                      <div key={p.id} className="proyector-card proyector-card--upcoming proyector-card--prestamo">
                        <div className="proyector-card__top">
                          <span className="proyector-card__proyector proyector-card__proyector--prestamo">{p.material}</span>
                          <span className="proyector-card__salon">{p.aula}</span>
                        </div>
                        <div className="proyector-card__countdown">Inicia a las {p.horaInicio}</div>
                        <div className="proyector-card__info">
                          <p className="proyector-card__profesor">{p.maestro}</p>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
              {terminando && terminando.length > 0 && (
                <div className="proyector-panel__seccion">
                  <h3 className="proyector-panel__seccion-titulo proyector-panel__seccion-titulo--terminando">
                    Por retirar
                  </h3>
                  <div className="proyector-panel__grid">
                    {terminando.map((clase, i) => (
                      <div key={i} className={`proyector-card proyector-card--ending${clase.webcam ? ' proyector-card--webcam' : clase.abrir ? ' proyector-card--abrir' : ''}`}>
                        <div className="proyector-card__top">
                          <span className={`proyector-card__proyector${clase.webcam ? ' proyector-card__proyector--webcam' : clase.abrir ? ' proyector-card__proyector--abrir' : ''}`}>
                            {clase.webcam ? 'Webcam' : clase.abrir ? 'Abrir' : clase.proyector}
                          </span>
                          <span className="proyector-card__salon">{clase.salon}</span>
                        </div>
                        <div className="proyector-card__countdown">
                          Termina a las {clase._fin}
                        </div>
                        <div className="proyector-card__info">
                          <span className={`proyector-card__badge ${clase.turno === 'Matutino' ? 'badge--matutino' : 'badge--vespertino'}`}>
                            {clase.carrera} · {clase.grupo}
                          </span>
                          <p className="proyector-card__materia">{clase.materia}</p>
                          <p className="proyector-card__profesor">{clase.profesor}</p>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
              {/* Préstamos por retirar */}
              {prestamosPorFin.length > 0 && (
                <div className="proyector-panel__seccion">
                  <h3 className="proyector-panel__seccion-titulo proyector-panel__seccion-titulo--terminando">Préstamos por retirar</h3>
                  <div className="proyector-panel__grid">
                    {prestamosPorFin.map(p => (
                      <div key={p.id} className="proyector-card proyector-card--ending proyector-card--prestamo">
                        <div className="proyector-card__top">
                          <span className="proyector-card__proyector proyector-card__proyector--prestamo">{p.material}</span>
                          <span className="proyector-card__salon">{p.aula}</span>
                        </div>
                        <div className="proyector-card__countdown">Termina a las {p.horaFin}</div>
                        <div className="proyector-card__info">
                          <p className="proyector-card__profesor">{p.maestro}</p>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
              {clasesConProyector.length > 0 && (
                <div className="proyector-panel__seccion">
                  <h3 className="proyector-panel__seccion-titulo">En vivo</h3>
                  <div className="proyector-panel__grid">
                    {clasesConProyector.map((clase, i) => (
                      <div key={i} className={`proyector-card${clase.webcam ? ' proyector-card--webcam' : clase.abrir ? ' proyector-card--abrir' : ''}`}>
                        <div className="proyector-card__top">
                          <span className={`proyector-card__proyector${clase.webcam ? ' proyector-card__proyector--webcam' : clase.abrir ? ' proyector-card__proyector--abrir' : ''}`}>
                            {clase.webcam ? 'Webcam' : clase.abrir ? 'Abrir' : clase.proyector}
                          </span>
                          <span className="proyector-card__salon">{clase.salon}</span>
                        </div>
                        <div className="proyector-card__info">
                          <span className={`proyector-card__badge ${clase.turno === 'Matutino' ? 'badge--matutino' : 'badge--vespertino'}`}>
                            {clase.carrera} · {clase.grupo}
                          </span>
                          <p className="proyector-card__materia">{clase.materia}</p>
                          <p className="proyector-card__profesor">{clase.profesor}</p>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
              {prestamosActivos.length > 0 && (
                <div className="proyector-panel__seccion">
                  <h3 className="proyector-panel__seccion-titulo">Préstamos en curso</h3>
                  <div className="proyector-panel__grid">
                    {prestamosActivos.map(p => (
                      <div key={p.id} className="proyector-card proyector-card--prestamo">
                        <div className="proyector-card__top">
                          <span className="proyector-card__proyector proyector-card__proyector--prestamo">{p.material}</span>
                          <span className="proyector-card__salon">{p.aula}</span>
                        </div>
                        <div className="proyector-card__countdown">{p.horaInicio} – {p.horaFin}</div>
                        <div className="proyector-card__info">
                          <p className="proyector-card__profesor">{p.maestro}</p>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      )}
    </section>
  )
}

export default ProjectorPanel
