import { useState, useEffect, useRef, useMemo } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  Plus,
  X,
  MoveRight,
  Clock,
  QrCode,
  Monitor,
  CheckCircle2,
  AlertTriangle,
  Columns3,
  ListChecks,
  Search,
  MessageSquarePlus,
  ShieldCheck,
  Edit3,
  Trash2,
  Bell,
  Lock,
  UserCheck,
  Send,
} from 'lucide-react';
import { useSoporte } from '../SoporteContext';
import { getEstadoSalonEnHorarios } from '../utils/horariosSync';
import QrPcScanner from '../components/QrPcScanner';
import { toast } from '../components/Toast';
import { appConfirm } from '../../../utils/dialog';

const taskStatusToTicket = (estatus = 'Pendiente') => {
  const s = String(estatus).toLowerCase();
  if (s === 'concluido') return 'DONE';
  if (s === 'por validar') return 'REVIEW';
  if (s === 'en proceso') return 'IN_PROGRESS';
  return 'TODO';
};

const ticketStatusToTask = (status = 'TODO') => {
  if (status === 'DONE') return 'Concluido';
  if (status === 'REVIEW') return 'Por validar';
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

const PRIORIDADES = ['Baja', 'Media', 'Alta', 'Crítica'];
const CATEGORIAS = ['Hardware', 'Software', 'Redes', 'Mantenimiento', 'General'];

export default function TicketsAsignaciones() {
  const {
    usuario,
    esSuperusuario,
    esSuperiorSoporte,
    esOperativoSoporte,
    tasks,
    tickets,
    labs,
    horariosDinamicos,
    simulacion,
    salonesHorarios,
    equipoSoporte,
    notificacionesSuperiores,
    crearTicket,
    actualizarTicket,
    eliminarTicket,
    actualizarTarea,
    eliminarTarea,
    agregarNotaSeguimiento,
    notificarSuperiores,
    marcarNotificacionLeida,
    guardarLab,
  } = useSoporte();

  const [searchParams, setSearchParams] = useSearchParams();
  const hasPrefillParams = Boolean(searchParams.get('aula') || searchParams.get('pc'));
  const vistaParam = searchParams.get('vista');

  // Switch rápido Pizarra / Asignaciones
  const [modoVista, setModoVista] = useState(vistaParam === 'asignaciones' ? 'asignaciones' : 'pizarra');
  const [tabLista, setTabLista] = useState('activos'); // 'activos' | 'concluidos'
  const [searchTerm, setSearchTerm] = useState('');
  const [prioridadFiltro, setPrioridadFiltro] = useState('Todas');

  const [showForm, setShowForm] = useState(hasPrefillParams);
  const [showQrScanner, setShowQrScanner] = useState(false);
  const [pcVinculada, setPcVinculada] = useState(null);
  const [marcarPcConFalla, setMarcarPcConFalla] = useState(true);
  const [draggedTicket, setDraggedTicket] = useState(null);
  const [saving, setSaving] = useState(false);
  const descInputRef = useRef(null);

  // Modal de notas de seguimiento (append-only, inmutable)
  const [detalleItem, setDetalleItem] = useState(null);
  const [nuevaNota, setNuevaNota] = useState('');
  const [guardandoNota, setGuardandoNota] = useState(false);

  // Modal de edición completa (EXCLUSIVO Superusuario)
  const [editModalItem, setEditModalItem] = useState(null);
  const [editForm, setEditForm] = useState({
    title: '',
    aula: '',
    description: '',
    category: 'General',
    prioridad: 'Media',
    assignee: '',
    status: 'TODO',
  });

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
        prioridad: 'Media',
        assignee: '',
      };
    }

    return {
      title: '',
      aula: '',
      description: '',
      category: 'Hardware',
      prioridad: 'Media',
      assignee: '',
    };
  });

  useEffect(() => {
    if (hasPrefillParams || vistaParam) {
      setSearchParams({}, { replace: true });
    }
  }, [hasPrefillParams, vistaParam, setSearchParams]);

  const userNameLower = (usuario?.nombre || '').trim().toLowerCase();
  const userFirstName = userNameLower.split(/\s+/)[0] || '';
  const userEmailLower = (usuario?.email || '').trim().toLowerCase();

  // Unifica tickets + tareas sin espejo en una sola colección coherente
  const registrosUnificados = useMemo(() => {
    const ticketIds = new Set(tickets.map((tk) => tk.id));
    const linkedTaskIds = new Set(tickets.map((tk) => tk.linkedTaskId).filter(Boolean));

    const fromTickets = tickets.map((tk) => ({
      ...tk,
      _source: 'ticket',
      _recordId: tk.id,
      prioridad: tk.prioridad || 'Media',
      assignee: tk.assignee === 'Sin asignar' ? '' : (tk.assignee || ''),
      seguimiento: Array.isArray(tk.seguimiento) ? tk.seguimiento : [],
    }));

    const fromUnlinkedTasks = tasks
      .filter((t) => !linkedTaskIds.has(t.id) && !(t.linkedTicketId && ticketIds.has(t.linkedTicketId)))
      .map((t) => ({
        id: `task-${t.id}`,
        _recordId: t.id,
        _source: 'tarea',
        folio: t.folio,
        fecha: t.fecha || '',
        title: t.descripcion || `Tarea #${t.folio || ''}`,
        description: t.observaciones || t.queSeRealizo || `Entrega: ${t.entrega || 'Por definir'}`,
        aula: t.aula || '',
        category: t.categoria || 'General',
        prioridad: t.prioridad || 'Media',
        assignee: t.laboratorista === 'Sin asignar' ? '' : (t.laboratorista || ''),
        status: taskStatusToTicket(t.estatus),
        origen: t.origen || 'asignacion',
        reportadoPor: t.creadoPor || '',
        reportadoPorEmail: t.creadoPorEmail || t.correo || '',
        queSeRealizo: t.queSeRealizo || '',
        seguimiento: Array.isArray(t.seguimiento) ? t.seguimiento : [],
      }));

    return [...fromTickets, ...fromUnlinkedTasks];
  }, [tickets, tasks]);

  // Candado de visibilidad: Operativos SOLO ven sus propios tickets asignados (o creados por ellos sin asignar)
  const registrosVisibles = useMemo(() => {
    let list = registrosUnificados;

    if (esOperativoSoporte) {
      list = list.filter((item) => {
        const assignedLower = (item.assignee || '').toLowerCase();
        const reporterEmail = (item.reportadoPorEmail || item.creadoPorEmail || '').toLowerCase();
        const reporterName = (item.reportadoPor || '').toLowerCase();

        const asignadoAMi =
          (userFirstName && assignedLower.includes(userFirstName)) ||
          (userNameLower && assignedLower === userNameLower);
        const creadoPorMiSinAsignar =
          !item.assignee &&
          ((userEmailLower && reporterEmail === userEmailLower) ||
            (userFirstName && reporterName.includes(userFirstName)));

        return asignadoAMi || creadoPorMiSinAsignar;
      });
    }

    const q = searchTerm.trim().toLowerCase();
    return list.filter((item) => {
      if (prioridadFiltro !== 'Todas' && (item.prioridad || 'Media') !== prioridadFiltro) return false;
      if (!q) return true;
      return [
        item.folio,
        item.title,
        item.description,
        item.aula,
        item.category,
        item.assignee,
        item.prioridad,
        item.reportadoPor,
      ].some((v) => String(v || '').toLowerCase().includes(q));
    });
  }, [registrosUnificados, esOperativoSoporte, userFirstName, userNameLower, userEmailLower, searchTerm, prioridadFiltro]);

  // Alertas para Superusuario / superiores cuando operativos crearon tickets pendientes de asignación
  const alertasPendientes = useMemo(
    () => (notificacionesSuperiores || []).filter((n) => !n.leida && n.tipo === 'pendiente_asignacion'),
    [notificacionesSuperiores]
  );

  const sinAsignarCount = useMemo(
    () => registrosUnificados.filter((t) => !t.assignee && t.status !== 'DONE').length,
    [registrosUnificados]
  );

  const esCritica = (item) => {
    const p = (item.prioridad || '').toLowerCase();
    return p === 'alta' || p === 'crítica' || p === 'critica';
  };

  const puedeValidarCierre = (item) => {
    if (esSuperiorSoporte) return true;
    const reporterEmail = (item.reportadoPorEmail || item.creadoPorEmail || '').toLowerCase();
    return Boolean(userEmailLower && reporterEmail && reporterEmail === userEmailLower);
  };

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

    toast(`PC detectada: ${pc.etiqueta} (${lab.nombre}). Describe la falla.`, 'success');
    setTimeout(() => descInputRef.current?.focus(), 80);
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

  const handleSubmitNuevo = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      const descLimpia = formData.description.trim();
      // Operativos NO pueden asignar a otros compañeros; queda "Sin asignar" y notifica a superiores
      const responsableFinal = esSuperiorSoporte ? formData.assignee.trim() : '';

      const ticketPayload = {
        title: formData.title.trim(),
        aula: formData.aula.trim(),
        description: pcVinculada
          ? `[${pcVinculada.etiqueta} · ${pcVinculada.qrNumero}] ${descLimpia}`
          : descLimpia,
        category: formData.category,
        prioridad: formData.prioridad,
        assignee: responsableFinal,
        status: 'TODO',
        reportadoPor: usuario?.nombre || usuario?.email || 'Soporte',
        reportadoPorEmail: usuario?.email || '',
        seguimiento: [],
      };

      if (pcVinculada) {
        ticketPayload.labId = pcVinculada.labId;
        ticketPayload.pcId = pcVinculada.pcId;
        ticketPayload.pcEtiqueta = pcVinculada.etiqueta;
        ticketPayload.pcQrNumero = pcVinculada.qrNumero;
      }

      await crearTicket(ticketPayload);

      // Si lo creó un operativo (o quedó sin asignar), notificar automáticamente a superiores / Superusuario
      if (esOperativoSoporte || !responsableFinal) {
        await notificarSuperiores({
          titulo: 'Nuevo ticket pendiente de asignación',
          mensaje: `${usuario?.nombre || 'Soporte'} registró "${ticketPayload.title}" (${ticketPayload.aula || 'Sin aula'}) · Prioridad ${ticketPayload.prioridad}.`,
          tipo: 'pendiente_asignacion',
        });
      }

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

      setFormData({ title: '', aula: '', description: '', category: 'Hardware', prioridad: 'Media', assignee: '' });
      setPcVinculada(null);
      setShowForm(false);

      if (esOperativoSoporte) {
        toast('Ticket creado y enviado a notificación de Superusuario/superiores para su asignación', 'success');
      } else if (pcMarcada) {
        toast(`Ticket creado y ${pcVinculada.etiqueta} marcada como "Con falla"`, 'success');
      } else {
        toast('Ticket creado y sincronizado', 'success');
      }
    } catch {
      toast('No se pudo crear el ticket', 'error');
    } finally {
      setSaving(false);
    }
  };

  // Asignación estrictamente MANUAL por Superusuario / superiores
  const handleManualAssign = async (item, nuevoResponsable) => {
    if (!esSuperiorSoporte) {
      toast('Solo Superusuario o superiores pueden asignar/reasignar responsables', 'error');
      return;
    }
    try {
      if (item._source === 'tarea') {
        await actualizarTarea(item._recordId, { laboratorista: nuevoResponsable || 'Sin asignar' });
      } else {
        await actualizarTicket(item._recordId, { assignee: nuevoResponsable });
      }
      toast(
        nuevoResponsable ? `Asignado manualmente a ${nuevoResponsable}` : 'Responsable removido (Sin asignar)',
        'success'
      );
    } catch {
      toast('Error al actualizar asignación', 'error');
    }
  };

  // Avanzar estado en el flujo (con candado de validación en incidencias críticas)
  const handleCambiarEstado = async (item, targetStatus) => {
    // Operativo solo puede avanzar hacia adelante, nunca retroceder o mover tickets ajenos
    if (esOperativoSoporte) {
      const order = { TODO: 0, IN_PROGRESS: 1, REVIEW: 2, DONE: 3 };
      if ((order[targetStatus] ?? 0) < (order[item.status] ?? 0)) {
        toast('Como agente operativo solo puedes avanzar el estado hacia adelante', 'info');
        return;
      }
    }

    let statusFinal = targetStatus;
    if (targetStatus === 'DONE' && esCritica(item) && !puedeValidarCierre(item)) {
      statusFinal = 'REVIEW';
      await notificarSuperiores({
        titulo: 'Validación de cierre crítico requerida',
        mensaje: `${usuario?.nombre || 'Soporte'} solicitó cierre definitivo de "${item.title}" (${item.prioridad}).`,
        tipo: 'validacion_cierre',
      });
      toast('Incidencia crítica enviada a "Por validar" para aprobación de un superior o solicitante', 'info');
    }

    try {
      if (item._source === 'tarea') {
        await actualizarTarea(item._recordId, {
          estatus: ticketStatusToTask(statusFinal),
          ...(statusFinal === 'DONE' ? { validadoPor: usuario?.nombre || usuario?.email || 'Superior' } : {}),
        });
      } else {
        await actualizarTicket(item._recordId, {
          status: statusFinal,
          ...(statusFinal === 'DONE' ? { validadoPor: usuario?.nombre || usuario?.email || 'Superior' } : {}),
        });
      }
      if (statusFinal === 'DONE') {
        toast('Incidencia concluida definitivamente', 'success');
      }
    } catch {
      toast('Error al actualizar estatus', 'error');
    }
  };

  const handleAdvance = (item) => {
    if (item.status === 'TODO') return handleCambiarEstado(item, 'IN_PROGRESS');
    if (item.status === 'IN_PROGRESS') return handleCambiarEstado(item, 'DONE');
    if (item.status === 'REVIEW') {
      if (!puedeValidarCierre(item)) {
        toast('Pendiente de validación por un superior o el solicitante', 'info');
        return;
      }
      return handleCambiarEstado(item, 'DONE');
    }
  };

  const handleDragStart = (e, item) => {
    if (!esSuperusuario && !esSuperiorSoporte && item.status === 'DONE') return;
    setDraggedTicket(item);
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
      await handleCambiarEstado(draggedTicket, status);
    }
    setDraggedTicket(null);
  };

  const handleAgregarNota = async (e) => {
    e.preventDefault();
    if (!detalleItem || !nuevaNota.trim()) return;
    setGuardandoNota(true);
    try {
      await agregarNotaSeguimiento(detalleItem._source, detalleItem._recordId, nuevaNota);
      setNuevaNota('');
      toast('Nota de seguimiento agregada al historial (inmutable)', 'success');
    } catch {
      toast('No se pudo agregar la nota', 'error');
    } finally {
      setGuardandoNota(false);
    }
  };

  // Edición completa EXCLUSIVA de Superusuario
  const abrirEdicionSuperusuario = (item) => {
    if (!esSuperusuario) return;
    setEditModalItem(item);
    setEditForm({
      title: item.title || '',
      aula: item.aula || '',
      description: item.description || '',
      category: item.category || 'General',
      prioridad: item.prioridad || 'Media',
      assignee: item.assignee || '',
      status: item.status || 'TODO',
    });
  };

  const handleGuardarEdicionSuperusuario = async (e) => {
    e.preventDefault();
    if (!esSuperusuario || !editModalItem) return;
    setSaving(true);
    try {
      if (editModalItem._source === 'tarea') {
        await actualizarTarea(editModalItem._recordId, {
          descripcion: editForm.title.trim(),
          aula: editForm.aula.trim(),
          observaciones: editForm.description.trim(),
          categoria: editForm.category,
          prioridad: editForm.prioridad,
          laboratorista: editForm.assignee.trim() || 'Sin asignar',
          estatus: ticketStatusToTask(editForm.status),
        });
      } else {
        await actualizarTicket(editModalItem._recordId, {
          title: editForm.title.trim(),
          aula: editForm.aula.trim(),
          description: editForm.description.trim(),
          category: editForm.category,
          prioridad: editForm.prioridad,
          assignee: editForm.assignee.trim(),
          status: editForm.status,
        });
      }
      setEditModalItem(null);
      toast('Registro actualizado por Superusuario', 'success');
    } catch {
      toast('Error al actualizar el registro', 'error');
    } finally {
      setSaving(false);
    }
  };

  // Eliminación EXCLUSIVA de Superusuario
  const handleDelete = async (item) => {
    if (!esSuperusuario) {
      toast('Solo el Superusuario tiene permiso para eliminar tickets o tareas', 'error');
      return;
    }
    const ok = await appConfirm({
      title: 'Eliminar registro (Superusuario)',
      message: `¿Seguro que deseas eliminar "${item.title}"? Esta acción no se puede deshacer.`,
      confirmText: 'Sí, eliminar',
      variant: 'danger',
    });
    if (!ok) return;
    try {
      if (item._source === 'tarea') {
        await eliminarTarea(item._recordId);
      } else {
        await eliminarTicket(item._recordId);
      }
      if (detalleItem?.id === item.id) setDetalleItem(null);
      toast('Registro eliminado definitivamente', 'info');
    } catch {
      toast('No se pudo eliminar el registro', 'error');
    }
  };

  // Mantener detalleItem sincronizado en tiempo real
  const detalleVivo = useMemo(() => {
    if (!detalleItem) return null;
    return registrosUnificados.find((r) => r.id === detalleItem.id) || detalleItem;
  }, [detalleItem, registrosUnificados]);

  const activosLista = registrosVisibles.filter((i) => i.status !== 'DONE');
  const concluidosLista = registrosVisibles.filter((i) => i.status === 'DONE');
  const filasLista = tabLista === 'activos' ? activosLista : concluidosLista;

  const getPriorityBadge = (priority = 'Media') => {
    const p = String(priority).toLowerCase();
    if (p === 'crítica' || p === 'critica' || p === 'alta') return <span className="badge badge-alta">{priority}</span>;
    if (p === 'media') return <span className="badge badge-media">{priority}</span>;
    return <span className="badge badge-baja">{priority}</span>;
  };

  const getStatusBadge = (status = 'TODO') => {
    if (status === 'DONE') return <span className="badge badge-concluido">Concluido</span>;
    if (status === 'REVIEW') return <span className="badge badge-media">Por validar</span>;
    if (status === 'IN_PROGRESS') return <span className="badge badge-proceso">En proceso</span>;
    return <span className="badge badge-pendiente">Pendiente</span>;
  };

  const renderKanbanColumn = (status, title) => {
    const columnItems = registrosVisibles.filter((t) => t.status === status);
    return (
      <div
        className="kanban-column"
        onDragOver={handleDragOver}
        onDrop={(e) => handleDrop(e, status)}
      >
        <div className="column-header">
          <h3>{title}</h3>
          <span className="ticket-count">{columnItems.length}</span>
        </div>

        <div className="tickets-list">
          {columnItems.map((item, idx) => {
            const colorIdx = ((Number(item.folio) || idx + 1) % 4) + 1;
            const estadoHorario = item.aula
              ? getEstadoSalonEnHorarios(item.aula, horariosDinamicos, simulacion)
              : null;
            const critical = esCritica(item);
            const notesCount = item.seguimiento?.length || 0;

            return (
              <div
                key={item.id}
                className={`post-it color-${colorIdx}${critical ? ' post-it--critical' : ''}`}
                draggable={esSuperiorSoporte || item.status !== 'DONE'}
                onDragStart={(e) => handleDragStart(e, item)}
              >
                <div className="post-it-header">
                  <div style={{ display: 'flex', gap: '0.32rem', flexWrap: 'wrap', alignItems: 'center' }}>
                    <span className="ticket-category">{item.category || 'General'}</span>
                    {item.aula && <span className="ticket-aula-chip">{item.aula}</span>}
                    <span className={`post-it-prio post-it-prio--${critical ? 'alta' : (item.prioridad || 'media').toLowerCase()}`}>
                      {item.prioridad || 'Media'}
                    </span>
                    {item.pcEtiqueta && (
                      <span className="ticket-pc-chip" title={item.pcQrNumero || item.pcEtiqueta}>
                        <Monitor size={11} /> {item.pcEtiqueta}
                      </span>
                    )}
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.2rem' }}>
                    {item.folio && <span className="post-it-folio">#{item.folio}</span>}
                    {esSuperusuario && (
                      <>
                        <button
                          type="button"
                          className="post-it-icon-btn"
                          onClick={() => abrirEdicionSuperusuario(item)}
                          title="Editar ticket (Superusuario)"
                        >
                          <Edit3 size={13} />
                        </button>
                        <button
                          type="button"
                          className="post-it-icon-btn post-it-icon-btn--danger"
                          onClick={() => handleDelete(item)}
                          title="Eliminar ticket (Superusuario)"
                        >
                          <Trash2 size={13} />
                        </button>
                      </>
                    )}
                  </div>
                </div>

                <h4 className="ticket-title">{item.title}</h4>
                <p className="ticket-desc">{item.description}</p>

                {estadoHorario && status !== 'DONE' && (
                  <div style={{ marginBottom: '0.55rem' }}>
                    <span
                      className={`post-it-live-pill ${estadoHorario.ocupadoAhora ? 'ocupado' : 'libre'}`}
                      title={estadoHorario.detalleVentana}
                    >
                      <Clock size={11} /> {estadoHorario.resumenCorto}
                    </span>
                  </div>
                )}

                {/* Asignación estrictamente manual (solo superiores/Superusuario) */}
                <div className="post-it-assign-row">
                  {esSuperiorSoporte ? (
                    <select
                      className="post-it-assign-select"
                      value={item.assignee || ''}
                      onChange={(e) => handleManualAssign(item, e.target.value)}
                      aria-label="Asignar responsable manualmente"
                    >
                      <option value="">Sin asignar (manual)</option>
                      {item.assignee && !equipoSoporte.includes(item.assignee) && (
                        <option value={item.assignee}>{item.assignee}</option>
                      )}
                      {equipoSoporte.map((m) => (
                        <option key={m} value={m}>{m}</option>
                      ))}
                    </select>
                  ) : (
                    <span className="assignee-badge">
                      <UserCheck size={12} /> {item.assignee || 'Pendiente de asignación'}
                    </span>
                  )}
                </div>

                <div className="ticket-footer">
                  <button
                    type="button"
                    className="post-it-mini-btn"
                    onClick={() => { setDetalleItem(item); setNuevaNota(''); }}
                  >
                    <MessageSquarePlus size={13} />
                    Notas ({notesCount})
                  </button>

                  {item.status !== 'DONE' && (
                    <button
                      type="button"
                      className={`post-it-mini-btn ${item.status === 'REVIEW' ? 'post-it-mini-btn--validate' : 'post-it-mini-btn--advance'}`}
                      onClick={() => handleAdvance(item)}
                      title={
                        item.status === 'REVIEW'
                          ? 'Validar cierre definitivo'
                          : critical && !puedeValidarCierre(item) && item.status === 'IN_PROGRESS'
                            ? 'Enviar a validación de superior'
                            : 'Avanzar columna'
                      }
                    >
                      {item.status === 'REVIEW' ? (
                        <>
                          <ShieldCheck size={13} />
                          {puedeValidarCierre(item) ? 'Validar' : 'Revisión'}
                        </>
                      ) : (
                        <>
                          Avanzar <MoveRight size={13} />
                        </>
                      )}
                    </button>
                  )}
                </div>
              </div>
            );
          })}
          {columnItems.length === 0 && (
            <div className="empty-column">Arrastra notas aquí</div>
          )}
        </div>
      </div>
    );
  };

  return (
    <div className="tickets-container">
      <datalist id="soporte-salones-unif">
        <option value="Oficina Admin" />
        {salonesHorarios.map((s) => (
          <option key={s} value={s} />
        ))}
      </datalist>

      {/* Banner de notificaciones para Superusuario / Superiores */}
      {esSuperiorSoporte && alertasPendientes.length > 0 && (
        <div className="card unif-superior-alerts">
          <div className="unif-superior-alerts__head">
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.45rem', fontWeight: 800 }}>
              <Bell size={16} style={{ color: 'var(--mc-primary)' }} />
              Notificaciones de asignación ({alertasPendientes.length})
            </span>
            <span style={{ fontSize: '0.76rem', color: 'var(--sp-text-secondary)' }}>
              {sinAsignarCount} ticket(s) sin asignar en total
            </span>
          </div>
          <div className="unif-superior-alerts__list">
            {alertasPendientes.slice(0, 4).map((al) => (
              <div key={al.id} className="unif-superior-alert-item">
                <span>
                  <strong>{al.titulo}:</strong> {al.mensaje}
                </span>
                <button
                  type="button"
                  className="btn btn-outline"
                  style={{ padding: '0.2rem 0.55rem', fontSize: '0.72rem' }}
                  onClick={() => marcarNotificacionLeida(al.id)}
                >
                  Enterado
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Aviso de rol para Operativos */}
      {esOperativoSoporte && (
        <div className="unif-role-banner">
          <Lock size={15} />
          <span>
            Vista de <strong>Soporte Operativo</strong>: ves únicamente tus tickets asignados y los que reportes. Al crear una tarea se notifica a tus superiores para su asignación. Puedes agregar notas inmutables y avanzar el estado.
          </span>
        </div>
      )}

      {/* Barra superior: Switch rápido Pizarra / Asignaciones + Acciones */}
      <div className="page-actions unif-toolbar">
        <div className="unif-mode-switch" role="tablist" aria-label="Cambiar vista">
          <button
            type="button"
            role="tab"
            aria-selected={modoVista === 'pizarra'}
            className={modoVista === 'pizarra' ? 'active' : ''}
            onClick={() => setModoVista('pizarra')}
          >
            <Columns3 size={16} />
            Pizarra
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={modoVista === 'asignaciones'}
            className={modoVista === 'asignaciones' ? 'active' : ''}
            onClick={() => setModoVista('asignaciones')}
          >
            <ListChecks size={16} />
            Asignaciones ({registrosVisibles.length})
          </button>
        </div>

        <div className="unif-filters">
          <div className="search-bar" style={{ minWidth: '220px' }}>
            <Search size={16} className="search-icon" />
            <input
              type="text"
              className="form-input"
              placeholder="Buscar folio, aula, falla..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
            />
          </div>

          <select
            className="form-input"
            style={{ width: 'auto' }}
            value={prioridadFiltro}
            onChange={(e) => setPrioridadFiltro(e.target.value)}
          >
            <option value="Todas">Prioridad: Todas</option>
            {PRIORIDADES.map((p) => (
              <option key={p} value={p}>{p}</option>
            ))}
          </select>

          <button
            type="button"
            className="btn btn-outline"
            onClick={() => setShowQrScanner(true)}
            title="Escanear código QR de una PC para levantar reporte"
          >
            <QrCode size={16} />
            Escanear QR PC
          </button>

          <button
            type="button"
            className={`btn ${showForm ? 'btn-outline' : 'btn-primary'}`}
            onClick={() => setShowForm((p) => !p)}
          >
            {showForm ? <X size={16} /> : <Plus size={16} />}
            {showForm ? 'Cancelar' : 'Nuevo Ticket / Tarea'}
          </button>
        </div>
      </div>

      {/* Formulario unificado para crear Ticket / Tarea */}
      {showForm && (
        <div className="card new-ticket-form">
          <h3 style={{ margin: '0 0 0.85rem', fontSize: '1.05rem' }}>
            Nuevo Ticket / Tarea {esOperativoSoporte ? '(se notificará a superiores para asignación)' : '(asignación manual)'}
          </h3>

          {pcVinculada && (
            <div className="qr-linked-pc-banner">
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
                <Monitor size={16} />
                <strong>{pcVinculada.etiqueta}</strong> · {pcVinculada.labNombre} · QR: <code>{pcVinculada.qrNumero}</code>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                <label style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem', fontSize: '0.78rem', cursor: 'pointer' }}>
                  <input
                    type="checkbox"
                    checked={marcarPcConFalla}
                    onChange={(e) => setMarcarPcConFalla(e.target.checked)}
                  />
                  Marcar PC como &quot;Con falla&quot;
                </label>
                <button type="button" className="btn btn-outline" style={{ padding: '0.2rem 0.45rem' }} onClick={() => setPcVinculada(null)}>
                  <X size={13} />
                </button>
              </div>
            </div>
          )}

          <div className="quick-fault-chips">
            {FALLAS_RAPIDAS_PC.map((f) => (
              <button key={f.label} type="button" className="quick-fault-chip" onClick={() => handleFallaRapida(f)}>
                {f.label}
              </button>
            ))}
          </div>

          <form onSubmit={handleSubmitNuevo}>
            <div className="form-grid">
              <div className="form-group">
                <label className="form-label">Título / Falla *</label>
                <input
                  type="text"
                  className="form-input"
                  required
                  placeholder="Ej. Proyector sin señal en 109"
                  value={formData.title}
                  onChange={(e) => setFormData({ ...formData, title: e.target.value })}
                />
              </div>

              <div className="form-group">
                <label className="form-label">Aula / Laboratorio</label>
                <input
                  type="text"
                  list="soporte-salones-unif"
                  className="form-input"
                  placeholder="Ej. M02, 506, 110..."
                  value={formData.aula}
                  onChange={(e) => setFormData({ ...formData, aula: e.target.value })}
                />
              </div>

              <div className="form-group">
                <label className="form-label">Categoría</label>
                <select
                  className="form-input"
                  value={formData.category}
                  onChange={(e) => setFormData({ ...formData, category: e.target.value })}
                >
                  {CATEGORIAS.map((c) => (
                    <option key={c} value={c}>{c}</option>
                  ))}
                </select>
              </div>

              <div className="form-group">
                <label className="form-label">Prioridad</label>
                <select
                  className="form-input"
                  value={formData.prioridad}
                  onChange={(e) => setFormData({ ...formData, prioridad: e.target.value })}
                >
                  {PRIORIDADES.map((p) => (
                    <option key={p} value={p}>{p}</option>
                  ))}
                </select>
              </div>
            </div>

            {esSuperiorSoporte && (
              <div className="form-group" style={{ marginTop: '0.75rem', maxWidth: '340px' }}>
                <label className="form-label">Asignar manualmente a (opcional)</label>
                <select
                  className="form-input"
                  value={formData.assignee}
                  onChange={(e) => setFormData({ ...formData, assignee: e.target.value })}
                >
                  <option value="">Dejar sin asignar por ahora</option>
                  {equipoSoporte.map((m) => (
                    <option key={m} value={m}>{m}</option>
                  ))}
                </select>
              </div>
            )}

            <div className="form-group" style={{ marginTop: '0.75rem' }}>
              <label className="form-label">Descripción detallada *</label>
              <textarea
                ref={descInputRef}
                className="form-input"
                rows={2}
                required
                placeholder="Describe el problema o actividad a realizar..."
                value={formData.description}
                onChange={(e) => setFormData({ ...formData, description: e.target.value })}
              />
            </div>

            <div style={{ marginTop: '0.85rem', display: 'flex', justifyContent: 'flex-end', gap: '0.5rem' }}>
              <button type="button" className="btn btn-outline" onClick={() => setShowForm(false)}>
                Cancelar
              </button>
              <button type="submit" className="btn btn-primary" disabled={saving}>
                <Send size={15} />
                {saving ? 'Guardando...' : esOperativoSoporte ? 'Crear y notificar a superiores' : 'Crear ticket'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* ═══ VISTA A: PIZARRA KANBAN ═══ */}
      {modoVista === 'pizarra' && (
        <div className="board-wrapper">
          <div className="kanban-board kanban-board--4col">
            {renderKanbanColumn('TODO', 'Pendiente')}
            {renderKanbanColumn('IN_PROGRESS', 'En Proceso')}
            {renderKanbanColumn('REVIEW', 'Por Validar (Críticas)')}
            {renderKanbanColumn('DONE', 'Concluido')}
          </div>
        </div>
      )}

      {/* ═══ VISTA B: ASIGNACIONES (TABLA OPERATIVA) ═══ */}
      {modoVista === 'asignaciones' && (
        <div className="card" style={{ padding: 0, overflow: 'hidden' }}>
          <div className="unif-list-tabs">
            <button
              type="button"
              className={tabLista === 'activos' ? 'active' : ''}
              onClick={() => setTabLista('activos')}
            >
              Activos / Pendientes ({activosLista.length})
            </button>
            <button
              type="button"
              className={tabLista === 'concluidos' ? 'active' : ''}
              onClick={() => setTabLista('concluidos')}
            >
              Concluidos ({concluidosLista.length})
            </button>
          </div>

          <div className="table-container" style={{ border: 'none', borderRadius: 0 }}>
            <table>
              <thead>
                <tr>
                  <th>Folio</th>
                  <th>Espacio</th>
                  <th>Incidencia / Tarea</th>
                  <th>Prioridad</th>
                  <th>Responsable</th>
                  <th>Estatus</th>
                  <th>Acciones</th>
                </tr>
              </thead>
              <tbody>
                {filasLista.length === 0 ? (
                  <tr>
                    <td colSpan={7} style={{ textAlign: 'center', padding: '2rem', color: 'var(--sp-text-secondary)' }}>
                      No hay registros en esta pestaña.
                    </td>
                  </tr>
                ) : (
                  filasLista.map((item) => (
                    <tr key={item.id}>
                      <td>#{item.folio || '—'}</td>
                      <td className="font-medium">{item.aula || 'General'}</td>
                      <td>
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>
                          <strong>{item.title}</strong>
                          <span style={{ fontSize: '0.76rem', color: 'var(--sp-text-secondary)' }}>
                            {item.description}
                          </span>
                        </div>
                      </td>
                      <td>{getPriorityBadge(item.prioridad)}</td>
                      <td>
                        {esSuperiorSoporte ? (
                          <select
                            className="form-input"
                            style={{ padding: '0.28rem 0.5rem', fontSize: '0.78rem', minWidth: '145px' }}
                            value={item.assignee || ''}
                            onChange={(e) => handleManualAssign(item, e.target.value)}
                          >
                            <option value="">Sin asignar</option>
                            {item.assignee && !equipoSoporte.includes(item.assignee) && (
                              <option value={item.assignee}>{item.assignee}</option>
                            )}
                            {equipoSoporte.map((m) => (
                              <option key={m} value={m}>{m}</option>
                            ))}
                          </select>
                        ) : (
                          <span>{item.assignee || 'Sin asignar'}</span>
                        )}
                      </td>
                      <td>{getStatusBadge(item.status)}</td>
                      <td>
                        <div style={{ display: 'flex', gap: '0.35rem', alignItems: 'center', flexWrap: 'wrap' }}>
                          <button
                            type="button"
                            className="btn btn-outline"
                            style={{ padding: '0.3rem 0.55rem', fontSize: '0.74rem' }}
                            onClick={() => { setDetalleItem(item); setNuevaNota(''); }}
                          >
                            <MessageSquarePlus size={13} />
                            Notas ({item.seguimiento?.length || 0})
                          </button>

                          {item.status !== 'DONE' && (
                            <button
                              type="button"
                              className="btn btn-primary"
                              style={{ padding: '0.3rem 0.55rem', fontSize: '0.74rem' }}
                              onClick={() => handleAdvance(item)}
                            >
                              {item.status === 'REVIEW' ? (
                                <><ShieldCheck size={13} /> Validar</>
                              ) : (
                                <>Avanzar <MoveRight size={13} /></>
                              )}
                            </button>
                          )}

                          {esSuperusuario && (
                            <>
                              <button
                                type="button"
                                className="btn btn-outline"
                                style={{ padding: '0.3rem' }}
                                onClick={() => abrirEdicionSuperusuario(item)}
                                title="Editar (Superusuario)"
                              >
                                <Edit3 size={14} />
                              </button>
                              <button
                                type="button"
                                className="btn btn-outline"
                                style={{ padding: '0.3rem', color: 'var(--mc-danger)' }}
                                onClick={() => handleDelete(item)}
                                title="Eliminar (Superusuario)"
                              >
                                <Trash2 size={14} />
                              </button>
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ═══ MODAL DE NOTAS DE SEGUIMIENTO INMUTABLES ═══ */}
      {detalleVivo && (
        <div className="modal-overlay" onClick={() => setDetalleItem(null)}>
          <div className="modal-content card" onClick={(e) => e.stopPropagation()} style={{ maxWidth: '580px' }}>
            <div className="modal-header">
              <div>
                <h3>{detalleVivo.title}</h3>
                <span style={{ fontSize: '0.78rem', color: 'var(--sp-text-secondary)' }}>
                  {detalleVivo.aula || 'Sin aula'} · {detalleVivo.category} · Prioridad {detalleVivo.prioridad} · {detalleVivo.assignee || 'Sin asignar'}
                </span>
              </div>
              <button type="button" className="modal-close" onClick={() => setDetalleItem(null)}>
                <X size={18} />
              </button>
            </div>

            <p style={{ margin: '0 0 0.85rem', fontSize: '0.84rem', color: 'var(--sp-text-secondary)' }}>
              {detalleVivo.description}
            </p>

            {esCritica(detalleVivo) && detalleVivo.status !== 'DONE' && (
              <div className="unif-critical-notice">
                <AlertTriangle size={15} />
                <span>
                  Incidencia <strong>{detalleVivo.prioridad}</strong>: el cierre definitivo requiere validación de un superior o del solicitante.
                </span>
              </div>
            )}

            <div className="unif-notes-history">
              <div className="unif-notes-history__head">
                <strong>Bitácora de seguimiento (solo lectura · no eliminable)</strong>
                <span>{detalleVivo.seguimiento?.length || 0} nota(s)</span>
              </div>
              {(!detalleVivo.seguimiento || detalleVivo.seguimiento.length === 0) ? (
                <p className="unif-notes-empty">Aún no hay notas de seguimiento registradas.</p>
              ) : (
                <ul className="unif-notes-list">
                  {detalleVivo.seguimiento.map((n) => (
                    <li key={n.id}>
                      <div className="unif-note-meta">
                        <strong>{n.autor}</strong>
                        <span>{n.fecha} · {n.hora}</span>
                      </div>
                      <p>{n.texto}</p>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <form onSubmit={handleAgregarNota} style={{ marginTop: '0.85rem' }}>
              <label className="form-label">Agregar nota de seguimiento</label>
              <textarea
                className="form-input"
                rows={2}
                required
                placeholder="Ej. Se revisó fuente de poder, se reemplaza cable HDMI..."
                value={nuevaNota}
                onChange={(e) => setNuevaNota(e.target.value)}
              />
              <div className="modal-actions">
                <button type="button" className="btn btn-outline" onClick={() => setDetalleItem(null)}>
                  Cerrar
                </button>
                <button type="submit" className="btn btn-primary" disabled={guardandoNota}>
                  <CheckCircle2 size={15} />
                  {guardandoNota ? 'Guardando...' : 'Agregar nota'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ═══ MODAL DE EDICIÓN COMPLETA (EXCLUSIVO SUPERUSUARIO) ═══ */}
      {editModalItem && esSuperusuario && (
        <div className="modal-overlay" onClick={() => setEditModalItem(null)}>
          <div className="modal-content card" onClick={(e) => e.stopPropagation()} style={{ maxWidth: '560px' }}>
            <div className="modal-header">
              <h3>Editar Ticket / Tarea (Control Total Superusuario)</h3>
              <button type="button" className="modal-close" onClick={() => setEditModalItem(null)}>
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleGuardarEdicionSuperusuario} className="rec-form">
              <div className="form-group">
                <label className="form-label">Título *</label>
                <input
                  type="text"
                  className="form-input"
                  required
                  value={editForm.title}
                  onChange={(e) => setEditForm({ ...editForm, title: e.target.value })}
                />
              </div>

              <div className="rec-form-grid">
                <div className="form-group">
                  <label className="form-label">Aula / Espacio</label>
                  <input
                    type="text"
                    list="soporte-salones-unif"
                    className="form-input"
                    value={editForm.aula}
                    onChange={(e) => setEditForm({ ...editForm, aula: e.target.value })}
                  />
                </div>
                <div className="form-group">
                  <label className="form-label">Categoría</label>
                  <select
                    className="form-input"
                    value={editForm.category}
                    onChange={(e) => setEditForm({ ...editForm, category: e.target.value })}
                  >
                    {CATEGORIAS.map((c) => <option key={c} value={c}>{c}</option>)}
                  </select>
                </div>
              </div>

              <div className="rec-form-grid">
                <div className="form-group">
                  <label className="form-label">Prioridad</label>
                  <select
                    className="form-input"
                    value={editForm.prioridad}
                    onChange={(e) => setEditForm({ ...editForm, prioridad: e.target.value })}
                  >
                    {PRIORIDADES.map((p) => <option key={p} value={p}>{p}</option>)}
                  </select>
                </div>
                <div className="form-group">
                  <label className="form-label">Estatus</label>
                  <select
                    className="form-input"
                    value={editForm.status}
                    onChange={(e) => setEditForm({ ...editForm, status: e.target.value })}
                  >
                    <option value="TODO">Pendiente</option>
                    <option value="IN_PROGRESS">En Proceso</option>
                    <option value="REVIEW">Por Validar</option>
                    <option value="DONE">Concluido</option>
                  </select>
                </div>
              </div>

              <div className="form-group">
                <label className="form-label">Responsable (manual)</label>
                <select
                  className="form-input"
                  value={editForm.assignee}
                  onChange={(e) => setEditForm({ ...editForm, assignee: e.target.value })}
                >
                  <option value="">Sin asignar</option>
                  {editForm.assignee && !equipoSoporte.includes(editForm.assignee) && (
                    <option value={editForm.assignee}>{editForm.assignee}</option>
                  )}
                  {equipoSoporte.map((m) => <option key={m} value={m}>{m}</option>)}
                </select>
              </div>

              <div className="form-group">
                <label className="form-label">Descripción</label>
                <textarea
                  className="form-input"
                  rows={3}
                  value={editForm.description}
                  onChange={(e) => setEditForm({ ...editForm, description: e.target.value })}
                />
              </div>

              <div className="modal-actions">
                <button type="button" className="btn btn-outline" onClick={() => setEditModalItem(null)}>
                  Cancelar
                </button>
                <button type="submit" className="btn btn-primary" disabled={saving}>
                  {saving ? 'Guardando...' : 'Guardar cambios'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Escáner QR de PCs */}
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
