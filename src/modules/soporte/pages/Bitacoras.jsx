import { useMemo, useRef, useState } from 'react';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
} from 'recharts';
import {
  BarChart3,
  Calendar,
  Check,
  CheckCircle2,
  Clock,
  FileSpreadsheet,
  Plus,
  Search,
  Table2,
  Trash2,
  Users,
  X,
  XCircle,
} from 'lucide-react';
import { useSoporte } from '../SoporteContext';
import { toast } from '../components/Toast';
import { appConfirm } from '../../../utils/dialog';
import {
  LABS_OFICIALES,
  calcularEstadisticasBitacoras,
  calcularMinutosClase,
  exportarBitacorasExcel,
  extraerCodigoLab,
  formatFechaDisplay,
  generarFilasBitacoraDelDia,
  getDiaSemanaDeYmd,
  getHoyYmd,
  getMesActualPrefix,
  minutosAHorasFormato,
} from '../utils/bitacorasExcel';

const emptyManualForm = (fecha) => ({
  fecha,
  responsable: '',
  carrera: 'DSM',
  grupo: '',
  turno: 'Matutino',
  totalUsuarios: '',
  actividad: '',
  horaInicio: '07:00',
  horaFin: '08:40',
  aula: 'M02',
  observaciones: '',
});

export default function Bitacoras() {
  const {
    horariosDinamicos,
    bitacoras,
    guardarBitacora,
    eliminarBitacora,
  } = useSoporte();

  const hoyYmd = getHoyYmd();
  const mesActual = getMesActualPrefix();

  const [subSeccion, setSubSeccion] = useState('captura'); // 'captura' | 'estadisticas'

  // ── Estados de Captura ──
  const [fechaCaptura, setFechaCaptura] = useState(hoyYmd);
  const [labFiltro, setLabFiltro] = useState('Todos');
  const [turnoFiltro, setTurnoFiltro] = useState('Todos');
  const [busquedaCaptura, setBusquedaCaptura] = useState('');
  const [drafts, setDrafts] = useState({}); // { [rowId]: { totalUsuarios, observaciones } }
  const [guardandoId, setGuardandoId] = useState('');
  const [showManualForm, setShowManualForm] = useState(false);
  const [manualForm, setManualForm] = useState(() => emptyManualForm(hoyYmd));
  const userInputRefs = useRef([]);

  // ── Estados de Estadísticas ──
  const [periodoStats, setPeriodoStats] = useState('mes'); // 'mes' | 'hoy' | 'todo' | 'rango'
  const [fechaDesde, setFechaDesde] = useState(`${mesActual}-01`);
  const [fechaHasta, setFechaHasta] = useState(hoyYmd);
  const [turnoStats, setTurnoStats] = useState('Todos');
  const [tablaActiva, setTablaActiva] = useState('todas'); // 'todas' | 'carrera' | 'lab' | 'grupo' | 'materia' | 'responsable'
  const [busquedaStats, setBusquedaStats] = useState('');

  // Filas generadas automáticamente del horario (solo laboratorios oficiales) + guardadas
  const filasDelDia = useMemo(
    () => generarFilasBitacoraDelDia(fechaCaptura, horariosDinamicos, bitacoras),
    [fechaCaptura, horariosDinamicos, bitacoras]
  );

  const filasFiltradas = useMemo(() => {
    const q = busquedaCaptura.trim().toLowerCase();
    return filasDelDia.filter((f) => {
      if (labFiltro !== 'Todos' && extraerCodigoLab(f.aula) !== labFiltro) return false;
      if (turnoFiltro !== 'Todos' && f.turno !== turnoFiltro) return false;
      if (!q) return true;
      return [f.responsable, f.carrera, f.grupo, f.actividad, f.aula, f.observaciones].some((v) =>
        String(v || '').toLowerCase().includes(q)
      );
    });
  }, [filasDelDia, labFiltro, turnoFiltro, busquedaCaptura]);

  const resumenDia = useMemo(() => {
    let impartidas = 0;
    let noImpartidas = 0;
    let pendientes = 0;
    let usuarios = 0;
    let minutos = 0;

    filasFiltradas.forEach((f) => {
      const draft = drafts[f.id];
      const uVal = draft?.totalUsuarios !== undefined ? draft.totalUsuarios : f.totalUsuarios;
      if (f.estadoClase === 'impartida') {
        impartidas += 1;
        usuarios += Math.max(0, Number(uVal) || 0);
        minutos += calcularMinutosClase(f.horaInicio, f.horaFin);
      } else if (f.estadoClase === 'no_impartida') {
        noImpartidas += 1;
      } else {
        pendientes += 1;
      }
    });

    return {
      impartidas,
      noImpartidas,
      pendientes,
      usuarios,
      horasTexto: minutosAHorasFormato(minutos),
    };
  }, [filasFiltradas, drafts]);

  const getValorDraft = (row, campo) => {
    if (drafts[row.id] && drafts[row.id][campo] !== undefined) {
      return drafts[row.id][campo];
    }
    return row[campo] ?? '';
  };

  const setValorDraft = (rowId, campo, valor) => {
    setDrafts((prev) => ({
      ...prev,
      [rowId]: { ...(prev[rowId] || {}), [campo]: valor },
    }));
  };

  const persistirFila = async (row, overrides = {}) => {
    const draft = drafts[row.id] || {};
    const totalRaw = overrides.totalUsuarios !== undefined
      ? overrides.totalUsuarios
      : draft.totalUsuarios !== undefined
        ? draft.totalUsuarios
        : row.totalUsuarios;
    const obsRaw = overrides.observaciones !== undefined
      ? overrides.observaciones
      : draft.observaciones !== undefined
        ? draft.observaciones
        : row.observaciones;

    const totalNum = totalRaw === '' || totalRaw === null || totalRaw === undefined
      ? 0
      : Math.max(0, Number(totalRaw) || 0);

    let estadoFinal = overrides.estadoClase || row.estadoClase || 'pendiente';
    if (estadoFinal === 'pendiente' && totalNum > 0) {
      estadoFinal = 'impartida';
    }
    if (estadoFinal === 'no_impartida') {
      // Si no se dio la clase, el conteo de usuarios queda en 0
      overrides.totalUsuarios = 0;
    }

    const payload = {
      id: row.id,
      fecha: row.fecha,
      responsable: row.responsable || '',
      carrera: row.carrera || '',
      grupo: row.grupo || '',
      turno: row.turno || 'Matutino',
      totalUsuarios: estadoFinal === 'no_impartida' ? 0 : totalNum,
      actividad: row.actividad || '',
      horaInicio: row.horaInicio || '',
      horaFin: row.horaFin || '',
      aula: extraerCodigoLab(row.aula),
      observaciones: String(obsRaw || '').trim(),
      estadoClase: estadoFinal,
      origen: row.origen || 'horario',
    };

    setGuardandoId(row.id);
    try {
      await guardarBitacora(payload);
      setDrafts((prev) => {
        if (!prev[row.id]) return prev;
        const copy = { ...prev };
        delete copy[row.id];
        return copy;
      });
    } catch {
      toast('No se pudo guardar la fila en Firestore', 'error');
    } finally {
      setGuardandoId('');
    }
  };

  const handleToggleEstado = async (row, nuevoEstado) => {
    const estadoAplicar = row.estadoClase === nuevoEstado ? 'pendiente' : nuevoEstado;
    await persistirFila(row, {
      estadoClase: estadoAplicar,
      ...(estadoAplicar === 'no_impartida' ? { totalUsuarios: 0 } : {}),
    });
  };

  const handleManualSubmit = async (e) => {
    e.preventDefault();
    if (!manualForm.responsable.trim() || !manualForm.actividad.trim()) return;
    const totalNum = Math.max(0, Number(manualForm.totalUsuarios) || 0);
    try {
      await guardarBitacora({
        id: `bit_manual_${manualForm.fecha}_${Date.now()}`,
        fecha: manualForm.fecha,
        responsable: manualForm.responsable.trim(),
        carrera: manualForm.carrera.trim().toUpperCase(),
        grupo: manualForm.grupo.trim().toUpperCase(),
        turno: manualForm.turno,
        totalUsuarios: totalNum,
        actividad: manualForm.actividad.trim(),
        horaInicio: manualForm.horaInicio,
        horaFin: manualForm.horaFin,
        aula: extraerCodigoLab(manualForm.aula),
        observaciones: manualForm.observaciones.trim(),
        estadoClase: 'impartida',
        origen: 'manual',
      });
      setFechaCaptura(manualForm.fecha);
      setManualForm(emptyManualForm(manualForm.fecha));
      setShowManualForm(false);
      toast('Fila agregada a la bitácora', 'success');
    } catch {
      toast('Error al guardar registro manual', 'error');
    }
  };

  const handleEliminarFila = async (row) => {
    const ok = await appConfirm({
      title: row.origen === 'manual' ? 'Eliminar registro' : 'Limpiar captura de esta clase',
      message:
        row.origen === 'manual'
          ? `¿Eliminar el registro de "${row.actividad}" (${row.aula})?`
          : `¿Restablecer esta fila a pendiente y borrar los datos capturados?`,
      confirmText: row.origen === 'manual' ? 'Sí, eliminar' : 'Sí, limpiar',
      variant: 'danger',
    });
    if (!ok) return;
    try {
      await eliminarBitacora(row.id);
      toast(row.origen === 'manual' ? 'Registro eliminado' : 'Fila restablecida', 'info');
    } catch {
      toast('No se pudo eliminar el registro', 'error');
    }
  };

  // ── Cálculo de Estadísticas filtradas por periodo ──
  const registrosPeriodoStats = useMemo(() => {
    return bitacoras.filter((b) => {
      if (turnoStats !== 'Todos' && b.turno !== turnoStats) return false;
      if (periodoStats === 'hoy') return b.fecha === hoyYmd;
      if (periodoStats === 'mes') return (b.fecha || '').startsWith(mesActual);
      if (periodoStats === 'rango') {
        if (fechaDesde && (b.fecha || '') < fechaDesde) return false;
        if (fechaHasta && (b.fecha || '') > fechaHasta) return false;
      }
      return true;
    });
  }, [bitacoras, periodoStats, fechaDesde, fechaHasta, turnoStats, hoyYmd, mesActual]);

  const estadisticas = useMemo(
    () => calcularEstadisticasBitacoras(registrosPeriodoStats),
    [registrosPeriodoStats]
  );

  const handleExportarExcel = () => {
    const registrosExport = subSeccion === 'captura'
      ? filasFiltradas.filter((f) => f.estadoClase === 'impartida' || Number(f.totalUsuarios) > 0)
      : estadisticas.registrosValidados;

    const statsExport = subSeccion === 'captura'
      ? calcularEstadisticasBitacoras(filasFiltradas)
      : estadisticas;

    const sufijo = subSeccion === 'captura'
      ? fechaCaptura
      : periodoStats === 'mes'
        ? mesActual
        : periodoStats === 'rango'
          ? `${fechaDesde}_a_${fechaHasta}`
          : periodoStats;

    exportarBitacorasExcel(registrosExport, statsExport, sufijo);
    toast('Excel (.xlsx) con Captura y Estadísticas descargado', 'success');
  };

  const renderTablaResumen = (titulo, icono, lista) => {
    const q = busquedaStats.trim().toLowerCase();
    const filtrada = q
      ? lista.filter((item) => item.nombre.toLowerCase().includes(q))
      : lista;

    const sumaUsuarios = filtrada.reduce((acc, i) => acc + i.usuarios, 0);
    const sumaClases = filtrada.reduce((acc, i) => acc + i.clases, 0);
    const sumaMinutos = filtrada.reduce((acc, i) => acc + i.minutos, 0);

    return (
      <div className="card bit-stat-table-card">
        <div className="bit-stat-table-head">
          <h4>{icono} {titulo}</h4>
          <span className="bit-stat-count">{filtrada.length}</span>
        </div>
        <div className="bit-stat-scroll">
          <table>
            <thead>
              <tr>
                <th>{titulo}</th>
                <th style={{ textAlign: 'right' }}>Usuarios</th>
                <th style={{ textAlign: 'right' }}>Clases</th>
                <th style={{ textAlign: 'right' }}>Horas</th>
              </tr>
            </thead>
            <tbody>
              {filtrada.length === 0 ? (
                <tr>
                  <td colSpan="4" style={{ textAlign: 'center', color: 'var(--sp-text-secondary)', padding: '1.25rem' }}>
                    Sin registros en este periodo
                  </td>
                </tr>
              ) : (
                filtrada.map((item) => (
                  <tr key={item.nombre}>
                    <td className="font-medium">{item.nombre}</td>
                    <td style={{ textAlign: 'right', fontWeight: 700 }}>{item.usuarios}</td>
                    <td style={{ textAlign: 'right' }}>{item.clases}</td>
                    <td style={{ textAlign: 'right', fontVariantNumeric: 'tabular-nums' }}>
                      {minutosAHorasFormato(item.minutos)}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
            <tfoot>
              <tr className="bit-total-row">
                <td>Total de usuarios</td>
                <td style={{ textAlign: 'right' }}>{sumaUsuarios}</td>
                <td style={{ textAlign: 'right' }}>{sumaClases}</td>
                <td style={{ textAlign: 'right', fontVariantNumeric: 'tabular-nums' }}>
                  {minutosAHorasFormato(sumaMinutos)}
                </td>
              </tr>
            </tfoot>
          </table>
        </div>
      </div>
    );
  };

  return (
    <div className="bitacoras-container">
      {/* ── ENCABEZADO Y SUBSECCIONES ── */}
      <div className="page-actions">
        <div>
          <h2 className="page-header">Bitácoras de Laboratorios</h2>
          <p style={{ margin: '0.2rem 0 0', fontSize: '0.84rem', color: 'var(--sp-text-secondary)' }}>
            Captura autónoma precargada desde Horarios (solo valida si se dio la clase y captura usuarios) + estadísticas y exportación Excel.
          </p>
        </div>

        <div className="action-buttons">
          <div className="bit-subtabs" role="tablist">
            <button
              type="button"
              role="tab"
              aria-selected={subSeccion === 'captura'}
              className={`bit-subtab ${subSeccion === 'captura' ? 'bit-subtab--active' : ''}`}
              onClick={() => setSubSeccion('captura')}
            >
              <Table2 size={15} />
              Captura
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={subSeccion === 'estadisticas'}
              className={`bit-subtab ${subSeccion === 'estadisticas' ? 'bit-subtab--active' : ''}`}
              onClick={() => setSubSeccion('estadisticas')}
            >
              <BarChart3 size={15} />
              Estadísticas
            </button>
          </div>

          <button
            type="button"
            className="btn btn-primary"
            onClick={handleExportarExcel}
            title="Descarga archivo Excel (.xlsx) con hoja de Captura y hoja de Estadísticas"
          >
            <FileSpreadsheet size={16} />
            Exportar Excel (.xlsx)
          </button>
        </div>
      </div>

      {/* ══════════════════════════════════════════════════════
          SUBSECCIÓN 1: CAPTURA AUTÓNOMA TIPO EXCEL
      ══════════════════════════════════════════════════════ */}
      {subSeccion === 'captura' && (
        <>
          <div className="card bit-toolbar-card">
            <div className="bit-toolbar-row">
              <div className="bit-control">
                <label>Fecha ({getDiaSemanaDeYmd(fechaCaptura)})</label>
                <div style={{ display: 'flex', gap: '0.4rem', alignItems: 'center' }}>
                  <input
                    type="date"
                    className="form-input"
                    value={fechaCaptura}
                    onChange={(e) => setFechaCaptura(e.target.value)}
                  />
                  {fechaCaptura !== hoyYmd && (
                    <button type="button" className="btn btn-outline" onClick={() => setFechaCaptura(hoyYmd)}>
                      Hoy
                    </button>
                  )}
                </div>
              </div>

              <div className="bit-control">
                <label>Laboratorio</label>
                <select className="form-input" value={labFiltro} onChange={(e) => setLabFiltro(e.target.value)}>
                  <option value="Todos">Todos los labs</option>
                  {LABS_OFICIALES.map((lab) => (
                    <option key={lab} value={lab}>{lab}</option>
                  ))}
                </select>
              </div>

              <div className="bit-control">
                <label>Turno</label>
                <select className="form-input" value={turnoFiltro} onChange={(e) => setTurnoFiltro(e.target.value)}>
                  <option value="Todos">Todos</option>
                  <option value="Matutino">Matutino</option>
                  <option value="Vespertino">Vespertino</option>
                </select>
              </div>

              <div className="bit-control bit-control--search">
                <label>Buscar docente / materia / grupo</label>
                <div style={{ position: 'relative' }}>
                  <Search size={14} className="bit-search-icon" />
                  <input
                    type="text"
                    className="form-input"
                    style={{ paddingLeft: '2rem' }}
                    placeholder="Filtrar filas..."
                    value={busquedaCaptura}
                    onChange={(e) => setBusquedaCaptura(e.target.value)}
                  />
                </div>
              </div>

              <div className="bit-toolbar-btns">
                <button
                  type="button"
                  className={`btn ${showManualForm ? 'btn-outline' : 'btn-primary'}`}
                  onClick={() => {
                    setManualForm(emptyManualForm(fechaCaptura));
                    setShowManualForm((prev) => !prev);
                  }}
                >
                  {showManualForm ? <X size={15} /> : <Plus size={15} />}
                  {showManualForm ? 'Cerrar' : 'Fila manual'}
                </button>
              </div>
            </div>

            {/* Resumen del día */}
            <div className="bit-day-summary">
              <span className="bit-pill bit-pill--green">
                <CheckCircle2 size={13} /> Impartidas: <strong>{resumenDia.impartidas}</strong>
              </span>
              <span className="bit-pill bit-pill--red">
                <XCircle size={13} /> No impartidas: <strong>{resumenDia.noImpartidas}</strong>
              </span>
              <span className="bit-pill bit-pill--muted">
                Pendientes: <strong>{resumenDia.pendientes}</strong>
              </span>
              <span className="bit-pill bit-pill--blue">
                <Users size={13} /> Usuarios del día: <strong>{resumenDia.usuarios}</strong>
              </span>
              <span className="bit-pill bit-pill--purple">
                <Clock size={13} /> Horas efectivas: <strong>{resumenDia.horasTexto}</strong>
              </span>
            </div>
          </div>

          {/* Formulario rápido para clase/práctica fuera de horario */}
          {showManualForm && (
            <div className="card" style={{ borderLeft: '4px solid var(--mc-blue)' }}>
              <h3 style={{ margin: '0 0 0.85rem', fontSize: '1rem' }}>Agregar registro manual a Bitácora</h3>
              <form onSubmit={handleManualSubmit}>
                <div className="form-grid">
                  <div className="form-group">
                    <label className="form-label">Fecha *</label>
                    <input
                      type="date"
                      className="form-input"
                      required
                      value={manualForm.fecha}
                      onChange={(e) => setManualForm({ ...manualForm, fecha: e.target.value })}
                    />
                  </div>
                  <div className="form-group">
                    <label className="form-label">Personal Responsable *</label>
                    <input
                      type="text"
                      className="form-input"
                      required
                      placeholder="Nombre del docente o encargado"
                      value={manualForm.responsable}
                      onChange={(e) => setManualForm({ ...manualForm, responsable: e.target.value })}
                    />
                  </div>
                  <div className="form-group">
                    <label className="form-label">Carrera</label>
                    <input
                      type="text"
                      className="form-input"
                      placeholder="DSM, EVND, IDGS, IEVND..."
                      value={manualForm.carrera}
                      onChange={(e) => setManualForm({ ...manualForm, carrera: e.target.value })}
                    />
                  </div>
                  <div className="form-group">
                    <label className="form-label">Grupo</label>
                    <input
                      type="text"
                      className="form-input"
                      placeholder="Ej. 3A, 5B..."
                      value={manualForm.grupo}
                      onChange={(e) => setManualForm({ ...manualForm, grupo: e.target.value })}
                    />
                  </div>
                  <div className="form-group">
                    <label className="form-label">Turno</label>
                    <select
                      className="form-input"
                      value={manualForm.turno}
                      onChange={(e) => setManualForm({ ...manualForm, turno: e.target.value })}
                    >
                      <option value="Matutino">Matutino</option>
                      <option value="Vespertino">Vespertino</option>
                    </select>
                  </div>
                  <div className="form-group">
                    <label className="form-label">Total de usuarios *</label>
                    <input
                      type="number"
                      min="0"
                      max="120"
                      className="form-input"
                      required
                      value={manualForm.totalUsuarios}
                      onChange={(e) => setManualForm({ ...manualForm, totalUsuarios: e.target.value })}
                    />
                  </div>
                  <div className="form-group">
                    <label className="form-label">Actividad o materia *</label>
                    <input
                      type="text"
                      className="form-input"
                      required
                      placeholder="Nombre de materia o práctica especial"
                      value={manualForm.actividad}
                      onChange={(e) => setManualForm({ ...manualForm, actividad: e.target.value })}
                    />
                  </div>
                  <div className="form-group">
                    <label className="form-label">Aula / Laboratorio *</label>
                    <select
                      className="form-input"
                      value={manualForm.aula}
                      onChange={(e) => setManualForm({ ...manualForm, aula: e.target.value })}
                    >
                      {LABS_OFICIALES.map((lab) => (
                        <option key={lab} value={lab}>{lab}</option>
                      ))}
                    </select>
                  </div>
                  <div className="form-group">
                    <label className="form-label">Hora inicio</label>
                    <input
                      type="time"
                      className="form-input"
                      value={manualForm.horaInicio}
                      onChange={(e) => setManualForm({ ...manualForm, horaInicio: e.target.value })}
                    />
                  </div>
                  <div className="form-group">
                    <label className="form-label">Hora Fin</label>
                    <input
                      type="time"
                      className="form-input"
                      value={manualForm.horaFin}
                      onChange={(e) => setManualForm({ ...manualForm, horaFin: e.target.value })}
                    />
                  </div>
                  <div className="form-group">
                    <label className="form-label">Observaciones</label>
                    <input
                      type="text"
                      className="form-input"
                      placeholder="Opcional..."
                      value={manualForm.observaciones}
                      onChange={(e) => setManualForm({ ...manualForm, observaciones: e.target.value })}
                    />
                  </div>
                </div>
                <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.5rem' }}>
                  <button type="button" className="btn btn-outline" onClick={() => setShowManualForm(false)}>
                    Cancelar
                  </button>
                  <button type="submit" className="btn btn-primary">
                    Guardar Fila
                  </button>
                </div>
              </form>
            </div>
          )}

          {/* Hoja tipo Excel */}
          <div className="card bit-sheet-card">
            <div className="bit-sheet-scroll">
              <table className="bit-excel-table">
                <thead>
                  <tr>
                    <th style={{ width: '92px' }}>¿Se dio?</th>
                    <th>Fecha</th>
                    <th>Personal Responsable</th>
                    <th>Carrera</th>
                    <th>Grupo</th>
                    <th>Turno</th>
                    <th style={{ width: '74px' }}>Usuarios</th>
                    <th>Actividad o materia</th>
                    <th>Horario</th>
                    <th>Tiempo</th>
                    <th>Lab</th>
                    <th>Observaciones</th>
                    <th style={{ width: '42px' }}></th>
                  </tr>
                </thead>
                <tbody>
                  {filasFiltradas.length === 0 ? (
                    <tr>
                      <td colSpan="13" style={{ textAlign: 'center', padding: '2.5rem', color: 'var(--sp-text-secondary)' }}>
                        No hay clases programadas en laboratorios para {getDiaSemanaDeYmd(fechaCaptura)} ({formatFechaDisplay(fechaCaptura)}). Puedes usar &quot;Fila manual&quot; para registrar prácticas extraordinarias.
                      </td>
                    </tr>
                  ) : (
                    filasFiltradas.map((row, idx) => {
                      const mins = calcularMinutosClase(row.horaInicio, row.horaFin);
                      const isYes = row.estadoClase === 'impartida';
                      const isNo = row.estadoClase === 'no_impartida';
                      const isSaving = guardandoId === row.id;

                      return (
                        <tr
                          key={row.id}
                          className={`bit-row ${isYes ? 'bit-row--yes' : ''} ${isNo ? 'bit-row--no' : ''}`}
                        >
                          <td>
                            <div className="bit-valid-group">
                              <button
                                type="button"
                                className={`bit-valid-btn bit-valid-btn--yes ${isYes ? 'active' : ''}`}
                                onClick={() => handleToggleEstado(row, 'impartida')}
                                title="Marcar clase como impartida"
                              >
                                <Check size={12} /> Sí
                              </button>
                              <button
                                type="button"
                                className={`bit-valid-btn bit-valid-btn--no ${isNo ? 'active' : ''}`}
                                onClick={() => handleToggleEstado(row, 'no_impartida')}
                                title="Marcar que NO se impartió"
                              >
                                <X size={12} /> No
                              </button>
                            </div>
                          </td>
                          <td className="bit-cell-nowrap">{formatFechaDisplay(row.fecha)}</td>
                          <td className="bit-cell-strong bit-cell-wrap">{row.responsable}</td>
                          <td><span className="bit-code-chip">{row.carrera}</span></td>
                          <td className="bit-cell-nowrap">{row.grupo}</td>
                          <td>
                            <span className={`bit-turno-tag ${row.turno === 'Vespertino' ? 'vesp' : 'mat'}`}>
                              {row.turno === 'Vespertino' ? 'Vesp' : 'Mat'}
                            </span>
                          </td>
                          <td>
                            <input
                              ref={(el) => { userInputRefs.current[idx] = el; }}
                              type="number"
                              min="0"
                              max="120"
                              disabled={isNo}
                              className="bit-cell-input bit-cell-input--num"
                              placeholder="0"
                              value={isNo ? '0' : getValorDraft(row, 'totalUsuarios')}
                              onChange={(e) => setValorDraft(row.id, 'totalUsuarios', e.target.value)}
                              onBlur={() => {
                                if (drafts[row.id]?.totalUsuarios !== undefined) {
                                  persistirFila(row, {
                                    estadoClase: Number(drafts[row.id].totalUsuarios) > 0 ? 'impartida' : row.estadoClase,
                                  });
                                }
                              }}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') {
                                  e.preventDefault();
                                  persistirFila(row, {
                                    estadoClase: Number(e.currentTarget.value) > 0 ? 'impartida' : row.estadoClase,
                                  });
                                  userInputRefs.current[idx + 1]?.focus();
                                  userInputRefs.current[idx + 1]?.select();
                                }
                              }}
                            />
                          </td>
                          <td className="bit-cell-wrap">{row.actividad}</td>
                          <td className="bit-cell-nowrap bit-cell-mono">{row.horaInicio}–{row.horaFin}</td>
                          <td className="bit-cell-nowrap bit-cell-mono">{minutosAHorasFormato(mins)}</td>
                          <td>
                            <span className="bit-lab-chip">{extraerCodigoLab(row.aula)}</span>
                          </td>
                          <td>
                            <input
                              type="text"
                              className="bit-cell-input"
                              placeholder="Observaciones..."
                              value={getValorDraft(row, 'observaciones')}
                              onChange={(e) => setValorDraft(row.id, 'observaciones', e.target.value)}
                              onBlur={() => {
                                if (drafts[row.id]?.observaciones !== undefined) {
                                  persistirFila(row);
                                }
                              }}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') {
                                  e.preventDefault();
                                  e.currentTarget.blur();
                                }
                              }}
                            />
                          </td>
                          <td>
                            <div className="bit-row-actions">
                              {isSaving ? (
                                <span className="bit-saved-dot bit-saved-dot--saving" title="Guardando..." />
                              ) : row.guardado ? (
                                <span className="bit-saved-dot" title="Guardado en Firestore" />
                              ) : null}
                              {row.guardado && (
                                <button
                                  type="button"
                                  className="bit-del-btn"
                                  onClick={() => handleEliminarFila(row)}
                                  title={row.origen === 'manual' ? 'Eliminar registro' : 'Limpiar captura'}
                                >
                                  <Trash2 size={13} />
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}

      {/* ══════════════════════════════════════════════════════
          SUBSECCIÓN 2: ESTADÍSTICAS DE BITÁCORAS
      ══════════════════════════════════════════════════════ */}
      {subSeccion === 'estadisticas' && (
        <>
          <div className="card bit-toolbar-card">
            <div className="bit-toolbar-row">
              <div className="bit-subtabs">
                {[
                  { id: 'mes', label: 'Este mes' },
                  { id: 'hoy', label: 'Hoy' },
                  { id: 'todo', label: 'Todo el historial' },
                  { id: 'rango', label: 'Por fechas' },
                ].map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    className={`bit-subtab ${periodoStats === opt.id ? 'bit-subtab--active' : ''}`}
                    onClick={() => setPeriodoStats(opt.id)}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>

              {periodoStats === 'rango' && (
                <div style={{ display: 'flex', gap: '0.45rem', alignItems: 'center', flexWrap: 'wrap' }}>
                  <input
                    type="date"
                    className="form-input"
                    value={fechaDesde}
                    onChange={(e) => setFechaDesde(e.target.value)}
                  />
                  <span style={{ color: 'var(--sp-text-secondary)', fontSize: '0.8rem' }}>a</span>
                  <input
                    type="date"
                    className="form-input"
                    value={fechaHasta}
                    onChange={(e) => setFechaHasta(e.target.value)}
                  />
                </div>
              )}

              <select
                className="form-input"
                style={{ width: 'auto' }}
                value={turnoStats}
                onChange={(e) => setTurnoStats(e.target.value)}
              >
                <option value="Todos">Turno: Todos</option>
                <option value="Matutino">Matutino</option>
                <option value="Vespertino">Vespertino</option>
              </select>

              <div style={{ position: 'relative', flex: '1 1 200px', maxWidth: '300px' }}>
                <Search size={14} className="bit-search-icon" />
                <input
                  type="text"
                  className="form-input"
                  style={{ paddingLeft: '2rem' }}
                  placeholder="Filtrar tablas..."
                  value={busquedaStats}
                  onChange={(e) => setBusquedaStats(e.target.value)}
                />
              </div>
            </div>
          </div>

          {/* KPIs principales (exactos al pie del Excel oficial) */}
          <div className="bit-kpi-grid">
            <div className="card bit-kpi-card bit-kpi-card--blue">
              <span>Total de alumnos</span>
              <strong>{estadisticas.totalAlumnos}</strong>
              <small>Usuarios atendidos en el periodo</small>
            </div>
            <div className="card bit-kpi-card bit-kpi-card--purple">
              <span>Total de Horas</span>
              <strong>{estadisticas.totalHorasTexto}</strong>
              <small>Tiempo efectivo acumulado</small>
            </div>
            <div className="card bit-kpi-card bit-kpi-card--pink">
              <span>Tiempo promedio por alumno</span>
              <strong>{estadisticas.tiempoPromedioPorAlumno}</strong>
              <small>Total de horas / Total de alumnos</small>
            </div>
            <div className="card bit-kpi-card bit-kpi-card--green">
              <span>Clases validadas</span>
              <strong>{estadisticas.clasesImpartidas}</strong>
              <small>{estadisticas.clasesNoImpartidas} no impartidas</small>
            </div>
          </div>

          {/* Gráfica de usuarios por Laboratorio */}
          <div className="card">
            <h3 style={{ margin: '0 0 1rem', fontSize: '1rem', display: 'inline-flex', alignItems: 'center', gap: '0.45rem' }}>
              <BarChart3 size={17} style={{ color: 'var(--mc-blue)' }} />
              Usuarios por Laboratorio
            </h3>
            <div style={{ width: '100%', height: 240 }}>
              <ResponsiveContainer>
                <BarChart data={estadisticas.porLaboratorio} margin={{ top: 8, right: 12, left: -12, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(128,128,145,0.2)" />
                  <XAxis dataKey="nombre" tick={{ fontSize: 12 }} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 12 }} />
                  <Tooltip />
                  <Bar dataKey="usuarios" name="Usuarios" fill="#00bbcb" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* Selector rápido de tablas resumen */}
          <div className="bit-table-pills">
            {[
              { id: 'todas', label: 'Todas las tablas (5)' },
              { id: 'carrera', label: `Carrera (${estadisticas.porCarrera.length})` },
              { id: 'lab', label: `Laboratorio (${estadisticas.porLaboratorio.length})` },
              { id: 'grupo', label: `Grupo (${estadisticas.porGrupo.length})` },
              { id: 'materia', label: `Materia (${estadisticas.porMateria.length})` },
              { id: 'responsable', label: `Personal Responsable (${estadisticas.porResponsable.length})` },
            ].map((t) => (
              <button
                key={t.id}
                type="button"
                className={`bit-subtab ${tablaActiva === t.id ? 'bit-subtab--active' : ''}`}
                onClick={() => setTablaActiva(t.id)}
              >
                {t.label}
              </button>
            ))}
          </div>

          <div className="bit-stats-grid">
            {(tablaActiva === 'todas' || tablaActiva === 'carrera') &&
              renderTablaResumen('Carrera', <Calendar size={15} />, estadisticas.porCarrera)}
            {(tablaActiva === 'todas' || tablaActiva === 'lab') &&
              renderTablaResumen('Laboratorio', <Table2 size={15} />, estadisticas.porLaboratorio)}
            {(tablaActiva === 'todas' || tablaActiva === 'grupo') &&
              renderTablaResumen('Grupo', <Users size={15} />, estadisticas.porGrupo)}
            {(tablaActiva === 'todas' || tablaActiva === 'materia') &&
              renderTablaResumen('Materia', <FileSpreadsheet size={15} />, estadisticas.porMateria)}
            {(tablaActiva === 'todas' || tablaActiva === 'responsable') &&
              renderTablaResumen('Personal Responsable', <Users size={15} />, estadisticas.porResponsable)}
          </div>
        </>
      )}
    </div>
  );
}
