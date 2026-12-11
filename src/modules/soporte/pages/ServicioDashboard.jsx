import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  PieChart,
  Pie,
  Cell,
  ResponsiveContainer,
  Tooltip,
  Legend,
} from 'recharts';
import {
  CheckSquare,
  Clock,
  Eye,
  Pin,
  Projector,
  Search,
  CheckCircle2,
  AlertCircle,
} from 'lucide-react';
import { useSoporte } from '../SoporteContext';

const COLORS = ['#ab79d6', '#00bbcb', '#62cb5c', '#dedf40', '#d367c1'];

const DIAS_SEMANA = ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado'];

export default function ServicioDashboard() {
  const navigate = useNavigate();
  const { usuario, tasks, tickets, prestamosLista } = useSoporte();

  const [filtroPrestamos, setFiltroPrestamos] = useState('activos'); // 'activos' | 'todos'
  const [busquedaPrestamo, setBusquedaPrestamo] = useState('');

  const userNameLower = (usuario?.nombre || '').trim().toLowerCase();
  const firstName = userNameLower.split(/\s+/)[0] || '';
  const userEmailLower = (usuario?.email || '').trim().toLowerCase();

  // Unifica SOLO los tickets y tareas asignados a este usuario de Servicio Social
  const misItems = useMemo(() => {
    const ticketIds = new Set(tickets.map((tk) => tk.id));
    const linkedTaskIds = new Set(tickets.map((tk) => tk.linkedTaskId).filter(Boolean));

    const fromTickets = tickets.map((tk) => ({
      id: tk.id,
      titulo: tk.title,
      categoria: tk.category || 'General',
      assignee: (tk.assignee || '').toLowerCase(),
      correo: (tk.reportadoPorEmail || '').toLowerCase(),
      status: tk.status || 'TODO',
    }));

    const fromTasks = tasks
      .filter((t) => !linkedTaskIds.has(t.id) && !(t.linkedTicketId && ticketIds.has(t.linkedTicketId)))
      .map((t) => {
        const s = String(t.estatus || '').toLowerCase();
        const status = s === 'concluido' ? 'DONE' : s === 'en proceso' ? 'IN_PROGRESS' : s === 'por validar' ? 'REVIEW' : 'TODO';
        return {
          id: `t-${t.id}`,
          titulo: t.descripcion,
          categoria: t.categoria || 'General',
          assignee: (t.laboratorista || '').toLowerCase(),
          correo: (t.correo || t.creadoPorEmail || '').toLowerCase(),
          status,
        };
      });

    return [...fromTickets, ...fromTasks].filter((it) => {
      const matchName = Boolean(firstName && it.assignee.includes(firstName));
      const matchEmail = Boolean(userEmailLower && it.correo === userEmailLower && !it.assignee);
      return matchName || matchEmail;
    });
  }, [tasks, tickets, firstName, userEmailLower]);

  const myKPIs = useMemo(() => ({
    total: misItems.length,
    pendientes: misItems.filter((i) => i.status === 'TODO').length,
    enProceso: misItems.filter((i) => i.status === 'IN_PROGRESS' || i.status === 'REVIEW').length,
    concluidos: misItems.filter((i) => i.status === 'DONE').length,
  }), [misItems]);

  const chartByCategory = useMemo(() => {
    const map = {};
    misItems.forEach((it) => {
      const key = it.categoria || 'General';
      map[key] = (map[key] || 0) + 1;
    });
    return Object.entries(map).map(([name, value]) => ({ name, value }));
  }, [misItems]);

  // Gestión de Préstamos — SOLO VISUALIZACIÓN para Servicio Social
  const hoyNombre = DIAS_SEMANA[new Date().getDay()];
  const hoyISO = new Date().toISOString().split('T')[0];

  const prestamosVisibles = useMemo(() => {
    const q = busquedaPrestamo.trim().toLowerCase();
    return (prestamosLista || [])
      .filter((p) => {
        const estadoAp = p.estadoAprobacion || 'aprobado';
        if (estadoAp === 'rechazado') return false;
        const devuelto = Boolean(p.devuelto || p.estado === 'devuelto' || p.estatus === 'devuelto');
        if (filtroPrestamos === 'activos' && devuelto) return false;
        if (!q) return true;
        return [p.maestro, p.aula, p.material, p.dia, p.tipo, p.notas].some((v) =>
          String(v || '').toLowerCase().includes(q)
        );
      })
      .sort((a, b) => (a.horaInicio || '').localeCompare(b.horaInicio || ''));
  }, [prestamosLista, filtroPrestamos, busquedaPrestamo]);

  const prestamosHoyCount = useMemo(
    () =>
      (prestamosLista || []).filter((p) => {
        const estadoAp = p.estadoAprobacion || 'aprobado';
        if (estadoAp === 'rechazado') return false;
        const devuelto = Boolean(p.devuelto || p.estado === 'devuelto' || p.estatus === 'devuelto');
        if (devuelto) return false;
        if (p.tipo === 'fijo') return p.dia === hoyNombre;
        return p.fecha === hoyISO || p.dia === hoyNombre;
      }).length,
    [prestamosLista, hoyNombre, hoyISO]
  );

  return (
    <div className="dashboard-container">
      <div className="page-actions">
        <div>
          <h2 className="page-header">Mi Dashboard KPIs — Servicio Social</h2>
          <p style={{ margin: '0.2rem 0 0', fontSize: '0.84rem', color: 'var(--sp-text-secondary)' }}>
            Resumen individual de tus tickets asignados y consulta en vivo de préstamos de equipo ({usuario?.nombre || usuario?.email}).
          </p>
        </div>

        <div className="action-buttons">
          <button type="button" className="btn btn-primary" onClick={() => navigate('/soporte/tickets')}>
            <CheckSquare size={16} />
            Ir a mis Tickets y Asignaciones
          </button>
        </div>
      </div>

      {/* KPIs Exclusivos Individuales */}
      <div className="kpi-grid">
        <div className="kpi-card card">
          <h3>Mis Tickets / Tareas</h3>
          <div className="kpi-value">{myKPIs.total}</div>
          <div className="kpi-sub">Asignados a tu cuenta</div>
        </div>
        <div className="kpi-card card kpi-yellow">
          <h3>Pendientes</h3>
          <div className="kpi-value">{myKPIs.pendientes}</div>
          <div className="kpi-sub">Por iniciar</div>
        </div>
        <div className="kpi-card card kpi-blue">
          <h3>En Proceso / Revisión</h3>
          <div className="kpi-value">{myKPIs.enProceso}</div>
          <div className="kpi-sub">En seguimiento activo</div>
        </div>
        <div className="kpi-card card kpi-green">
          <h3>Concluidos</h3>
          <div className="kpi-value">{myKPIs.concluidos}</div>
          <div className="kpi-sub">Actividades completadas</div>
        </div>
      </div>

      {/* Gráfica individual */}
      <div className="chart-card card">
        <h3>Mis Actividades por Categoría</h3>
        <div className="chart-wrapper" style={{ height: '240px' }}>
          {chartByCategory.length === 0 ? (
            <p style={{ color: 'var(--sp-text-secondary)', fontSize: '0.86rem' }}>
              Aún no tienes tickets o tareas asignadas.
            </p>
          ) : (
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={chartByCategory}
                  cx="50%"
                  cy="50%"
                  outerRadius={85}
                  dataKey="value"
                  label={({ name, percent }) => `${name} ${(percent * 100).toFixed(0)}%`}
                >
                  {chartByCategory.map((entry, index) => (
                    <Cell key={`srv-cell-${entry.name}`} fill={COLORS[index % COLORS.length]} />
                  ))}
                </Pie>
                <Tooltip />
                <Legend />
              </PieChart>
            </ResponsiveContainer>
          )}
        </div>
      </div>

      {/* Gestión de Préstamos (SOLO VISUALIZACIÓN) */}
      <div className="card" style={{ padding: 0, overflow: 'hidden' }}>
        <div
          style={{
            padding: '1rem 1.2rem',
            borderBottom: '1px solid var(--sp-border-color)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '0.85rem',
            flexWrap: 'wrap',
          }}
        >
          <div>
            <h3 style={{ margin: 0, fontSize: '1rem', display: 'inline-flex', alignItems: 'center', gap: '0.45rem' }}>
              <Projector size={18} style={{ color: 'var(--mc-blue)' }} />
              Gestión de Préstamos de Equipo
              <span className="mm-exp-pill">
                <Eye size={11} /> Solo visualización
              </span>
            </h3>
            <p style={{ margin: '0.2rem 0 0', fontSize: '0.79rem', color: 'var(--sp-text-secondary)' }}>
              {prestamosHoyCount} préstamo(s) programado(s) para hoy ({hoyNombre}). Consulta de entregas y devoluciones sin edición.
            </p>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
            <div className="rec-subtabs" role="tablist">
              <button
                type="button"
                className={filtroPrestamos === 'activos' ? 'active' : ''}
                onClick={() => setFiltroPrestamos('activos')}
              >
                Activos / Pendientes
              </button>
              <button
                type="button"
                className={filtroPrestamos === 'todos' ? 'active' : ''}
                onClick={() => setFiltroPrestamos('todos')}
              >
                Historial completo
              </button>
            </div>

            <div className="search-bar" style={{ minWidth: '210px' }}>
              <Search size={15} className="search-icon" />
              <input
                type="text"
                className="form-input"
                placeholder="Buscar maestro, aula o equipo..."
                value={busquedaPrestamo}
                onChange={(e) => setBusquedaPrestamo(e.target.value)}
              />
            </div>
          </div>
        </div>

        <div className="table-container" style={{ border: 'none', borderRadius: 0 }}>
          <table>
            <thead>
              <tr>
                <th>Tipo</th>
                <th>Día / Fecha</th>
                <th>Horario</th>
                <th>Aula / Lab</th>
                <th>Solicitante / Maestro</th>
                <th>Equipo / Material</th>
                <th>Estatus</th>
              </tr>
            </thead>
            <tbody>
              {prestamosVisibles.length === 0 ? (
                <tr>
                  <td colSpan={7} style={{ textAlign: 'center', padding: '2rem', color: 'var(--sp-text-secondary)' }}>
                    No hay préstamos para mostrar con el filtro actual.
                  </td>
                </tr>
              ) : (
                prestamosVisibles.map((p) => {
                  const devuelto = Boolean(p.devuelto || p.estado === 'devuelto' || p.estatus === 'devuelto');
                  const pendienteAprob = (p.estadoAprobacion || 'aprobado') === 'pendiente';
                  return (
                    <tr key={p.id}>
                      <td>
                        <span className={`badge ${p.tipo === 'fijo' ? 'badge-proceso' : 'badge-media'}`}>
                          {p.tipo === 'fijo' ? <Pin size={11} /> : <Clock size={11} />}
                          {' '}{p.tipo === 'fijo' ? 'Fijo' : 'Temporal'}
                        </span>
                      </td>
                      <td>{p.tipo === 'fijo' ? (p.dia || '—') : (p.fecha || p.dia || '—')}</td>
                      <td style={{ whiteSpace: 'nowrap' }}>{p.horaInicio} – {p.horaFin}</td>
                      <td className="font-medium">{p.aula || '—'}</td>
                      <td>{p.maestro || p.solicitadoPorNombre || '—'}</td>
                      <td className="font-medium">{p.material || '—'}</td>
                      <td>
                        {devuelto ? (
                          <span className="badge badge-concluido">
                            <CheckCircle2 size={11} /> Devuelto
                          </span>
                        ) : pendienteAprob ? (
                          <span className="badge badge-pendiente">
                            <AlertCircle size={11} /> Pendiente aprobación
                          </span>
                        ) : (
                          <span className="badge badge-proceso">Activo / Aprobado</span>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
