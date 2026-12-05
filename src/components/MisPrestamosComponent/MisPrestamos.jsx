import { useEffect, useMemo, useState } from 'react'
import {
  AlertCircle,
  Calendar,
  CheckCircle2,
  Clock,
  Edit3,
  Laptop,
  MapPin,
  Pin,
  Plus,
  Search,
  Trash2,
  XCircle,
} from 'lucide-react'
import { collection, deleteDoc, doc, onSnapshot, query } from 'firebase/firestore'
import { db, slugify } from '../../firebase'
import './MisPrestamos.css'

function normalizarTipo(p) {
  return p.tipo === 'temporal' ? 'temporal' : 'fijo'
}

function normalizarEstado(p) {
  return p.estadoAprobacion || 'aprobado'
}

const ESTADO_META = {
  pendiente: { label: 'Pendiente de aprobación', cls: 'pendiente', icon: Clock },
  aprobado: { label: 'Aprobado', cls: 'aprobado', icon: CheckCircle2 },
  rechazado: { label: 'Rechazado', cls: 'rechazado', icon: XCircle },
}

export default function MisPrestamos({ usuario, onNuevoPrestamo, onEditarPrestamo }) {
  const [todosPrestamos, setTodosPrestamos] = useState([])
  const [cargando, setCargando] = useState(true)
  const [filtroEstado, setFiltroEstado] = useState('todos') // 'todos' | 'pendiente' | 'aprobado' | 'rechazado'
  const [busqueda, setBusqueda] = useState('')
  const [confirmandoId, setConfirmandoId] = useState(null)
  const [anulandoId, setAnulandoId] = useState(null)
  const [toast, setToast] = useState('')

  const mostrarAviso = (msg) => {
    setToast(msg)
    setTimeout(() => setToast(''), 3200)
  }

  useEffect(() => {
    const q = query(collection(db, 'prestamos_proyectores'))
    const unsub = onSnapshot(
      q,
      (snap) => {
        const data = snap.docs.map((d) => ({ id: d.id, ...d.data() }))
        setTodosPrestamos(data)
        setCargando(false)
      },
      () => {
        setCargando(false)
      }
    )
    return unsub
  }, [])

  const esSoporte = ['admin', 'superadmin', 'soporte', 'servicio'].includes(usuario?.rol)
  const miUid = usuario?.uid || ''
  const miEmail = (usuario?.email || '').toLowerCase()
  const miProfesorId = usuario?.preferencias?.profesorId || ''

  const misPrestamos = useMemo(() => {
    return todosPrestamos
      .filter((p) => {
        if (miUid && p.usuarioId === miUid) return true
        if (miEmail && (p.solicitadoPorEmail || '').toLowerCase() === miEmail) return true
        if (miProfesorId && p.maestro && slugify(p.maestro) === miProfesorId) return true
        return false
      })
      .sort((a, b) => {
        // Pendientes primero, luego aprobados, luego rechazados; más recientes primero
        const peso = { pendiente: 0, aprobado: 1, rechazado: 2 }
        const ea = peso[normalizarEstado(a)] ?? 1
        const eb = peso[normalizarEstado(b)] ?? 1
        if (ea !== eb) return ea - eb
        const ta = a.createdAt?.seconds || 0
        const tb = b.createdAt?.seconds || 0
        if (tb !== ta) return tb - ta
        return (b.fecha || '').localeCompare(a.fecha || '')
      })
  }, [todosPrestamos, miUid, miEmail, miProfesorId])

  const conteos = useMemo(() => {
    let pendientes = 0
    let aprobados = 0
    let rechazados = 0
    misPrestamos.forEach((p) => {
      const est = normalizarEstado(p)
      if (est === 'pendiente') pendientes += 1
      else if (est === 'rechazado') rechazados += 1
      else aprobados += 1
    })
    return { total: misPrestamos.length, pendientes, aprobados, rechazados }
  }, [misPrestamos])

  const prestamosFiltrados = useMemo(() => {
    const q = busqueda.trim().toLowerCase()
    return misPrestamos.filter((p) => {
      const est = normalizarEstado(p)
      if (filtroEstado !== 'todos' && est !== filtroEstado) return false
      if (!q) return true
      return [p.material, p.aula, p.dia, p.fecha, p.notas, p.motivoRechazo].some((v) =>
        String(v || '').toLowerCase().includes(q)
      )
    })
  }, [misPrestamos, filtroEstado, busqueda])

  const puedeGestionar = (p) => {
    if (esSoporte) return true
    if (miUid && p.usuarioId === miUid) return true
    if (miEmail && (p.solicitadoPorEmail || '').toLowerCase() === miEmail) return true
    return false
  }

  const handleAnular = async (prestamo) => {
    setAnulandoId(prestamo.id)
    try {
      await deleteDoc(doc(db, 'prestamos_proyectores', prestamo.id))
      setConfirmandoId(null)
      mostrarAviso(`Préstamo de "${prestamo.material}" anulado correctamente`)
    } catch (error) {
      console.error('Error al anular préstamo:', error)
      mostrarAviso('No se pudo anular este préstamo. Verifica permisos o contacta a Soporte.')
    } finally {
      setAnulandoId(null)
    }
  }

  return (
    <section className="mp-container">
      {toast && <div className="mp-toast" role="status">{toast}</div>}

      {/* ── HERO ── */}
      <header className="mp-hero">
        <div className="mp-hero__left">
          <div className="mp-hero__icon">
            <Laptop size={24} />
          </div>
          <div>
            <h2 className="mp-hero__title">Mis Préstamos de Equipo</h2>
            <p className="mp-hero__sub">
              Consulta el estado de tus solicitudes, modifica horarios o aula, o anula préstamos que ya no necesites.
            </p>
          </div>
        </div>

        <button
          type="button"
          className="mp-btn-primary"
          onClick={onNuevoPrestamo}
        >
          <Plus size={16} />
          Solicitar equipo
        </button>
      </header>

      {/* ── KPIs RÁPIDOS ── */}
      <div className="mp-kpi-grid">
        <button
          type="button"
          className={`mp-kpi ${filtroEstado === 'todos' ? 'mp-kpi--active' : ''}`}
          onClick={() => setFiltroEstado('todos')}
        >
          <span>Total</span>
          <strong>{conteos.total}</strong>
        </button>
        <button
          type="button"
          className={`mp-kpi mp-kpi--yellow ${filtroEstado === 'pendiente' ? 'mp-kpi--active' : ''}`}
          onClick={() => setFiltroEstado('pendiente')}
        >
          <span>Pendientes</span>
          <strong>{conteos.pendientes}</strong>
        </button>
        <button
          type="button"
          className={`mp-kpi mp-kpi--green ${filtroEstado === 'aprobado' ? 'mp-kpi--active' : ''}`}
          onClick={() => setFiltroEstado('aprobado')}
        >
          <span>Aprobados</span>
          <strong>{conteos.aprobados}</strong>
        </button>
        <button
          type="button"
          className={`mp-kpi mp-kpi--pink ${filtroEstado === 'rechazado' ? 'mp-kpi--active' : ''}`}
          onClick={() => setFiltroEstado('rechazado')}
        >
          <span>Rechazados</span>
          <strong>{conteos.rechazados}</strong>
        </button>
      </div>

      {/* ── BARRA DE FILTRO Y BÚSQUEDA ── */}
      <div className="mp-toolbar">
        <div className="mp-search-wrap">
          <Search size={15} className="mp-search-icon" />
          <input
            type="text"
            className="mp-search"
            placeholder="Buscar equipo, aula, día o fecha..."
            value={busqueda}
            onChange={(e) => setBusqueda(e.target.value)}
          />
        </div>

        <span className="mp-count-text">
          Mostrando {prestamosFiltrados.length} de {conteos.total} préstamo{conteos.total !== 1 ? 's' : ''}
        </span>
      </div>

      {/* ── CONTENIDO ── */}
      {cargando ? (
        <div className="mp-empty">
          <p>Cargando tus préstamos...</p>
        </div>
      ) : prestamosFiltrados.length === 0 ? (
        <div className="mp-empty">
          <div className="mp-empty__icon">
            <Laptop size={26} />
          </div>
          <h3>
            {conteos.total === 0
              ? 'Aún no tienes préstamos registrados'
              : 'Sin préstamos en este filtro'}
          </h3>
          <p>
            {conteos.total === 0
              ? 'Cuando solicites un proyector, cable o equipo desde "Solicitar equipo", aparecerá aquí para que puedas darle seguimiento, modificarlo o anularlo.'
              : 'Prueba cambiando el filtro de estado o limpiando la búsqueda.'}
          </p>
          {conteos.total === 0 && (
            <button type="button" className="mp-btn-primary" onClick={onNuevoPrestamo}>
              <Plus size={15} /> Solicitar mi primer equipo
            </button>
          )}
        </div>
      ) : (
        <div className="mp-grid">
          {prestamosFiltrados.map((p) => {
            const estado = normalizarEstado(p)
            const meta = ESTADO_META[estado] || ESTADO_META.aprobado
            const IconEstado = meta.icon
            const tipo = normalizarTipo(p)
            const editable = puedeGestionar(p)
            const estaConfirmando = confirmandoId === p.id
            const estaAnulando = anulandoId === p.id

            return (
              <article key={p.id} className={`mp-card mp-card--${meta.cls}`}>
                <div className="mp-card__top">
                  <span className={`mp-status mp-status--${meta.cls}`}>
                    <IconEstado size={13} />
                    {meta.label}
                  </span>

                  <div className="mp-card__tags">
                    <span className={`mp-type-pill mp-type-pill--${tipo}`}>
                      {tipo === 'fijo' ? <Pin size={11} /> : <Clock size={11} />}
                      {tipo === 'fijo' ? 'Fijo (Semanal)' : 'Temporal'}
                    </span>
                    {p.devuelto && (
                      <span className="mp-type-pill mp-type-pill--devuelto">
                        Devuelto
                      </span>
                    )}
                  </div>
                </div>

                <h3 className="mp-card__material">{p.material}</h3>

                <div className="mp-card__details">
                  <div className="mp-detail-row">
                    <MapPin size={14} />
                    <span><strong>Aula:</strong> {p.aula || 'Por definir'}</span>
                  </div>
                  <div className="mp-detail-row">
                    <Calendar size={14} />
                    <span>
                      <strong>{tipo === 'fijo' ? 'Día semanal:' : 'Fecha:'}</strong>{' '}
                      {tipo === 'fijo' ? p.dia : `${p.dia} · ${p.fecha || 'Sin fecha'}`}
                    </span>
                  </div>
                  <div className="mp-detail-row">
                    <Clock size={14} />
                    <span><strong>Horario:</strong> {p.horaInicio} – {p.horaFin}</span>
                  </div>
                </div>

                {p.notas && (
                  <p className="mp-card__notes">
                    <strong>Notas:</strong> {p.notas}
                  </p>
                )}

                {estado === 'rechazado' && p.motivoRechazo && (
                  <div className="mp-card__rejection">
                    <AlertCircle size={14} />
                    <span><strong>Motivo de Soporte:</strong> {p.motivoRechazo}</span>
                  </div>
                )}

                <div className="mp-card__footer">
                  {!editable ? (
                    <span className="mp-support-note">
                      Asignado por Soporte Técnico · Contacta al área para cambios
                    </span>
                  ) : estaConfirmando ? (
                    <div className="mp-confirm-bar">
                      <span>¿Anular este préstamo?</span>
                      <div className="mp-confirm-bar__btns">
                        <button
                          type="button"
                          className="mp-btn-danger"
                          disabled={estaAnulando}
                          onClick={() => handleAnular(p)}
                        >
                          {estaAnulando ? 'Anulando...' : 'Sí, anular'}
                        </button>
                        <button
                          type="button"
                          className="mp-btn-ghost"
                          disabled={estaAnulando}
                          onClick={() => setConfirmandoId(null)}
                        >
                          Cancelar
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="mp-card__actions">
                      <button
                        type="button"
                        className="mp-btn-edit"
                        disabled={Boolean(p.devuelto)}
                        title={p.devuelto ? 'Préstamo ya devuelto' : 'Modificar horario, aula o equipo'}
                        onClick={() => onEditarPrestamo(p)}
                      >
                        <Edit3 size={14} />
                        {estado === 'rechazado' ? 'Corregir y reenviar' : 'Modificar'}
                      </button>

                      <button
                        type="button"
                        className="mp-btn-anular"
                        onClick={() => setConfirmandoId(p.id)}
                      >
                        <Trash2 size={14} />
                        Anular
                      </button>
                    </div>
                  )}
                </div>
              </article>
            )
          })}
        </div>
      )}
    </section>
  )
}
