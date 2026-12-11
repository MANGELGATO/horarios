import { useState, useMemo } from 'react'
import {
  Briefcase,
  HardHat,
  Wrench,
  UserCog,
  GraduationCap,
  Users,
  ArrowLeft,
  ShieldCheck,
  UserPlus,
  Trash2,
  Search,
  CheckCircle2,
  Ban,
} from 'lucide-react'
import { appConfirm } from '../../utils/dialog'

const ROLE_SECTIONS = [
  {
    id: 'administrativo',
    titulo: 'Administrativos UTJ',
    subtitulo: 'Personal administrativo y coordinaciones del campus.',
    acento: 'yellow',
    tipoAcceso: 'Lista blanca / Asignación manual',
    icon: Briefcase,
    rolesIncluidos: ['administrativo'],
    rolesAsignables: [{ value: 'administrativo', label: 'Administrativo UTJ' }],
    permisos: [
      'Consulta de Horario del día y Horario general',
      'Ocupación de salones y Time Travel',
      'Sin acceso al panel de Soporte KPIs ni Admin',
    ],
  },
  {
    id: 'mantenimiento',
    titulo: 'Mantenimiento',
    subtitulo: 'Personal del edificio encargado de incidencias físicas e infraestructura.',
    acento: 'orange',
    tipoAcceso: 'Onboarding / Lista blanca',
    icon: HardHat,
    rolesIncluidos: ['mantenimiento'],
    rolesAsignables: [{ value: 'mantenimiento', label: 'Mantenimiento Institucional' }],
    permisos: [
      'Mismas vistas y permisos que Administrativo (Horarios y Ocupación)',
      'Acceso exclusivo a "Reportes a Mantenimiento Institucional"',
      'Consulta y atención de incidencias físicas (climas, luz, mobiliario)',
    ],
  },
  {
    id: 'soporte',
    titulo: 'Soporte Técnico',
    subtitulo: 'Agentes operativos, superiores y Superusuario con jerarquía estricta.',
    acento: 'purple',
    tipoAcceso: 'Jerarquía de Roles',
    icon: Wrench,
    rolesIncluidos: ['soporte', 'admin', 'superadmin'],
    rolesAsignables: [
      { value: 'soporte', label: 'Soporte Técnico (Operativo)' },
      { value: 'admin', label: 'Superior / Administrador' },
      { value: 'superadmin', label: 'Superusuario (Control Total)' },
    ],
    permisos: [
      'Superusuario: control absoluto (editar, mover, eliminar y otorgar/revocar Superusuario)',
      'Operativos de Soporte: crean tickets, ven los propios, agregan notas y avanzan flujo',
      'Operativos no pueden editar tickets existentes, reasignar ni eliminar registros',
      'Cierre definitivo de incidencias críticas requiere validación de superior o solicitante',
    ],
  },
  {
    id: 'servicio',
    titulo: 'Servicio Social',
    subtitulo: 'Estudiantes de apoyo asignados manualmente por el área de Soporte.',
    acento: 'pink',
    tipoAcceso: 'Asignación manual por Soporte',
    icon: UserCog,
    rolesIncluidos: ['servicio'],
    rolesAsignables: [{ value: 'servicio', label: 'Servicio Social' }],
    permisos: [
      'Conserva botón "Mi horario" para sus propias clases',
      'Acceso operativo a Soporte KPIs, Tickets, Tareas y Laboratorios',
      'Gestión de Préstamos, Conflictos e Impresión (sin borrado masivo ni Admin)',
    ],
  },
  {
    id: 'docente',
    titulo: 'Docentes',
    subtitulo: 'Profesores con correo institucional @utj.edu.mx y acceso inteligente.',
    acento: 'blue',
    tipoAcceso: 'Automático @utj.edu.mx + Lista blanca',
    icon: GraduationCap,
    rolesIncluidos: ['docente'],
    rolesAsignables: [{ value: 'docente', label: 'Docente' }],
    permisos: [
      'Vista personalizada "Mis clases" y horario completo',
      'Botón "Pedir Equipo" (envía solicitudes a Aprobación de Soporte)',
      'Ocupación de salones y exportación .ics',
    ],
  },
  {
    id: 'estudiante',
    titulo: 'Estudiantes',
    subtitulo: 'Alumnado con correo @soy.utj.edu.mx filtrado a su carrera, grupo y turno.',
    acento: 'green',
    tipoAcceso: 'Automático @soy.utj.edu.mx',
    icon: Users,
    rolesIncluidos: ['estudiante'],
    rolesAsignables: [{ value: 'estudiante', label: 'Estudiante' }],
    permisos: [
      'Horario filtrado automáticamente a su carrera, grupo y turno',
      'Exportación de su horario a Google / Apple / Outlook Calendar (.ics)',
      'Sin acceso a Ocupación, Préstamos, Soporte KPIs ni Admin',
    ],
  },
]

const ETIQUETA_CORTA_ROL = {
  administrativo: 'Administrativo UTJ',
  mantenimiento: 'Mantenimiento',
  soporte: 'Soporte Técnico',
  admin: 'Administrador',
  superadmin: 'Superusuario',
  servicio: 'Servicio Social',
  docente: 'Docente',
  estudiante: 'Estudiante',
}

export default function AdminAccesosTab({
  rolSubruta,
  onNavigateRol,
  usuarioActual,
  usuarios = [],
  correosAutorizados = [],
  onAutorizarCorreo,
  onEliminarCorreoAutorizado,
  onCambiarRolUsuario,
  onToggleActivoUsuario,
  mostrarMensaje,
}) {
  const esSuperusuarioActual = usuarioActual?.rol === 'superadmin'
  const seccionActiva = ROLE_SECTIONS.find((s) => s.id === rolSubruta) || null

  const rolesAsignablesVisibles = useMemo(() => {
    if (!seccionActiva) return []
    return seccionActiva.rolesAsignables.filter(
      (r) => r.value !== 'superadmin' || esSuperusuarioActual
    )
  }, [seccionActiva, esSuperusuarioActual])

  const [nuevoCorreo, setNuevoCorreo] = useState('')
  const [rolSeleccionadoForm, setRolSeleccionadoForm] = useState('')
  const [busquedaPromover, setBusquedaPromover] = useState('')
  const [busquedaLista, setBusquedaLista] = useState('')
  const [guardando, setGuardando] = useState(false)

  const rolDestino = useMemo(() => {
    if (!seccionActiva || rolesAsignablesVisibles.length === 0) return ''
    if (rolSeleccionadoForm && rolesAsignablesVisibles.some((r) => r.value === rolSeleccionadoForm)) {
      return rolSeleccionadoForm
    }
    return rolesAsignablesVisibles[0].value
  }, [seccionActiva, rolesAsignablesVisibles, rolSeleccionadoForm])

  const getUsuariosDeSeccion = (sec) =>
    usuarios.filter((u) => sec.rolesIncluidos.includes(u.rol))

  const getWhitelistDeSeccion = (sec) =>
    correosAutorizados.filter((a) => sec.rolesIncluidos.includes(a.rol))

  const candidatosPromover = useMemo(() => {
    if (!seccionActiva) return []
    const q = busquedaPromover.trim().toLowerCase()
    if (!q) return []
    return usuarios
      .filter((u) => !seccionActiva.rolesIncluidos.includes(u.rol) && u.id !== usuarioActual?.uid)
      .filter(
        (u) =>
          (u.nombre || '').toLowerCase().includes(q) ||
          (u.email || '').toLowerCase().includes(q)
      )
      .slice(0, 8)
  }, [usuarios, seccionActiva, busquedaPromover, usuarioActual?.uid])

  const handleAutorizar = async (e) => {
    e.preventDefault()
    const emailClean = nuevoCorreo.trim().toLowerCase()
    if (!emailClean || !seccionActiva) return
    setGuardando(true)
    try {
      await onAutorizarCorreo(emailClean, rolDestino)
      // Si el usuario ya existe en la colección usuarios, actualizar también su rol activo
      const existente = usuarios.find((u) => (u.email || '').toLowerCase() === emailClean)
      if (existente && existente.rol !== rolDestino && existente.id !== usuarioActual?.uid) {
        await onCambiarRolUsuario(existente.id, rolDestino)
      }
      setNuevoCorreo('')
      mostrarMensaje(`Correo ${emailClean} autorizado como ${ETIQUETA_CORTA_ROL[rolDestino] || rolDestino}`)
    } catch {
      mostrarMensaje('Error al autorizar el correo')
    } finally {
      setGuardando(false)
    }
  }

  const handlePromoverUsuario = async (u) => {
    if (!seccionActiva) return
    try {
      await onCambiarRolUsuario(u.id, rolDestino)
      if (u.email) {
        await onAutorizarCorreo(u.email.toLowerCase(), rolDestino)
      }
      setBusquedaPromover('')
      mostrarMensaje(`${u.nombre || u.email} asignado a ${ETIQUETA_CORTA_ROL[rolDestino] || rolDestino}`)
    } catch {
      mostrarMensaje('No se pudo asignar el rol al usuario')
    }
  }

  // ── VISTA 1: CUADRÍCULA DE LOS 5 ROLES (/admin/accesos) ──
  if (!seccionActiva) {
    return (
      <div className="roles-hub">
        <div className="admin-header">
          <div className="admin-header-top">
            <div>
              <h2 className="admin-title">Accesos y Control de Roles</h2>
              <p className="admin-subtitle">
                Selecciona un rol para administrar su lista blanca, permisos y usuarios asignados de forma independiente.
              </p>
            </div>
          </div>
        </div>

        <div className="roles-hub-grid">
          {ROLE_SECTIONS.map((sec) => {
            const Icon = sec.icon
            const usersCount = getUsuariosDeSeccion(sec).length
            const whiteCount = getWhitelistDeSeccion(sec).length

            return (
              <button
                key={sec.id}
                type="button"
                className={`admin-hub-card admin-hub-card--${sec.acento}`}
                onClick={() => {
                  setRolSeleccionadoForm(sec.rolesAsignables[0].value)
                  setBusquedaLista('')
                  setBusquedaPromover('')
                  onNavigateRol(sec.id)
                }}
              >
                <div className="admin-hub-card__top">
                  <div className={`admin-hub-card__icon admin-hub-card__icon--${sec.acento}`}>
                    <Icon size={23} />
                  </div>
                  <span className="roles-access-tag">{sec.tipoAcceso}</span>
                </div>

                <div className="admin-hub-card__body">
                  <h3 className="admin-hub-card__title">{sec.titulo}</h3>
                  <p className="admin-hub-card__desc">{sec.subtitulo}</p>
                </div>

                <div className="admin-hub-card__footer">
                  <span className="admin-hub-card__metric">
                    {usersCount} usuario{usersCount !== 1 ? 's' : ''} · {whiteCount} autorizado{whiteCount !== 1 ? 's' : ''}
                  </span>
                  <span className="admin-hub-card__cta">Gestionar →</span>
                </div>
              </button>
            )
          })}
        </div>
      </div>
    )
  }

  // ── VISTA 2: SUBPÁGINA INDEPENDIENTE DE UN ROL (/admin/accesos/:rol) ──
  const IconoRol = seccionActiva.icon
  const usuariosDelRol = getUsuariosDeSeccion(seccionActiva).filter((u) => {
    const q = busquedaLista.trim().toLowerCase()
    if (!q) return true
    return (u.nombre || '').toLowerCase().includes(q) || (u.email || '').toLowerCase().includes(q)
  })
  const whitelistDelRol = getWhitelistDeSeccion(seccionActiva).filter((a) => {
    const q = busquedaLista.trim().toLowerCase()
    if (!q) return true
    return (a.email || '').toLowerCase().includes(q)
  })

  return (
    <div className="role-detail">
      {/* Navegación rápida entre roles */}
      <div className="role-detail__nav">
        <button
          type="button"
          className="admin-back-btn"
          onClick={() => onNavigateRol('')}
        >
          <ArrowLeft size={15} />
          Todos los roles
        </button>

        <div className="role-detail__pills">
          {ROLE_SECTIONS.map((sec) => (
            <button
              key={sec.id}
              type="button"
              className={`admin-quick-pill ${sec.id === seccionActiva.id ? 'admin-quick-pill--active' : ''}`}
              onClick={() => {
                setRolSeleccionadoForm(sec.rolesAsignables[0].value)
                setBusquedaLista('')
                setBusquedaPromover('')
                onNavigateRol(sec.id)
              }}
            >
              {sec.titulo}
            </button>
          ))}
        </div>
      </div>

      {/* Encabezado del rol */}
      <div className={`role-detail__hero role-detail__hero--${seccionActiva.acento}`}>
        <div className="role-detail__hero-main">
          <div className={`admin-hub-card__icon admin-hub-card__icon--${seccionActiva.acento}`}>
            <IconoRol size={24} />
          </div>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', flexWrap: 'wrap' }}>
              <h2 className="admin-title" style={{ margin: 0 }}>{seccionActiva.titulo}</h2>
              <span className="roles-access-tag">{seccionActiva.tipoAcceso}</span>
            </div>
            <p className="admin-subtitle" style={{ marginTop: '0.2rem' }}>{seccionActiva.subtitulo}</p>
          </div>
        </div>

        <ul className="role-permisos-list">
          {seccionActiva.permisos.map((perm, idx) => (
            <li key={idx}>
              <ShieldCheck size={14} />
              <span>{perm}</span>
            </li>
          ))}
        </ul>
      </div>

      {/* Bloque de asignación: Autorizar nuevo correo + Promover usuario registrado */}
      <div className="role-assign-grid">
        <section className="admin-config-card">
          <h3 className="admin-config-card__title" style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
            <UserPlus size={16} /> Autorizar correo en {seccionActiva.titulo}
          </h3>
          <p className="admin-config-card__desc">
            Registra un correo en la lista blanca para que al iniciar sesión reciba este rol automáticamente.
          </p>
          <form onSubmit={handleAutorizar} className="role-whitelist-form">
            <input
              type="email"
              className="admin-select"
              placeholder="correo@utj.edu.mx o @soy.utj.edu.mx"
              value={nuevoCorreo}
              onChange={(e) => setNuevoCorreo(e.target.value)}
              required
            />
            {rolesAsignablesVisibles.length > 1 && (
              <select
                className="admin-select"
                value={rolDestino}
                onChange={(e) => setRolSeleccionadoForm(e.target.value)}
              >
                {rolesAsignablesVisibles.map((opt) => (
                  <option key={opt.value} value={opt.value}>{opt.label}</option>
                ))}
              </select>
            )}
            <button type="submit" className="admin-btn-crear" disabled={guardando}>
              {guardando ? 'Guardando...' : `Autorizar como ${ETIQUETA_CORTA_ROL[rolDestino]}`}
            </button>
          </form>
        </section>

        {seccionActiva.id !== 'estudiante' && (
          <section className="admin-config-card">
            <h3 className="admin-config-card__title" style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
              <Search size={16} /> Asignar a usuario ya registrado
            </h3>
            <p className="admin-config-card__desc">
              {seccionActiva.id === 'servicio'
                ? 'Busca un estudiante que ya ingresó a la plataforma para promoverlo a Servicio Social en 1 clic.'
                : `Busca una cuenta existente por nombre o correo para moverla a ${seccionActiva.titulo}.`}
            </p>
            <input
              type="text"
              className="admin-select"
              placeholder="Escribe nombre o correo..."
              value={busquedaPromover}
              onChange={(e) => setBusquedaPromover(e.target.value)}
            />
            {candidatosPromover.length > 0 && (
              <div className="role-promote-results">
                {candidatosPromover.map((u) => (
                  <div key={u.id} className="role-promote-item">
                    <div>
                      <strong>{u.nombre || 'Sin nombre'}</strong>
                      <span>{u.email} · actual: {ETIQUETA_CORTA_ROL[u.rol] || u.rol}</span>
                    </div>
                    <button
                      type="button"
                      className="admin-btn-reset-global"
                      onClick={() => handlePromoverUsuario(u)}
                    >
                      Asignar
                    </button>
                  </div>
                ))}
              </div>
            )}
          </section>
        )}
      </div>

      {/* Filtro rápido de listas */}
      <div className="role-filter-row">
        <div className="role-search-wrap">
          <Search size={15} className="role-search-icon" />
          <input
            type="text"
            className="role-search"
            placeholder={`Filtrar en ${seccionActiva.titulo}...`}
            value={busquedaLista}
            onChange={(e) => setBusquedaLista(e.target.value)}
          />
        </div>
        <span className="admin-subtitle">
          {usuariosDelRol.length} cuenta{usuariosDelRol.length !== 1 ? 's' : ''} activa{usuariosDelRol.length !== 1 ? 's' : ''} · {whitelistDelRol.length} en lista blanca
        </span>
      </div>

      {/* Lista blanca del rol */}
      <section className="admin-config-card">
        <h3 className="admin-config-card__title">Lista blanca ({whitelistDelRol.length})</h3>
        {whitelistDelRol.length === 0 ? (
          <p className="admin-config-card__desc">No hay correos en lista blanca para {seccionActiva.titulo}.</p>
        ) : (
          <div className="role-table-wrap">
            <table className="admin-permisos-table">
              <thead>
                <tr>
                  <th>Correo autorizado</th>
                  <th>Rol asignado</th>
                  <th style={{ width: '90px' }}>Acción</th>
                </tr>
              </thead>
              <tbody>
                {whitelistDelRol.map((item) => (
                  <tr key={item.email}>
                    <td style={{ color: 'var(--color-text)', fontWeight: 600 }}>{item.email}</td>
                    <td>{ETIQUETA_CORTA_ROL[item.rol] || item.rol}</td>
                    <td>
                      <button
                        type="button"
                        className="admin-btn admin-btn--eliminar"
                        title="Quitar de lista blanca"
                        onClick={async () => {
                          const ok = await appConfirm({
                            title: 'Quitar de lista blanca',
                            message: `¿Eliminar ${item.email} de la lista blanca?`,
                            confirmText: 'Sí, eliminar',
                            variant: 'danger',
                          })
                          if (ok) {
                            await onEliminarCorreoAutorizado(item.email)
                            mostrarMensaje('Correo removido de la lista blanca')
                          }
                        }}
                      >
                        <Trash2 size={14} />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Usuarios registrados actualmente con este rol */}
      <section className="admin-config-card">
        <h3 className="admin-config-card__title">Usuarios registrados en {seccionActiva.titulo} ({usuariosDelRol.length})</h3>
        {usuariosDelRol.length === 0 ? (
          <p className="admin-config-card__desc">Aún no hay usuarios con este rol registrado.</p>
        ) : (
          <div className="role-table-wrap">
            <table className="admin-permisos-table">
              <thead>
                <tr>
                  <th>Nombre</th>
                  <th>Correo</th>
                  <th>Rol</th>
                  <th>Estado</th>
                  <th>Acciones</th>
                </tr>
              </thead>
              <tbody>
                {usuariosDelRol.map((u) => (
                  <tr key={u.id}>
                    <td style={{ color: 'var(--color-text)', fontWeight: 600 }}>{u.nombre || 'Sin nombre'}</td>
                    <td>{u.email}</td>
                    <td>
                      {u.id === usuarioActual?.uid || (u.rol === 'superadmin' && !esSuperusuarioActual) ? (
                        <span>
                          {ETIQUETA_CORTA_ROL[u.rol] || u.rol}
                          {u.id === usuarioActual?.uid ? ' (Tú)' : ' (Protegido)'}
                        </span>
                      ) : (
                        <select
                          className="admin-select"
                          value={u.rol}
                          onChange={(e) => onCambiarRolUsuario(u.id, e.target.value)}
                          style={{ padding: '0.25rem 0.5rem', fontSize: '0.76rem' }}
                        >
                          <option value="administrativo">Administrativo UTJ</option>
                          <option value="mantenimiento">Mantenimiento</option>
                          <option value="soporte">Soporte Técnico</option>
                          <option value="servicio">Servicio Social</option>
                          <option value="docente">Docente</option>
                          <option value="estudiante">Estudiante</option>
                          <option value="admin">Administrador</option>
                          {esSuperusuarioActual && <option value="superadmin">Superusuario</option>}
                        </select>
                      )}
                    </td>
                    <td>
                      <span className={`admin-estado ${u.activo ? 'admin-estado--activo' : 'admin-estado--inactivo'}`}>
                        {u.activo ? 'Activo' : 'Inactivo'}
                      </span>
                    </td>
                    <td>
                      {u.id !== usuarioActual?.uid && (u.rol !== 'superadmin' || esSuperusuarioActual) && (
                        <button
                          type="button"
                          className={`admin-btn ${u.activo ? 'admin-btn--desactivar' : 'admin-btn--activar'}`}
                          onClick={() => onToggleActivoUsuario(u.id, u.activo)}
                          title={u.activo ? 'Desactivar cuenta' : 'Activar cuenta'}
                        >
                          {u.activo ? <Ban size={14} /> : <CheckCircle2 size={14} />}
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  )
}
