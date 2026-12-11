import { useMemo, useState } from 'react';
import {
  Projector,
  Plus,
  Search,
  Sparkles,
  CheckCircle2,
  RotateCcw,
  MapPin,
  Edit3,
  Trash2,
  X,
  FlaskConical,
  Link2,
  Package,
  AlertTriangle,
} from 'lucide-react';
import { useSoporte } from '../SoporteContext';
import { getPiso } from '../../../data/horarios';
import { toast } from '../components/Toast';
import { appConfirm } from '../../../utils/dialog';

const TIPOS_MULTIMEDIA = [
  'Proyector',
  'Cable HDMI',
  'Adaptador',
  'Bocinas',
  'Micrófono',
  'Laptop',
  'Extensión / Regleta',
  'Control Remoto',
  'Otro',
];

const ESTADOS_MULTIMEDIA = ['Disponible', 'Prestado', 'En revisión', 'Dañado'];
const PISOS_BASE = ['Todos', 'Planta Baja', 'Mezzanine', 'Piso 1', 'Piso 5'];

const INVENTARIO_BASE_MULTIMEDIA = [
  { codigo: 'PROY-01', nombre: 'Proyector Epson #1', tipo: 'Proyector', marcaModelo: 'Epson PowerLite E20', pisoBase: 'Planta Baja', salonSugeridoBase: 'PB01' },
  { codigo: 'PROY-02', nombre: 'Proyector Epson #2', tipo: 'Proyector', marcaModelo: 'Epson PowerLite E20', pisoBase: 'Piso 1', salonSugeridoBase: '110' },
  { codigo: 'PROY-03', nombre: 'Proyector Epson #3', tipo: 'Proyector', marcaModelo: 'Epson PowerLite X49', pisoBase: 'Piso 5', salonSugeridoBase: '501' },
  { codigo: 'HDMI-01', nombre: 'Cable HDMI 5m #1', tipo: 'Cable HDMI', marcaModelo: 'UGREEN 4K 5m', pisoBase: 'Todos', salonSugeridoBase: '' },
  { codigo: 'HDMI-02', nombre: 'Cable HDMI 5m #2', tipo: 'Cable HDMI', marcaModelo: 'UGREEN 4K 5m', pisoBase: 'Todos', salonSugeridoBase: '' },
  { codigo: 'ADAP-01', nombre: 'Adaptador USB-C a HDMI #1', tipo: 'Adaptador', marcaModelo: 'Anker USB-C / HDMI', pisoBase: 'Todos', salonSugeridoBase: '' },
  { codigo: 'BOC-01', nombre: 'Bocina Portátil #1', tipo: 'Bocinas', marcaModelo: 'JBL Flip / Bose', pisoBase: 'Mezzanine', salonSugeridoBase: 'M02' },
  { codigo: 'MIC-01', nombre: 'Micrófono Inalámbrico #1', tipo: 'Micrófono', marcaModelo: 'Shure Dual UHF', pisoBase: 'Planta Baja', salonSugeridoBase: '' },
  { codigo: 'LAP-01', nombre: 'Laptop de Préstamo #1', tipo: 'Laptop', marcaModelo: 'Lenovo ThinkPad i5', pisoBase: 'Todos', salonSugeridoBase: '' },
];

function inferirTipoDesdeMaterial(material = '') {
  const m = material.toLowerCase();
  if (m.includes('proyector')) return 'Proyector';
  if (m.includes('hdmi')) return 'Cable HDMI';
  if (m.includes('adaptador') || m.includes('vga') || m.includes('tipo-c') || m.includes('usb')) return 'Adaptador';
  if (m.includes('bocina') || m.includes('audio')) return 'Bocinas';
  if (m.includes('micr')) return 'Micrófono';
  if (m.includes('laptop') || m.includes('portatil') || m.includes('portátil')) return 'Laptop';
  if (m.includes('extensi') || m.includes('regleta')) return 'Extensión / Regleta';
  if (m.includes('control')) return 'Control Remoto';
  return 'Otro';
}

function sugerirDispositivoParaPrestamo(prestamo, disponibles) {
  if (!disponibles.length) return null;
  const tipoBuscado = inferirTipoDesdeMaterial(prestamo.material || '');
  const aulaLoan = (prestamo.aula || '').trim().toLowerCase();
  const pisoLoan = getPiso(prestamo.aula || '');

  let mejor = null;
  let mejorScore = -1;
  let motivo = '';

  disponibles.forEach((dev) => {
    let score = 0;
    const razones = [];

    if ((dev.tipo || '').toLowerCase() === tipoBuscado.toLowerCase()) {
      score += 50;
      razones.push(`Coincide tipo (${dev.tipo})`);
    } else if (tipoBuscado === 'Otro') {
      score += 10;
    }

    if (dev.salonSugeridoBase && aulaLoan && dev.salonSugeridoBase.toLowerCase() === aulaLoan) {
      score += 35;
      razones.push(`Asignación base en ${dev.salonSugeridoBase}`);
    } else if (dev.pisoBase && dev.pisoBase !== 'Todos' && dev.pisoBase === pisoLoan) {
      score += 20;
      razones.push(`Mismo nivel (${pisoLoan})`);
    } else if (!dev.pisoBase || dev.pisoBase === 'Todos') {
      score += 5;
      razones.push('Disponible en pool general');
    }

    if (score > mejorScore) {
      mejorScore = score;
      mejor = dev;
      motivo = razones.join(' · ') || 'Disponible en stock';
    }
  });

  if (!mejor || mejorScore < 10) return null;
  return { dispositivo: mejor, motivo, score: mejorScore };
}

const EMPTY_FORM = {
  codigo: '',
  nombre: '',
  tipo: 'Proyector',
  marcaModelo: '',
  numeroSerie: '',
  estado: 'Disponible',
  ubicacionActual: 'Oficina Soporte',
  pisoBase: 'Todos',
  salonSugeridoBase: '',
  notas: '',
};

export default function DispositivosMultimedia() {
  const {
    esSuperusuario,
    multimedia,
    prestamosLista,
    salonesHorarios,
    crearMultimedia,
    actualizarMultimedia,
    eliminarMultimedia,
  } = useSoporte();

  const [searchTerm, setSearchTerm] = useState('');
  const [tipoFiltro, setTipoFiltro] = useState('Todos');
  const [estadoFiltro, setEstadoFiltro] = useState('Todos');
  const [modalOpen, setModalOpen] = useState(false);
  const [editId, setEditId] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [saving, setSaving] = useState(false);

  const disponibles = useMemo(
    () => (multimedia || []).filter((m) => m.estado === 'Disponible'),
    [multimedia]
  );

  const prestados = useMemo(
    () => (multimedia || []).filter((m) => m.estado === 'Prestado'),
    [multimedia]
  );

  const enRevision = useMemo(
    () => (multimedia || []).filter((m) => m.estado === 'En revisión' || m.estado === 'Dañado'),
    [multimedia]
  );

  // Préstamos activos sin dispositivo físico vinculado todavía
  const prestamosSinDispositivo = useMemo(() => {
    const linkedIds = new Set((multimedia || []).map((m) => m.prestamoIdActual).filter(Boolean));
    return (prestamosLista || [])
      .filter((p) => {
        const estadoAp = p.estadoAprobacion || 'aprobado';
        const activo = estadoAp !== 'rechazado' && !p.devuelto && p.estado !== 'devuelto' && p.estatus !== 'devuelto';
        return activo && !linkedIds.has(p.id);
      })
      .slice(0, 12);
  }, [prestamosLista, multimedia]);

  // Motor experimental de sugerencias sin duplicar el mismo dispositivo en la vista previa
  const sugerenciasActivas = useMemo(() => {
    const pool = [...disponibles];
    return prestamosSinDispositivo.map((prestamo) => {
      const sug = sugerirDispositivoParaPrestamo(prestamo, pool);
      if (sug) {
        const idx = pool.findIndex((d) => d.id === sug.dispositivo.id);
        if (idx >= 0) pool.splice(idx, 1);
      }
      return { prestamo, sugerencia: sug };
    });
  }, [prestamosSinDispositivo, disponibles]);

  const filtrados = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return (multimedia || []).filter((m) => {
      if (tipoFiltro !== 'Todos' && m.tipo !== tipoFiltro) return false;
      if (estadoFiltro !== 'Todos' && m.estado !== estadoFiltro) return false;
      if (!q) return true;
      return [m.codigo, m.nombre, m.tipo, m.marcaModelo, m.ubicacionActual, m.maestroActual, m.salonSugeridoBase].some((v) =>
        String(v || '').toLowerCase().includes(q)
      );
    });
  }, [multimedia, searchTerm, tipoFiltro, estadoFiltro]);

  const handleAsignarAPrestamo = async (dispositivo, prestamo) => {
    try {
      await actualizarMultimedia(dispositivo.id, {
        estado: 'Prestado',
        ubicacionActual: prestamo.aula || 'En préstamo',
        prestamoIdActual: prestamo.id,
        maestroActual: prestamo.maestro || '',
        horarioActual: `${prestamo.dia || prestamo.fecha || ''} ${prestamo.horaInicio || ''}-${prestamo.horaFin || ''}`.trim(),
      });
      toast(`${dispositivo.codigo} asignado a ${prestamo.aula} (${prestamo.maestro})`, 'success');
    } catch {
      toast('No se pudo vincular el dispositivo al préstamo', 'error');
    }
  };

  const handleDevolver = async (dispositivo) => {
    try {
      await actualizarMultimedia(dispositivo.id, {
        estado: 'Disponible',
        ubicacionActual: 'Oficina Soporte',
        prestamoIdActual: '',
        maestroActual: '',
        horarioActual: '',
      });
      toast(`${dispositivo.codigo} devuelto y disponible en inventario`, 'success');
    } catch {
      toast('Error al registrar devolución', 'error');
    }
  };

  const handleCargarBase = async () => {
    setSaving(true);
    try {
      const existingCodes = new Set((multimedia || []).map((m) => (m.codigo || '').toUpperCase()));
      const faltantes = INVENTARIO_BASE_MULTIMEDIA.filter((item) => !existingCodes.has(item.codigo));
      for (const item of faltantes) {
        await crearMultimedia(item);
      }
      toast(`Se cargaron ${faltantes.length} dispositivos multimedia base`, 'success');
    } catch {
      toast('No se pudo cargar el inventario base', 'error');
    } finally {
      setSaving(false);
    }
  };

  const abrirNuevo = () => {
    setEditId(null);
    setForm({
      ...EMPTY_FORM,
      codigo: `MM-${String((multimedia?.length || 0) + 1).padStart(3, '0')}`,
    });
    setModalOpen(true);
  };

  const abrirEditar = (dev) => {
    setEditId(dev.id);
    setForm({
      codigo: dev.codigo || '',
      nombre: dev.nombre || '',
      tipo: dev.tipo || 'Proyector',
      marcaModelo: dev.marcaModelo || '',
      numeroSerie: dev.numeroSerie || '',
      estado: dev.estado || 'Disponible',
      ubicacionActual: dev.ubicacionActual || 'Oficina Soporte',
      pisoBase: dev.pisoBase || 'Todos',
      salonSugeridoBase: dev.salonSugeridoBase || '',
      notas: dev.notas || '',
    });
    setModalOpen(true);
  };

  const handleGuardarForm = async (e) => {
    e.preventDefault();
    if (!form.nombre.trim()) return;
    setSaving(true);
    try {
      if (editId) {
        await actualizarMultimedia(editId, { ...form, nombre: form.nombre.trim(), codigo: form.codigo.trim() });
        toast('Dispositivo actualizado', 'success');
      } else {
        await crearMultimedia({ ...form, nombre: form.nombre.trim(), codigo: form.codigo.trim() });
        toast('Dispositivo multimedia registrado', 'success');
      }
      setModalOpen(false);
    } catch {
      toast('Error al guardar el dispositivo', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleEliminar = async (dev) => {
    if (!esSuperusuario) {
      toast('Solo el Superusuario puede eliminar dispositivos del inventario', 'error');
      return;
    }
    const ok = await appConfirm({
      title: 'Eliminar dispositivo multimedia',
      message: `¿Eliminar ${dev.codigo} — ${dev.nombre} del inventario?`,
      confirmText: 'Sí, eliminar',
      variant: 'danger',
    });
    if (!ok) return;
    try {
      await eliminarMultimedia(dev.id);
      toast('Dispositivo eliminado', 'info');
    } catch {
      toast('No se pudo eliminar', 'error');
    }
  };

  const getEstadoClass = (estado) => {
    if (estado === 'Disponible') return 'badge-concluido';
    if (estado === 'Prestado') return 'badge-proceso';
    if (estado === 'En revisión') return 'badge-media';
    return 'badge-alta';
  };

  return (
    <div className="mm-page">
      <datalist id="mm-salones-list">
        {salonesHorarios.map((s) => (
          <option key={s} value={s} />
        ))}
      </datalist>

      {/* Encabezado */}
      <div className="page-actions">
        <div>
          <h2 className="page-header" style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
            <Projector size={22} style={{ color: 'var(--mc-blue)' }} />
            Dispositivos Multimedia
            <span className="mm-exp-pill">
              <FlaskConical size={12} /> Experimental
            </span>
          </h2>
          <p style={{ margin: '0.2rem 0 0', fontSize: '0.84rem', color: 'var(--sp-text-secondary)' }}>
            Control de inventario prestable y sugerencia automática por salón/nivel vinculada a Préstamos.
          </p>
        </div>

        <div className="action-buttons">
          {multimedia.length === 0 && (
            <button type="button" className="btn btn-outline" disabled={saving} onClick={handleCargarBase}>
              <Sparkles size={15} />
              Cargar inventario base
            </button>
          )}
          <button type="button" className="btn btn-primary" onClick={abrirNuevo}>
            <Plus size={16} />
            Agregar Dispositivo
          </button>
        </div>
      </div>

      {/* KPIs */}
      <div className="kpi-grid">
        <div className="kpi-card card">
          <h3>Total Inventario</h3>
          <div className="kpi-value">{multimedia.length}</div>
          <div className="kpi-sub">Equipos multimedia registrados</div>
        </div>
        <div className="kpi-card card kpi-green">
          <h3>Disponibles</h3>
          <div className="kpi-value">{disponibles.length}</div>
          <div className="kpi-sub">Listos para préstamo</div>
        </div>
        <div className="kpi-card card kpi-blue">
          <h3>Prestados en Salones</h3>
          <div className="kpi-value">{prestados.length}</div>
          <div className="kpi-sub">Rastreados por espacio</div>
        </div>
        <div className="kpi-card card kpi-yellow">
          <h3>En Revisión / Dañados</h3>
          <div className="kpi-value">{enRevision.length}</div>
          <div className="kpi-sub">Requieren atención</div>
        </div>
      </div>

      {/* Motor Experimental: Sugerencia automática vinculada a préstamos y salones */}
      <div className="card mm-sug-panel">
        <div className="mm-sug-head">
          <div>
            <h3 style={{ margin: 0, display: 'inline-flex', alignItems: 'center', gap: '0.45rem', fontSize: '0.98rem' }}>
              <Sparkles size={17} style={{ color: 'var(--mc-primary)' }} />
              Sugerencia Experimental por Salón / Préstamo Activo ({sugerenciasActivas.length})
            </h3>
            <p style={{ margin: '0.2rem 0 0', fontSize: '0.78rem', color: 'var(--sp-text-secondary)' }}>
              Cruza cada préstamo activo sin equipo físico asignado con el dispositivo disponible más adecuado según tipo y piso del salón.
            </p>
          </div>
        </div>

        {sugerenciasActivas.length === 0 ? (
          <div className="mm-sug-empty">
            <CheckCircle2 size={18} style={{ color: 'var(--mc-green)' }} />
            <span>No hay préstamos activos pendientes de vincular a un dispositivo físico.</span>
          </div>
        ) : (
          <div className="mm-sug-grid">
            {sugerenciasActivas.map(({ prestamo, sugerencia }) => (
              <div key={prestamo.id} className="mm-sug-card">
                <div className="mm-sug-card__top">
                  <span className="badge badge-proceso">
                    <MapPin size={11} /> {prestamo.aula || 'Sin aula'}
                  </span>
                  <span style={{ fontSize: '0.74rem', color: 'var(--sp-text-secondary)' }}>
                    {prestamo.dia || prestamo.fecha} · {prestamo.horaInicio}–{prestamo.horaFin}
                  </span>
                </div>
                <strong>{prestamo.material}</strong>
                <span className="mm-sug-maestro">Docente: {prestamo.maestro}</span>

                {sugerencia ? (
                  <div className="mm-sug-match">
                    <div className="mm-sug-match__info">
                      <span className="mm-sug-match__label">Sugerido:</span>
                      <strong>{sugerencia.dispositivo.codigo} · {sugerencia.dispositivo.nombre}</strong>
                      <small>{sugerencia.motivo}</small>
                    </div>
                    <button
                      type="button"
                      className="btn btn-primary"
                      style={{ padding: '0.35rem 0.65rem', fontSize: '0.75rem' }}
                      onClick={() => handleAsignarAPrestamo(sugerencia.dispositivo, prestamo)}
                    >
                      <Link2 size={13} />
                      Asignar al salón
                    </button>
                  </div>
                ) : (
                  <div className="mm-sug-none">
                    <AlertTriangle size={13} />
                    <span>Sin dispositivo disponible para auto-sugerir</span>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Rastreo rápido en vivo de dispositivos prestados */}
      {prestados.length > 0 && (
        <div className="card">
          <h3 style={{ margin: '0 0 0.75rem', fontSize: '0.95rem', display: 'inline-flex', alignItems: 'center', gap: '0.4rem' }}>
            <MapPin size={16} style={{ color: 'var(--mc-blue)' }} />
            Rastreo en Vivo por Salón ({prestados.length} en uso)
          </h3>
          <div className="mm-live-grid">
            {prestados.map((dev) => (
              <div key={dev.id} className="mm-live-card">
                <div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                    <strong>{dev.codigo}</strong>
                    <span className="badge badge-proceso">{dev.ubicacionActual}</span>
                  </div>
                  <div style={{ fontSize: '0.8rem', fontWeight: 600, marginTop: '2px' }}>{dev.nombre}</div>
                  <div style={{ fontSize: '0.74rem', color: 'var(--sp-text-secondary)' }}>
                    {dev.maestroActual || 'Sin docente'} {dev.horarioActual ? `· ${dev.horarioActual}` : ''}
                  </div>
                </div>
                <button
                  type="button"
                  className="btn btn-outline"
                  style={{ padding: '0.32rem 0.6rem', fontSize: '0.74rem' }}
                  onClick={() => handleDevolver(dev)}
                >
                  <RotateCcw size={13} />
                  Devolver
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Filtros + Tabla de Inventario */}
      <div className="page-actions" style={{ marginTop: '0.25rem' }}>
        <div className="search-bar">
          <Search size={16} className="search-icon" />
          <input
            type="text"
            className="form-input"
            placeholder="Buscar código, equipo, marca, salón..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
          />
        </div>

        <div className="action-buttons">
          <select className="form-input" style={{ width: 'auto' }} value={tipoFiltro} onChange={(e) => setTipoFiltro(e.target.value)}>
            <option value="Todos">Tipo: Todos</option>
            {TIPOS_MULTIMEDIA.map((t) => <option key={t} value={t}>{t}</option>)}
          </select>
          <select className="form-input" style={{ width: 'auto' }} value={estadoFiltro} onChange={(e) => setEstadoFiltro(e.target.value)}>
            <option value="Todos">Estado: Todos</option>
            {ESTADOS_MULTIMEDIA.map((est) => <option key={est} value={est}>{est}</option>)}
          </select>
        </div>
      </div>

      <div className="card" style={{ padding: 0, overflow: 'hidden' }}>
        <div className="table-container" style={{ border: 'none', borderRadius: 0 }}>
          <table>
            <thead>
              <tr>
                <th>Código</th>
                <th>Dispositivo / Modelo</th>
                <th>Tipo</th>
                <th>Ubicación Actual</th>
                <th>Piso / Salón Base</th>
                <th>Estado</th>
                <th>Acciones</th>
              </tr>
            </thead>
            <tbody>
              {filtrados.length === 0 ? (
                <tr>
                  <td colSpan={7} style={{ textAlign: 'center', padding: '2rem', color: 'var(--sp-text-secondary)' }}>
                    <Package size={24} style={{ margin: '0 auto 0.4rem', opacity: 0.5 }} />
                    No hay dispositivos multimedia registrados con este filtro.
                  </td>
                </tr>
              ) : (
                filtrados.map((dev) => (
                  <tr key={dev.id}>
                    <td className="font-medium"><code>{dev.codigo}</code></td>
                    <td>
                      <div style={{ display: 'flex', flexDirection: 'column' }}>
                        <strong>{dev.nombre}</strong>
                        <span style={{ fontSize: '0.75rem', color: 'var(--sp-text-secondary)' }}>
                          {dev.marcaModelo || 'Sin modelo'}{dev.numeroSerie ? ` · S/N: ${dev.numeroSerie}` : ''}
                        </span>
                      </div>
                    </td>
                    <td>{dev.tipo}</td>
                    <td>
                      <strong>{dev.ubicacionActual || 'Oficina Soporte'}</strong>
                      {dev.maestroActual && (
                        <div style={{ fontSize: '0.74rem', color: 'var(--sp-text-secondary)' }}>
                          {dev.maestroActual}
                        </div>
                      )}
                    </td>
                    <td>
                      {dev.pisoBase || 'Todos'}
                      {dev.salonSugeridoBase ? ` · ${dev.salonSugeridoBase}` : ''}
                    </td>
                    <td>
                      <span className={`badge ${getEstadoClass(dev.estado)}`}>{dev.estado}</span>
                    </td>
                    <td>
                      <div style={{ display: 'flex', gap: '0.35rem' }}>
                        {dev.estado === 'Prestado' && (
                          <button
                            type="button"
                            className="btn btn-outline"
                            style={{ padding: '0.3rem 0.5rem', fontSize: '0.74rem' }}
                            onClick={() => handleDevolver(dev)}
                            title="Registrar devolución"
                          >
                            <RotateCcw size={13} />
                          </button>
                        )}
                        <button
                          type="button"
                          className="btn btn-outline"
                          style={{ padding: '0.3rem' }}
                          onClick={() => abrirEditar(dev)}
                          title="Editar dispositivo"
                        >
                          <Edit3 size={14} />
                        </button>
                        {esSuperusuario && (
                          <button
                            type="button"
                            className="btn btn-outline"
                            style={{ padding: '0.3rem', color: 'var(--mc-danger)' }}
                            onClick={() => handleEliminar(dev)}
                            title="Eliminar dispositivo (Superusuario)"
                          >
                            <Trash2 size={14} />
                          </button>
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

      {/* Modal Crear / Editar */}
      {modalOpen && (
        <div className="modal-overlay" onClick={() => setModalOpen(false)}>
          <div className="modal-content card" onClick={(e) => e.stopPropagation()} style={{ maxWidth: '540px' }}>
            <div className="modal-header">
              <h3>{editId ? 'Editar Dispositivo Multimedia' : 'Nuevo Dispositivo Multimedia'}</h3>
              <button type="button" className="modal-close" onClick={() => setModalOpen(false)}>
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleGuardarForm} className="rec-form">
              <div className="rec-form-grid">
                <div className="form-group">
                  <label className="form-label">Código / Etiqueta *</label>
                  <input
                    type="text"
                    className="form-input"
                    required
                    value={form.codigo}
                    onChange={(e) => setForm({ ...form, codigo: e.target.value })}
                    placeholder="Ej. PROY-04"
                  />
                </div>
                <div className="form-group">
                  <label className="form-label">Tipo *</label>
                  <select className="form-input" value={form.tipo} onChange={(e) => setForm({ ...form, tipo: e.target.value })}>
                    {TIPOS_MULTIMEDIA.map((t) => <option key={t} value={t}>{t}</option>)}
                  </select>
                </div>
              </div>

              <div className="form-group">
                <label className="form-label">Nombre del dispositivo *</label>
                <input
                  type="text"
                  className="form-input"
                  required
                  value={form.nombre}
                  onChange={(e) => setForm({ ...form, nombre: e.target.value })}
                  placeholder="Ej. Proyector Epson #4"
                />
              </div>

              <div className="rec-form-grid">
                <div className="form-group">
                  <label className="form-label">Marca / Modelo</label>
                  <input
                    type="text"
                    className="form-input"
                    value={form.marcaModelo}
                    onChange={(e) => setForm({ ...form, marcaModelo: e.target.value })}
                    placeholder="Ej. Epson PowerLite E20"
                  />
                </div>
                <div className="form-group">
                  <label className="form-label">Número de serie / QR</label>
                  <input
                    type="text"
                    className="form-input"
                    value={form.numeroSerie}
                    onChange={(e) => setForm({ ...form, numeroSerie: e.target.value })}
                  />
                </div>
              </div>

              <div className="rec-form-grid">
                <div className="form-group">
                  <label className="form-label">Nivel sugerido (Auto-sugerencia)</label>
                  <select className="form-input" value={form.pisoBase} onChange={(e) => setForm({ ...form, pisoBase: e.target.value })}>
                    {PISOS_BASE.map((p) => <option key={p} value={p}>{p}</option>)}
                  </select>
                </div>
                <div className="form-group">
                  <label className="form-label">Salón preferido (Opcional)</label>
                  <input
                    type="text"
                    list="mm-salones-list"
                    className="form-input"
                    value={form.salonSugeridoBase}
                    onChange={(e) => setForm({ ...form, salonSugeridoBase: e.target.value })}
                    placeholder="Ej. 110, M02..."
                  />
                </div>
              </div>

              <div className="rec-form-grid">
                <div className="form-group">
                  <label className="form-label">Estado</label>
                  <select className="form-input" value={form.estado} onChange={(e) => setForm({ ...form, estado: e.target.value })}>
                    {ESTADOS_MULTIMEDIA.map((est) => <option key={est} value={est}>{est}</option>)}
                  </select>
                </div>
                <div className="form-group">
                  <label className="form-label">Ubicación actual</label>
                  <input
                    type="text"
                    className="form-input"
                    value={form.ubicacionActual}
                    onChange={(e) => setForm({ ...form, ubicacionActual: e.target.value })}
                  />
                </div>
              </div>

              <div className="form-group">
                <label className="form-label">Notas</label>
                <textarea
                  className="form-input"
                  rows={2}
                  value={form.notas}
                  onChange={(e) => setForm({ ...form, notas: e.target.value })}
                  placeholder="Incluye control, funda, cable de corriente..."
                />
              </div>

              <div className="modal-actions">
                <button type="button" className="btn btn-outline" onClick={() => setModalOpen(false)}>
                  Cancelar
                </button>
                <button type="submit" className="btn btn-primary" disabled={saving}>
                  {saving ? 'Guardando...' : editId ? 'Guardar cambios' : 'Registrar dispositivo'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
