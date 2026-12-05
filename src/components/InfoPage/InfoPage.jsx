import { useEffect } from 'react'
import { X, MapPin, Briefcase, Code2, GraduationCap, Calendar, Monitor, ShieldCheck, Layers } from 'lucide-react'
import './InfoPage.css'

import migFoto from '../../assets/img/mig.png'
import josFoto from '../../assets/img/jos.png'
import maxFoto from '../../assets/img/max.png'

const EQUIPO = [
  {
    nombre: 'García del Toro Miguel Ángel',
    carrera: 'ING · Desarrollo y Gestión de Software',
    puesto: 'Jefe de Oficina',
    piso: 'Piso M · Espacio M09',
    foto: migFoto,
    iniciales: 'GM',
    color: 'dsm',
  },
  {
    nombre: 'Rodríguez Escobedo José Luis',
    carrera: 'ING · Desarrollo y Gestión de Software',
    puesto: 'Desarrollador',
    piso: 'Edificio A',
    foto: josFoto,
    iniciales: 'RJ',
    color: 'idgs',
  },
  {
    nombre: 'Murillo León Máximo Leonardo',
    carrera: 'TSU · Desarrollo de Software Multiplataforma',
    puesto: 'Jefe de Oficina',
    piso: 'Piso 5',
    foto: maxFoto,
    iniciales: 'ML',
    color: 'evnd',
  },
]

function InfoPage({ onClose, systemConfig }) {
  useEffect(() => {
    const handleKey = (e) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', handleKey)
    return () => window.removeEventListener('keydown', handleKey)
  }, [onClose])

  return (
    <div
      className="info-overlay"
      role="dialog"
      aria-modal="true"
      aria-label="Acerca del proyecto"
    >
      <div className="info-overlay__bg" onClick={onClose} />

      <div className="info-modal">
        <button type="button" className="info-modal__close" onClick={onClose} aria-label="Cerrar">
          <X size={18} />
        </button>

        {/* Hero */}
        <div className="info-modal__hero">
          <div className="info-modal__logo-wrap">
            <svg className="info-modal__logo" viewBox="0 0 40 40" fill="none" aria-hidden="true">
              <rect x="4"  y="4"  width="14" height="14" rx="3" fill="currentColor" opacity="0.95" />
              <rect x="22" y="4"  width="14" height="14" rx="3" fill="currentColor" opacity="0.65" />
              <rect x="4"  y="22" width="14" height="14" rx="3" fill="currentColor" opacity="0.65" />
              <rect x="22" y="22" width="14" height="14" rx="3" fill="currentColor" opacity="0.35" />
            </svg>
          </div>
          <h2 className="info-modal__title">
            {systemConfig?.nombreSistema || 'Sistema Integral UTJ-CCD'}
          </h2>
          <span className="info-modal__version">
            {systemConfig?.ciclo || 'Ciclo 2026C'} · UTJ Ciudad Creativa Digital
          </span>
        </div>

        {/* Descripción */}
        <div className="info-modal__leyenda">
          <p>
            Plataforma integral desarrollada por el{' '}
            <strong>Equipo de Soporte UTJCCD</strong> para centralizar la operación académica y
            técnica del campus: consulta de horarios del día y semanales (Plan Normal y Modalidad
            Mixta), disponibilidad de aulas en vivo con Time Travel, préstamos de equipo con
            aprobación y gestión de laboratorios, tickets y KPIs de soporte.
          </p>

          <div className="info-modal__features">
            <span className="info-feature-pill"><Calendar size={13} /> Horarios en vivo</span>
            <span className="info-feature-pill"><Layers size={13} /> Plan Normal y Mixta</span>
            <span className="info-feature-pill"><Monitor size={13} /> Laboratorios y QR</span>
            <span className="info-feature-pill"><ShieldCheck size={13} /> Panel de Soporte KPIs</span>
          </div>
        </div>

        <div className="info-modal__divider" />

        {/* Equipo */}
        <div className="info-modal__seccion-head">
          <h3 className="info-modal__seccion-titulo">Equipo de Soporte y Desarrollo</h3>
          <span className="info-modal__seccion-count">{EQUIPO.length} integrantes</span>
        </div>

        <div className="info-modal__equipo">
          {EQUIPO.map((m) => (
            <article key={m.nombre} className={`info-card info-card--${m.color}`}>
              <div className={`info-card__avatar-wrap info-card__avatar-wrap--${m.color}`}>
                <img
                  src={m.foto}
                  alt={`Foto de ${m.nombre}`}
                  className="info-card__foto"
                  onError={(e) => {
                    e.target.style.display = 'none'
                    if (e.target.nextSibling) e.target.nextSibling.style.display = 'flex'
                  }}
                />
                <span className="info-card__iniciales" style={{ display: 'none' }}>
                  {m.iniciales}
                </span>
              </div>

              <div className="info-card__info">
                <p className="info-card__nombre">{m.nombre}</p>
                <p className="info-card__carrera">
                  <GraduationCap size={13} />
                  <span>{m.carrera}</span>
                </p>
                <div className="info-card__badges">
                  <span className={`info-badge ${m.puesto === 'Desarrollador' ? 'info-badge--dev' : 'info-badge--puesto'}`}>
                    {m.puesto === 'Desarrollador' ? <Code2 size={12} /> : <Briefcase size={12} />}
                    {m.puesto}
                  </span>
                  <span className="info-badge info-badge--piso">
                    <MapPin size={12} />
                    {m.piso}
                  </span>
                </div>
              </div>
            </article>
          ))}
        </div>

        <div className="info-modal__footer">
          <p>UTJCCD · Universidad Tecnológica de Jalisco · 2026</p>
        </div>
      </div>
    </div>
  )
}

export default InfoPage
