import { useState, useEffect, useRef } from 'react'
import { collection, query, onSnapshot, doc, deleteDoc } from 'firebase/firestore'
import { db } from '../../firebase'
import './PrestamosPanel.css'
import '../RoomCardComponent/RoomCard.css'
import { enviarNotificacion, solicitarPermiso, NOTIFICATION_TAG } from '../../utils/notifications'
import { horarios as horariosEstaticos } from '../../data/horarios'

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

const TIEMPOS_UNIVERSIDAD = [
  '07:00', '07:50', '08:40', '09:10', '10:00', '10:50', '11:40', '12:30', '13:20', '14:10',
  '15:30', '16:20', '17:10', '18:00', '18:50', '19:40', '20:30', '21:20'
]

const LISTA_MAESTROS = [...new Set(horariosEstaticos.map(h => h.profesor))].filter(Boolean).sort()
const LISTA_SALONES = [...new Set(horariosEstaticos.map(h => h.salon))].filter(Boolean).sort()

function getRoomIcon(salon) {
  const s = salon.toUpperCase()
  const LABS_OFICIALES = ['503', '506', 'M14', 'M13', 'M12', 'M11', 'M02', 'M05', '102', '106', '109'];
  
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

function PrestamosPanel() {
  const [prestamos, setPrestamos] = useState([])

  const hoyStr = new Date().toISOString().split('T')[0]

  const [diaActivo, setDiaActivo] = useState(getDiaActual)


  const alertadas10 = useRef(new Set())
  const alertadasFin = useRef(new Set())

  useEffect(() => {
    const q = query(collection(db, 'prestamos_proyectores'))
    const unsubscribe = onSnapshot(q, (snapshot) => {
      const data = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }))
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

      prestamos.forEach(p => {
        if (p.dia !== getDiaActual()) return;
        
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
  }, [prestamos])

  const handleEditar = (p) => {
    window.dispatchEvent(new CustomEvent('abrir-prestamo-modal', { detail: p }))
  }

  const handleEliminar = async (id) => {
    if (window.confirm('¿Seguro que deseas eliminar este préstamo?')) {
      try {
        await deleteDoc(doc(db, 'prestamos_proyectores', id))
      } catch (error) {
        console.error("Error eliminando préstamo:", error)
      }
    }
  }

  const handleNuevo = () => {
    window.dispatchEvent(new CustomEvent('abrir-prestamo-modal'))
  }

  const prestamosDia = prestamos.filter(p => p.dia === diaActivo).sort((a, b) => a.horaInicio.localeCompare(b.horaInicio))
  
  // Agrupar préstamos por aula para el día activo
  const prestamosPorAula = prestamosDia.reduce((acc, p) => {
    if (!acc[p.aula]) acc[p.aula] = []
    acc[p.aula].push(p)
    return acc
  }, {})

  return (
    <div className="prestamos-view">
      <div className="prestamos-header">
        <h2 className="prestamos-title">Lista de Préstamos</h2>
        <button className="btn-nuevo-prestamo" onClick={handleNuevo}>
          Nuevo Préstamo
        </button>
      </div>

      {/* Tabs por día */}
      <div className="prestamos-tabs">
        {DIAS_SEMANA.map(dia => {
          const count = prestamos.filter(p => p.dia === dia).length
          return (
            <button
              key={dia}
              className={`prestamos-tab${diaActivo === dia ? ' prestamos-tab--active' : ''}`}
              onClick={() => setDiaActivo(dia)}
            >
              {dia}
              {count > 0 && <span className="prestamos-tab-badge">{count}</span>}
            </button>
          )
        })}
      </div>

      {/* Lista del día activo */}
      {prestamosDia.length === 0 ? (
        <div className="prestamos-empty">
          <p>No hay préstamos registrados para el {diaActivo}.</p>
        </div>
      ) : (
        <div className="rooms-grid">
          {Object.entries(prestamosPorAula).sort(([a], [b]) => a.localeCompare(b)).map(([aula, prestamosAula]) => (
            <article key={aula} className="room-card">
              <div className="room-card__header">
                <div className="room-card__salon-info">
                  {getRoomIcon(aula)}
                  <h3 className="room-card__name">{aula}</h3>
                </div>
                <span className="room-card__count">{prestamosAula.length} préstamo{prestamosAula.length !== 1 ? 's' : ''}</span>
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
                          {p.fecha && p.fecha !== hoyStr && <span className="prestamo-badge prestamo-badge--old">Anterior</span>}
                          
                          <div className="prestamo-acciones-hover">
                            <button className="btn-edit" onClick={() => handleEditar(p)}>Editar</button>
                            <button className="btn-delete" onClick={() => handleEliminar(p.id)}>Eliminar</button>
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
    </div>
  )
}

export default PrestamosPanel
