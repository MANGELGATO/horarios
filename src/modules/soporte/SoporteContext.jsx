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
  const esAdminSoporte = usuario?.rol === 'admin' || usuario?.rol === 'superadmin';
  const esSoporte = esAdminSoporte || usuario?.rol === 'soporte' || usuario?.rol === 'servicio';

  const [tasks, setTasks] = useState([]);
  const [tickets, setTickets] = useState([]);
  const [labs, setLabs] = useState([]);
  const [mantenimiento, setMantenimiento] = useState([]);
  const [quejas, setQuejas] = useState([]);
  const [eventos, setEventos] = useState([]);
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
    ];

    // Métricas cruzadas desde horarios (préstamos activos y bitácoras)
    const unsubPrestamos = onSnapshot(
      query(collection(db, 'prestamos_proyectores')),
      (snap) => {
        const activos = snap.docs.filter((d) => {
          const data = d.data();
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

  // ── CRUD Tareas (Asignaciones) ──
  const crearTarea = useCallback(
    async (nuevaTarea) => {
      const nextFolio = tasks.reduce((max, t) => Math.max(max, Number(t.folio) || 0), 0) + 1;
      const payload = {
        ...nuevaTarea,
        folio: nextFolio,
        creadoPor: usuario?.nombre || usuario?.email || 'Soporte',
        creadoPorEmail: usuario?.email || '',
        createdAtMs: Date.now(),
      };
      if (modoLocal) {
        const next = [{ id: `local-tarea-${Date.now()}`, ...payload }, ...tasks];
        setTasks(next);
        writeLocalFallback('tareas', next);
      } else {
        await addSoporteDoc(SOPORTE_COLLECTIONS.tareas, payload);
      }
      window.dispatchEvent(
        new CustomEvent('soporte-notification', {
          detail: { text: `Nueva tarea asignada a ${payload.laboratorista}: ${payload.descripcion}` },
        })
      );
    },
    [tasks, modoLocal, usuario]
  );

  const actualizarTarea = useCallback(
    async (id, cambios) => {
      if (modoLocal) {
        const next = tasks.map((t) => (t.id === id ? { ...t, ...cambios } : t));
        setTasks(next);
        writeLocalFallback('tareas', next);
      } else {
        await updateSoporteDoc(SOPORTE_COLLECTIONS.tareas, id, cambios);
      }
    },
    [tasks, modoLocal]
  );

  const eliminarTarea = useCallback(
    async (id) => {
      if (modoLocal) {
        const next = tasks.filter((t) => t.id !== id);
        setTasks(next);
        writeLocalFallback('tareas', next);
      } else {
        await deleteSoporteDoc(SOPORTE_COLLECTIONS.tareas, id);
      }
    },
    [tasks, modoLocal]
  );

  // ── CRUD Tickets (Fallas Kanban) ──
  const crearTicket = useCallback(
    async (nuevoTicket) => {
      const nextFolio = tickets.reduce((max, t) => Math.max(max, Number(t.folio) || 0), 0) + 1;
      const payload = {
        ...nuevoTicket,
        folio: nextFolio,
        status: nuevoTicket.status || 'TODO',
        reportadoPor: usuario?.nombre || usuario?.email || 'Soporte',
        createdAtMs: Date.now(),
      };
      if (modoLocal) {
        const next = [{ id: `local-ticket-${Date.now()}`, ...payload }, ...tickets];
        setTickets(next);
        writeLocalFallback('tickets', next);
      } else {
        await addSoporteDoc(SOPORTE_COLLECTIONS.tickets, payload);
      }
      window.dispatchEvent(
        new CustomEvent('soporte-notification', {
          detail: { text: `Nuevo ticket #${nextFolio}: ${payload.title}${payload.aula ? ` (${payload.aula})` : ''}` },
        })
      );
    },
    [tickets, modoLocal, usuario]
  );

  const actualizarTicket = useCallback(
    async (id, cambios) => {
      if (modoLocal) {
        const next = tickets.map((t) => (t.id === id ? { ...t, ...cambios } : t));
        setTickets(next);
        writeLocalFallback('tickets', next);
      } else {
        await updateSoporteDoc(SOPORTE_COLLECTIONS.tickets, id, cambios);
      }
    },
    [tickets, modoLocal]
  );

  const eliminarTicket = useCallback(
    async (id) => {
      if (modoLocal) {
        const next = tickets.filter((t) => t.id !== id);
        setTickets(next);
        writeLocalFallback('tickets', next);
      } else {
        await deleteSoporteDoc(SOPORTE_COLLECTIONS.tickets, id);
      }
    },
    [tickets, modoLocal]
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
      esAdminSoporte,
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
      cargarDatosIniciales,
    }),
    [
      usuario,
      esAdminSoporte,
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
