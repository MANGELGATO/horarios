import { useState, useEffect, useRef } from 'react';
import { NavLink, Outlet, useLocation } from 'react-router-dom';
import {
  LayoutDashboard,
  CalendarDays,
  CheckSquare,
  Repeat,
  MessageSquare,
  Wrench,
  Monitor,
  Projector,
  FileSpreadsheet,
  Bell,
  BellRing,
  Database,
  WifiOff,
} from 'lucide-react';
import { useSoporte } from '../SoporteContext';
import {
  enviarNotificacion,
  getEstadoPermisoNotificacion,
  solicitarPermiso,
} from '../../../utils/notifications';
import Toast from './Toast';
import '../styles/soporte.css';

const SERVICIO_NAV_ITEMS = [
  { to: '/soporte', end: true, label: 'Mi Dashboard KPIs', icon: LayoutDashboard },
  { to: '/soporte/tickets', label: 'Tickets y Asignaciones', icon: CheckSquare },
];

const NAV_ITEMS = [
  { to: '/soporte', end: true, label: 'Dashboard KPIs', icon: LayoutDashboard },
  { to: '/soporte/eventos', label: 'Eventos del mes', icon: CalendarDays },
  { to: '/soporte/tickets', label: 'Tickets y Asignaciones', icon: CheckSquare },
  { to: '/soporte/recurrentes', label: 'Tareas Recurrentes', icon: Repeat },
  { to: '/soporte/laboratorios', label: 'Laboratorios', icon: Monitor },
  { to: '/soporte/multimedia', label: 'Dispositivos Multimedia', icon: Projector, badgeText: 'Exp' },
  { to: '/soporte/bitacoras', label: 'Bitácoras', icon: FileSpreadsheet },
  { to: '/soporte/mantenimiento', label: 'Mantenimiento', icon: Wrench },
  { to: '/soporte/quejas', label: 'Quejas y Sugerencias', icon: MessageSquare },
];

const PAGE_TITLES = {
  '/soporte': 'Dashboard / KPIs de Soporte',
  '/soporte/eventos': 'Eventos del Mes',
  '/soporte/tickets': 'Tickets y Asignaciones (Pizarra / Lista)',
  '/soporte/fallas': 'Tickets y Asignaciones (Pizarra / Lista)',
  '/soporte/recurrentes': 'Tareas Recurrentes (Checklist Diario)',
  '/soporte/laboratorios': 'Laboratorios por Niveles y Mapa de PCs',
  '/soporte/multimedia': 'Dispositivos Multimedia (Experimental)',
  '/soporte/bitacoras': 'Bitácoras de Laboratorios (Captura y Estadísticas)',
  '/soporte/mantenimiento': 'Reportes a Mantenimiento Institucional',
  '/soporte/quejas': 'Quejas y Sugerencias',
};

export default function SoporteLayout() {
  const location = useLocation();
  const {
    usuario,
    esAdminSoporte,
    tasks,
    tickets,
    labs,
    eventos,
    recurrentes,
    recurrentesChecks,
    modoLocal,
    cargarDatosIniciales,
    seeding,
    cargando,
  } = useSoporte();

  const [notifications, setNotifications] = useState([]);
  const [showDropdown, setShowDropdown] = useState(false);
  const [permisoNotif, setPermisoNotif] = useState(() => getEstadoPermisoNotificacion());
  const dropdownRef = useRef(null);

  useEffect(() => {
    const handleNewNotif = (e) => {
      const hora = new Date().toLocaleTimeString('es-MX', { hour: '2-digit', minute: '2-digit' });
      setNotifications((prev) => [{ id: Date.now(), text: e.detail.text, hora, read: false }, ...prev.slice(0, 19)]);
    };
    window.addEventListener('soporte-notification', handleNewNotif);
    return () => window.removeEventListener('soporte-notification', handleNewNotif);
  }, []);

  useEffect(() => {
    const handleClickOutside = (e) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target)) {
        setShowDropdown(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const unreadCount = notifications.filter((n) => !n.read).length;
  const openTicketsCount = tickets.filter((t) => t.status !== 'DONE').length;

  const now = new Date();
  const mesActualPrefix = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
  const hoyISO = `${mesActualPrefix}-${String(now.getDate()).padStart(2, '0')}`;
  const dowHoy = now.getDay();
  const eventosMesCount = (eventos || []).filter(
    (ev) => (ev.fecha || '').startsWith(mesActualPrefix) && ev.estado !== 'Cancelado' && ev.estado !== 'Realizado'
  ).length;
  const recurrentesPendHoy = (recurrentes || []).filter((r) => {
    if (r.activa === false) return false;
    const dias = Array.isArray(r.diasSemana) && r.diasSemana.length > 0 ? r.diasSemana : [1, 2, 3, 4, 5];
    if (!dias.includes(dowHoy)) return false;
    const chk = (recurrentesChecks || []).find((c) => c.id === `${hoyISO}__${r.id}` || (c.fecha === hoyISO && c.tareaId === r.id));
    return !chk?.completada;
  }).length;

  const todoVacio = !cargando && tasks.length === 0 && tickets.length === 0 && labs.length === 0;

  const handleBellClick = () => {
    setShowDropdown((prev) => !prev);
    setPermisoNotif(getEstadoPermisoNotificacion());
    if (!showDropdown && unreadCount > 0) {
      setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
    }
  };

  const handleActivarNotif = async () => {
    const granted = await solicitarPermiso();
    setPermisoNotif(getEstadoPermisoNotificacion());
    if (granted) {
      enviarNotificacion(
        'Notificaciones activadas',
        'Recibirás alertas en PC y móvil PWA de préstamos, tickets y eventos.',
        'utjccd-test',
        { type: 'success' }
      );
    }
  };

  const handleProbarNotif = () => {
    enviarNotificacion(
      'Sistema Integral UTJ-CCD',
      'Las notificaciones en PC y móvil están funcionando correctamente.',
      'utjccd-test',
      { type: 'info', url: '/soporte' }
    );
  };

  const esServicio = usuario?.rol === 'servicio';
  const navItemsActivos = esServicio ? SERVICIO_NAV_ITEMS : NAV_ITEMS;
  const pageTitle = esServicio
    ? (location.pathname.includes('/tickets') || location.pathname.includes('/fallas')
        ? 'Mis Tickets y Asignaciones'
        : 'Mi Dashboard KPIs — Servicio Social')
    : (PAGE_TITLES[location.pathname] || 'Panel de Soporte Técnico');

  return (
    <div className="soporte-shell">
      <div className="soporte-layout">
        <aside className="soporte-sidebar">
          <div className="soporte-sidebar-header">
            <div className="soporte-logo">
              <div className="soporte-logo-icon">ST</div>
              <div>
                <div className="soporte-logo-title">SoporteUTJCCD</div>
                <div className="soporte-logo-sub">Integrado con Horarios</div>
              </div>
            </div>
          </div>

          <nav className="soporte-sidebar-nav" aria-label="Navegación de soporte técnico">
            {navItemsActivos.map((item) => {
              const Icon = item.icon;
              const badgeCount =
                item.to === '/soporte/tickets'
                  ? openTicketsCount
                  : item.to === '/soporte/recurrentes'
                    ? recurrentesPendHoy
                    : item.to === '/soporte/eventos'
                      ? eventosMesCount
                      : 0;
              return (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={item.end}
                  className={({ isActive }) => (isActive ? 'soporte-nav-item active' : 'soporte-nav-item')}
                >
                  <Icon className="soporte-nav-icon" size={18} />
                  <span>{item.label}</span>
                  {badgeCount > 0 && <span className="soporte-nav-badge">{badgeCount}</span>}
                  {badgeCount === 0 && item.badgeText && (
                    <span className="soporte-nav-badge soporte-nav-badge--exp">{item.badgeText}</span>
                  )}
                </NavLink>
              );
            })}
          </nav>

          <div className="soporte-sidebar-footer">
            <span className="soporte-role-pill">
              Rol: {usuario?.rol === 'superadmin' ? 'Superusuario' : usuario?.rol === 'admin' ? 'Superior / Admin' : usuario?.rol || 'Soporte'}
            </span>
          </div>
        </aside>

        <div className="soporte-main-wrapper">
          <header className="soporte-top-header">
            <div className="soporte-header-left">
              <h2 className="soporte-header-title">{pageTitle}</h2>
              {modoLocal && (
                <span className="soporte-local-badge" title="Usando respaldo local hasta desplegar reglas de Firestore">
                  <WifiOff size={13} /> Modo local
                </span>
              )}
            </div>

            <div className="soporte-header-actions">
              {esAdminSoporte && todoVacio && (
                <button
                  type="button"
                  className="btn btn-outline"
                  onClick={cargarDatosIniciales}
                  disabled={seeding}
                  title="Cargar laboratorios, tareas y tickets base en Firestore"
                >
                  <Database size={16} />
                  {seeding ? 'Cargando...' : 'Cargar datos base'}
                </button>
              )}

              <div style={{ position: 'relative' }} ref={dropdownRef}>
                <button
                  type="button"
                  className="btn btn-outline"
                  style={{ padding: '0.45rem', position: 'relative' }}
                  onClick={handleBellClick}
                  title="Notificaciones de soporte"
                >
                  {permisoNotif === 'granted' ? <BellRing size={18} /> : <Bell size={18} />}
                  {unreadCount > 0 && <span className="soporte-notif-dot" />}
                </button>

                {showDropdown && (
                  <div className="soporte-notif-dropdown">
                    <div className="soporte-notif-head">
                      <h4>Notificaciones</h4>
                      {notifications.length > 0 && (
                        <button
                          type="button"
                          className="soporte-notif-clear"
                          onClick={() => setNotifications([])}
                        >
                          Limpiar
                        </button>
                      )}
                    </div>

                    <div className="soporte-notif-perm">
                      <span>
                        Alertas PC / Móvil:{' '}
                        <strong>
                          {permisoNotif === 'granted'
                            ? 'Activas'
                            : permisoNotif === 'denied'
                              ? 'Bloqueadas'
                              : 'Sin activar'}
                        </strong>
                      </span>
                      {permisoNotif === 'granted' ? (
                        <button type="button" className="soporte-notif-action" onClick={handleProbarNotif}>
                          Probar
                        </button>
                      ) : permisoNotif !== 'denied' ? (
                        <button type="button" className="soporte-notif-action" onClick={handleActivarNotif}>
                          Activar
                        </button>
                      ) : null}
                    </div>

                    {notifications.length === 0 ? (
                      <p className="soporte-notif-empty">No hay notificaciones recientes.</p>
                    ) : (
                      <ul className="soporte-notif-list">
                        {notifications.map((n) => (
                          <li key={n.id} className={n.read ? '' : 'unread'}>
                            <span>{n.text}</span>
                            {n.hora && <small>{n.hora}</small>}
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                )}
              </div>
            </div>
          </header>

          <div className="soporte-main-content">
            <Outlet />
          </div>
        </div>
      </div>

      <Toast />
    </div>
  );
}
