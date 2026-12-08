import { useState, useMemo } from 'react';
import { Search, Plus, Send, Edit2, Trash2, X, Clock } from 'lucide-react';
import { useSoporte } from '../SoporteContext';
import { getEstadoSalonEnHorarios } from '../utils/horariosSync';
import { toast } from '../components/Toast';
import { appConfirm } from '../../../utils/dialog';

const ticketStatusToTask = (status = 'TODO') => {
  if (status === 'DONE') return 'Concluido';
  if (status === 'IN_PROGRESS') return 'En proceso';
  return 'Pendiente';
};

const taskStatusToTicket = (estatus = 'Pendiente') => {
  const s = String(estatus).toLowerCase();
  if (s === 'concluido') return 'DONE';
  if (s === 'en proceso') return 'IN_PROGRESS';
  return 'TODO';
};

export default function Asignaciones() {
  const {
    usuario,
    esAdminSoporte,
    tasks,
    tickets,
    horariosDinamicos,
    simulacion,
    salonesHorarios,
    equipoSoporte,
    crearTarea,
    actualizarTarea,
    eliminarTarea,
    actualizarTicket,
    eliminarTicket,
  } = useSoporte();

  const [searchTerm, setSearchTerm] = useState('');
  const [prioridadFiltro, setPrioridadFiltro] = useState('Todas');
  const [soloMias, setSoloMias] = useState(false);
  const [showForm, setShowForm] = useState(false);
  const [editingTask, setEditingTask] = useState(null);
  const [activeTab, setActiveTab] = useState('asignadas');
  const [saving, setSaving] = useState(false);

  const [formData, setFormData] = useState({
    aula: '',
    laboratorista: '',
    categoria: '',
    descripcion: '',
    prioridad: 'Media',
    entrega: '',
    observaciones: '',
  });

  const [editData, setEditData] = useState({
    estatus: '',
    laboratorista: '',
    queSeRealizo: '',
  });

  const firstName = (usuario?.nombre || '').trim().split(/\s+/)[0]?.toLowerCase() || '';
  const userEmail = (usuario?.email || '').toLowerCase();

  // Unifica tareas + tickets pendientes y concluidos que aún no tengan tarea espejo (legacy o enviados por docentes)
  const itemsUnificados = useMemo(() => {
    const taskIds = new Set(tasks.map((t) => t.id));
    const linkedTicketIds = new Set(tasks.map((t) => t.linkedTicketId).filter(Boolean));

    const fromTasks = tasks.map((t) => ({
      ...t,
      _source: 'tarea',
      _sourceBadge:
        t.origen === 'docente'
          ? 'Docente'
          : t.origen === 'ticket' || t.linkedTicketId
            ? 'Sincronizado'
            : null,
    }));

    const fromUnlinkedTickets = tickets
      .filter((tk) => !linkedTicketIds.has(tk.id) && !(tk.linkedTaskId && taskIds.has(tk.linkedTaskId)))
      .map((tk) => ({
        id: `ticket-${tk.id}`,
        _ticketId: tk.id,
        _source: 'ticket',
        _sourceBadge: tk.origen === 'docente' ? 'Docente' : 'Ticket',
        folio: tk.folio ? `T-${tk.folio}` : 'T',
        aula: tk.aula || 'General',
        fecha:
          tk.fecha ||
          (tk.createdAt?.toDate
            ? tk.createdAt.toDate().toLocaleDateString('es-MX')
            : tk.createdAtMs
              ? new Date(tk.createdAtMs).toLocaleDateString('es-MX')
              : 'Reciente'),
        laboratorista: tk.assignee || 'Sin asignar',
        correo: '',
        categoria: tk.category || 'General',
        descripcion: tk.title + (tk.description ? ` — ${tk.description}` : ''),
        prioridad: tk.prioridad || 'Media',
        entrega: tk.origen === 'docente' ? 'Solicitud Docente' : 'Ticket Kanban',
        estatus: ticketStatusToTask(tk.status),
        observaciones: tk.description || '',
        queSeRealizo: tk.queSeRealizo || '',
      }));

    return [...fromTasks, ...fromUnlinkedTickets];
  }, [tasks, tickets]);

  const filteredTasks = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return itemsUnificados.filter((task) => {
      if (prioridadFiltro !== 'Todas' && task.prioridad !== prioridadFiltro) return false;
      if (soloMias && firstName) {
        const matchName = (task.laboratorista || '').toLowerCase().includes(firstName);
        const matchEmail = Boolean(task.correo && userEmail && task.correo.toLowerCase() === userEmail);
        if (!matchName && !matchEmail) return false;
      }
      if (!q) return true;
      return [
        task.folio,
        task.aula,
        task.laboratorista,
        task.categoria,
        task.descripcion,
        task.estatus,
        task.observaciones,
        task._sourceBadge,
      ].some((val) => String(val || '').toLowerCase().includes(q));
    });
  }, [itemsUnificados, searchTerm, prioridadFiltro, soloMias, firstName, userEmail]);

  const pendingTasks = filteredTasks.filter((t) => t.estatus !== 'Concluido');
  const completedTasks = filteredTasks.filter((t) => t.estatus === 'Concluido');
  const displayTasks = activeTab === 'asignadas' ? pendingTasks : completedTasks;

  const getPriorityBadge = (priority = 'Media') => {
    const p = priority.toLowerCase();
    if (p === 'alta') return <span className="badge badge-alta">{priority}</span>;
    if (p === 'media') return <span className="badge badge-media">{priority}</span>;
    if (p === 'baja') return <span className="badge badge-baja">{priority}</span>;
    return <span className="badge">{priority}</span>;
  };

  const getStatusBadge = (status = 'Pendiente') => {
    const s = status.toLowerCase();
    if (s === 'en proceso') return <span className="badge badge-proceso">{status}</span>;
    if (s === 'pendiente') return <span className="badge badge-pendiente">{status}</span>;
    if (s === 'concluido') return <span className="badge badge-concluido">{status}</span>;
    return <span className="badge">{status}</span>;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      await crearTarea({
        fecha: new Date().toLocaleDateString('es-MX'),
        aula: formData.aula.trim(),
        laboratorista: formData.laboratorista.trim(),
        correo: usuario?.email || '',
        categoria: formData.categoria.trim(),
        descripcion: formData.descripcion.trim(),
        prioridad: formData.prioridad,
        entrega: formData.entrega.trim() || 'Por definir',
        estatus: 'Pendiente',
        observaciones: formData.observaciones.trim() || 'Asignación nueva',
        queSeRealizo: '',
      });
      setFormData({
        aula: '',
        laboratorista: '',
        categoria: '',
        descripcion: '',
        prioridad: 'Media',
        entrega: '',
        observaciones: '',
      });
      setShowForm(false);
      toast('Tarea asignada y sincronizada con Tickets Kanban', 'success');
    } catch {
      toast('Error al guardar la tarea', 'error');
    } finally {
      setSaving(false);
    }
  };

  const openEditModal = (task) => {
    setEditingTask(task);
    setEditData({
      estatus: task.estatus || 'Pendiente',
      laboratorista: task.laboratorista === 'Sin asignar' ? '' : (task.laboratorista || ''),
      queSeRealizo: task.queSeRealizo || '',
    });
  };

  const handleEditSubmit = async (e) => {
    e.preventDefault();
    if (!editingTask) return;
    setSaving(true);
    try {
      if (editingTask._source === 'ticket') {
        await actualizarTicket(editingTask._ticketId, {
          status: taskStatusToTicket(editData.estatus),
          assignee: editData.laboratorista.trim(),
          queSeRealizo: editData.queSeRealizo,
        });
      } else {
        await actualizarTarea(editingTask.id, {
          estatus: editData.estatus,
          laboratorista: editData.laboratorista.trim() || editingTask.laboratorista,
          queSeRealizo: editData.queSeRealizo,
        });
      }
      setEditingTask(null);
      toast('Estatus actualizado y sincronizado', 'success');
    } catch {
      toast('No se pudo actualizar el registro', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (task) => {
    const ok = await appConfirm({
      title: task._source === 'ticket' ? 'Eliminar ticket' : 'Eliminar tarea',
      message: `¿Eliminar #${task.folio || ''} (${task.descripcion})?`,
      confirmText: 'Sí, eliminar',
      variant: 'danger',
    });
    if (!ok) return;
    try {
      if (task._source === 'ticket') {
        await eliminarTicket(task._ticketId);
      } else {
        await eliminarTarea(task.id);
      }
      toast('Registro eliminado', 'info');
    } catch {
      toast('No se pudo eliminar el registro', 'error');
    }
  };

  return (
    <div className="asignaciones-container">
      <datalist id="soporte-salones-list">
        <option value="Oficina Admin" />
        {salonesHorarios.map((s) => (
          <option key={s} value={s} />
        ))}
      </datalist>
      <datalist id="soporte-team-list">
        {equipoSoporte.map((m) => (
          <option key={m} value={m} />
        ))}
      </datalist>

      <div className="page-actions">
        <div className="search-bar">
          <Search size={17} className="search-icon" />
          <input
            type="text"
            placeholder="Buscar tarea, ticket, responsable, aula..."
            className="form-input"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
          />
        </div>

        <div className="action-buttons">
          <select
            className="form-input"
            style={{ width: 'auto' }}
            value={prioridadFiltro}
            onChange={(e) => setPrioridadFiltro(e.target.value)}
            aria-label="Filtrar por prioridad"
          >
            <option value="Todas">Prioridad: Todas</option>
            <option value="Alta">Alta</option>
            <option value="Media">Media</option>
            <option value="Baja">Baja</option>
          </select>

          <button
            type="button"
            className={`btn ${soloMias ? 'btn-primary' : 'btn-outline'}`}
            onClick={() => setSoloMias((prev) => !prev)}
          >
            {soloMias ? 'Mostrando: Mis tareas' : 'Ver solo mis tareas'}
          </button>

          <button
            type="button"
            className={`btn ${showForm ? 'btn-outline' : 'btn-primary'}`}
            onClick={() => {
              if (!showForm && !esAdminSoporte && usuario?.nombre) {
                setFormData((prev) => ({ ...prev, laboratorista: usuario.nombre }));
              }
              setShowForm((prev) => !prev);
            }}
          >
            {showForm ? <X size={16} /> : <Plus size={16} />}
            {showForm ? 'Cancelar' : 'Nueva Tarea'}
          </button>
        </div>
      </div>

      {showForm && (
        <div className="card" style={{ borderLeft: '4px solid var(--sp-utj-green)' }}>
          <h3 style={{ margin: '0 0 1rem', fontSize: '1.05rem' }}>Asignar Nueva Tarea (se reflejará también en Tickets)</h3>
          <form onSubmit={handleSubmit}>
            <div className="form-row-3">
              <div className="form-group">
                <label className="form-label">Aula / Laboratorio *</label>
                <input
                  type="text"
                  list="soporte-salones-list"
                  className="form-input"
                  placeholder="Ej. 503, 109, M09, Oficina Admin..."
                  required
                  value={formData.aula}
                  onChange={(e) => setFormData({ ...formData, aula: e.target.value })}
                />
              </div>
              <div className="form-group">
                <label className="form-label">Laboratorista Asignado *</label>
                <input
                  type="text"
                  list="soporte-team-list"
                  className="form-input"
                  placeholder="Ej. Miguel Garcia"
                  required
                  value={formData.laboratorista}
                  onChange={(e) => setFormData({ ...formData, laboratorista: e.target.value })}
                />
              </div>
              <div className="form-group">
                <label className="form-label">Categoría *</label>
                <input
                  type="text"
                  className="form-input"
                  placeholder="Ej. Antivirus, Mantenimiento, Redes..."
                  required
                  value={formData.categoria}
                  onChange={(e) => setFormData({ ...formData, categoria: e.target.value })}
                />
              </div>
            </div>

            <div className="form-row-3">
              <div className="form-group">
                <label className="form-label">Descripción de la Tarea *</label>
                <input
                  type="text"
                  className="form-input"
                  placeholder="¿Qué se debe realizar?"
                  required
                  value={formData.descripcion}
                  onChange={(e) => setFormData({ ...formData, descripcion: e.target.value })}
                />
              </div>
              <div className="form-group">
                <label className="form-label">Prioridad *</label>
                <select
                  className="form-input"
                  required
                  value={formData.prioridad}
                  onChange={(e) => setFormData({ ...formData, prioridad: e.target.value })}
                >
                  <option value="Alta">Alta</option>
                  <option value="Media">Media</option>
                  <option value="Baja">Baja</option>
                </select>
              </div>
              <div className="form-group">
                <label className="form-label">Fecha Límite</label>
                <input
                  type="text"
                  className="form-input"
                  placeholder="Ej. 25/09/2026"
                  value={formData.entrega}
                  onChange={(e) => setFormData({ ...formData, entrega: e.target.value })}
                />
              </div>
            </div>

            <button type="submit" className="btn btn-primary" disabled={saving}>
              <Send size={16} />
              {saving ? 'Guardando...' : 'Asignar Tarea'}
            </button>
          </form>
        </div>
      )}

      <div style={{ display: 'flex', gap: '0.75rem', flexWrap: 'wrap' }}>
        <button
          type="button"
          className={`btn ${activeTab === 'asignadas' ? 'btn-primary' : 'btn-outline'}`}
          onClick={() => setActiveTab('asignadas')}
        >
          Pendientes / En proceso ({pendingTasks.length})
        </button>
        <button
          type="button"
          className={`btn ${activeTab === 'concluidas' ? 'btn-primary' : 'btn-outline'}`}
          onClick={() => setActiveTab('concluidas')}
        >
          Concluidas ({completedTasks.length})
        </button>
      </div>

      <div className="card" style={{ padding: 0, overflow: 'hidden' }}>
        <div className="table-container" style={{ border: 'none', borderRadius: 0 }}>
          <table>
            <thead>
              <tr>
                <th>#</th>
                <th>Aula / Horario en vivo</th>
                <th>Fecha</th>
                <th>Responsable</th>
                <th>Categoría</th>
                <th>Descripción</th>
                <th>Prioridad</th>
                <th>Origen / Entrega</th>
                <th>Estatus</th>
                <th>Acciones</th>
              </tr>
            </thead>
            <tbody>
              {displayTasks.length > 0 ? (
                displayTasks.map((task) => {
                  const estadoHorario = getEstadoSalonEnHorarios(task.aula, horariosDinamicos, simulacion);
                  return (
                    <tr key={task.id}>
                      <td className="font-medium">#{task.folio || '—'}</td>
                      <td>
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.25rem' }}>
                          <span className="font-medium" style={{ color: 'var(--sp-utj-green)' }}>
                            {task.aula}
                          </span>
                          {estadoHorario && (
                            <span
                              className={`horarios-live-pill ${estadoHorario.ocupadoAhora ? 'ocupado' : 'libre'}`}
                              title={estadoHorario.detalleVentana}
                            >
                              <Clock size={11} />
                              {estadoHorario.resumenCorto}
                            </span>
                          )}
                        </div>
                      </td>
                      <td>{task.fecha}</td>
                      <td>{task.laboratorista}</td>
                      <td>
                        <span className="category-text">{task.categoria}</span>
                      </td>
                      <td className="desc-cell" title={`${task.descripcion}${task.queSeRealizo ? `\nRealizado: ${task.queSeRealizo}` : ''}`}>
                        {task._sourceBadge && (
                          <span className={`sync-origin-pill sync-origin-pill--${task._sourceBadge.toLowerCase()}`}>
                            {task._sourceBadge}
                          </span>
                        )}
                        {task.descripcion}
                      </td>
                      <td>{getPriorityBadge(task.prioridad)}</td>
                      <td>{task.entrega}</td>
                      <td>{getStatusBadge(task.estatus)}</td>
                      <td>
                        <div style={{ display: 'flex', gap: '0.35rem' }}>
                          <button
                            type="button"
                            className="btn btn-outline"
                            style={{ padding: '0.35rem', color: 'var(--sp-utj-green)' }}
                            onClick={() => openEditModal(task)}
                            title="Actualizar estatus"
                          >
                            <Edit2 size={15} />
                          </button>
                          {(esAdminSoporte || task._source === 'ticket') && (
                            <button
                              type="button"
                              className="btn btn-outline"
                              style={{ padding: '0.35rem', color: 'var(--sp-status-alta)' }}
                              onClick={() => handleDelete(task)}
                              title="Eliminar"
                            >
                              <Trash2 size={15} />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              ) : (
                <tr>
                  <td colSpan="10" style={{ textAlign: 'center', padding: '2rem', color: 'var(--sp-text-secondary)' }}>
                    No se encontraron tareas ni tickets en esta sección.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Modal de Edición de Estatus */}
      {editingTask && (
        <div className="modal-overlay" onClick={() => setEditingTask(null)}>
          <div className="modal-content card" onClick={(e) => e.stopPropagation()}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
              <h3 style={{ margin: 0 }}>Actualizar #{editingTask.folio || ''}</h3>
              <button
                type="button"
                className="btn btn-outline"
                style={{ padding: '0.25rem', border: 'none' }}
                onClick={() => setEditingTask(null)}
              >
                <X size={18} />
              </button>
            </div>

            <div style={{ marginBottom: '1rem', padding: '0.85rem', backgroundColor: 'var(--sp-bg-main)', borderRadius: '8px', fontSize: '0.86rem' }}>
              <p style={{ margin: '0 0 0.25rem' }}>
                <strong>Aula:</strong> {editingTask.aula} · <strong>Asignado a:</strong> {editingTask.laboratorista}
              </p>
              <p style={{ margin: 0 }}>
                <strong>Descripción:</strong> {editingTask.descripcion}
              </p>
            </div>

            <form onSubmit={handleEditSubmit}>
              <div className="form-group">
                <label className="form-label">Responsable</label>
                <input
                  type="text"
                  list="soporte-team-list"
                  className="form-input"
                  placeholder="Selecciona o escribe responsable..."
                  value={editData.laboratorista}
                  onChange={(e) => setEditData({ ...editData, laboratorista: e.target.value })}
                />
              </div>

              <div className="form-group">
                <label className="form-label">Estatus</label>
                <select
                  className="form-input"
                  value={editData.estatus}
                  onChange={(e) => setEditData({ ...editData, estatus: e.target.value })}
                >
                  <option value="Pendiente">Pendiente</option>
                  <option value="En proceso">En proceso</option>
                  <option value="Concluido">Concluido</option>
                </select>
              </div>

              <div className="form-group">
                <label className="form-label">¿Qué se realizó? (Reporte de actividad)</label>
                <textarea
                  className="form-input"
                  rows="3"
                  placeholder="Describe brevemente las acciones tomadas..."
                  value={editData.queSeRealizo}
                  onChange={(e) => setEditData({ ...editData, queSeRealizo: e.target.value })}
                  required={editData.estatus === 'Concluido'}
                />
                {editData.estatus === 'Concluido' && (
                  <small style={{ color: 'var(--sp-status-alta)' }}>* Obligatorio al concluir.</small>
                )}
              </div>

              <div className="modal-footer-actions">
                <button type="button" className="btn btn-outline" onClick={() => setEditingTask(null)}>
                  Cancelar
                </button>
                <button type="submit" className="btn btn-primary" disabled={saving}>
                  {saving ? 'Guardando...' : 'Guardar Cambios'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
