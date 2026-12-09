import { useMemo, useRef, useState } from 'react';
import * as XLSX from 'xlsx';
import {
  Camera,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Circle,
  Clock,
  Download,
  Edit3,
  Eye,
  FileSpreadsheet,
  History,
  Image as ImageIcon,
  ListChecks,
  MessageSquare,
  PauseCircle,
  PlayCircle,
  Plus,
  Repeat,
  Settings2,
  Sparkles,
  Sun,
  Sunset,
  Moon,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { useSoporte } from '../SoporteContext';
import { toast } from '../components/Toast';
import { appConfirm } from '../../../utils/dialog';

const TURNOS = [
  'Apertura (Mañana)',
  'Mediodía / Cambio de turno',
  'Cierre (Tarde/Noche)',
  'Todo el día',
];

const CATEGORIAS = ['Impresoras', 'Instalaciones', 'Laboratorios', 'Seguridad', 'General'];

const DIAS_SEMANA = [
  { num: 1, corto: 'L', nombre: 'Lunes' },
  { num: 2, corto: 'M', nombre: 'Martes' },
  { num: 3, corto: 'Mi', nombre: 'Miércoles' },
  { num: 4, corto: 'J', nombre: 'Jueves' },
  { num: 5, corto: 'V', nombre: 'Viernes' },
  { num: 6, corto: 'S', nombre: 'Sábado' },
  { num: 0, corto: 'D', nombre: 'Domingo' },
];

const getLocalISODate = (date = new Date()) => {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
};

const addDaysISO = (isoStr, delta) => {
  const [y, m, d] = isoStr.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  dt.setDate(dt.getDate() + delta);
  return getLocalISODate(dt);
};

const getDayOfWeekFromISO = (isoStr) => {
  const [y, m, d] = isoStr.split('-').map(Number);
  return new Date(y, m - 1, d).getDay();
};

const formatFechaLarga = (isoStr) => {
  const [y, m, d] = isoStr.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  return dt.toLocaleDateString('es-MX', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
};

const formatFechaCorta = (isoStr) => {
  const [y, m, d] = isoStr.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  return dt.toLocaleDateString('es-MX', { weekday: 'short', day: '2-digit', month: '2-digit' });
};

/**
 * Comprime una imagen capturada por cámara o seleccionada desde archivo a JPEG
 * optimizado (~70-130 KB) para almacenarla en Firestore sin exceder límites y con carga instantánea.
 */
function comprimirImagenEvidencia(file, maxDimension = 1080, quality = 0.72) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('No se pudo leer la imagen'));
    reader.onload = () => {
      const img = new window.Image();
      img.onerror = () => reject(new Error('Formato de imagen no válido'));
      img.onload = () => {
        let { width, height } = img;
        if (width > maxDimension || height > maxDimension) {
          const ratio = Math.min(maxDimension / width, maxDimension / height);
          width = Math.round(width * ratio);
          height = Math.round(height * ratio);
        }
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, width, height);
        ctx.drawImage(img, 0, 0, width, height);
        const dataUrl = canvas.toDataURL('image/jpeg', quality);
        resolve(dataUrl);
      };
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  });
}

function getTurnoIcon(turno) {
  if (turno.startsWith('Apertura')) return Sun;
  if (turno.startsWith('Mediodía')) return Sunset;
  if (turno.startsWith('Cierre')) return Moon;
  return Clock;
}

const EMPTY_FORM = {
  titulo: '',
  descripcion: '',
  turno: 'Apertura (Mañana)',
  horaSugerida: '07:30',
  categoria: 'General',
  requiereFoto: false,
  diasSemana: [1, 2, 3, 4, 5],
  activa: true,
};

export default function TareasRecurrentes() {
  const {
    recurrentes,
    recurrentesChecks,
    crearRecurrente,
    actualizarRecurrente,
    eliminarRecurrente,
    guardarCheckRecurrente,
    cargarRutinasSugeridas,
  } = useSoporte();

  const hoyISO = getLocalISODate();
  const [fechaActiva, setFechaActiva] = useState(hoyISO);
  const [subVista, setSubVista] = useState('diario'); // 'diario' | 'historial' | 'catalogo'
  const [filtroTurno, setFiltroTurno] = useState('Todos');
  const [filtroEstado, setFiltroEstado] = useState('Todas'); // 'Todas' | 'Pendientes' | 'Completadas'
  const [mostrarTodasCatalogoDia, setMostrarTodasCatalogoDia] = useState(false);

  // Modal de crear/editar rutina
  const [modalOpen, setModalOpen] = useState(false);
  const [editId, setEditId] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [guardandoForm, setGuardandoForm] = useState(false);

  // Notas rápidas por tarea
  const [notaAbiertaId, setNotaAbiertaId] = useState(null);
  const [notaDraft, setNotaDraft] = useState('');

  // Subida de foto
  const [subiendoFotoId, setSubiendoFotoId] = useState(null);
  const cameraInputRef = useRef(null);
  const fileInputRef = useRef(null);
  const pendingPhotoTaskRef = useRef(null);

  // Visor de foto ampliada (Lightbox)
  const [lightboxCheck, setLightboxCheck] = useState(null);

  const diaSemanaActivo = useMemo(() => getDayOfWeekFromISO(fechaActiva), [fechaActiva]);

  // Mapa rápido de checks por fecha__tareaId
  const checksMap = useMemo(() => {
    const map = {};
    (recurrentesChecks || []).forEach((c) => {
      const key = c.id || `${c.fecha}__${c.tareaId}`;
      map[key] = c;
    });
    return map;
  }, [recurrentesChecks]);

  // Rutinas que aplican para la fecha seleccionada
  const rutinasDelDia = useMemo(() => {
    return (recurrentes || []).filter((r) => {
      if (mostrarTodasCatalogoDia) return true;
      if (r.activa === false) return false;
      const dias = Array.isArray(r.diasSemana) && r.diasSemana.length > 0 ? r.diasSemana : [1, 2, 3, 4, 5];
      return dias.includes(diaSemanaActivo);
    });
  }, [recurrentes, diaSemanaActivo, mostrarTodasCatalogoDia]);

  // KPIs del día seleccionado
  const kpisDia = useMemo(() => {
    let completadas = 0;
    let conFoto = 0;
    let aperturaTotal = 0;
    let aperturaDone = 0;
    let cierreTotal = 0;
    let cierreDone = 0;

    rutinasDelDia.forEach((r) => {
      const chk = checksMap[`${fechaActiva}__${r.id}`];
      const done = Boolean(chk?.completada);
      if (done) completadas += 1;
      if (chk?.fotoEvidencia) conFoto += 1;
      if ((r.turno || '').startsWith('Apertura')) {
        aperturaTotal += 1;
        if (done) aperturaDone += 1;
      }
      if ((r.turno || '').startsWith('Cierre')) {
        cierreTotal += 1;
        if (done) cierreDone += 1;
      }
    });

    const total = rutinasDelDia.length;
    const porcentaje = total > 0 ? Math.round((completadas / total) * 100) : 0;
    return {
      total,
      completadas,
      pendientes: total - completadas,
      porcentaje,
      conFoto,
      aperturaTotal,
      aperturaDone,
      cierreTotal,
      cierreDone,
    };
  }, [rutinasDelDia, checksMap, fechaActiva]);

  // Lista filtrada y agrupada por turno
  const rutinasAgrupadas = useMemo(() => {
    const filtradas = rutinasDelDia.filter((r) => {
      if (filtroTurno !== 'Todos' && r.turno !== filtroTurno) return false;
      const done = Boolean(checksMap[`${fechaActiva}__${r.id}`]?.completada);
      if (filtroEstado === 'Pendientes' && done) return false;
      if (filtroEstado === 'Completadas' && !done) return false;
      return true;
    });

    return TURNOS.map((turno) => ({
      turno,
      items: filtradas.filter((r) => (r.turno || 'Todo el día') === turno),
    })).filter((g) => g.items.length > 0);
  }, [rutinasDelDia, filtroTurno, filtroEstado, checksMap, fechaActiva]);

  // Últimos 7 días para matriz de cumplimiento
  const ultimos7Dias = useMemo(() => {
    const arr = [];
    for (let i = 6; i >= 0; i -= 1) {
      arr.push(addDaysISO(fechaActiva, -i));
    }
    return arr;
  }, [fechaActiva]);

  // Handlers
  const handleToggleCheck = async (rutina) => {
    const chk = checksMap[`${fechaActiva}__${rutina.id}`];
    const nuevoEstado = !chk?.completada;
    try {
      await guardarCheckRecurrente({
        fecha: fechaActiva,
        tareaId: rutina.id,
        tareaTitulo: rutina.titulo,
        turno: rutina.turno,
        completada: nuevoEstado,
      });
      toast(
        nuevoEstado ? `Completada: ${rutina.titulo}` : `Marcada como pendiente: ${rutina.titulo}`,
        nuevoEstado ? 'success' : 'info'
      );
    } catch {
      toast('No se pudo actualizar el check diario', 'error');
    }
  };

  const abrirSelectorFoto = (rutina, modo) => {
    pendingPhotoTaskRef.current = rutina;
    const input = modo === 'camara' ? cameraInputRef.current : fileInputRef.current;
    if (input) {
      input.value = '';
      input.click();
    }
  };

  const handleArchivoFoto = async (e) => {
    const file = e.target.files?.[0];
    const rutina = pendingPhotoTaskRef.current;
    if (!file || !rutina) return;

    setSubiendoFotoId(rutina.id);
    try {
      const dataUrl = await comprimirImagenEvidencia(file, 1080, 0.72);
      await guardarCheckRecurrente({
        fecha: fechaActiva,
        tareaId: rutina.id,
        tareaTitulo: rutina.titulo,
        turno: rutina.turno,
        completada: true,
        fotoEvidencia: dataUrl,
        fotoNombre: file.name || `evidencia-${fechaActiva}.jpg`,
      });
      toast(`Evidencia guardada y tarea marcada como completada`, 'success');
    } catch (err) {
      console.error('[Recurrentes] Error procesando foto:', err);
      toast('No se pudo cargar la foto de evidencia', 'error');
    } finally {
      setSubiendoFotoId(null);
      pendingPhotoTaskRef.current = null;
    }
  };

  const handleEliminarFoto = async (checkObj) => {
    const ok = await appConfirm({
      title: 'Eliminar evidencia fotográfica',
      message: '¿Deseas quitar la foto de evidencia de este registro?',
      confirmText: 'Quitar foto',
      variant: 'danger',
    });
    if (!ok) return;
    try {
      await guardarCheckRecurrente({
        fecha: checkObj.fecha,
        tareaId: checkObj.tareaId,
        tareaTitulo: checkObj.tareaTitulo,
        turno: checkObj.turno,
        fotoEvidencia: '',
        fotoNombre: '',
      });
      setLightboxCheck(null);
      toast('Foto de evidencia eliminada', 'info');
    } catch {
      toast('Error al eliminar la foto', 'error');
    }
  };

  const handleAbrirNota = (rutina) => {
    if (notaAbiertaId === rutina.id) {
      setNotaAbiertaId(null);
      return;
    }
    const chk = checksMap[`${fechaActiva}__${rutina.id}`];
    setNotaDraft(chk?.nota || '');
    setNotaAbiertaId(rutina.id);
  };

  const handleGuardarNota = async (rutina) => {
    try {
      await guardarCheckRecurrente({
        fecha: fechaActiva,
        tareaId: rutina.id,
        tareaTitulo: rutina.titulo,
        turno: rutina.turno,
        nota: notaDraft.trim(),
      });
      setNotaAbiertaId(null);
      toast('Observación guardada', 'success');
    } catch {
      toast('No se pudo guardar la observación', 'error');
    }
  };

  const abrirModalNueva = () => {
    setEditId(null);
    setForm(EMPTY_FORM);
    setModalOpen(true);
  };

  const abrirModalEditar = (rutina) => {
    setEditId(rutina.id);
    setForm({
      titulo: rutina.titulo || '',
      descripcion: rutina.descripcion || '',
      turno: rutina.turno || 'Apertura (Mañana)',
      horaSugerida: rutina.horaSugerida || '08:00',
      categoria: rutina.categoria || 'General',
      requiereFoto: Boolean(rutina.requiereFoto),
      diasSemana: Array.isArray(rutina.diasSemana) && rutina.diasSemana.length > 0 ? rutina.diasSemana : [1, 2, 3, 4, 5],
      activa: rutina.activa !== false,
    });
    setModalOpen(true);
  };

  const toggleDiaForm = (diaNum) => {
    setForm((prev) => {
      const exists = prev.diasSemana.includes(diaNum);
      const next = exists
        ? prev.diasSemana.filter((d) => d !== diaNum)
        : [...prev.diasSemana, diaNum];
      return { ...prev, diasSemana: next };
    });
  };

  const handleSubmitForm = async (e) => {
    e.preventDefault();
    if (!form.titulo.trim()) {
      toast('Escribe el nombre de la tarea recurrente', 'error');
      return;
    }
    if (form.diasSemana.length === 0) {
      toast('Selecciona al menos un día de la semana', 'error');
      return;
    }
    setGuardandoForm(true);
    try {
      if (editId) {
        await actualizarRecurrente(editId, { ...form, titulo: form.titulo.trim(), descripcion: form.descripcion.trim() });
        toast('Rutina actualizada correctamente', 'success');
      } else {
        await crearRecurrente({ ...form, titulo: form.titulo.trim(), descripcion: form.descripcion.trim() });
        toast('Nueva tarea recurrente agregada', 'success');
      }
      setModalOpen(false);
    } catch {
      toast('No se pudo guardar la rutina', 'error');
    } finally {
      setGuardandoForm(false);
    }
  };

  const handleEliminarRutina = async (rutina) => {
    const ok = await appConfirm({
      title: 'Eliminar tarea recurrente',
      message: `¿Eliminar la rutina "${rutina.titulo}" del catálogo diario?`,
      confirmText: 'Eliminar',
      variant: 'danger',
    });
    if (!ok) return;
    try {
      await eliminarRecurrente(rutina.id);
      toast('Rutina eliminada', 'info');
    } catch {
      toast('No se pudo eliminar la rutina', 'error');
    }
  };

  const handleExportarExcel = () => {
    const rows = (recurrentesChecks || [])
      .slice()
      .sort((a, b) => (b.fecha || '').localeCompare(a.fecha || '') || (a.horaCheck || '').localeCompare(b.horaCheck || ''))
      .map((c) => ({
        Fecha: c.fecha || '',
        Turno: c.turno || '',
        'Tarea Recurrente': c.tareaTitulo || '',
        Estatus: c.completada ? 'Completada' : 'Pendiente',
        'Hora Check': c.horaCheck || '',
        Responsable: c.realizadoPor || '',
        'Evidencia Fotográfica': c.fotoEvidencia ? 'Sí' : 'No',
        Observaciones: c.nota || '',
      }));

    if (rows.length === 0) {
      toast('Aún no hay registros de checks para exportar', 'info');
      return;
    }

    const ws = XLSX.utils.json_to_sheet(rows);
    ws['!cols'] = [
      { wch: 12 },
      { wch: 24 },
      { wch: 42 },
      { wch: 14 },
      { wch: 11 },
      { wch: 24 },
      { wch: 20 },
      { wch: 36 },
    ];
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Checklist Diario');
    XLSX.writeFile(wb, `Tareas_Recurrentes_UTJ_${fechaActiva}.xlsx`);
    toast('Historial de tareas recurrentes exportado a Excel', 'success');
  };

  return (
    <div className="rec-page">
      {/* Inputs ocultos para cámara móvil y galería/archivo PC */}
      <input
        ref={cameraInputRef}
        type="file"
        accept="image/*"
        capture="environment"
        style={{ display: 'none' }}
        onChange={handleArchivoFoto}
      />
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        style={{ display: 'none' }}
        onChange={handleArchivoFoto}
      />

      {/* Encabezado y controles principales */}
      <div className="page-actions">
        <div>
          <h2 className="page-header" style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <Repeat size={22} style={{ color: 'var(--mc-primary)' }} />
            Tareas Recurrentes (Checklist Diario)
          </h2>
          <p style={{ margin: '0.2rem 0 0', fontSize: '0.84rem', color: 'var(--sp-text-secondary)' }}>
            Rutinas operativas de apertura y cierre con check diario, responsable y foto de evidencia.
          </p>
        </div>

        <div className="action-buttons">
          {recurrentes.length === 0 && (
            <button type="button" className="btn btn-outline" onClick={cargarRutinasSugeridas}>
              <Sparkles size={15} />
              Cargar rutinas sugeridas
            </button>
          )}
          <button type="button" className="btn btn-outline" onClick={handleExportarExcel}>
            <FileSpreadsheet size={15} />
            Exportar Excel
          </button>
          <button type="button" className="btn btn-primary" onClick={abrirModalNueva}>
            <Plus size={16} />
            Nueva rutina
          </button>
        </div>
      </div>

      {/* Barra de Fecha + Subvistas */}
      <div className="rec-toolbar card">
        <div className="rec-date-nav">
          <button
            type="button"
            className="rec-date-btn"
            onClick={() => setFechaActiva((f) => addDaysISO(f, -1))}
            title="Día anterior"
          >
            <ChevronLeft size={16} />
          </button>
          <input
            type="date"
            className="rec-date-input"
            value={fechaActiva}
            onChange={(e) => e.target.value && setFechaActiva(e.target.value)}
          />
          <button
            type="button"
            className="rec-date-btn"
            onClick={() => setFechaActiva((f) => addDaysISO(f, 1))}
            title="Día siguiente"
          >
            <ChevronRight size={16} />
          </button>
          {fechaActiva !== hoyISO && (
            <button type="button" className="btn btn-outline rec-today-btn" onClick={() => setFechaActiva(hoyISO)}>
              Hoy
            </button>
          )}
          <span className="rec-date-label">
            {formatFechaLarga(fechaActiva)}
            {fechaActiva === hoyISO && <span className="rec-today-pill">HOY</span>}
          </span>
        </div>

        <div className="rec-subtabs" role="tablist">
          <button
            type="button"
            role="tab"
            aria-selected={subVista === 'diario'}
            className={subVista === 'diario' ? 'active' : ''}
            onClick={() => setSubVista('diario')}
          >
            <ListChecks size={15} />
            Checklist del día
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={subVista === 'historial'}
            className={subVista === 'historial' ? 'active' : ''}
            onClick={() => setSubVista('historial')}
          >
            <History size={15} />
            Historial 7 días
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={subVista === 'catalogo'}
            className={subVista === 'catalogo' ? 'active' : ''}
            onClick={() => setSubVista('catalogo')}
          >
            <Settings2 size={15} />
            Gestionar rutinas ({recurrentes.length})
          </button>
        </div>
      </div>

      {/* KPIs del día */}
      <div className="kpi-grid">
        <div className="kpi-card card kpi-green">
          <h3>Progreso del día</h3>
          <div className="kpi-value">
            {kpisDia.completadas} / {kpisDia.total}
          </div>
          <div className="rec-progress-track">
            <div className="rec-progress-fill" style={{ width: `${kpisDia.porcentaje}%` }} />
          </div>
          <div className="kpi-sub">{kpisDia.porcentaje}% completado · {kpisDia.pendientes} pendiente(s)</div>
        </div>

        <div className="kpi-card card kpi-blue">
          <h3 style={{ display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
            <Sun size={14} /> Apertura (Mañana)
          </h3>
          <div className="kpi-value">
            {kpisDia.aperturaDone} / {kpisDia.aperturaTotal}
          </div>
          <div className="kpi-sub">Encendido, ventilación y arranque</div>
        </div>

        <div className="kpi-card card kpi-yellow">
          <h3 style={{ display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
            <Moon size={14} /> Cierre (Tarde/Noche)
          </h3>
          <div className="kpi-value">
            {kpisDia.cierreDone} / {kpisDia.cierreTotal}
          </div>
          <div className="kpi-sub">Ventanas, impresoras y apagado</div>
        </div>

        <div className="kpi-card card kpi-red" style={{ borderLeftColor: 'var(--mc-primary)' }}>
          <h3 style={{ display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
            <Camera size={14} /> Evidencias con Foto
          </h3>
          <div className="kpi-value">{kpisDia.conFoto}</div>
          <div className="kpi-sub">Fotos cargadas en esta fecha</div>
        </div>
      </div>

      {/* ═══ SUBVISTA 1: CHECKLIST DIARIO ═══ */}
      {subVista === 'diario' && (
        <>
          <div className="rec-filters-bar">
            <div className="rec-filter-pills">
              {['Todos', ...TURNOS].map((t) => (
                <button
                  key={t}
                  type="button"
                  className={`rec-pill ${filtroTurno === t ? 'active' : ''}`}
                  onClick={() => setFiltroTurno(t)}
                >
                  {t}
                </button>
              ))}
            </div>

            <div className="rec-filter-right">
              <div className="rec-filter-pills">
                {['Todas', 'Pendientes', 'Completadas'].map((est) => (
                  <button
                    key={est}
                    type="button"
                    className={`rec-pill ${filtroEstado === est ? 'active' : ''}`}
                    onClick={() => setFiltroEstado(est)}
                  >
                    {est}
                  </button>
                ))}
              </div>
              <label className="rec-toggle-all">
                <input
                  type="checkbox"
                  checked={mostrarTodasCatalogoDia}
                  onChange={(e) => setMostrarTodasCatalogoDia(e.target.checked)}
                />
                <span>Ver todas (incl. fines de semana)</span>
              </label>
            </div>
          </div>

          {recurrentes.length === 0 ? (
            <div className="card rec-empty">
              <Repeat size={36} style={{ color: 'var(--mc-primary)' }} />
              <h3>Aún no hay tareas recurrentes configuradas</h3>
              <p>
                Puedes cargar nuestras rutinas sugeridas (encender/apagar impresoras, abrir/cerrar ventanas de archivo,
                revisión de laboratorios) o crear tu primera rutina personalizada.
              </p>
              <div style={{ display: 'flex', gap: '0.6rem', flexWrap: 'wrap', justifyContent: 'center' }}>
                <button type="button" className="btn btn-primary" onClick={cargarRutinasSugeridas}>
                  <Sparkles size={16} />
                  Cargar rutinas sugeridas
                </button>
                <button type="button" className="btn btn-outline" onClick={abrirModalNueva}>
                  <Plus size={16} />
                  Crear rutina manual
                </button>
              </div>
            </div>
          ) : rutinasAgrupadas.length === 0 ? (
            <div className="card rec-empty">
              <CheckCircle2 size={34} style={{ color: 'var(--mc-green)' }} />
              <h3>Sin tareas para este filtro o día</h3>
              <p>
                {rutinasDelDia.length === 0
                  ? 'No hay rutinas programadas para este día de la semana. Activa "Ver todas" o edita los días de tus rutinas.'
                  : 'Cambia el filtro de turno o estado para ver el resto de las actividades.'}
              </p>
            </div>
          ) : (
            <div className="rec-groups">
              {rutinasAgrupadas.map(({ turno, items }) => {
                const TurnoIcon = getTurnoIcon(turno);
                const doneCount = items.filter((r) => checksMap[`${fechaActiva}__${r.id}`]?.completada).length;
                return (
                  <div key={turno} className="rec-group">
                    <div className="rec-group-head">
                      <div className="rec-group-title">
                        <TurnoIcon size={17} />
                        <h3>{turno}</h3>
                      </div>
                      <span className="rec-group-counter">
                        {doneCount} / {items.length} listas
                      </span>
                    </div>

                    <div className="rec-cards">
                      {items.map((rutina) => {
                        const chk = checksMap[`${fechaActiva}__${rutina.id}`];
                        const done = Boolean(chk?.completada);
                        const cargandoFoto = subiendoFotoId === rutina.id;
                        const notaVisible = notaAbiertaId === rutina.id;

                        return (
                          <div key={rutina.id} className={`rec-card card ${done ? 'rec-card--done' : ''}`}>
                            <div className="rec-card-main">
                              <button
                                type="button"
                                className={`rec-check-btn ${done ? 'checked' : ''}`}
                                onClick={() => handleToggleCheck(rutina)}
                                title={done ? 'Marcar como pendiente' : 'Marcar como completada'}
                                aria-label={done ? 'Desmarcar tarea' : 'Completar tarea'}
                              >
                                {done ? <Check size={18} strokeWidth={3} /> : <Circle size={18} />}
                              </button>

                              <div className="rec-card-body">
                                <div className="rec-card-top">
                                  <h4>{rutina.titulo}</h4>
                                  <div className="rec-badges">
                                    {rutina.horaSugerida && (
                                      <span className="rec-badge rec-badge--time">
                                        <Clock size={11} /> {rutina.horaSugerida}
                                      </span>
                                    )}
                                    <span className="rec-badge rec-badge--cat">{rutina.categoria || 'General'}</span>
                                    {rutina.requiereFoto && (
                                      <span className={`rec-badge ${chk?.fotoEvidencia ? 'rec-badge--photo-ok' : 'rec-badge--photo-req'}`}>
                                        <Camera size={11} /> {chk?.fotoEvidencia ? 'Con evidencia' : 'Foto recomendada'}
                                      </span>
                                    )}
                                  </div>
                                </div>

                                {rutina.descripcion && (
                                  <p className="rec-card-desc">{rutina.descripcion}</p>
                                )}

                                {done && (
                                  <div className="rec-card-stamp">
                                    <CheckCircle2 size={13} />
                                    <span>
                                      Realizada por <strong>{chk.realizadoPor || 'Soporte'}</strong>
                                      {chk.horaCheck ? ` a las ${chk.horaCheck}` : ''}
                                    </span>
                                  </div>
                                )}

                                {chk?.nota && !notaVisible && (
                                  <div className="rec-card-note-preview">
                                    <MessageSquare size={12} />
                                    <span>{chk.nota}</span>
                                  </div>
                                )}

                                {notaVisible && (
                                  <div className="rec-note-editor">
                                    <input
                                      type="text"
                                      value={notaDraft}
                                      onChange={(e) => setNotaDraft(e.target.value)}
                                      placeholder="Ej. Impresora sin hojas, ventana asegurada..."
                                      onKeyDown={(e) => e.key === 'Enter' && handleGuardarNota(rutina)}
                                    />
                                    <button type="button" className="btn btn-primary" onClick={() => handleGuardarNota(rutina)}>
                                      Guardar
                                    </button>
                                    <button type="button" className="btn btn-outline" onClick={() => setNotaAbiertaId(null)}>
                                      Cancelar
                                    </button>
                                  </div>
                                )}
                              </div>

                              {/* Miniatura de evidencia si existe */}
                              {chk?.fotoEvidencia && (
                                <button
                                  type="button"
                                  className="rec-thumb-btn"
                                  onClick={() => setLightboxCheck(chk)}
                                  title="Ver foto de evidencia en tamaño completo"
                                >
                                  <img src={chk.fotoEvidencia} alt={`Evidencia ${rutina.titulo}`} />
                                  <span className="rec-thumb-overlay">
                                    <Eye size={14} /> Ver
                                  </span>
                                </button>
                              )}
                            </div>

                            <div className="rec-card-actions">
                              <button
                                type="button"
                                className="rec-action-btn rec-action-btn--cam"
                                disabled={cargandoFoto}
                                onClick={() => abrirSelectorFoto(rutina, 'camara')}
                                title="Tomar foto con cámara"
                              >
                                <Camera size={14} />
                                {cargandoFoto ? 'Subiendo...' : chk?.fotoEvidencia ? 'Nueva foto' : 'Tomar foto'}
                              </button>

                              <button
                                type="button"
                                className="rec-action-btn"
                                disabled={cargandoFoto}
                                onClick={() => abrirSelectorFoto(rutina, 'archivo')}
                                title="Subir imagen desde galería o PC"
                              >
                                <Upload size={14} />
                                Archivo
                              </button>

                              <button
                                type="button"
                                className="rec-action-btn"
                                onClick={() => handleAbrirNota(rutina)}
                                title="Agregar o editar nota"
                              >
                                <MessageSquare size={14} />
                                {chk?.nota ? 'Editar nota' : 'Nota'}
                              </button>

                              <div className="rec-action-spacer" />

                              <button
                                type="button"
                                className="rec-icon-btn"
                                onClick={() => abrirModalEditar(rutina)}
                                title="Editar rutina"
                              >
                                <Edit3 size={14} />
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </>
      )}

      {/* ═══ SUBVISTA 2: HISTORIAL 7 DÍAS ═══ */}
      {subVista === 'historial' && (
        <div className="card rec-history-card">
          <div style={{ marginBottom: '0.85rem' }}>
            <h3 style={{ margin: 0, fontSize: '1rem' }}>Matriz de Cumplimiento (Últimos 7 días)</h3>
            <p style={{ margin: '0.2rem 0 0', fontSize: '0.8rem', color: 'var(--sp-text-secondary)' }}>
              Haz clic en cualquier registro con cámara para inspeccionar la foto de evidencia y el responsable.
            </p>
          </div>

          <div className="table-responsive">
            <table className="rec-history-table">
              <thead>
                <tr>
                  <th style={{ minWidth: '230px', textAlign: 'left' }}>Tarea Recurrente</th>
                  <th>Turno</th>
                  {ultimos7Dias.map((dIso) => (
                    <th key={dIso} className={dIso === fechaActiva ? 'rec-th-active' : ''}>
                      {formatFechaCorta(dIso)}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {(recurrentes || []).filter((r) => r.activa !== false).map((rutina) => (
                  <tr key={rutina.id}>
                    <td style={{ textAlign: 'left', fontWeight: 600 }}>{rutina.titulo}</td>
                    <td>
                      <span className="rec-badge rec-badge--cat">{rutina.turno?.split(' ')[0]}</span>
                    </td>
                    {ultimos7Dias.map((dIso) => {
                      const chk = checksMap[`${dIso}__${rutina.id}`];
                      const dow = getDayOfWeekFromISO(dIso);
                      const dias = Array.isArray(rutina.diasSemana) && rutina.diasSemana.length > 0 ? rutina.diasSemana : [1, 2, 3, 4, 5];
                      const aplica = dias.includes(dow);

                      if (!aplica && !chk?.completada) {
                        return (
                          <td key={dIso} className="rec-hist-cell rec-hist-cell--na" title="No programada este día">
                            —
                          </td>
                        );
                      }

                      if (chk?.completada) {
                        return (
                          <td key={dIso} className="rec-hist-cell rec-hist-cell--ok">
                            <button
                              type="button"
                              className="rec-hist-btn"
                              onClick={() => {
                                if (chk.fotoEvidencia) {
                                  setLightboxCheck(chk);
                                } else {
                                  setFechaActiva(dIso);
                                  setSubVista('diario');
                                }
                              }}
                              title={`${chk.realizadoPor || 'Soporte'} · ${chk.horaCheck || ''}${chk.nota ? ` · ${chk.nota}` : ''}`}
                            >
                              <CheckCircle2 size={15} />
                              {chk.fotoEvidencia && <ImageIcon size={12} />}
                            </button>
                          </td>
                        );
                      }

                      return (
                        <td key={dIso} className="rec-hist-cell rec-hist-cell--miss">
                          <button
                            type="button"
                            className="rec-hist-miss-btn"
                            onClick={() => {
                              setFechaActiva(dIso);
                              setSubVista('diario');
                            }}
                            title="Pendiente — clic para ir a ese día"
                          >
                            <Circle size={13} />
                          </button>
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ═══ SUBVISTA 3: GESTIONAR CATÁLOGO ═══ */}
      {subVista === 'catalogo' && (
        <div className="card rec-catalog-card">
          <div className="rec-catalog-head">
            <div>
              <h3 style={{ margin: 0, fontSize: '1rem' }}>Catálogo de Rutinas Recurrentes</h3>
              <p style={{ margin: '0.2rem 0 0', fontSize: '0.8rem', color: 'var(--sp-text-secondary)' }}>
                Agrega, edita o pausa las tareas que aparecerán automáticamente en el checklist diario.
              </p>
            </div>
            <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
              <button type="button" className="btn btn-outline" onClick={cargarRutinasSugeridas}>
                <Sparkles size={14} />
                Agregar rutinas base
              </button>
              <button type="button" className="btn btn-primary" onClick={abrirModalNueva}>
                <Plus size={15} />
                Nueva rutina
              </button>
            </div>
          </div>

          <div className="rec-catalog-list">
            {(recurrentes || []).map((rutina) => (
              <div key={rutina.id} className={`rec-catalog-row ${rutina.activa === false ? 'paused' : ''}`}>
                <div className="rec-catalog-info">
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
                    <strong>{rutina.titulo}</strong>
                    {rutina.activa === false && <span className="rec-badge rec-badge--paused">Pausada</span>}
                    {rutina.requiereFoto && (
                      <span className="rec-badge rec-badge--photo-req">
                        <Camera size={11} /> Foto recomendada
                      </span>
                    )}
                  </div>
                  {rutina.descripcion && <p>{rutina.descripcion}</p>}
                  <div className="rec-catalog-meta">
                    <span>{rutina.turno}</span>
                    <span>·</span>
                    <span>{rutina.horaSugerida || '--:--'}</span>
                    <span>·</span>
                    <span>{rutina.categoria || 'General'}</span>
                    <span>·</span>
                    <span>
                      Días:{' '}
                      {DIAS_SEMANA.filter((d) => (rutina.diasSemana || [1, 2, 3, 4, 5]).includes(d.num))
                        .map((d) => d.corto)
                        .join(', ')}
                    </span>
                  </div>
                </div>

                <div className="rec-catalog-actions">
                  <button
                    type="button"
                    className="btn btn-outline"
                    onClick={() => actualizarRecurrente(rutina.id, { activa: rutina.activa === false })}
                    title={rutina.activa === false ? 'Activar rutina' : 'Pausar rutina'}
                  >
                    {rutina.activa === false ? <PlayCircle size={15} /> : <PauseCircle size={15} />}
                    {rutina.activa === false ? 'Activar' : 'Pausar'}
                  </button>
                  <button type="button" className="btn btn-outline" onClick={() => abrirModalEditar(rutina)}>
                    <Edit3 size={14} />
                    Editar
                  </button>
                  <button
                    type="button"
                    className="rec-icon-btn rec-icon-btn--danger"
                    onClick={() => handleEliminarRutina(rutina)}
                    title="Eliminar rutina"
                  >
                    <Trash2 size={15} />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ═══ MODAL CREAR / EDITAR RUTINA ═══ */}
      {modalOpen && (
        <div className="modal-overlay" onClick={() => setModalOpen(false)}>
          <div className="modal-content card" onClick={(e) => e.stopPropagation()} style={{ maxWidth: '540px' }}>
            <div className="modal-header">
              <h3>{editId ? 'Editar Tarea Recurrente' : 'Nueva Tarea Recurrente'}</h3>
              <button type="button" className="modal-close" onClick={() => setModalOpen(false)}>
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleSubmitForm} className="rec-form">
              <div className="form-group">
                <label className="form-label">Nombre de la tarea *</label>
                <input
                  type="text"
                  className="form-input"
                  required
                  value={form.titulo}
                  onChange={(e) => setForm({ ...form, titulo: e.target.value })}
                  placeholder="Ej. Apagar impresoras de coordinación"
                />
              </div>

              <div className="form-group">
                <label className="form-label">Instrucciones / Detalle</label>
                <textarea
                  rows={2}
                  className="form-input"
                  value={form.descripcion}
                  onChange={(e) => setForm({ ...form, descripcion: e.target.value })}
                  placeholder="Pasos breves o punto a revisar..."
                />
              </div>

              <div className="rec-form-grid">
                <div className="form-group">
                  <label className="form-label">Momento / Turno</label>
                  <select className="form-input" value={form.turno} onChange={(e) => setForm({ ...form, turno: e.target.value })}>
                    {TURNOS.map((t) => (
                      <option key={t} value={t}>{t}</option>
                    ))}
                  </select>
                </div>

                <div className="form-group">
                  <label className="form-label">Hora sugerida</label>
                  <input
                    type="time"
                    className="form-input"
                    value={form.horaSugerida}
                    onChange={(e) => setForm({ ...form, horaSugerida: e.target.value })}
                  />
                </div>
              </div>

              <div className="rec-form-grid">
                <div className="form-group">
                  <label className="form-label">Categoría</label>
                  <select className="form-input" value={form.categoria} onChange={(e) => setForm({ ...form, categoria: e.target.value })}>
                    {CATEGORIAS.map((c) => (
                      <option key={c} value={c}>{c}</option>
                    ))}
                  </select>
                </div>

                <div className="form-group" style={{ justifyContent: 'flex-end' }}>
                  <label className="rec-checkbox-row">
                    <input
                      type="checkbox"
                      checked={form.requiereFoto}
                      onChange={(e) => setForm({ ...form, requiereFoto: e.target.checked })}
                    />
                    <span>Sugerir foto de evidencia</span>
                  </label>
                </div>
              </div>

              <div className="form-group">
                <label className="form-label">Días en que se repite</label>
                <div className="rec-days-picker">
                  {DIAS_SEMANA.map((d) => {
                    const on = form.diasSemana.includes(d.num);
                    return (
                      <button
                        key={d.num}
                        type="button"
                        className={`rec-day-btn ${on ? 'active' : ''}`}
                        onClick={() => toggleDiaForm(d.num)}
                        title={d.nombre}
                      >
                        {d.corto}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="modal-actions">
                <button type="button" className="btn btn-outline" onClick={() => setModalOpen(false)}>
                  Cancelar
                </button>
                <button type="submit" className="btn btn-primary" disabled={guardandoForm}>
                  {guardandoForm ? 'Guardando...' : editId ? 'Guardar cambios' : 'Crear rutina'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ═══ LIGHTBOX DE FOTO DE EVIDENCIA ═══ */}
      {lightboxCheck && (
        <div className="modal-overlay" onClick={() => setLightboxCheck(null)}>
          <div className="modal-content card rec-lightbox" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <div>
                <h3 style={{ margin: 0 }}>{lightboxCheck.tareaTitulo || 'Evidencia fotográfica'}</h3>
                <span style={{ fontSize: '0.78rem', color: 'var(--sp-text-secondary)' }}>
                  {lightboxCheck.fecha} · {lightboxCheck.horaCheck || '--:--'} · {lightboxCheck.realizadoPor || 'Soporte'}
                </span>
              </div>
              <button type="button" className="modal-close" onClick={() => setLightboxCheck(null)}>
                <X size={18} />
              </button>
            </div>

            <div className="rec-lightbox-img-wrap">
              <img src={lightboxCheck.fotoEvidencia} alt="Evidencia fotográfica" />
            </div>

            {lightboxCheck.nota && (
              <p className="rec-lightbox-note">
                <strong>Observación:</strong> {lightboxCheck.nota}
              </p>
            )}

            <div className="modal-actions" style={{ justifyContent: 'space-between' }}>
              <button
                type="button"
                className="btn btn-outline"
                style={{ color: 'var(--mc-danger)', borderColor: 'rgba(251,113,133,0.45)' }}
                onClick={() => handleEliminarFoto(lightboxCheck)}
              >
                <Trash2 size={14} />
                Quitar foto
              </button>
              <div style={{ display: 'flex', gap: '0.5rem' }}>
                <a
                  href={lightboxCheck.fotoEvidencia}
                  download={`evidencia-${lightboxCheck.fecha}-${lightboxCheck.tareaId}.jpg`}
                  className="btn btn-outline"
                >
                  <Download size={14} />
                  Descargar
                </a>
                <button type="button" className="btn btn-primary" onClick={() => setLightboxCheck(null)}>
                  Cerrar
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
