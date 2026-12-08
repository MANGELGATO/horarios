import { useState, useEffect, useRef, useMemo } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Plus, X, Zap, MoveRight, Clock, QrCode, Monitor, CheckCircle2, AlertTriangle } from 'lucide-react';
import { useSoporte } from '../SoporteContext';
import { getEstadoSalonEnHorarios } from '../utils/horariosSync';
import { obtenerSiguienteTecnicoEquitativo } from '../data/seedData';
import QrPcScanner from '../components/QrPcScanner';
import { toast } from '../components/Toast';
import { appConfirm } from '../../../utils/dialog';

const taskStatusToTicket = (estatus = 'Pendiente') => {
  const s = String(estatus).toLowerCase();
  if (s === 'concluido') return 'DONE';
  if (s === 'en proceso') return 'IN_PROGRESS';
  return 'TODO';
};

const ticketStatusToTask = (status = 'TODO') => {
  if (status === 'DONE') return 'Concluido';
  if (status === 'IN_PROGRESS') return 'En proceso';
  return 'Pendiente';
};

const FALLAS_RAPIDAS_PC = [
  { label: 'No enciende', category: 'Hardware' },
  { label: 'Sin señal de monitor', category: 'Hardware' },
  { label: 'Sin internet / Red', category: 'Redes' },
  { label: 'Teclado o mouse dañado', category: 'Hardware' },
  { label: 'Pantalla azul / Lenta', category: 'Software' },
  { label: 'Falta software / licencia', category: 'Software' },
];

export default function Tickets() {
  const {
    esAdminSoporte,
    tasks,
    tickets,
    labs,
    horariosDinamicos,
    simulacion,
    salonesHorarios,
    equipoSoporte,
    crearTicket,
    actualizarTicket,
    eliminarTicket,
    actualizarTarea,
    eliminarTarea,
    guardarLab,
  } = useSoporte();

  const [searchParams, setSearchParams] = useSearchParams();
  const hasPrefillParams = Boolean(searchParams.get('aula') || searchParams.get('pc'));

  const [showForm, setShowForm] = useState(hasPrefillParams);
  const [showQrScanner, setShowQrScanner] = useState(false);
  const [pcVinculada, setPcVinculada] = useState(null);
  const [marcarPcConFalla, setMarcarPcConFalla] = useState(true);
  const [draggedTicket, setDraggedTicket] = useState(null);
  const [saving, setSaving] = useState(false);
  const descInputRef = useRef(null);

  const [formData, setFormData] = useState(() => {
    const aulaParam = searchParams.get('aula');
    const pcParam = searchParams.get('pc');
    const materiaParam = searchParams.get('materia');
    const profesorParam = searchParams.get('profesor');

    if (aulaParam || pcParam) {
      const descParts = [];
      if (aulaParam) descParts.push(`Ubicación: ${aulaParam}.`);
      if (pcParam) descParts.push(`Equipo: ${pcParam}.`);
      if (materiaParam) descParts.push(`Clase actual: ${materiaParam}.`);
      if (profesorParam) descParts.push(`Docente: ${profesorParam}.`);

      return {
        title: pcParam ? `Falla en ${pcParam} (${aulaParam || 'Lab'})` : `Falla reportada en ${aulaParam}`,
        aula: aulaParam || '',
        description: descParts.join(' '),
        category: 'Hardware',
        assignee: '',
      };
    }

    return {
      title: '',
      aula: '',
      description: '',
      category: 'Hardware',
      assignee: '',
    };
  });

  useEffect(() => {
    if (hasPrefillParams) {
      setSearchParams({}, { replace: true });
    }
  }, [hasPrefillParams, setSearchParams]);

  const handleQrDetected = ({ lab, pc }) => {
    setShowQrScanner(false);
    setShowForm(true);
    setMarcarPcConFalla(true);
    setPcVinculada({
      labId: lab.id,
      labNombre: lab.nombre,
      labCodigo: lab.codigo,
      pcId: pc.id,
      etiqueta: pc.etiqueta,
      qrNumero: pc.qrNumero,
      marcaModelo: pc.marcaModelo || '',
      ip: pc.ip || '',
      estadoActual: pc.estado || 'Operativa',
    });

    setFormData((prev) => ({
      ...prev,
      title: `Falla en ${pc.etiqueta} (${lab.nombre})`,
      aula: lab.codigo || lab.nombre,
      category: prev.category || 'Hardware',
    }));

    toast(`PC detectada: ${pc.etiqueta} (${lab.nombre}). Solo describe la falla.`, 'success');

    setTimeout(() => {
      descInputRef.current?.focus();
    }, 80);
  };

  const handleFallaRapida = (item) => {
    setFormData((prev) => {
      const baseTitle = pcVinculada
        ? `${item.label} — ${pcVinculada.etiqueta} (${pcVinculada.labNombre})`
        : prev.title || item.label;
      const descActual = prev.description.trim();
      const nextDesc = descActual
        ? (descActual.toLowerCase().includes(item.label.toLowerCase()) ? descActual : `${descActual}. ${item.label}`)
        : `${item.label}.`;
      return {
        ...prev,
        title: baseTitle,
        category: item.category,
        description: nextDesc,
      };
    });
    descInputRef.current?.focus();
  };

  // Unifica tickets + tareas asignadas que aún no tengan ticket espejo
  const ticketsUnificados = useMemo(() => {
    const ticketIds = new Set(tickets.map((tk) => tk.id));
    const linkedTaskIds = new Set(tickets.map((tk) => tk.linkedTaskId).filter(Boolean));

    const fromTickets = tickets.map((tk) => ({
      ...tk,
      _source: 'ticket',
    }));

    const fromUnlinkedTasks = tasks
      .filter((t) => !linkedTaskIds.has(t.id) && !(t.linkedTicketId && ticketIds.has(t.linkedTicketId)))
      .map((t) => ({
        id: `task-${t.id}`,
        _taskId: t.id,
        _source: 'tarea',
        folio: t.folio,
        title: t.descripcion || `Tarea #${t.folio || ''}`,
        description: t.observaciones || t.queSeRealizo || `Entrega: ${t.entrega || 'Por definir'}`,
        aula: t.aula || '',
        category: t.categoria || 'General',
        assignee: t.laboratorista === 'Sin asignar' ? '' : (t.laboratorista || ''),
        status: taskStatusToTicket(t.estatus),
        origen: 'asignacion',
      }));

    return [...fromTickets, ...fromUnlinkedTasks];
  }, [tickets, tasks]);

  const handleDragStart = (e, ticket) => {
    setDraggedTicket(ticket);
    e.dataTransfer.effectAllowed = 'move';
  };

  const handleDragOver = (e) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
  };

  const handleDrop = async (e, status) => {
    e.preventDefault();
    if (!draggedTicket) return;
    if (draggedTicket.status !== status) {
      try {
        if (draggedTicket._source === 'tarea') {
          await actualizarTarea(draggedTicket._taskId, { estatus: ticketStatusToTask(status) });
        } else {
          await actualizarTicket(draggedTicket.id, { status });
        }
      } catch {
        toast('Error al mover el ticket', 'error');
      }
    }
    setDraggedTicket(null);
  };

  const autoAssignAll = async () => {
    const sinAsignar = ticketsUnificados.filter((t) => !t.assignee && t.status !== 'DONE');
    if (sinAsignar.length === 0) {
      toast('Todos los tickets activos ya tienen responsable', 'info');
      return;
    }
    try {
      const cargaLote = {};
      const asignaciones = sinAsignar.map((t) => {
        const elegido = obtenerSiguienteTecnicoEquitativo(equipoSoporte, ticketsUnificados, cargaLote);
        cargaLote[elegido] = (cargaLote[elegido] || 0) + 1;
        return { ticket: t, assignee: elegido };
      });
      await Promise.all(
        asignaciones.map(({ ticket, assignee }) =>
          ticket._source === 'tarea'
            ? actualizarTarea(ticket._taskId, { laboratorista: assignee })
            : actualizarTicket(ticket.id, { assignee })
        )
      );
      toast(`${sinAsignar.length} ticket(s) repartidos equitativamente (habilidad General)`, 'success');
    } catch {
      toast('Error en asignación automática', 'error');
    }
  };

  const handleAutoAssignSingle = async (ticket) => {
    const suggested = obtenerSiguienteTecnicoEquitativo(equipoSoporte, ticketsUnificados);
    try {
      if (ticket._source === 'tarea') {
        await actualizarTarea(ticket._taskId, { laboratorista: suggested });
      } else {
        await actualizarTicket(ticket.id, { assignee: suggested });
      }
      toast(`Asignado equitativamente a ${suggested} (menor carga)`, 'success');
    } catch {
      toast('Error al asignar ticket', 'error');
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      const descLimpia = formData.description.trim();
      const ticketPayload = {
        title: formData.title.trim(),
        aula: formData.aula.trim(),
        description: pcVinculada
          ? `[${pcVinculada.etiqueta} · ${pcVinculada.qrNumero}] ${descLimpia}`
          : descLimpia,
        category: formData.category,
        assignee: formData.assignee,
        status: 'TODO',
      };

      if (pcVinculada) {
        ticketPayload.labId = pcVinculada.labId;
        ticketPayload.pcId = pcVinculada.pcId;
        ticketPayload.pcEtiqueta = pcVinculada.etiqueta;
        ticketPayload.pcQrNumero = pcVinculada.qrNumero;
      }

      await crearTicket(ticketPayload);

      let pcMarcada = false;
      if (pcVinculada && marcarPcConFalla) {
        const labActual = labs.find((l) => l.id === pcVinculada.labId);
        if (labActual) {
          const fechaHoy = new Date().toLocaleDateString('es-MX');
          const pcsActualizadas = (labActual.pcs || []).map((pc) => {
            if (pc.id !== pcVinculada.pcId) return pc;
            const notaNueva = `[${fechaHoy}] Falla reportada: ${descLimpia}`;
            return {
              ...pc,
              estado: 'Con falla',
              observaciones: pc.observaciones ? `${notaNueva}\n${pc.observaciones}` : notaNueva,
            };
          });
          await guardarLab({ ...labActual, pcs: pcsActualizadas });
          pcMarcada = true;
        }
      }

      setFormData({ title: '', aula: '', description: '', category: 'Hardware', assignee: '' });
      setPcVinculada(null);
      setShowForm(false);

      if (pcMarcada) {
        toast(`Ticket creado y ${pcVinculada.etiqueta} marcada automáticamente como "Con falla"`, 'success');
      } else {
        toast('Ticket creado exitosamente', 'success');
      }
    } catch {
      toast('No se pudo crear el ticket', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteTicket = async (ticket) => {
    const ok = await appConfirm({
      title: ticket._source === 'tarea' ? 'Eliminar asignación' : 'Eliminar ticket',
      message: `¿Seguro que deseas eliminar "${ticket.title}"?`,
      confirmText: 'Sí, eliminar',
      variant: 'danger',
    });
    if (!ok) return;
    try {
      if (ticket._source === 'tarea') {
        await eliminarTarea(ticket._taskId);
      } else {
        await eliminarTicket(ticket.id);
      }
      toast('Registro eliminado', 'info');
    } catch {
      toast('No se pudo eliminar el registro', 'error');
    }
  };

  const handleAdvance = async (ticket) => {
    const nextStatus = ticket.status === 'TODO' ? 'IN_PROGRESS' : 'DONE';
    try {
      if (ticket._source === 'tarea') {
        await actualizarTarea(ticket._taskId, { estatus: ticketStatusToTask(nextStatus) });
      } else {
        await actualizarTicket(ticket.id, { status: nextStatus });
      }
    } catch {
      toast('Error al avanzar el ticket', 'error');
    }
  };

  const renderColumn = (status, title) => {
    const columnTickets = ticketsUnificados.filter((t) => t.status === status);

    return (
      <div
        className="kanban-column"
        onDragOver={handleDragOver}
        onDrop={(e) => handleDrop(e, status)}
      >
        <div className="column-header">
          <h3>{title}</h3>
          <span className="ticket-count">{columnTickets.length}</span>
        </div>

        <div className="tickets-list">
          {columnTickets.map((ticket, idx) => {
            const colorIdx = ((Number(ticket.folio) || idx + 1) % 4) + 1;
            const estadoAula = ticket.aula
              ? getEstadoSalonEnHorarios(ticket.aula, horariosDinamicos, simulacion)
              : null;

            return (
              <div
                key={ticket.id}
                className={`post-it color-${colorIdx}`}
                draggable
                onDragStart={(e) => handleDragStart(e, ticket)}
              >
                <div className="post-it-header">
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', flexWrap: 'wrap' }}>
                    <span className="ticket-category">{ticket.category}</span>
                    {ticket.aula && <span className="ticket-aula-chip">{ticket.aula}</span>}
                    {ticket.origen === 'docente' && (
                      <span className="ticket-origin-chip ticket-origin-chip--docente">Docente</span>
                    )}
                    {ticket.origen === 'asignacion' && (
                      <span className="ticket-origin-chip ticket-origin-chip--asig">Asignación</span>
                    )}
                    {ticket.pcEtiqueta && (
                      <span className="ticket-pc-chip" title={ticket.pcQrNumero || ticket.pcEtiqueta}>
                        <Monitor size={11} /> {ticket.pcEtiqueta}
                      </span>
                    )}
                  </div>
                  {(ticket._source !== 'tarea' || esAdminSoporte) && (
                    <button
                      type="button"
                      className="btn-close"
                      onClick={() => handleDeleteTicket(ticket)}
                      title="Eliminar"
                    >
                      <X size={14} />
                    </button>
                  )}
                </div>

                <h4 className="ticket-title">{ticket.title}</h4>
                <p className="ticket-desc">{ticket.description}</p>

                {estadoAula && status !== 'DONE' && (
                  <div style={{ marginBottom: '0.6rem' }}>
                    <span
                      className={`horarios-live-pill ${estadoAula.ocupadoAhora ? 'ocupado' : 'libre'}`}
                      title={estadoAula.detalleVentana}
                    >
                      <Clock size={11} />
                      {estadoAula.resumenCorto}
                    </span>
                  </div>
                )}

                <div className="ticket-footer">
                  {ticket.assignee ? (
                    <div className="assignee-badge" title={`Responsable: ${ticket.assignee}`}>
                      {ticket.assignee}
                    </div>
                  ) : (
                    <button
                      type="button"
                      className="btn-auto-assign"
                      title="Asignación automática por categoría"
                      onClick={() => handleAutoAssignSingle(ticket)}
                    >
                      <Zap size={13} /> Asignar
                    </button>
                  )}

                  {status !== 'DONE' && (
                    <button
                      type="button"
                      className="btn-move-right"
                      onClick={() => handleAdvance(ticket)}
                      title="Avanzar columna"
                    >
                      <MoveRight size={15} />
                    </button>
                  )}
                </div>
              </div>
            );
          })}

          {columnTickets.length === 0 && (
            <div className="empty-column">Arrastra tickets aquí</div>
          )}
        </div>
      </div>
    );
  };

  return (
    <div className="tickets-container">
      <datalist id="soporte-tickets-salones">
        <option value="Oficina Admin" />
        {salonesHorarios.map((s) => (
          <option key={s} value={s} />
        ))}
      </datalist>

      <div className="page-actions">
        <div>
          <h2 className="page-header">Pizarra de Fallas (Kanban)</h2>
          <p style={{ margin: '0.2rem 0 0', color: 'var(--sp-text-secondary)', fontSize: '0.84rem' }}>
            Arrastra notas entre columnas; si indicas un salón o escaneas el QR de una PC, se vincula automáticamente.
          </p>
        </div>

        <div className="action-buttons">
          <button
            type="button"
            className="btn btn-outline"
            onClick={autoAssignAll}
            title="Reparte tickets equitativamente entre todo el equipo (habilidad General)"
          >
            <Zap size={16} style={{ color: '#F59E0B' }} />
            Asignación Automática
          </button>

          <button
            type="button"
            className="btn btn-outline qr-trigger-btn"
            onClick={() => {
              setShowForm(true);
              setShowQrScanner(true);
            }}
            title="Escanear código QR de una PC para llenar el reporte automáticamente"
          >
            <QrCode size={16} />
            Escanear QR
          </button>

          <button
            type="button"
            className={`btn ${showForm ? 'btn-outline' : 'btn-primary'}`}
            onClick={() => {
              if (showForm) {
                setPcVinculada(null);
              }
              setShowForm((prev) => !prev);
            }}
          >
            {showForm ? <X size={16} /> : <Plus size={16} />}
            {showForm ? 'Cancelar' : 'Nuevo Reporte'}
          </button>
        </div>
      </div>

      {showForm && (
        <div className="card new-ticket-form">
          <div className="ticket-form-header">
            <div>
              <h3 style={{ margin: 0, fontSize: '1.05rem' }}>Reportar Nueva Falla</h3>
              <p style={{ margin: '0.2rem 0 0', fontSize: '0.78rem', color: 'var(--sp-text-secondary)' }}>
                Opcional: escanea el QR de una PC para autocompletar aula, equipo y marcarla con falla.
              </p>
            </div>
            <button
              type="button"
              className="btn btn-outline qr-trigger-btn"
              onClick={() => setShowQrScanner(true)}
            >
              <QrCode size={16} />
              {pcVinculada ? 'Escanear otra PC' : 'Escanear QR de PC'}
            </button>
          </div>

          {pcVinculada && (
            <div className="qr-detected-card">
              <div className="qr-detected-card__top">
                <div className="qr-detected-card__id">
                  <div className="qr-detected-card__icon">
                    <Monitor size={18} />
                  </div>
                  <div>
                    <div className="qr-detected-card__title">
                      <strong>{pcVinculada.etiqueta}</strong>
                      <span className="pc-tile-qr-number">{pcVinculada.qrNumero}</span>
                      <span className="qr-detected-badge">
                        <CheckCircle2 size={12} /> Identificada por QR
                      </span>
                    </div>
                    <p className="qr-detected-card__meta">
                      {pcVinculada.labNombre} ({pcVinculada.labCodigo})
                      {pcVinculada.marcaModelo ? ` · ${pcVinculada.marcaModelo}` : ''}
                      {pcVinculada.ip ? ` · IP ${pcVinculada.ip}` : ''}
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  className="btn btn-outline"
                  style={{ padding: '0.3rem 0.65rem', fontSize: '0.75rem' }}
                  onClick={() => setPcVinculada(null)}
                >
                  <X size={13} /> Quitar
                </button>
              </div>

              <label className="qr-auto-fail-toggle">
                <input
                  type="checkbox"
                  checked={marcarPcConFalla}
                  onChange={(e) => setMarcarPcConFalla(e.target.checked)}
                />
                <AlertTriangle size={14} />
                <span>
                  Marcar automáticamente <strong>{pcVinculada.etiqueta}</strong> como <strong>&quot;Con falla&quot;</strong> en el mapa de Laboratorios
                </span>
              </label>
            </div>
          )}

          <form onSubmit={handleSubmit}>
            <div className="form-grid">
              <div className="form-group">
                <label className="form-label">Título del problema *</label>
                <input
                  type="text"
                  className="form-input"
                  placeholder="Ej. Proyector sin señal HDMI"
                  required
                  value={formData.title}
                  onChange={(e) => setFormData({ ...formData, title: e.target.value })}
                />
              </div>

              <div className="form-group">
                <label className="form-label">Aula / Laboratorio</label>
                <input
                  type="text"
                  list="soporte-tickets-salones"
                  className="form-input"
                  placeholder="Ej. 503, 109, M09..."
                  value={formData.aula}
                  onChange={(e) => setFormData({ ...formData, aula: e.target.value })}
                />
              </div>

              <div className="form-group">
                <label className="form-label">Categoría *</label>
                <select
                  className="form-input"
                  required
                  value={formData.category}
                  onChange={(e) => setFormData({ ...formData, category: e.target.value })}
                >
                  <option value="Hardware">Hardware</option>
                  <option value="Software">Software</option>
                  <option value="Redes">Redes</option>
                  <option value="General">General</option>
                  <option value="Mantenimiento">Mantenimiento</option>
                </select>
              </div>

              <div className="form-group">
                <label className="form-label">Asignar a (Opcional)</label>
                <select
                  className="form-input"
                  value={formData.assignee}
                  onChange={(e) => setFormData({ ...formData, assignee: e.target.value })}
                >
                  <option value="">-- Sin asignar --</option>
                  {equipoSoporte.map((name) => (
                    <option key={name} value={name}>
                      {name}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {pcVinculada && (
              <div className="qr-quick-faults">
                <span className="qr-quick-faults__label">Fallas rápidas:</span>
                {FALLAS_RAPIDAS_PC.map((f) => (
                  <button
                    key={f.label}
                    type="button"
                    className="qr-quick-chip"
                    onClick={() => handleFallaRapida(f)}
                  >
                    {f.label}
                  </button>
                ))}
              </div>
            )}

            <div className="form-group">
              <label className="form-label">
                {pcVinculada ? '¿Qué falla presenta la PC? *' : 'Descripción Detallada *'}
              </label>
              <textarea
                ref={descInputRef}
                className="form-input"
                rows="3"
                placeholder={
                  pcVinculada
                    ? 'Escribe únicamente la falla detectada (ej. No da video, teclado sin tecla Enter)...'
                    : 'Describe el problema, equipo afectado y detalles...'
                }
                required
                value={formData.description}
                onChange={(e) => setFormData({ ...formData, description: e.target.value })}
              />
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
              <button type="submit" className="btn btn-primary" disabled={saving}>
                {saving
                  ? 'Guardando...'
                  : pcVinculada && marcarPcConFalla
                    ? 'Crear Ticket y Marcar PC con Falla'
                    : 'Crear Ticket'}
              </button>
            </div>
          </form>
        </div>
      )}

      <div className="board-wrapper">
        <div className="kanban-board">
          {renderColumn('TODO', 'Por Hacer')}
          {renderColumn('IN_PROGRESS', 'En Proceso')}
          {renderColumn('DONE', 'Concluido')}
        </div>
      </div>

      {showQrScanner && (
        <QrPcScanner
          labs={labs}
          onDetected={handleQrDetected}
          onClose={() => setShowQrScanner(false)}
        />
      )}
    </div>
  );
}
