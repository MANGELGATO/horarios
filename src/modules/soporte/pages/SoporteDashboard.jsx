import { useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  PieChart,
  Pie,
  Cell,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  Legend,
} from 'recharts';
import { CalendarDays, Download, Database, AlertTriangle, Monitor, Projector, DoorOpen, Repeat } from 'lucide-react';
import html2pdf from 'html2pdf.js';
import { useSoporte } from '../SoporteContext';
import { toast } from '../components/Toast';

const COLORS = ['#ab79d6', '#d367c1', '#00bbcb', '#62cb5c', '#dedf40', '#fb7185'];

export default function SoporteDashboard() {
  const navigate = useNavigate();
  const {
    usuario,
    esAdminSoporte,
    esSuperiorSoporte,
    tasks,
    tickets,
    labs,
    mantenimiento,
    eventos,
    recurrentes,
    recurrentesChecks,
    prestamosActivos,
    ocupacion,
    cargarDatosIniciales,
    seeding,
    cargando,
  } = useSoporte();

  const eventosMesCount = useMemo(() => {
    const now = new Date();
    const pref = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
    return (eventos || []).filter(
      (ev) => (ev.fecha || '').startsWith(pref) && ev.estado !== 'Cancelado'
    ).length;
  }, [eventos]);

  const rutinasHoyStats = useMemo(() => {
    const now = new Date();
    const hoyISO = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
    const dow = now.getDay();
    const aplicables = (recurrentes || []).filter((r) => {
      if (r.activa === false) return false;
      const dias = Array.isArray(r.diasSemana) && r.diasSemana.length > 0 ? r.diasSemana : [1, 2, 3, 4, 5];
      return dias.includes(dow);
    });
    const hechas = aplicables.filter((r) => {
      const chk = (recurrentesChecks || []).find((c) => c.id === `${hoyISO}__${r.id}` || (c.fecha === hoyISO && c.tareaId === r.id));
      return Boolean(chk?.completada);
    }).length;
    return { hechas, total: aplicables.length };
  }, [recurrentes, recurrentesChecks]);

  const firstName = (usuario?.nombre || '').trim().split(/\s+/)[0]?.toLowerCase() || '';

  const myTasks = useMemo(() => {
    if (!usuario) return [];
    return tasks.filter((t) => {
      if (t.correo && usuario.email && t.correo.toLowerCase() === usuario.email.toLowerCase()) {
        return true;
      }
      if (firstName && (t.laboratorista || '').toLowerCase().includes(firstName)) {
        return true;
      }
      return false;
    });
  }, [tasks, usuario, firstName]);

  const getKPIs = (list) => ({
    total: list.length,
    inProcess: list.filter((t) => t.estatus === 'En proceso').length,
    pending: list.filter((t) => t.estatus === 'Pendiente').length,
    completed: list.filter((t) => t.estatus === 'Concluido').length,
  });

  const generalKPIs = useMemo(() => getKPIs(tasks), [tasks]);
  const myKPIs = useMemo(() => getKPIs(myTasks), [myTasks]);

  const ticketsAbiertos = useMemo(
    () => tickets.filter((t) => t.status !== 'DONE').length,
    [tickets]
  );

  const pcsStats = useMemo(() => {
    let total = 0;
    let incidencias = 0;
    labs.forEach((lab) => {
      (lab.pcs || []).forEach((pc) => {
        total += 1;
        if (pc.estado === 'Con falla' || pc.estado === 'Fuera de servicio') {
          incidencias += 1;
        }
      });
    });
    return { total, incidencias };
  }, [labs]);

  const mantPendientes = useMemo(
    () => mantenimiento.filter((m) => m.estatus !== 'Atendido' && m.estatus !== 'Concluido').length,
    [mantenimiento]
  );

  const chartByCategory = useMemo(() => {
    const sourceList = esSuperiorSoporte ? tasks : myTasks;
    const map = {};
    sourceList.forEach((t) => {
      const key = (t.categoria || 'Sin categoría').trim();
      map[key] = (map[key] || 0) + 1;
    });
    return Object.entries(map).map(([name, value]) => ({ name, value }));
  }, [tasks, myTasks, esSuperiorSoporte]);

  const chartByAssignee = useMemo(() => {
    const map = {};
    tasks.forEach((t) => {
      const key = (t.laboratorista || 'Sin asignar').trim();
      if (!map[key]) map[key] = { name: key, Pendiente: 0, Proceso: 0, Concluido: 0 };
      if (t.estatus === 'Concluido') map[key].Concluido += 1;
      else if (t.estatus === 'En proceso') map[key].Proceso += 1;
      else map[key].Pendiente += 1;
    });
    return Object.values(map);
  }, [tasks]);

  const handleDownloadPDF = () => {
    toast('Generando reporte PDF, por favor espera...', 'info');
    const element = document.getElementById('soporte-dashboard-content');
    if (!element) return;

    const opt = {
      margin: 0.4,
      filename: `reporte-soporte-kpis-${new Date().toISOString().slice(0, 10)}.pdf`,
      image: { type: 'jpeg', quality: 0.96 },
      html2canvas: { scale: 2 },
      jsPDF: { unit: 'in', format: 'letter', orientation: 'landscape' },
    };

    html2pdf()
      .set(opt)
      .from(element)
      .save()
      .then(() => toast('Reporte PDF descargado con éxito', 'success'))
      .catch(() => toast('Error al generar el PDF', 'error'));
  };

  const sinDatos = !cargando && tasks.length === 0 && tickets.length === 0 && labs.length === 0;

  return (
    <div className="dashboard-container" id="soporte-dashboard-content">
      <div className="page-actions">
        <div>
          <h2 className="page-header">Resumen de Actividades (KPIs)</h2>
          <p style={{ margin: '0.2rem 0 0', fontSize: '0.84rem', color: 'var(--sp-text-secondary)' }}>
            Indicadores de soporte técnico en tiempo real integrados con Horarios UTJ CCD.
          </p>
        </div>

        <div className="action-buttons" data-html2canvas-ignore="true">
          <button
            type="button"
            className="btn btn-outline"
            onClick={() => navigate('/soporte/recurrentes')}
          >
            <Repeat size={16} style={{ color: 'var(--mc-green)' }} />
            Rutinas de hoy ({rutinasHoyStats.hechas}/{rutinasHoyStats.total})
          </button>
          <button
            type="button"
            className="btn btn-outline"
            onClick={() => navigate('/soporte/eventos')}
          >
            <CalendarDays size={16} style={{ color: 'var(--mc-primary)' }} />
            Eventos del mes ({eventosMesCount})
          </button>
          {esAdminSoporte && sinDatos && (
            <button
              type="button"
              className="btn btn-outline"
              onClick={cargarDatosIniciales}
              disabled={seeding}
            >
              <Database size={16} />
              {seeding ? 'Cargando...' : 'Cargar datos base'}
            </button>
          )}
          {esAdminSoporte && (
            <button type="button" className="btn btn-primary" onClick={handleDownloadPDF}>
              <Download size={16} />
              Generar Reporte PDF
            </button>
          )}
        </div>
      </div>

      {/* Pulso Operativo Integrado (Soporte + Horarios) */}
      <div>
        <h3 style={{ margin: '0 0 0.75rem', fontSize: '0.95rem', color: 'var(--sp-text-secondary)' }}>
          Pulso Operativo en Vivo (Soporte + Horarios)
        </h3>
        <div className="kpi-grid">
          <div className="kpi-card card kpi-red">
            <h3 style={{ display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
              <AlertTriangle size={14} /> Tickets Abiertos
            </h3>
            <div className="kpi-value">{ticketsAbiertos}</div>
            <div className="kpi-sub">{tickets.length} tickets totales · {mantPendientes} mant. ext.</div>
          </div>

          <div className="kpi-card card kpi-yellow">
            <h3 style={{ display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
              <Monitor size={14} /> PCs con Incidencia
            </h3>
            <div className="kpi-value">{pcsStats.incidencias}</div>
            <div className="kpi-sub">de {pcsStats.total} PCs en {labs.length} labs</div>
          </div>

          <div className="kpi-card card kpi-blue">
            <h3 style={{ display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
              <DoorOpen size={14} /> Salones Ocupados Ahora
            </h3>
            <div className="kpi-value">{ocupacion?.ocupados?.length ?? 0}</div>
            <div className="kpi-sub">
              {(ocupacion?.todosSalones?.length ?? 0) - (ocupacion?.ocupados?.length ?? 0)} salones libres ahora
            </div>
          </div>

          <div className="kpi-card card kpi-green">
            <h3 style={{ display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
              <Projector size={14} /> Préstamos Activos
            </h3>
            <div className="kpi-value">{prestamosActivos}</div>
            <div className="kpi-sub">Proyectores / equipo en uso</div>
          </div>
        </div>
      </div>

      {/* Progreso General de Tareas (oculto para agentes operativos) */}
      {esSuperiorSoporte && (
        <div>
          <h3 style={{ margin: '0 0 0.75rem', fontSize: '0.95rem', color: 'var(--sp-text-secondary)' }}>
            Progreso General de Asignaciones
          </h3>
          <div className="kpi-grid">
            <div className="kpi-card card">
              <h3>Tareas Registradas</h3>
              <div className="kpi-value">{generalKPIs.total}</div>
            </div>
            <div className="kpi-card card kpi-blue">
              <h3>En Proceso</h3>
              <div className="kpi-value">{generalKPIs.inProcess}</div>
            </div>
            <div className="kpi-card card kpi-yellow">
              <h3>Pendientes / Espera</h3>
              <div className="kpi-value">{generalKPIs.pending}</div>
            </div>
            <div className="kpi-card card kpi-green">
              <h3>Tareas Concluidas</h3>
              <div className="kpi-value">{generalKPIs.completed}</div>
            </div>
          </div>
        </div>
      )}

      {/* Progreso Individual */}
      <div>
        <h3 style={{ margin: '0 0 0.75rem', fontSize: '0.95rem', color: 'var(--sp-text-secondary)' }}>
          Mi Progreso Individual ({usuario?.nombre || usuario?.email})
        </h3>
        <div className="kpi-grid">
          <div className="kpi-card card">
            <h3>Mis Tareas</h3>
            <div className="kpi-value">{myKPIs.total}</div>
          </div>
          <div className="kpi-card card kpi-blue">
            <h3>En Proceso</h3>
            <div className="kpi-value">{myKPIs.inProcess}</div>
          </div>
          <div className="kpi-card card kpi-yellow">
            <h3>Pendientes</h3>
            <div className="kpi-value">{myKPIs.pending}</div>
          </div>
          <div className="kpi-card card kpi-green">
            <h3>Concluidas</h3>
            <div className="kpi-value">{myKPIs.completed}</div>
          </div>
        </div>
      </div>

      {/* Gráficas */}
      <div className="charts-container">
        <div className="chart-card card">
          <h3>{esSuperiorSoporte ? 'Distribución de Tareas por Categoría' : 'Mis Tareas por Categoría'}</h3>
          <div className="chart-wrapper">
            {chartByCategory.length === 0 ? (
              <p style={{ color: 'var(--sp-text-secondary)', fontSize: '0.86rem' }}>
                Sin tareas registradas aún.
              </p>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={chartByCategory}
                    cx="50%"
                    cy="50%"
                    outerRadius={105}
                    dataKey="value"
                    label={({ name, percent }) => `${name} ${(percent * 100).toFixed(0)}%`}
                  >
                    {chartByCategory.map((entry, index) => (
                      <Cell key={`cell-${entry.name}`} fill={COLORS[index % COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip />
                  <Legend />
                </PieChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>

        {esSuperiorSoporte && (
          <div className="chart-card card">
            <h3>Carga de Trabajo por Responsable</h3>
            <div className="chart-wrapper">
              {chartByAssignee.length === 0 ? (
                <p style={{ color: 'var(--sp-text-secondary)', fontSize: '0.86rem' }}>
                  Sin asignaciones registradas aún.
                </p>
              ) : (
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={chartByAssignee} margin={{ top: 10, right: 16, left: -10, bottom: 5 }}>
                    <CartesianGrid strokeDasharray="3 3" opacity={0.25} />
                    <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                    <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                    <Tooltip />
                    <Legend />
                    <Bar dataKey="Pendiente" stackId="a" fill="#dedf40" />
                    <Bar dataKey="Proceso" stackId="a" fill="#00bbcb" />
                    <Bar dataKey="Concluido" stackId="a" fill="#62cb5c" />
                  </BarChart>
                </ResponsiveContainer>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
