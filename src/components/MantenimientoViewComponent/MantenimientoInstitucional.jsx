import { useEffect, useMemo, useState } from 'react'
import { collection, onSnapshot, query, doc, updateDoc, serverTimestamp } from 'firebase/firestore'
import { HardHat, Search, Clock, CheckCircle2, Wrench, AlertTriangle, MessageSquare } from 'lucide-react'
import { db } from '../../firebase'
import { getEstadoSalonEnHorarios } from '../../modules/soporte/utils/horariosSync'
import { notificarApp } from '../../utils/notifications'
import './MantenimientoInstitucional.css'

export default function MantenimientoInstitucional({ usuario, horariosDinamicos = [] }) {
  const [reportes, setReportes] = useState([])
  const [cargando, setCargando] = useState(true)
  const [filtroEstado, setFiltroEstado] = useState('pendientes') // 'pendientes' | 'atendidos' | 'todos'
  const [busqueda, setBusqueda] = useState('')
  const [notaEditId, setNotaEditId] = useState(null)
  const [notaTexto, setNotaTexto] = useState('')
  const [guardandoId, setGuardandoId] = useState(null)

  useEffect(() => {
    const unsub = onSnapshot(
      query(collection(db, 'soporte_mantenimiento')),
      (snap) => {
        const list = snap.docs
          .map((d) => ({ id: d.id, ...d.data() }))
          .sort((a, b) => (b.createdAtMs || 0) - (a.createdAtMs || 0))
        setReportes(list)
        setCargando(false)
      },
      (err) => {
        console.warn('[MantenimientoInstitucional] Error al cargar:', err)
        setCargando(false)
      }
    )
    return unsub
  }, [])

  const esAtendido = (r) => r.estatus === 'Atendido' || r.estatus === 'Concluido'

  const filtrados = useMemo(() => {
    const q = busqueda.trim().toLowerCase()
    return reportes.filter((r) => {
      if (filtroEstado === 'pendientes' && esAtendido(r)) return false
      if (filtroEstado === 'atendidos' && !esAtendido(r)) return false
      if (!q) return true
      return [r.aula, r.reporte, r.observaciones, r.reporta, r.estatus, r.notaMantenimiento].some((v) =>
        String(v || '').toLowerCase().includes(q)
      )
    })
  }, [reportes, filtroEstado, busqueda])

  const stats = useMemo(() => {
    const total = reportes.length
    const atendidos = reportes.filter(esAtendido).length
    const enAtencion = reportes.filter((r) => r.estatus === 'En atención').length
    const pendientes = total - atendidos
    return { total, atendidos, enAtencion, pendientes }
  }, [reportes])

  const cambiarEstatus = async (item, nuevoEstatus) => {
    setGuardandoId(item.id)
    try {
      const hoy = new Date().toLocaleDateString('es-MX')
      await updateDoc(doc(db, 'soporte_mantenimiento', item.id), {
        estatus: nuevoEstatus,
        fechaAtencion: nuevoEstatus === 'Atendido' ? hoy : 'En proceso',
        atendidoPor: usuario?.nombre || usuario?.email || 'Mantenimiento',
        updatedAt: serverTimestamp(),
      })
      notificarApp('Reporte actualizado', `${item.aula}: marcado como "${nuevoEstatus}".`, 'success')
    } catch {
      notificarApp('Error', 'No se pudo actualizar el reporte de mantenimiento.', 'error')
    } finally {
      setGuardandoId(null)
    }
  }

  const guardarNota = async (item) => {
    setGuardandoId(item.id)
    try {
      await updateDoc(doc(db, 'soporte_mantenimiento', item.id), {
        notaMantenimiento: notaTexto.trim(),
        atendidoPor: usuario?.nombre || usuario?.email || 'Mantenimiento',
        updatedAt: serverTimestamp(),
      })
      setNotaEditId(null)
      setNotaTexto('')
      notificarApp('Nota guardada', 'Se actualizó el seguimiento de mantenimiento.', 'success')
    } catch {
      notificarApp('Error', 'No se pudo guardar la nota.', 'error')
    } finally {
      setGuardandoId(null)
    }
  }

  return (
    <div className="mant-inst-page">
      <div className="mant-inst-hero">
        <div className="mant-inst-hero__title">
          <div className="mant-inst-hero__icon">
            <HardHat size={24} />
          </div>
          <div>
            <h2>Reportes a Mantenimiento Institucional</h2>
            <p>
              Incidencias físicas y de infraestructura reportadas por el campus, con disponibilidad del salón en vivo.
            </p>
          </div>
        </div>

        <div className="mant-inst-kpis">
          <div className="mant-kpi mant-kpi--warn">
            <span>Pendientes</span>
            <strong>{stats.pendientes}</strong>
          </div>
          <div className="mant-kpi mant-kpi--info">
            <span>En atención</span>
            <strong>{stats.enAtencion}</strong>
          </div>
          <div className="mant-kpi mant-kpi--ok">
            <span>Atendidos</span>
            <strong>{stats.atendidos}</strong>
          </div>
        </div>
      </div>

      <div className="mant-inst-toolbar">
        <div className="mant-inst-tabs" role="tablist">
          <button
            type="button"
            className={filtroEstado === 'pendientes' ? 'active' : ''}
            onClick={() => setFiltroEstado('pendientes')}
          >
            Pendientes ({stats.pendientes})
          </button>
          <button
            type="button"
            className={filtroEstado === 'atendidos' ? 'active' : ''}
            onClick={() => setFiltroEstado('atendidos')}
          >
            Atendidos ({stats.atendidos})
          </button>
          <button
            type="button"
            className={filtroEstado === 'todos' ? 'active' : ''}
            onClick={() => setFiltroEstado('todos')}
          >
            Todos ({stats.total})
          </button>
        </div>

        <div className="mant-inst-search">
          <Search size={15} />
          <input
            type="text"
            placeholder="Buscar aula, falla, observaciones..."
            value={busqueda}
            onChange={(e) => setBusqueda(e.target.value)}
          />
        </div>
      </div>

      {cargando ? (
        <div className="mant-inst-empty">Cargando reportes de mantenimiento...</div>
      ) : filtrados.length === 0 ? (
        <div className="mant-inst-empty">
          <CheckCircle2 size={32} style={{ color: 'var(--mc-green)' }} />
          <h3>Sin reportes en esta sección</h3>
          <p>Todas las incidencias filtradas se encuentran al día.</p>
        </div>
      ) : (
        <div className="mant-inst-grid">
          {filtrados.map((item) => {
            const estadoHorario = item.aula
              ? getEstadoSalonEnHorarios(item.aula, horariosDinamicos, null)
              : null
            const atendido = esAtendido(item)
            const editandoNota = notaEditId === item.id
            const busy = guardandoId === item.id

            return (
              <article key={item.id} className={`mant-card ${atendido ? 'mant-card--ok' : ''}`}>
                <div className="mant-card__head">
                  <div className="mant-card__room">
                    <span className="mant-room-badge">{item.aula || 'Edificio'}</span>
                    <span className={`mant-status-pill ${atendido ? 'ok' : item.estatus === 'En atención' ? 'info' : 'warn'}`}>
                      {item.estatus || 'Enviado a Mantenimiento'}
                    </span>
                  </div>
                  <span className="mant-card__date">{item.fecha || 'Reciente'}</span>
                </div>

                <h3 className="mant-card__title">{item.reporte}</h3>
                {item.observaciones && <p className="mant-card__desc">{item.observaciones}</p>}

                {estadoHorario && (
                  <div className={`mant-live-pill ${estadoHorario.ocupadoAhora ? 'ocupado' : 'libre'}`}>
                    <Clock size={13} />
                    <span>
                      <strong>{estadoHorario.resumenCorto}</strong> · {estadoHorario.detalleVentana}
                    </span>
                  </div>
                )}

                <div className="mant-card__meta">
                  <span>Reportó: <strong>{item.reporta || 'Soporte'}</strong></span>
                  {item.atendidoPor && <span>Atención: <strong>{item.atendidoPor}</strong> ({item.fechaAtencion})</span>}
                </div>

                {item.notaMantenimiento && !editandoNota && (
                  <div className="mant-card__note">
                    <MessageSquare size={13} />
                    <span>{item.notaMantenimiento}</span>
                  </div>
                )}

                {editandoNota && (
                  <div className="mant-note-box">
                    <textarea
                      rows={2}
                      value={notaTexto}
                      onChange={(e) => setNotaTexto(e.target.value)}
                      placeholder="Anota refacciones, fecha de visita o trabajo realizado..."
                    />
                    <div className="mant-note-box__actions">
                      <button type="button" className="mant-btn mant-btn--ghost" onClick={() => setNotaEditId(null)}>
                        Cancelar
                      </button>
                      <button type="button" className="mant-btn mant-btn--primary" disabled={busy} onClick={() => guardarNota(item)}>
                        Guardar nota
                      </button>
                    </div>
                  </div>
                )}

                <div className="mant-card__actions">
                  {!atendido && item.estatus !== 'En atención' && (
                    <button
                      type="button"
                      className="mant-btn mant-btn--info"
                      disabled={busy}
                      onClick={() => cambiarEstatus(item, 'En atención')}
                    >
                      <Wrench size={14} /> En atención
                    </button>
                  )}

                  <button
                    type="button"
                    className={`mant-btn ${atendido ? 'mant-btn--ghost' : 'mant-btn--ok'}`}
                    disabled={busy}
                    onClick={() => cambiarEstatus(item, atendido ? 'Enviado a Mantenimiento' : 'Atendido')}
                  >
                    {atendido ? (
                      <><AlertTriangle size={14} /> Reabrir</>
                    ) : (
                      <><CheckCircle2 size={14} /> Marcar Atendido</>
                    )}
                  </button>

                  <button
                    type="button"
                    className="mant-btn mant-btn--ghost"
                    onClick={() => {
                      setNotaEditId(editandoNota ? null : item.id)
                      setNotaTexto(item.notaMantenimiento || '')
                    }}
                  >
                    <MessageSquare size={14} /> Nota
                  </button>
                </div>
              </article>
            )
          })}
        </div>
      )}
    </div>
  )
}
