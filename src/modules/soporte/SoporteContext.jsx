import { createContext, useContext, useState, useEffect, useMemo, useCallback } from 'react';
import { collection, query, onSnapshot } from 'firebase/firestore';
import { db } from '../../firebase';
import {
  SOPORTE_COLLECTIONS,
  subscribeSoporteCollection,
  addSoporteDoc,
  setSoporteDoc,
  updateSoporteDoc,
  deleteSoporteDoc,
  seedColeccionesSoporteVacias,
  readLocalFallback,
  writeLocalFallback,
} from './services/soporteFirestore';
import {
  initialTasks,
  initialTickets,
  initialLaboratorios,
  initialMantenimiento,
  initialQuejas,
  initialEventos,
  initialRecurrentes,
  SOPORTE_TEAM,
  SOPORTE_CATEGORY_ASSIGNEES,
} from './data/seedData';
import { getListaSalonesHorarios } from './utils/horariosSync';
import { toast } from './components/Toast';

const SoporteContext = createContext(null);

const normalizeLabs = (rawLabs) =>
  rawLabs.map((lab) => {
    const fallbackPrefix = `QR-${(lab.codigo || 'LAB').replace(/^LAB-?/i, '')}`;
    return {
      ...lab,
      pcs: (lab.pcs || []).map((pc, idx) => ({
        ...pc,
        qrNumero:
          pc.qrNumero ||
          `${fallbackPrefix}-${String(pc.numero || idx + 1).padStart(2, '0')}`,
      })),
    };
  });

function sortByCreatedOrFolio(items) {
  return [...items].sort((a, b) => {
    const tA = a.createdAt?.toMillis ? a.createdAt.toMillis() : (a.createdAtMs || 0);
    const tB = b.createdAt?.toMillis ? b.createdAt.toMillis() : (b.createdAtMs || 0);
    if (tA !== tB) return tB - tA;
    return (Number(b.folio) || 0) - (Number(a.folio) || 0);
  });
}

export function SoporteProvider({ usuario, horariosDinamicos, simulacion, ocupacion, systemConfig, children }) {
  const esSuperusuario = usuario?.rol === 'superadmin';
  const esAdminSoporte = usuario?.rol === 'admin' || esSuperusuario;
  const esSuperiorSoporte = esAdminSoporte;
  const esSoporte = esAdminSoporte || usuario?.rol === 'soporte' || usuario?.rol === 'servicio';
  const esOperativoSoporte = esSoporte && !esSuperiorSoporte;

  const [tasks, setTasks] = useState([]);
  const [tickets, setTickets] = useState([]);
  const [labs, setLabs] = useState([]);
  const [mantenimiento, setMantenimiento] = useState([]);
  const [quejas, setQuejas] = useState([]);
  const [eventos, setEventos] = useState([]);
  const [bitacoras, setBitacoras] = useState([]);
  const [recurrentes, setRecurrentes] = useState([]);
  const [recurrentesChecks, setRecurrentesChecks] = useState([]);
  const [multimedia, setMultimedia] = useState([]);
  const [notificacionesSuperiores, setNotificacionesSuperiores] = useState([]);
  const [prestamosLista, setPrestamosLista] = useState([]);
  const [prestamosActivos, setPrestamosActivos] = useState(0);
  const [bitacoraTotal, setBitacoraTotal] = useState(0);

  const [cargando, setCargando] = useState(true);
  const [modoLocal, setModoLocal] = useState(false);
  const [seeding, setSeeding] = useState(false);

  useEffect(() => {
    if (!esSoporte) return undefined;

    let loadedCount = 0;
    const markLoaded = () => {
      loadedCount += 1;
      if (loadedCount >= 5) setCargando(false);
    };

    const handleFallback = (key, setter, defaultData, transform = (x) => x) => () => {
      setModoLocal(true);
      const local = readLocalFallback(
        key,
        defaultData.map((d, idx) => ({ id: d.id || `local-${key}-${idx + 1}`, ...d }))
      );
      setter(transform(local));
      markLoaded();
    };

    const unsubs = [
      subscribeSoporteCollection(
        SOPORTE_COLLECTIONS.tareas,
        (items) => {
          setTasks(sortByCreatedOrFolio(items));
          markLoaded();
        },
        handleFallback('tareas', setTasks, initialTasks)
      ),
      subscribeSoporteCollection(
        SOPORTE_COLLECTIONS.tickets,
        (items) => {
          setTickets(sortByCreatedOrFolio(items));
          markLoaded();
        },
        handleFallback('tickets', setTickets, initialTickets)
      ),
      subscribeSoporteCollection(
        SOPORTE_COLLECTIONS.laboratorios,
        (items) => {
          setLabs(normalizeLabs(items).sort((a, b) => (a.codigo || '').localeCompare(b.codigo || '')));
          markLoaded();
        },
        handleFallback('laboratorios', setLabs, initialLaboratorios, normalizeLabs)
      ),
      subscribeSoporteCollection(
        SOPORTE_COLLECTIONS.mantenimiento,
        (items) => {
          setMantenimiento(sortByCreatedOrFolio(items));
          markLoaded();
        },
        handleFallback('mantenimiento', setMantenimiento, initialMantenimiento)
      ),
      subscribeSoporteCollection(
        SOPORTE_COLLECTIONS.quejas,
        (items) => {
          setQuejas(sortByCreatedOrFolio(items));
          markLoaded();
        },
        handleFallback('quejas', setQuejas, initialQuejas)
      ),
      subscribeSoporteCollection(
        SOPORTE_COLLECTIONS.eventos,
        (items) => {
          setEventos(
            [...items].sort((a, b) =>
              (a.fecha || '').localeCompare(b.fecha || '') ||
              (a.horaInicio || '').localeCompare(b.horaInicio || '')
            )
          );
          markLoaded();
        },
        handleFallback('eventos', setEventos, initialEventos)
      ),
      subscribeSoporteCollection(
        SOPORTE_COLLECTIONS.bitacoras,
        (items) => {
          setBitacoras(
            [...items].sort((a, b) =>
              (b.fecha || '').localeCompare(a.fecha || '') ||
              (a.horaInicio || '').localeCompare(b.horaInicio || '')
            )
          );
          markLoaded();
        },
        handleFallback('bitacoras', setBitacoras, [])
      ),
      subscribeSoporteCollection(
        SOPORTE_COLLECTIONS.recurrentes,
        (items) => {
          setRecurrentes(
            [...items].sort((a, b) =>
              (Number(a.orden) || 999) - (Number(b.orden) || 999) ||
              (a.horaSugerida || '').localeCompare(b.horaSugerida || '')
            )
          );
          markLoaded();
        },
        handleFallback('recurrentes', setRecurrentes, initialRecurrentes)
      ),
      subscribeSoporteCollection(
        SOPORTE_COLLECTIONS.recurrentesChecks,
        (items) => {
          setRecurrentesChecks(items);
          markLoaded();
        },
        handleFallback('recurrentesChecks', setRecurrentesChecks, [])
      ),
      subscribeSoporteCollection(
        SOPORTE_COLLECTIONS.multimedia,
        (items) => {
          setMultimedia(
            [...items].sort((a, b) => (a.codigo || a.nombre || '').localeCompare(b.codigo || b.nombre || '', 'es'))
          );
          markLoaded();
        },
        handleFallback('multimedia', setMultimedia, [])
      ),
      subscribeSoporteCollection(
        SOPORTE_COLLECTIONS.notificaciones,
        (items) => {
          setNotificacionesSuperiores(sortByCreatedOrFolio(items));
          markLoaded();
        },
        handleFallback('notificaciones', setNotificacionesSuperiores, [])
      ),
    ];

    // Métricas cruzadas desde horarios (préstamos activos y bitácoras)
    const unsubPrestamos = onSnapshot(
      query(collection(db, 'prestamos_proyectores')),
      (snap) => {
        const docs = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
        setPrestamosLista(docs);
        const activos = docs.filter((data) => {
          const aprobado = (data.estadoAprobacion || 'aprobado') === 'aprobado';
          return aprobado && data.estado !== 'devuelto' && data.estatus !== 'devuelto' && !data.devuelto;
        }).length;
        setPrestamosActivos(activos);
      },
      () => {}
    );

    const unsubBitacora = onSnapshot(
      query(collection(db, 'bitacora_lab')),
      (snap) => setBitacoraTotal(snap.size),
      () => {}
    );

    const timeout = setTimeout(() => setCargando(false), 3000);

    return () => {
      clearTimeout(timeout);
      unsubs.forEach((u) => u && u());
      unsubPrestamos();
      unsubBitacora();
    };
  }, [esSoporte]);

function taskStatusToTicket(estatus = 'Pendiente') {
  const s = String(estatus).toLowerCase();
  if (s === 'concluido') return 'DONE';
  if (s === 'por validar') return 'REVIEW';
  if (s === 'en proceso') return 'IN_PROGRESS';
  return 'TODO';
}

function ticketStatusToTask(status = 'TODO') {
  if (status === 'DONE') return 'Concluido';
  if (status === 'REVIEW') return 'Por validar';
  if (status === 'IN_PROGRESS') return 'En proceso';
  return 'Pendiente';
}

// ── CRUD Tareas (Asignaciones) con sincronización bidireccional a Tickets ──
  const crearTarea = useCallback(
    async (nuevaTarea) => {
      const nextFolio = tasks.reduce((max, t) => Math.max(max, Number(t.folio) || 0), 0) + 1;
      const nextTicketFolio = tickets.reduce((max, t) => Math.max(max, Number(t.folio) || 0), 0) + 1;
      const nowMs = Date.now();
      const payload = {
        ...nuevaTarea,
        folio: nextFolio,
        origen: nuevaTarea.origen || 'asignacion',
        creadoPor: usuario?.nombre || usuario?.email || 'Soporte',
        creadoPorEmail: usuario?.email || '',
        createdAtMs: nowMs,
      };

      const syncedTicketBase = {
        folio: nextTicketFolio,
        title: payload.descripcion || `Tarea en ${payload.aula || 'Soporte'}`,
        aula: payload.aula || '',
        description:
          payload.observaciones && payload.observaciones !== 'Asignación nueva'
            ? payload.observaciones
            : `Asignación (${payload.categoria || 'General'}) · Entrega: ${payload.entrega || 'Por definir'}`,
        category: payload.categoria || 'General',
        assignee: payload.laboratorista && payload.laboratorista !== 'Sin asignar' ? payload.laboratorista : '',
        status: taskStatusToTicket(payload.estatus),
        prioridad: payload.prioridad || 'Media',
        origen: 'asignacion',
        reportadoPor: payload.creadoPor,
        createdAtMs: nowMs,
      };

      if (modoLocal) {
        const taskId = `local-tarea-${nowMs}`;
        const ticketId = `local-ticket-${nowMs + 1}`;
        const nextTasks = [{ id: taskId, ...payload, linkedTicketId: ticketId }, ...tasks];
        const nextTickets = [{ id: ticketId, ...syncedTicketBase, linkedTaskId: taskId }, ...tickets];
        setTasks(nextTasks);
        setTickets(nextTickets);
        writeLocalFallback('tareas', nextTasks);
        writeLocalFallback('tickets', nextTickets);
      } else {
        const taskId = await addSoporteDoc(SOPORTE_COLLECTIONS.tareas, payload);
        try {
          const ticketId = await addSoporteDoc(SOPORTE_COLLECTIONS.tickets, {
            ...syncedTicketBase,
            linkedTaskId: taskId,
          });
          await updateSoporteDoc(SOPORTE_COLLECTIONS.tareas, taskId, { linkedTicketId: ticketId });
        } catch (err) {
          console.warn('[Soporte] No se pudo vincular ticket espejo:', err);
        }
      }
      window.dispatchEvent(
        new CustomEvent('soporte-notification', {
          detail: { text: `Nueva tarea asignada a ${payload.laboratorista}: ${payload.descripcion}` },
        })
      );
    },
    [tasks, tickets, modoLocal, usuario]
  );

  const actualizarTarea = useCallback(
    async (id, cambios) => {
      const taskActual = tasks.find((t) => t.id === id);
      const linkedTicket = tickets.find(
        (tk) => (taskActual?.linkedTicketId && tk.id === taskActual.linkedTicketId) || tk.linkedTaskId === id
      );

      const cambiosTicket = {};
      if (cambios.estatus !== undefined) cambiosTicket.status = taskStatusToTicket(cambios.estatus);
      if (cambios.laboratorista !== undefined) {
        cambiosTicket.assignee = cambios.laboratorista === 'Sin asignar' ? '' : cambios.laboratorista;
      }
      if (cambios.aula !== undefined) cambiosTicket.aula = cambios.aula;
      if (cambios.descripcion !== undefined) cambiosTicket.title = cambios.descripcion;
      if (cambios.queSeRealizo !== undefined) cambiosTicket.queSeRealizo = cambios.queSeRealizo;

      if (modoLocal) {
        const next = tasks.map((t) => (t.id === id ? { ...t, ...cambios } : t));
        setTasks(next);
        writeLocalFallback('tareas', next);
        if (linkedTicket && Object.keys(cambiosTicket).length > 0) {
          const nextTk = tickets.map((tk) => (tk.id === linkedTicket.id ? { ...tk, ...cambiosTicket } : tk));
          setTickets(nextTk);
          writeLocalFallback('tickets', nextTk);
        }
      } else {
        await updateSoporteDoc(SOPORTE_COLLECTIONS.tareas, id, cambios);
        if (linkedTicket && Object.keys(cambiosTicket).length > 0) {
          updateSoporteDoc(SOPORTE_COLLECTIONS.tickets, linkedTicket.id, cambiosTicket).catch(() => {});
        }
      }
    },
    [tasks, tickets, modoLocal]
  );

  const eliminarTarea = useCallback(
    async (id) => {
      const taskActual = tasks.find((t) => t.id === id);
      const linkedTicket = tickets.find(
        (tk) => (taskActual?.linkedTicketId && tk.id === taskActual.linkedTicketId) || tk.linkedTaskId === id
      );
      if (modoLocal) {
        const next = tasks.filter((t) => t.id !== id);
        setTasks(next);
        writeLocalFallback('tareas', next);
        if (linkedTicket) {
          const nextTk = tickets.filter((tk) => tk.id !== linkedTicket.id);
          setTickets(nextTk);
          writeLocalFallback('tickets', nextTk);
        }
      } else {
        await deleteSoporteDoc(SOPORTE_COLLECTIONS.tareas, id);
        if (linkedTicket) {
          deleteSoporteDoc(SOPORTE_COLLECTIONS.tickets, linkedTicket.id).catch(() => {});
        }
      }
    },
    [tasks, tickets, modoLocal]
  );

  // ── CRUD Tickets (Fallas Kanban) con sincronización bidireccional a Asignaciones ──
  const crearTicket = useCallback(
    async (nuevoTicket) => {
      const nextFolio = tickets.reduce((max, t) => Math.max(max, Number(t.folio) || 0), 0) + 1;
      const nextTaskFolio = tasks.reduce((max, t) => Math.max(max, Number(t.folio) || 0), 0) + 1;
      const nowMs = Date.now();
      const fechaHoy = new Date().toLocaleDateString('es-MX');
      const payload = {
        ...nuevoTicket,
        folio: nextFolio,
        fecha: nuevoTicket.fecha || fechaHoy,
        status: nuevoTicket.status || 'TODO',
        origen: nuevoTicket.origen || 'ticket',
        reportadoPor: nuevoTicket.reportadoPor || usuario?.nombre || usuario?.email || 'Soporte',
        createdAtMs: nowMs,
      };

      const syncedTaskBase = {
        folio: nextTaskFolio,
        fecha: payload.fecha,
        aula: payload.aula || 'Por definir',
        laboratorista: payload.assignee || 'Sin asignar',
        correo: usuario?.email || '',
        categoria: payload.category || 'General',
        descripcion: payload.title,
        prioridad: payload.prioridad || 'Media',
        entrega: 'Ticket Kanban',
        estatus: ticketStatusToTask(payload.status),
        observaciones: payload.description || '',
        queSeRealizo: '',
        origen: payload.origen,
        creadoPor: payload.reportadoPor,
        createdAtMs: nowMs,
      };

      if (modoLocal) {
        const ticketId = `local-ticket-${nowMs}`;
        const taskId = `local-tarea-${nowMs + 1}`;
        const nextTickets = [{ id: ticketId, ...payload, linkedTaskId: taskId }, ...tickets];
        const nextTasks = [{ id: taskId, ...syncedTaskBase, linkedTicketId: ticketId }, ...tasks];
        setTickets(nextTickets);
        setTasks(nextTasks);
        writeLocalFallback('tickets', nextTickets);
        writeLocalFallback('tareas', nextTasks);
      } else {
        const ticketId = await addSoporteDoc(SOPORTE_COLLECTIONS.tickets, payload);
        try {
          const taskId = await addSoporteDoc(SOPORTE_COLLECTIONS.tareas, {
            ...syncedTaskBase,
            linkedTicketId: ticketId,
          });
          await updateSoporteDoc(SOPORTE_COLLECTIONS.tickets, ticketId, { linkedTaskId: taskId });
        } catch (err) {
          console.warn('[Soporte] No se pudo vincular tarea espejo:', err);
        }
      }
      window.dispatchEvent(
        new CustomEvent('soporte-notification', {
          detail: { text: `Nuevo ticket #${nextFolio}: ${payload.title}${payload.aula ? ` (${payload.aula})` : ''}` },
        })
      );
    },
    [tickets, tasks, modoLocal, usuario]
  );

  const actualizarTicket = useCallback(
    async (id, cambios) => {
      const ticketActual = tickets.find((tk) => tk.id === id);
      const linkedTask = tasks.find(
        (t) => (ticketActual?.linkedTaskId && t.id === ticketActual.linkedTaskId) || t.linkedTicketId === id
      );

      const cambiosTask = {};
      if (cambios.status !== undefined) cambiosTask.estatus = ticketStatusToTask(cambios.status);
      if (cambios.assignee !== undefined) {
        cambiosTask.laboratorista = cambios.assignee || 'Sin asignar';
      }
      if (cambios.aula !== undefined) cambiosTask.aula = cambios.aula;
      if (cambios.title !== undefined) cambiosTask.descripcion = cambios.title;
      if (cambios.queSeRealizo !== undefined) cambiosTask.queSeRealizo = cambios.queSeRealizo;

      if (modoLocal) {
        const next = tickets.map((t) => (t.id === id ? { ...t, ...cambios } : t));
        setTickets(next);
        writeLocalFallback('tickets', next);
        if (linkedTask && Object.keys(cambiosTask).length > 0) {
          const nextTasks = tasks.map((t) => (t.id === linkedTask.id ? { ...t, ...cambiosTask } : t));
          setTasks(nextTasks);
          writeLocalFallback('tareas', nextTasks);
        }
      } else {
        await updateSoporteDoc(SOPORTE_COLLECTIONS.tickets, id, cambios);
        if (linkedTask && Object.keys(cambiosTask).length > 0) {
          updateSoporteDoc(SOPORTE_COLLECTIONS.tareas, linkedTask.id, cambiosTask).catch(() => {});
        }
      }
    },
    [tickets, tasks, modoLocal]
  );

  const eliminarTicket = useCallback(
    async (id) => {
      const ticketActual = tickets.find((tk) => tk.id === id);
      const linkedTask = tasks.find(
        (t) => (ticketActual?.linkedTaskId && t.id === ticketActual.linkedTaskId) || t.linkedTicketId === id
      );
      if (modoLocal) {
        const next = tickets.filter((t) => t.id !== id);
        setTickets(next);
        writeLocalFallback('tickets', next);
        if (linkedTask) {
          const nextTasks = tasks.filter((t) => t.id !== linkedTask.id);
          setTasks(nextTasks);
          writeLocalFallback('tareas', nextTasks);
        }
      } else {
        await deleteSoporteDoc(SOPORTE_COLLECTIONS.tickets, id);
        if (linkedTask && esAdminSoporte) {
          deleteSoporteDoc(SOPORTE_COLLECTIONS.tareas, linkedTask.id).catch(() => {});
        }
      }
    },
    [tickets, tasks, modoLocal, esAdminSoporte]
  );

  // ── CRUD Laboratorios ──
  const guardarLab = useCallback(
    async (labObj) => {
      if (modoLocal) {
        const exists = labs.some((l) => l.id === labObj.id);
        const next = exists
          ? labs.map((l) => (l.id === labObj.id ? labObj : l))
          : [...labs, labObj];
        setLabs(normalizeLabs(next));
        writeLocalFallback('laboratorios', next);
      } else {
        await setSoporteDoc(SOPORTE_COLLECTIONS.laboratorios, labObj.id, labObj);
      }
    },
    [labs, modoLocal]
  );

  const eliminarLab = useCallback(
    async (labId) => {
      if (modoLocal) {
        const next = labs.filter((l) => l.id !== labId);
        setLabs(next);
        writeLocalFallback('laboratorios', next);
      } else {
        await deleteSoporteDoc(SOPORTE_COLLECTIONS.laboratorios, labId);
      }
    },
    [labs, modoLocal]
  );

  // ── CRUD Mantenimiento ──
  const crearMantenimiento = useCallback(
    async (nuevo) => {
      const payload = {
        ...nuevo,
        reporta: nuevo.reporta || usuario?.nombre || usuario?.email || 'Soporte',
        createdAtMs: Date.now(),
      };
      if (modoLocal) {
        const next = [{ id: `local-mant-${Date.now()}`, ...payload }, ...mantenimiento];
        setMantenimiento(next);
        writeLocalFallback('mantenimiento', next);
      } else {
        await addSoporteDoc(SOPORTE_COLLECTIONS.mantenimiento, payload);
      }
    },
    [mantenimiento, modoLocal, usuario]
  );

  const actualizarMantenimiento = useCallback(
    async (id, cambios) => {
      if (modoLocal) {
        const next = mantenimiento.map((m) => (m.id === id ? { ...m, ...cambios } : m));
        setMantenimiento(next);
        writeLocalFallback('mantenimiento', next);
      } else {
        await updateSoporteDoc(SOPORTE_COLLECTIONS.mantenimiento, id, cambios);
      }
    },
    [mantenimiento, modoLocal]
  );

  const eliminarMantenimiento = useCallback(
    async (id) => {
      if (modoLocal) {
        const next = mantenimiento.filter((m) => m.id !== id);
        setMantenimiento(next);
        writeLocalFallback('mantenimiento', next);
      } else {
        await deleteSoporteDoc(SOPORTE_COLLECTIONS.mantenimiento, id);
      }
    },
    [mantenimiento, modoLocal]
  );

  // ── CRUD Quejas ──
  const crearQueja = useCallback(
    async (nueva) => {
      const payload = {
        ...nueva,
        createdAtMs: Date.now(),
      };
      if (modoLocal) {
        const next = [{ id: `local-queja-${Date.now()}`, ...payload }, ...quejas];
        setQuejas(next);
        writeLocalFallback('quejas', next);
      } else {
        await addSoporteDoc(SOPORTE_COLLECTIONS.quejas, payload);
      }
    },
    [quejas, modoLocal]
  );

  const actualizarQueja = useCallback(
    async (id, cambios) => {
      if (modoLocal) {
        const next = quejas.map((q) => (q.id === id ? { ...q, ...cambios } : q));
        setQuejas(next);
        writeLocalFallback('quejas', next);
      } else {
        await updateSoporteDoc(SOPORTE_COLLECTIONS.quejas, id, cambios);
      }
    },
    [quejas, modoLocal]
  );

  // ── CRUD Eventos del Mes ──
  const crearEvento = useCallback(
    async (nuevoEvento) => {
      const payload = {
        ...nuevoEvento,
        creadoPor: usuario?.nombre || usuario?.email || 'Soporte',
        createdAtMs: Date.now(),
      };
      if (modoLocal) {
        const next = [...eventos, { id: `local-evento-${Date.now()}`, ...payload }].sort((a, b) =>
          (a.fecha || '').localeCompare(b.fecha || '') ||
          (a.horaInicio || '').localeCompare(b.horaInicio || '')
        );
        setEventos(next);
        writeLocalFallback('eventos', next);
      } else {
        await addSoporteDoc(SOPORTE_COLLECTIONS.eventos, payload);
      }
      window.dispatchEvent(
        new CustomEvent('soporte-notification', {
          detail: {
            text: `Nuevo evento (${payload.fecha}): ${payload.titulo}${payload.ubicacion ? ` · ${payload.ubicacion}` : ''}`,
          },
        })
      );
    },
    [eventos, modoLocal, usuario]
  );

  const actualizarEvento = useCallback(
    async (id, cambios) => {
      if (modoLocal) {
        const next = eventos
          .map((ev) => (ev.id === id ? { ...ev, ...cambios } : ev))
          .sort((a, b) =>
            (a.fecha || '').localeCompare(b.fecha || '') ||
            (a.horaInicio || '').localeCompare(b.horaInicio || '')
          );
        setEventos(next);
        writeLocalFallback('eventos', next);
      } else {
        await updateSoporteDoc(SOPORTE_COLLECTIONS.eventos, id, cambios);
      }
    },
    [eventos, modoLocal]
  );

  const eliminarEvento = useCallback(
    async (id) => {
      if (modoLocal) {
        const next = eventos.filter((ev) => ev.id !== id);
        setEventos(next);
        writeLocalFallback('eventos', next);
      } else {
        await deleteSoporteDoc(SOPORTE_COLLECTIONS.eventos, id);
      }
    },
    [eventos, modoLocal]
  );

  // ── CRUD Bitácoras de Laboratorio (Captura y Estadísticas) ──
  const guardarBitacora = useCallback(
    async (registro) => {
      const docId = registro.id || `bit-manual-${Date.now()}`;
      const payload = {
        ...registro,
        id: docId,
        capturadoPor: usuario?.nombre || usuario?.email || 'Soporte',
        updatedAtMs: Date.now(),
      };
      if (modoLocal) {
        const exists = bitacoras.some((b) => b.id === docId);
        const next = exists
          ? bitacoras.map((b) => (b.id === docId ? payload : b))
          : [payload, ...bitacoras];
        setBitacoras(next);
        writeLocalFallback('bitacoras', next);
      } else {
        await setSoporteDoc(SOPORTE_COLLECTIONS.bitacoras, docId, payload);
      }
    },
    [bitacoras, modoLocal, usuario]
  );

  const eliminarBitacora = useCallback(
    async (id) => {
      if (modoLocal) {
        const next = bitacoras.filter((b) => b.id !== id);
        setBitacoras(next);
        writeLocalFallback('bitacoras', next);
      } else {
        await deleteSoporteDoc(SOPORTE_COLLECTIONS.bitacoras, id);
      }
    },
    [bitacoras, modoLocal]
  );

  // ── CRUD Tareas Recurrentes (Rutinas diarias + check con foto de evidencia) ──
  const crearRecurrente = useCallback(
    async (rutina) => {
      const nextOrden = recurrentes.reduce((m, r) => Math.max(m, Number(r.orden) || 0), 0) + 1;
      const payload = {
        titulo: rutina.titulo,
        descripcion: rutina.descripcion || '',
        turno: rutina.turno || 'Apertura (Mañana)',
        horaSugerida: rutina.horaSugerida || '08:00',
        categoria: rutina.categoria || 'General',
        requiereFoto: Boolean(rutina.requiereFoto),
        diasSemana: Array.isArray(rutina.diasSemana) && rutina.diasSemana.length > 0 ? rutina.diasSemana : [1, 2, 3, 4, 5],
        activa: rutina.activa !== false,
        orden: rutina.orden || nextOrden,
        creadoPor: usuario?.nombre || usuario?.email || 'Soporte',
        createdAtMs: Date.now(),
      };
      if (modoLocal) {
        const next = [...recurrentes, { id: `local-rec-${Date.now()}`, ...payload }];
        setRecurrentes(next);
        writeLocalFallback('recurrentes', next);
      } else {
        await addSoporteDoc(SOPORTE_COLLECTIONS.recurrentes, payload);
      }
    },
    [recurrentes, modoLocal, usuario]
  );

  const actualizarRecurrente = useCallback(
    async (id, cambios) => {
      if (modoLocal) {
        const next = recurrentes.map((r) => (r.id === id ? { ...r, ...cambios } : r));
        setRecurrentes(next);
        writeLocalFallback('recurrentes', next);
      } else {
        await updateSoporteDoc(SOPORTE_COLLECTIONS.recurrentes, id, cambios);
      }
    },
    [recurrentes, modoLocal]
  );

  const eliminarRecurrente = useCallback(
    async (id) => {
      if (modoLocal) {
        const next = recurrentes.filter((r) => r.id !== id);
        setRecurrentes(next);
        writeLocalFallback('recurrentes', next);
      } else {
        await deleteSoporteDoc(SOPORTE_COLLECTIONS.recurrentes, id);
      }
    },
    [recurrentes, modoLocal]
  );

  const guardarCheckRecurrente = useCallback(
    async ({ fecha, tareaId, tareaTitulo, turno, completada, nota, fotoEvidencia, fotoNombre }) => {
      const docId = `${fecha}__${tareaId}`;
      const ahora = new Date();
      const horaCheck = ahora.toLocaleTimeString('es-MX', { hour: '2-digit', minute: '2-digit', hour12: false });
      const prev = recurrentesChecks.find((c) => c.id === docId) || {};

      const payload = {
        ...prev,
        id: docId,
        fecha,
        tareaId,
        tareaTitulo: tareaTitulo ?? prev.tareaTitulo ?? '',
        turno: turno ?? prev.turno ?? 'Todo el día',
        completada: completada !== undefined ? Boolean(completada) : Boolean(prev.completada),
        nota: nota !== undefined ? nota : (prev.nota || ''),
        fotoEvidencia: fotoEvidencia !== undefined ? fotoEvidencia : (prev.fotoEvidencia || ''),
        fotoNombre: fotoNombre !== undefined ? fotoNombre : (prev.fotoNombre || ''),
        horaCheck: completada === false ? '' : (completada ? horaCheck : (prev.horaCheck || horaCheck)),
        realizadoPor: completada === false ? '' : (usuario?.nombre || usuario?.email || prev.realizadoPor || 'Soporte'),
        realizadoPorEmail: completada === false ? '' : (usuario?.email || prev.realizadoPorEmail || ''),
        updatedAtMs: Date.now(),
      };

      if (modoLocal) {
        const exists = recurrentesChecks.some((c) => c.id === docId);
        const next = exists
          ? recurrentesChecks.map((c) => (c.id === docId ? payload : c))
          : [...recurrentesChecks, payload];
        setRecurrentesChecks(next);
        writeLocalFallback('recurrentesChecks', next);
      } else {
        await setSoporteDoc(SOPORTE_COLLECTIONS.recurrentesChecks, docId, payload);
      }
    },
    [recurrentesChecks, modoLocal, usuario]
  );

  const cargarRutinasSugeridas = useCallback(async () => {
    const existingTitles = new Set(recurrentes.map((r) => (r.titulo || '').trim().toLowerCase()));
    const faltantes = initialRecurrentes.filter((r) => !existingTitles.has(r.titulo.trim().toLowerCase()));
    if (faltantes.length === 0) {
      toast('Las rutinas sugeridas ya están cargadas', 'info');
      return;
    }
    if (modoLocal) {
      const next = [...recurrentes, ...faltantes];
      setRecurrentes(next);
      writeLocalFallback('recurrentes', next);
    } else {
      await Promise.all(
        faltantes.map((item) =>
          setSoporteDoc(SOPORTE_COLLECTIONS.recurrentes, item.id, {
            ...item,
            creadoPor: usuario?.nombre || 'Soporte',
            createdAtMs: Date.now(),
          })
        )
      );
    }
    toast(`Se agregaron ${faltantes.length} rutinas diarias base`, 'success');
  }, [recurrentes, modoLocal, usuario]);

  // ── Notificación automática a superiores / Superusuario al crear tarea/ticket operativo ──
  const notificarSuperiores = useCallback(
    async ({ titulo, mensaje, tipo = 'pendiente_asignacion', referenciaId = '' }) => {
      const payload = {
        titulo,
        mensaje,
        tipo,
        referenciaId,
        creadoPor: usuario?.nombre || usuario?.email || 'Soporte',
        creadoPorEmail: usuario?.email || '',
        leida: false,
        createdAtMs: Date.now(),
      };
      if (modoLocal) {
        const next = [{ id: `local-notif-${Date.now()}`, ...payload }, ...notificacionesSuperiores];
        setNotificacionesSuperiores(next);
        writeLocalFallback('notificaciones', next);
      } else {
        try {
          await addSoporteDoc(SOPORTE_COLLECTIONS.notificaciones, payload);
        } catch (err) {
          console.warn('[Soporte] No se pudo registrar notificación a superiores:', err);
        }
      }
      window.dispatchEvent(
        new CustomEvent('soporte-notification', {
          detail: { text: `${titulo}: ${mensaje}` },
        })
      );
    },
    [modoLocal, notificacionesSuperiores, usuario]
  );

  const marcarNotificacionLeida = useCallback(
    async (id) => {
      if (modoLocal) {
        const next = notificacionesSuperiores.map((n) => (n.id === id ? { ...n, leida: true } : n));
        setNotificacionesSuperiores(next);
        writeLocalFallback('notificaciones', next);
      } else {
        await updateSoporteDoc(SOPORTE_COLLECTIONS.notificaciones, id, { leida: true });
      }
    },
    [modoLocal, notificacionesSuperiores]
  );

  // ── Notas de seguimiento inmutables (append-only, sin borrado por agentes) ──
  const agregarNotaSeguimiento = useCallback(
    async (source, recordId, texto) => {
      const limpio = String(texto || '').trim();
      if (!limpio) return;
      const ahora = new Date();
      const notaObj = {
        id: `nota-${Date.now()}`,
        autor: usuario?.nombre || usuario?.email || 'Soporte',
        autorEmail: usuario?.email || '',
        autorRol: usuario?.rol || 'soporte',
        fecha: ahora.toLocaleDateString('es-MX'),
        hora: ahora.toLocaleTimeString('es-MX', { hour: '2-digit', minute: '2-digit', hour12: false }),
        texto: limpio,
      };

      if (source === 'ticket') {
        const tk = tickets.find((x) => x.id === recordId);
        const prevNotes = Array.isArray(tk?.seguimiento) ? tk.seguimiento : [];
        const nextNotes = [...prevNotes, notaObj];
        await actualizarTicket(recordId, { seguimiento: nextNotes, queSeRealizo: limpio });
        if (tk?.linkedTaskId) {
          updateSoporteDoc(SOPORTE_COLLECTIONS.tareas, tk.linkedTaskId, { seguimiento: nextNotes }).catch(() => {});
        }
      } else {
        const t = tasks.find((x) => x.id === recordId);
        const prevNotes = Array.isArray(t?.seguimiento) ? t.seguimiento : [];
        const nextNotes = [...prevNotes, notaObj];
        await actualizarTarea(recordId, { seguimiento: nextNotes, queSeRealizo: limpio });
        if (t?.linkedTicketId) {
          updateSoporteDoc(SOPORTE_COLLECTIONS.tickets, t.linkedTicketId, { seguimiento: nextNotes }).catch(() => {});
        }
      }
    },
    [usuario, tickets, tasks, actualizarTicket, actualizarTarea]
  );

  // ── CRUD Experimental: Dispositivos Multimedia ──
  const crearMultimedia = useCallback(
    async (equipo) => {
      const payload = {
        codigo: equipo.codigo || `MM-${String(multimedia.length + 1).padStart(3, '0')}`,
        nombre: equipo.nombre || '',
        tipo: equipo.tipo || 'Proyector',
        marcaModelo: equipo.marcaModelo || '',
        numeroSerie: equipo.numeroSerie || '',
        estado: equipo.estado || 'Disponible',
        ubicacionActual: equipo.ubicacionActual || 'Oficina Soporte',
        salonSugeridoBase: equipo.salonSugeridoBase || '',
        pisoBase: equipo.pisoBase || 'Todos',
        prestamoIdActual: equipo.prestamoIdActual || '',
        maestroActual: equipo.maestroActual || '',
        horarioActual: equipo.horarioActual || '',
        notas: equipo.notas || '',
        createdAtMs: Date.now(),
      };
      if (modoLocal) {
        const next = [...multimedia, { id: `local-mm-${Date.now()}`, ...payload }];
        setMultimedia(next);
        writeLocalFallback('multimedia', next);
      } else {
        await addSoporteDoc(SOPORTE_COLLECTIONS.multimedia, payload);
      }
    },
    [multimedia, modoLocal]
  );

  const actualizarMultimedia = useCallback(
    async (id, cambios) => {
      if (modoLocal) {
        const next = multimedia.map((m) => (m.id === id ? { ...m, ...cambios } : m));
        setMultimedia(next);
        writeLocalFallback('multimedia', next);
      } else {
        await updateSoporteDoc(SOPORTE_COLLECTIONS.multimedia, id, cambios);
      }
    },
    [multimedia, modoLocal]
  );

  const eliminarMultimedia = useCallback(
    async (id) => {
      if (modoLocal) {
        const next = multimedia.filter((m) => m.id !== id);
        setMultimedia(next);
        writeLocalFallback('multimedia', next);
      } else {
        await deleteSoporteDoc(SOPORTE_COLLECTIONS.multimedia, id);
      }
    },
    [multimedia, modoLocal]
  );

  const cargarDatosIniciales = useCallback(async () => {
    if (seeding) return;
    setSeeding(true);
    try {
      if (modoLocal) {
        const t = initialTasks.map((d, i) => ({ id: `local-t-${i + 1}`, ...d }));
        const tk = initialTickets.map((d, i) => ({ id: `local-tk-${i + 1}`, ...d }));
        const lb = normalizeLabs(initialLaboratorios);
        const mn = initialMantenimiento.map((d, i) => ({ id: `local-mn-${i + 1}`, ...d }));
        const qj = initialQuejas.map((d, i) => ({ id: `local-qj-${i + 1}`, ...d }));
        setTasks(t);
        setTickets(tk);
        setLabs(lb);
        setMantenimiento(mn);
        setQuejas(qj);
        writeLocalFallback('tareas', t);
        writeLocalFallback('tickets', tk);
        writeLocalFallback('laboratorios', lb);
        writeLocalFallback('mantenimiento', mn);
        writeLocalFallback('quejas', qj);
        toast('Datos base cargados en modo local', 'success');
      } else {
        const res = await seedColeccionesSoporteVacias();
        const total = Object.values(res).reduce((a, b) => a + b, 0);
        if (total > 0) {
          toast(`Se cargaron ${total} registros iniciales en Firestore`, 'success');
        } else {
          toast('Las colecciones ya contienen datos en Firestore', 'info');
        }
      }
    } catch (err) {
      console.error('[Soporte] Error al cargar datos iniciales:', err);
      toast('No se pudieron cargar los datos iniciales. Verifica permisos de Firestore.', 'error');
    } finally {
      setSeeding(false);
    }
  }, [seeding, modoLocal]);

  const salonesHorarios = useMemo(
    () => getListaSalonesHorarios(horariosDinamicos),
    [horariosDinamicos]
  );

  const equipoSoporte = useMemo(
    () =>
      Array.isArray(systemConfig?.equipoSoporte) && systemConfig.equipoSoporte.length > 0
        ? systemConfig.equipoSoporte
        : SOPORTE_TEAM,
    [systemConfig]
  );

  const autoAsignacion = useMemo(
    () => ({
      ...SOPORTE_CATEGORY_ASSIGNEES,
      ...(systemConfig?.soporteAutoAsignacion || {}),
    }),
    [systemConfig]
  );

  const value = useMemo(
    () => ({
      usuario,
      esSuperusuario,
      esAdminSoporte,
      esSuperiorSoporte,
      esOperativoSoporte,
      esSoporte,
      horariosDinamicos,
      simulacion,
      ocupacion,
      salonesHorarios,
      equipoSoporte,
      autoAsignacion,
      tasks,
      tickets,
      labs,
      mantenimiento,
      quejas,
      eventos,
      bitacoras,
      recurrentes,
      recurrentesChecks,
      multimedia,
      notificacionesSuperiores,
      prestamosLista,
      prestamosActivos,
      bitacoraTotal,
      cargando,
      modoLocal,
      seeding,
      crearTarea,
      actualizarTarea,
      eliminarTarea,
      crearTicket,
      actualizarTicket,
      eliminarTicket,
      agregarNotaSeguimiento,
      notificarSuperiores,
      marcarNotificacionLeida,
      guardarLab,
      eliminarLab,
      crearMantenimiento,
      actualizarMantenimiento,
      eliminarMantenimiento,
      crearQueja,
      actualizarQueja,
      crearEvento,
      actualizarEvento,
      eliminarEvento,
      guardarBitacora,
      eliminarBitacora,
      crearRecurrente,
      actualizarRecurrente,
      eliminarRecurrente,
      guardarCheckRecurrente,
      cargarRutinasSugeridas,
      crearMultimedia,
      actualizarMultimedia,
      eliminarMultimedia,
      cargarDatosIniciales,
    }),
    [
      usuario,
      esSuperusuario,
      esAdminSoporte,
      esSuperiorSoporte,
      esOperativoSoporte,
      esSoporte,
      horariosDinamicos,
      simulacion,
      ocupacion,
      salonesHorarios,
      equipoSoporte,
      autoAsignacion,
      tasks,
      tickets,
      labs,
      mantenimiento,
      quejas,
      eventos,
      bitacoras,
      recurrentes,
      recurrentesChecks,
      multimedia,
      notificacionesSuperiores,
      prestamosLista,
      prestamosActivos,
      bitacoraTotal,
      cargando,
      modoLocal,
      seeding,
      crearTarea,
      actualizarTarea,
      eliminarTarea,
      crearTicket,
      actualizarTicket,
      eliminarTicket,
      agregarNotaSeguimiento,
      notificarSuperiores,
      marcarNotificacionLeida,
      guardarLab,
      eliminarLab,
      crearMantenimiento,
      actualizarMantenimiento,
      eliminarMantenimiento,
      crearQueja,
      actualizarQueja,
      crearEvento,
      actualizarEvento,
      eliminarEvento,
      guardarBitacora,
      eliminarBitacora,
      crearRecurrente,
      actualizarRecurrente,
      eliminarRecurrente,
      guardarCheckRecurrente,
      cargarRutinasSugeridas,
      crearMultimedia,
      actualizarMultimedia,
      eliminarMultimedia,
      cargarDatosIniciales,
    ]
  );

  return <SoporteContext.Provider value={value}>{children}</SoporteContext.Provider>;
}

// eslint-disable-next-line react-refresh/only-export-components
export function useSoporte() {
  const ctx = useContext(SoporteContext);
  if (!ctx) throw new Error('useSoporte debe usarse dentro de SoporteProvider');
  return ctx;
}
