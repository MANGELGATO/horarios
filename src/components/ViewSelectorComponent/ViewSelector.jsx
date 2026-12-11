import { useNavigate, useLocation } from 'react-router-dom'
import { Calendar, Mail, HardHat, Clock, LayoutDashboard } from 'lucide-react'
import './ViewSelector.css'

function ViewSelector({
  usuario,
  onPedirEquipo,
  onAbrirSolicitudSoporte,
  onAbrirQuejaSoporte,
  onMiHorario,
  onVerTodos,
  filtroActivo,
}) {
  const navigate = useNavigate()
  const location = useLocation()
  const vista = location.pathname.replace(/^\//, '').split('/')[0] || 'tabla'
  const esAdmin = usuario?.rol === 'admin' || usuario?.rol === 'superadmin'
  const esDocente = usuario?.rol === 'docente' || usuario?.preferencias?.tipo === 'docente'
  const esServicio = usuario?.rol === 'servicio'
  const esSoporte = esAdmin || esServicio || usuario?.rol === 'soporte'
  const esAdministrativo = usuario?.rol === 'administrativo'
  const esMantenimiento = usuario?.rol === 'mantenimiento'
  const puedePedirYSoporte = esDocente || esAdministrativo || esMantenimiento
  const esEstudiante = usuario?.rol === 'estudiante'
  const tienePrefsEstudiante = esServicio && usuario?.preferencias?.tipo === 'estudiante'

  // Vista limpia de Alumno + Contraturno Hoy + Mi Panel Soporte exclusivo para Servicio Social
  if (esEstudiante || esServicio) {
    return (
      <div className="view-selector" role="navigation" aria-label={esServicio ? 'Navegación de Servicio Social' : 'Navegación de estudiante'}>
        <button
          type="button"
          className={`view-selector__btn ${vista === 'tabla' || vista === '' ? 'view-selector__btn--active' : ''}`}
          onClick={() => navigate('/tabla')}
        >
          <Calendar size={16} />
          Mi Horario
        </button>

        <button
          type="button"
          className={`view-selector__btn ${vista === 'directorio-docentes' ? 'view-selector__btn--active' : ''}`}
          onClick={() => navigate('/directorio-docentes')}
        >
          <Mail size={16} />
          Correos de mis Maestros
        </button>

        {esServicio && (
          <>
            <button
              type="button"
              className={`view-selector__btn ${vista === 'servicio-contraturno' ? 'view-selector__btn--active' : ''}`}
              onClick={() => navigate('/servicio-contraturno')}
            >
              <Clock size={16} />
              Horario Contraturno (Hoy)
            </button>

            <button
              type="button"
              className={`view-selector__btn ${vista === 'soporte' ? 'view-selector__btn--active' : ''}`}
              onClick={() => navigate('/soporte')}
            >
              <LayoutDashboard size={16} />
              Mi Panel Soporte
            </button>
          </>
        )}
      </div>
    )
  }

  return (
    <div className="view-selector">
      {tienePrefsEstudiante && (
        <button
          className={`view-selector__btn ${filtroActivo ? 'view-selector__btn--active' : ''}`}
          onClick={() => { if (onMiHorario) onMiHorario(); navigate('/tabla') }}
        >
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none"
            stroke="currentColor" strokeWidth="2" aria-hidden="true">
            <path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20" />
            <path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z" />
          </svg>
          Mi horario
        </button>
      )}

      <button
        className={`view-selector__btn ${vista === 'tabla' && !filtroActivo ? 'view-selector__btn--active' : ''}`}
        onClick={() => { if (onVerTodos) onVerTodos(); navigate('/tabla') }}
      >
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none"
          stroke="currentColor" strokeWidth="2" aria-hidden="true">
          <rect x="3" y="4" width="18" height="18" rx="2" />
          <line x1="16" y1="2" x2="16" y2="6" />
          <line x1="8" y1="2" x2="8" y2="6" />
          <line x1="3" y1="10" x2="21" y2="10" />
        </svg>
        Horario del día
      </button>

      {esDocente && (
        <button
          className={`view-selector__btn ${vista === 'mis-clases' ? 'view-selector__btn--active' : ''}`}
          onClick={() => navigate('/mis-clases')}
        >
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none"
            stroke="currentColor" strokeWidth="2" aria-hidden="true">
            <path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20" />
            <path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z" />
          </svg>
          Mis clases
        </button>
      )}

      {puedePedirYSoporte && (
        <button
          className={`view-selector__btn ${vista === 'mis-prestamos' ? 'view-selector__btn--active' : ''}`}
          onClick={() => navigate('/mis-prestamos')}
        >
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none"
            stroke="currentColor" strokeWidth="2" aria-hidden="true">
            <rect x="2" y="3" width="20" height="14" rx="2" ry="2" />
            <line x1="8" y1="21" x2="16" y2="21" />
            <line x1="12" y1="17" x2="12" y2="21" />
          </svg>
          Mis préstamos
        </button>
      )}

      <button
        className={`view-selector__btn ${vista === 'salones' ? 'view-selector__btn--active' : ''}`}
        onClick={() => navigate('/salones')}
      >
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none"
          stroke="currentColor" strokeWidth="2" aria-hidden="true">
          <rect x="3" y="3" width="18" height="18" rx="2" />
          <path d="M3 9h18M3 15h18M9 3v18" />
        </svg>
        Horario general
      </button>

      <button
        className={`view-selector__btn ${vista === 'ocupacion' ? 'view-selector__btn--active' : ''}`}
        onClick={() => navigate('/ocupacion')}
      >
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none"
          stroke="currentColor" strokeWidth="2" aria-hidden="true">
          <rect x="2" y="2" width="20" height="20" rx="2" />
          <path d="M2 12h20M12 2v20" />
        </svg>
        Ocupación
      </button>

      {esMantenimiento && (
        <button
          className={`view-selector__btn ${vista === 'mantenimiento-institucional' ? 'view-selector__btn--active' : ''}`}
          onClick={() => navigate('/mantenimiento-institucional')}
        >
          <HardHat size={16} />
          Reportes a Mantenimiento Institucional
        </button>
      )}

      {esSoporte && (
        <button
          className={`view-selector__btn ${(vista === 'prestamos' || vista === 'proyectores') ? 'view-selector__btn--active' : ''}`}
          onClick={() => navigate('/prestamos')}
        >
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none"
            stroke="currentColor" strokeWidth="2" aria-hidden="true">
            <rect x="2" y="3" width="20" height="14" rx="2" ry="2" />
            <line x1="8" y1="21" x2="16" y2="21" />
            <line x1="12" y1="17" x2="12" y2="21" />
          </svg>
          Préstamos
        </button>
      )}

      {esSoporte && (
        <button
          className={`view-selector__btn ${vista === 'conflictos' ? 'view-selector__btn--active' : ''}`}
          onClick={() => navigate('/conflictos')}
        >
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none"
            stroke="currentColor" strokeWidth="2" aria-hidden="true">
            <circle cx="12" cy="12" r="10" />
            <line x1="12" y1="8" x2="12" y2="12" />
            <line x1="12" y1="16" x2="12.01" y2="16" />
          </svg>
          Conflictos
        </button>
      )}

      {esSoporte && (
        <button
          className={`view-selector__btn ${vista === 'soporte' ? 'view-selector__btn--active' : ''}`}
          onClick={() => navigate('/soporte')}
        >
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none"
            stroke="currentColor" strokeWidth="2" aria-hidden="true">
            <rect x="3" y="3" width="7" height="9" rx="1" />
            <rect x="14" y="3" width="7" height="5" rx="1" />
            <rect x="14" y="12" width="7" height="9" rx="1" />
            <rect x="3" y="16" width="7" height="5" rx="1" />
          </svg>
          Soporte KPIs
        </button>
      )}

      {esAdmin && (
        <button
          className={`view-selector__btn ${vista === 'admin' ? 'view-selector__btn--active' : ''}`}
          onClick={() => navigate('/admin')}
        >
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none"
            stroke="currentColor" strokeWidth="2" aria-hidden="true">
            <circle cx="12" cy="12" r="3" />
            <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1 0 2.83 2 2 0 0 1-2.83 0l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-2 2 2 2 0 0 1-2-2v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83 0 2 2 0 0 1 0-2.83l.06-.06A1.65 1.65 0 0 0 4.68 15a1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1-2-2 2 2 0 0 1 2-2h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 0-2.83 2 2 0 0 1 2.83 0l.06.06A1.65 1.65 0 0 0 9 4.68a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 2-2 2 2 0 0 1 2 2v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 0 2 2 0 0 1 0 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 2 2 2 2 0 0 1-2 2h-.09a1.65 1.65 0 0 0-1.51 1z" />
          </svg>
          Admin
        </button>
      )}

      <div className="view-selector__right">
        {esSoporte && (
          <button
            className={`view-selector__btn view-selector__btn--print ${vista === 'print' ? 'view-selector__btn--active' : ''}`}
            onClick={() => navigate('/print')}
          >
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none"
              stroke="currentColor" strokeWidth="2" aria-hidden="true">
              <polyline points="6 9 6 2 18 2 18 9" />
              <path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2" />
              <rect x="6" y="14" width="12" height="8" />
            </svg>
            Imprimir
          </button>
        )}

        {puedePedirYSoporte && (
          <>
            <button
              className="view-selector__btn view-selector__btn--print view-selector__btn--pedir"
              onClick={onPedirEquipo}
            >
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none"
                stroke="currentColor" strokeWidth="2" aria-hidden="true">
                <rect x="2" y="3" width="20" height="14" rx="2" ry="2" />
                <line x1="8" y1="21" x2="16" y2="21" />
                <line x1="12" y1="17" x2="12" y2="21" />
              </svg>
              Pedir Equipo
            </button>

            <button
              className="view-selector__btn view-selector__btn--print view-selector__btn--soporte-doc"
              onClick={onAbrirSolicitudSoporte}
              title="Enviar solicitud de soporte técnico"
            >
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none"
                stroke="currentColor" strokeWidth="2" aria-hidden="true">
                <path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76z" />
              </svg>
              Solicitudes
            </button>

            <button
              className="view-selector__btn view-selector__btn--print view-selector__btn--queja-doc"
              onClick={onAbrirQuejaSoporte}
              title="Enviar queja o sugerencia a Soporte"
            >
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none"
                stroke="currentColor" strokeWidth="2" aria-hidden="true">
                <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
              </svg>
              Quejas y Sugerencias
            </button>
          </>
        )}
      </div>
    </div>
  )
}

export default ViewSelector
