import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import QRCode from 'qrcode';
import {
  ArrowLeft,
  Cpu,
  HardDrive,
  MapPin,
  Monitor,
  Plus,
  QrCode,
  Download,
  User,
  ShieldCheck,
  Wifi,
  Calendar,
  FileText,
  X,
  Edit3,
  Save,
  Trash2,
  Search,
  Clock,
  AlertTriangle,
  Building2,
  ClipboardList,
  Check,
  Wrench,
} from 'lucide-react';
import { useSoporte } from '../SoporteContext';
import { getEstadoSalonEnHorarios } from '../utils/horariosSync';
import { toast } from '../components/Toast';
import { appConfirm } from '../../../utils/dialog';

const PC_STATUSES = ['Operativa', 'Mantenimiento', 'Con falla', 'Fuera de servicio'];

const NIVELES_EDIFICIO = [
  { id: 'Todos', label: 'Todos los niveles' },
  { id: 'PB', label: 'PB' },
  { id: 'Piso M', label: 'Piso M' },
  { id: 'Piso 1', label: 'Piso 1' },
  { id: 'Piso 5', label: 'Piso 5' },
];

function getNivelLab(lab) {
  const texto = `${lab.codigo || ''} ${lab.nombre || ''} ${lab.ubicacion || ''}`.toUpperCase();
  if (/\bPB\d*\b|PLANTA BAJA/.test(texto)) return 'PB';
  if (/\bM\d+\b|MEZZANINE|PISO M/.test(texto)) return 'Piso M';
  if (/\b5\d{2}\b|PISO 5/.test(texto)) return 'Piso 5';
  if (/\b1\d{2}\b|PISO 1/.test(texto)) return 'Piso 1';
  return 'PB';
}

const getStatusKey = (estado) => {
  switch (estado) {
    case 'Operativa':
      return 'operativa';
    case 'Mantenimiento':
      return 'mantenimiento';
    case 'Con falla':
      return 'falla';
    default:
      return 'fuera';
  }
};

const getStatusColor = (estado) => {
  switch (estado) {
    case 'Operativa':
      return '#10B981';
    case 'Mantenimiento':
      return '#F59E0B';
    case 'Con falla':
      return '#EF4444';
    default:
      return '#6B7280';
  }
};

const getLabStats = (lab) => {
  const pcs = lab.pcs || [];
  const total = pcs.length;
  const operativas = pcs.filter((p) => p.estado === 'Operativa').length;
  const mantenimiento = pcs.filter((p) => p.estado === 'Mantenimiento').length;
  const falla = pcs.filter((p) => p.estado === 'Con falla').length;
  const fuera = pcs.filter((p) => p.estado === 'Fuera de servicio').length;
  let estadoGeneral = 'Operativo';
  if (total === 0) estadoGeneral = 'Sin equipos';
  else if (falla > 0 || fuera > 0) estadoGeneral = 'Con incidencias';
  else if (mantenimiento > 0) estadoGeneral = 'En mantenimiento';
  return { total, operativas, mantenimiento, falla, fuera, estadoGeneral };
};

const QrCodeImage = ({ value, size = 140, alt = 'Código QR de identificación' }) => {
  const [dataUrl, setDataUrl] = useState('');

  useEffect(() => {
    let mounted = true;
    QRCode.toDataURL(value, {
      width: size * 2,
      margin: 1,
      color: { dark: '#111827', light: '#FFFFFF' },
    })
      .then((url) => {
        if (mounted) setDataUrl(url);
      })
      .catch(() => {
        if (mounted) setDataUrl('');
      });
    return () => {
      mounted = false;
    };
  }, [value, size]);

  if (!dataUrl) {
    return (
      <div
        style={{
          width: size,
          height: size,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          color: 'var(--sp-text-secondary)',
          fontSize: '0.74rem',
        }}
      >
        Generando QR...
      </div>
    );
  }

  return <img src={dataUrl} alt={alt} width={size} height={size} />;
};

const downloadQrPng = async (payload, filename) => {
  try {
    const url = await QRCode.toDataURL(payload, {
      width: 512,
      margin: 2,
      color: { dark: '#111827', light: '#FFFFFF' },
    });
    const link = document.createElement('a');
    link.href = url;
    link.download = `${filename}.png`;
    link.click();
    toast(`QR descargado (${filename}.png)`, 'success');
  } catch {
    toast('No se pudo descargar el código QR', 'error');
  }
};

const defaultLabForm = {
  nombre: '',
  codigo: '',
  qrPrefix: '',
  especialidad: '',
  ubicacion: '',
  responsable: '',
  filas: 3,
  columnas: 4,
  marcaModelo: 'Dell OptiPlex 7090',
  procesador: 'Intel Core i7-11700',
  ram: '16 GB DDR4',
  almacenamiento: '512 GB NVMe SSD',
  sistemaOperativo: 'Windows 11 Pro',
  antivirus: 'Kaspersky Endpoint Security',
  descripcion: '',
};

export default function Laboratorios() {
  const navigate = useNavigate();
  const {
    esSuperusuario,
    labs,
    horariosDinamicos,
    simulacion,
    guardarLab,
    eliminarLab,
  } = useSoporte();

  const [selectedLabId, setSelectedLabId] = useState(null);
  const [nivelActivo, setNivelActivo] = useState('Todos');
  const [searchTerm, setSearchTerm] = useState('');
  const [pcSearchTerm, setPcSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState('Todas');
  const [showAddLabModal, setShowAddLabModal] = useState(false);
  const [labForm, setLabForm] = useState(defaultLabForm);

  const [selectedPcId, setSelectedPcId] = useState(null);
  const [editingPc, setEditingPc] = useState(false);
  const [pcDraft, setPcDraft] = useState(null);
  const [showLabQrModal, setShowLabQrModal] = useState(false);
  const [showAddPcModal, setShowAddPcModal] = useState(false);
  const [newPcForm, setNewPcForm] = useState({
    etiqueta: '',
    qrNumero: '',
    estado: 'Operativa',
    marcaModelo: 'Dell OptiPlex 7090',
    procesador: 'Intel Core i7-11700',
    ram: '16 GB DDR4',
    almacenamiento: '512 GB NVMe SSD',
    sistemaOperativo: 'Windows 11 Pro',
    ip: '',
    antivirus: 'Kaspersky Endpoint Security',
    observaciones: 'Equipo recién registrado.',
  });

  const selectedLab = labs.find((l) => l.id === selectedLabId) || null;
  const selectedPc = selectedLab?.pcs?.find((p) => p.id === selectedPcId) || null;

  const filteredLabs = labs.filter((lab) => {
    if (nivelActivo !== 'Todos' && getNivelLab(lab) !== nivelActivo) return false;
    const q = searchTerm.toLowerCase().trim();
    if (!q) return true;
    return [lab.nombre, lab.codigo, lab.especialidad, lab.ubicacion, lab.responsable].some((v) =>
      (v || '').toLowerCase().includes(q)
    );
  });

  const conteosNivel = NIVELES_EDIFICIO.reduce((acc, niv) => {
    acc[niv.id] = niv.id === 'Todos' ? labs.length : labs.filter((l) => getNivelLab(l) === niv.id).length;
    return acc;
  }, {});

  const totalPcsGlobal = labs.reduce((acc, lab) => acc + (lab.pcs?.length || 0), 0);
  const totalOperativasGlobal = labs.reduce(
    (acc, lab) => acc + (lab.pcs || []).filter((p) => p.estado === 'Operativa').length,
    0
  );
  const totalIncidenciasGlobal = labs.reduce(
    (acc, lab) =>
      acc + (lab.pcs || []).filter((p) => p.estado === 'Con falla' || p.estado === 'Fuera de servicio').length,
    0
  );

  const buildLabQrPayload = (lab) => {
    const stats = getLabStats(lab);
    return [
      `UTJCCD - IDENTIFICACION DE LABORATORIO`,
      `Codigo: ${lab.codigo}`,
      `Nombre: ${lab.nombre}`,
      `Especialidad: ${lab.especialidad}`,
      `Ubicacion: ${lab.ubicacion}`,
      `Responsable: ${lab.responsable}`,
      `Estado: ${stats.estadoGeneral}`,
      `PCs: ${stats.total} total (${stats.operativas} operativas, ${stats.mantenimiento} mant., ${stats.falla} falla, ${stats.fuera} fuera)`,
    ].join('\n');
  };

  const buildPcQrPayload = (lab, pc) =>
    [
      `UTJCCD - IDENTIFICACION DE EQUIPO`,
      `No. QR: ${pc.qrNumero}`,
      `Laboratorio: ${lab.nombre} (${lab.codigo})`,
      `Equipo: ${pc.etiqueta}`,
      `Estado: ${pc.estado}`,
      `Modelo: ${pc.marcaModelo}`,
      `CPU: ${pc.procesador}`,
      `RAM: ${pc.ram} | Disco: ${pc.almacenamiento}`,
      `SO: ${pc.sistemaOperativo}`,
      `IP: ${pc.ip}`,
    ].join('\n');

  const handleCreateLab = async (e) => {
    e.preventDefault();
    const filas = Math.max(1, Math.min(8, Number(labForm.filas) || 3));
    const columnas = Math.max(1, Math.min(8, Number(labForm.columnas) || 4));
    const cleanCode = (labForm.codigo || `LAB-${labs.length + 101}`).toUpperCase().trim();
    const qrPrefix = (labForm.qrPrefix || `QR-${cleanCode.replace(/^LAB-?/i, '')}`).toUpperCase().trim();
    const baseId = `lab-${cleanCode.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`;
    const id = labs.some((l) => l.id === baseId) ? `${baseId}-${labs.length + 1}` : baseId;
    const today = new Date().toLocaleDateString('es-MX');
    const subnetLast = 10 + labs.length;

    const pcs = [];
    let num = 1;
    for (let r = 1; r <= filas; r++) {
      for (let c = 1; c <= columnas; c++) {
        const padded = String(num).padStart(2, '0');
        pcs.push({
          id: `${cleanCode}-PC${padded}`,
          numero: num,
          etiqueta: `PC-${padded}`,
          qrNumero: `${qrPrefix}-${padded}`,
          fila: r,
          columna: c,
          estado: 'Operativa',
          marcaModelo: labForm.marcaModelo.trim() || 'Dell OptiPlex',
          procesador: labForm.procesador.trim() || 'Intel Core i5',
          ram: labForm.ram.trim() || '16 GB DDR4',
          almacenamiento: labForm.almacenamiento.trim() || '512 GB SSD',
          sistemaOperativo: labForm.sistemaOperativo.trim() || 'Windows 11 Pro',
          ip: `10.20.${subnetLast}.${100 + num}`,
          antivirus: labForm.antivirus.trim() || 'Kaspersky Endpoint Security',
          ultimoMantenimiento: today,
          observaciones: 'Equipo dado de alta con el laboratorio.',
        });
        num++;
      }
    }

    const newLab = {
      id,
      codigo: cleanCode,
      nombre: labForm.nombre.trim(),
      especialidad: labForm.especialidad.trim() || 'Cómputo General',
      ubicacion: labForm.ubicacion.trim() || 'Edificio Principal',
      responsable: labForm.responsable.trim() || 'Por asignar',
      filas,
      columnas,
      descripcion: labForm.descripcion.trim() || 'Laboratorio de cómputo institucional.',
      pcs,
    };

    try {
      await guardarLab(newLab);
      setLabForm(defaultLabForm);
      setShowAddLabModal(false);
      toast(`Laboratorio "${newLab.nombre}" guardado con ${pcs.length} PCs`, 'success');
    } catch {
      toast('Error al guardar el laboratorio', 'error');
    }
  };

  const handleDeleteLab = async (lab) => {
    const ok = await appConfirm({
      title: 'Eliminar laboratorio',
      message: `¿Eliminar permanentemente "${lab.nombre}" y sus ${lab.pcs?.length || 0} PCs?`,
      confirmText: 'Sí, eliminar',
      variant: 'danger',
    });
    if (!ok) return;
    try {
      await eliminarLab(lab.id);
      setSelectedLabId(null);
      toast(`Laboratorio "${lab.nombre}" eliminado`, 'info');
    } catch {
      toast('No se pudo eliminar el laboratorio', 'error');
    }
  };

  const handleOpenPc = (pc) => {
    setSelectedPcId(pc.id);
    setEditingPc(false);
    setPcDraft({ ...pc });
  };

  const handleQuickStatusChange = async (pcId, newStatus) => {
    if (!selectedLab) return;
    const updatedLab = {
      ...selectedLab,
      pcs: selectedLab.pcs.map((pc) => (pc.id === pcId ? { ...pc, estado: newStatus } : pc)),
    };
    try {
      await guardarLab(updatedLab);
      if (pcDraft && pcDraft.id === pcId) {
        setPcDraft((prev) => ({ ...prev, estado: newStatus }));
      }
      toast(`Estado actualizado a "${newStatus}"`, 'success');
    } catch {
      toast('No se pudo actualizar el estado de la PC', 'error');
    }
  };

  const handleSavePcEdit = async (e) => {
    e.preventDefault();
    if (!selectedLab || !pcDraft) return;
    const updatedLab = {
      ...selectedLab,
      pcs: selectedLab.pcs.map((pc) => (pc.id === pcDraft.id ? { ...pcDraft } : pc)),
    };
    try {
      await guardarLab(updatedLab);
      setEditingPc(false);
      toast(`Características de ${pcDraft.etiqueta} guardadas`, 'success');
    } catch {
      toast('No se pudieron guardar los cambios', 'error');
    }
  };

  const handleAddSinglePc = async (e) => {
    e.preventDefault();
    if (!selectedLab) return;
    const nextNum =
      selectedLab.pcs.length > 0 ? Math.max(...selectedLab.pcs.map((p) => p.numero)) + 1 : 1;
    const padded = String(nextNum).padStart(2, '0');
    const etiqueta = newPcForm.etiqueta.trim() || `PC-${padded}`;
    const cols = selectedLab.columnas || 4;
    const fila = Math.ceil(nextNum / cols);
    const columna = ((nextNum - 1) % cols) + 1;

    const basePcId = `${selectedLab.codigo}-PC${padded}`;
    const pcId = selectedLab.pcs.some((p) => p.id === basePcId)
      ? `${basePcId}-${selectedLab.pcs.length + 1}`
      : basePcId;

    const fallbackPrefix = `QR-${selectedLab.codigo.replace(/^LAB-?/i, '')}`;
    const qrNumero = newPcForm.qrNumero.trim() || `${fallbackPrefix}-${padded}`;

    const pcObj = {
      id: pcId,
      numero: nextNum,
      etiqueta,
      qrNumero,
      fila,
      columna,
      estado: newPcForm.estado,
      marcaModelo: newPcForm.marcaModelo.trim() || 'Dell OptiPlex',
      procesador: newPcForm.procesador.trim() || 'Intel Core i5',
      ram: newPcForm.ram.trim() || '16 GB DDR4',
      almacenamiento: newPcForm.almacenamiento.trim() || '512 GB SSD',
      sistemaOperativo: newPcForm.sistemaOperativo.trim() || 'Windows 11 Pro',
      ip: newPcForm.ip.trim() || `10.20.1.${100 + nextNum}`,
      antivirus: newPcForm.antivirus.trim() || 'Kaspersky Endpoint Security',
      ultimoMantenimiento: new Date().toLocaleDateString('es-MX'),
      observaciones: newPcForm.observaciones.trim() || 'Sin observaciones.',
    };

    const updatedLab = {
      ...selectedLab,
      filas: Math.max(selectedLab.filas || 1, fila),
      pcs: [...selectedLab.pcs, pcObj],
    };

    try {
      await guardarLab(updatedLab);
      setShowAddPcModal(false);
      setNewPcForm((prev) => ({ ...prev, etiqueta: '', qrNumero: '', ip: '' }));
      toast(`${etiqueta} (${qrNumero}) añadida a ${selectedLab.nombre}`, 'success');
    } catch {
      toast('Error al añadir la PC', 'error');
    }
  };

  const handleDeletePc = async (pcId, etiqueta) => {
    if (!selectedLab) return;
    const updatedLab = {
      ...selectedLab,
      pcs: selectedLab.pcs.filter((p) => p.id !== pcId),
    };
    try {
      await guardarLab(updatedLab);
      setSelectedPcId(null);
      toast(`${etiqueta} eliminada del laboratorio`, 'info');
    } catch {
      toast('Error al eliminar la PC', 'error');
    }
  };

  // ── VISTA DETALLE DE LABORATORIO ──
  if (selectedLab) {
    const stats = getLabStats(selectedLab);
    const cols = selectedLab.columnas || 4;
    const totalRows = Math.max(selectedLab.filas || 1, Math.ceil(selectedLab.pcs.length / cols));
    const estadoHorario = getEstadoSalonEnHorarios(
      selectedLab.codigo || selectedLab.nombre,
      horariosDinamicos,
      simulacion
    );

    const rowsData = [];
    for (let r = 0; r < totalRows; r++) {
      const slice = selectedLab.pcs.slice(r * cols, (r + 1) * cols);
      if (slice.length > 0) rowsData.push({ rowNum: r + 1, pcs: slice });
    }

    const labQrPayload = buildLabQrPayload(selectedLab);
    const samplePc = selectedLab.pcs[0];

    return (
      <div className="laboratorios-container">
        <div className="lab-detail-header">
          <div className="lab-detail-title-group">
            <button
              type="button"
              className="btn btn-outline"
              onClick={() => {
                setSelectedLabId(null);
                setStatusFilter('Todas');
                setPcSearchTerm('');
                setSelectedPcId(null);
                setShowLabQrModal(false);
              }}
            >
              <ArrowLeft size={16} />
              Volver
            </button>
            <div>
              <h2 style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', margin: '0 0 0.2rem', fontSize: '1.15rem', flexWrap: 'wrap' }}>
                <Monitor size={20} style={{ color: 'var(--sp-primary)' }} />
                {selectedLab.nombre}
                <span className="lab-card-code">{selectedLab.codigo}</span>
              </h2>
              <p style={{ color: 'var(--sp-text-secondary)', fontSize: '0.84rem', margin: 0 }}>
                {selectedLab.especialidad} · {selectedLab.ubicacion} · Responsable: <strong>{selectedLab.responsable}</strong>
              </p>
            </div>
          </div>

          <div className="labs-header-actions">
            <div className="search-bar" style={{ maxWidth: '220px' }}>
              <Search size={15} className="search-icon" />
              <input
                type="text"
                className="form-input"
                placeholder="Buscar # QR o PC..."
                value={pcSearchTerm}
                onChange={(e) => setPcSearchTerm(e.target.value)}
              />
            </div>
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => {
                const nextNum = selectedLab.pcs.length + 1;
                const padded = String(nextNum).padStart(2, '0');
                const prefix = `QR-${selectedLab.codigo.replace(/^LAB-?/i, '')}`;
                setNewPcForm({
                  etiqueta: `PC-${padded}`,
                  qrNumero: `${prefix}-${padded}`,
                  estado: 'Operativa',
                  marcaModelo: samplePc?.marcaModelo || 'Dell OptiPlex 7090',
                  procesador: samplePc?.procesador || 'Intel Core i7-11700',
                  ram: samplePc?.ram || '16 GB DDR4',
                  almacenamiento: samplePc?.almacenamiento || '512 GB NVMe SSD',
                  sistemaOperativo: samplePc?.sistemaOperativo || 'Windows 11 Pro',
                  ip: '',
                  antivirus: samplePc?.antivirus || 'Kaspersky Endpoint Security',
                  observaciones: 'Equipo recién registrado.',
                });
                setShowAddPcModal(true);
              }}
            >
              <Plus size={15} />
              Añadir PC
            </button>
            {esSuperusuario && (
              <button
                type="button"
                className="btn btn-outline"
                style={{ color: 'var(--sp-status-alta)' }}
                onClick={() => handleDeleteLab(selectedLab)}
                title="Eliminar laboratorio (Superusuario)"
              >
                <Trash2 size={15} />
              </button>
            )}
          </div>
        </div>

        {/* Banner en vivo desde Horarios (ventanas de mantenimiento) */}
        {estadoHorario && (
          <div className="card" style={{ padding: '0.9rem 1.15rem', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.75rem' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', flexWrap: 'wrap' }}>
              <span className={`horarios-live-pill ${estadoHorario.ocupadoAhora ? 'ocupado' : 'libre'}`}>
                <span className="horarios-live-dot" />
                {estadoHorario.resumenCorto}
              </span>
              <span style={{ fontSize: '0.84rem', color: 'var(--sp-text-secondary)' }}>
                {estadoHorario.ocupadoAhora && estadoHorario.claseActual
                  ? `En curso: ${estadoHorario.claseActual.materia} — ${estadoHorario.claseActual.profesor} (${estadoHorario.claseActual.carrera} ${estadoHorario.claseActual.grupo})`
                  : estadoHorario.detalleVentana}
              </span>
            </div>

            {estadoHorario.ventanasLibresHoy?.length > 0 && (
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', flexWrap: 'wrap', fontSize: '0.78rem' }}>
                <Clock size={14} style={{ color: 'var(--sp-utj-green)' }} />
                <strong style={{ color: 'var(--sp-text-secondary)' }}>Ventanas libres hoy:</strong>
                {estadoHorario.ventanasLibresHoy.slice(0, 4).map((v, idx) => (
                  <span key={idx} className="mini-pill operativa">
                    {v.inicio}–{v.fin}
                  </span>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Mapa interactivo de PCs */}
        <div className="lab-map-card">
          <div className="lab-map-toolbar">
            <div>
              <h3 style={{ fontSize: '1.02rem', margin: '0 0 0.15rem' }}>Mapa de Equipos ({stats.total} PCs)</h3>
              <p style={{ fontSize: '0.8rem', color: 'var(--sp-text-secondary)', margin: 0 }}>
                Haz clic en cualquier PC para ver specs, cambiar estado, descargar su QR o abrir un ticket de falla.
              </p>
            </div>

            <div className="status-legend">
              <button
                type="button"
                className={`legend-filter-btn ${statusFilter === 'Todas' ? 'active' : ''}`}
                onClick={() => setStatusFilter('Todas')}
              >
                Todas ({stats.total})
              </button>
              <button
                type="button"
                className={`legend-filter-btn ${statusFilter === 'Operativa' ? 'active' : ''}`}
                onClick={() => setStatusFilter('Operativa')}
              >
                <span className="legend-dot operativa" /> Operativas ({stats.operativas})
              </button>
              <button
                type="button"
                className={`legend-filter-btn ${statusFilter === 'Mantenimiento' ? 'active' : ''}`}
                onClick={() => setStatusFilter('Mantenimiento')}
              >
                <span className="legend-dot mantenimiento" /> Mant. ({stats.mantenimiento})
              </button>
              <button
                type="button"
                className={`legend-filter-btn ${statusFilter === 'Con falla' ? 'active' : ''}`}
                onClick={() => setStatusFilter('Con falla')}
              >
                <span className="legend-dot falla" /> Falla ({stats.falla})
              </button>
              <button
                type="button"
                className={`legend-filter-btn ${statusFilter === 'Fuera de servicio' ? 'active' : ''}`}
                onClick={() => setStatusFilter('Fuera de servicio')}
              >
                <span className="legend-dot fuera" /> Fuera ({stats.fuera})
              </button>
            </div>
          </div>

          <div className="lab-floorplan">
            <div className="teacher-desk" style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: '6px' }}>
              <ClipboardList size={15} /> Pizarrón / Estación del Docente
            </div>

            <div className="pc-rows-wrapper">
              {rowsData.map(({ rowNum, pcs }) => (
                <div key={rowNum} className="pc-row">
                  <span className="pc-row-label">Fila {rowNum}</span>
                  <div
                    className="pc-row-grid"
                    style={{ gridTemplateColumns: `repeat(${cols}, minmax(105px, 1fr))` }}
                  >
                    {pcs.map((pc) => {
                      const statusKey = getStatusKey(pc.estado);
                      const matchesStatus = statusFilter === 'Todas' || pc.estado === statusFilter;
                      const q = pcSearchTerm.trim().toLowerCase();
                      const matchesSearch =
                        !q ||
                        pc.etiqueta.toLowerCase().includes(q) ||
                        (pc.qrNumero || '').toLowerCase().includes(q);
                      const isDimmed = !matchesStatus || !matchesSearch;
                      const isHighlighted = Boolean(q) && matchesSearch && matchesStatus;

                      return (
                        <button
                          key={pc.id}
                          type="button"
                          className={`pc-tile status-${statusKey} ${isDimmed ? 'dimmed' : ''} ${isHighlighted ? 'highlighted' : ''}`}
                          onClick={() => handleOpenPc(pc)}
                          title={`${pc.etiqueta} | QR: ${pc.qrNumero} | ${pc.estado}`}
                        >
                          <span
                            className="pc-tile-status-dot"
                            style={{ backgroundColor: getStatusColor(pc.estado) }}
                          />
                          <span className="pc-tile-emoji" aria-hidden="true">
                            <Monitor size={22} />
                          </span>
                          <span className="pc-tile-label">{pc.etiqueta}</span>
                          <span className="pc-tile-qr-number">
                            <QrCode size={11} />
                            <span>{pc.qrNumero}</span>
                          </span>
                          <span className="pc-tile-status-text">{pc.estado}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Sección QR del Laboratorio */}
        <div className="lab-qr-section">
          <button
            type="button"
            className="lab-qr-clickable"
            onClick={() => setShowLabQrModal(true)}
          >
            <div className="qr-frame">
              <QrCodeImage value={labQrPayload} size={120} alt={`QR ${selectedLab.nombre}`} />
            </div>
            <div className="lab-qr-info">
              <h3>
                <QrCode size={18} style={{ color: 'var(--sp-utj-green)' }} />
                QR de Identificación — {selectedLab.codigo}
              </h3>
              <p>
                Código identificador de <strong>{selectedLab.nombre}</strong> ({selectedLab.ubicacion}).
              </p>
              <span className="lab-qr-hint">Haz clic para ver ficha técnica completa</span>
            </div>
          </button>

          <div className="lab-qr-actions">
            <button type="button" className="btn btn-primary" onClick={() => setShowLabQrModal(true)}>
              <Monitor size={15} /> Ver Ficha Técnica
            </button>
            <button
              type="button"
              className="btn btn-outline"
              onClick={() => downloadQrPng(labQrPayload, `QR-${selectedLab.codigo}`)}
            >
              <Download size={15} /> Descargar QR
            </button>
          </div>
        </div>

        {/* MODAL: PC DETALLE / EDICIÓN */}
        {selectedPc && pcDraft && (
          <div className="modal-overlay" onClick={() => setSelectedPcId(null)}>
            <div className="card lab-modal-content" onClick={(e) => e.stopPropagation()}>
              <div className="lab-modal-header">
                <div>
                  <h3 style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', margin: 0, flexWrap: 'wrap' }}>
                    <Monitor size={18} style={{ color: 'var(--sp-primary)' }} /> {selectedPc.etiqueta}
                    <span className="lab-card-code" style={{ fontFamily: 'monospace' }}>
                      {selectedPc.qrNumero}
                    </span>
                  </h3>
                  <p style={{ fontSize: '0.82rem', color: 'var(--sp-text-secondary)', margin: '0.2rem 0 0' }}>
                    {selectedLab.nombre} · Fila {selectedPc.fila}, Posición {selectedPc.columna}
                  </p>
                </div>
                <button type="button" className="lab-modal-close" onClick={() => setSelectedPcId(null)}>
                  <X size={20} />
                </button>
              </div>

              <div className="pc-detail-top">
                <div style={{ flex: 1, minWidth: '210px' }}>
                  <div style={{ fontSize: '0.73rem', fontWeight: 600, color: 'var(--sp-text-secondary)', textTransform: 'uppercase' }}>
                    Estado Actual del Equipo
                  </div>
                  <div style={{ margin: '0.35rem 0 0.5rem' }}>
                    <span className={`mini-pill ${getStatusKey(selectedPc.estado)}`} style={{ fontSize: '0.83rem', padding: '0.25rem 0.75rem' }}>
                      ● {selectedPc.estado}
                    </span>
                  </div>
                  <div className="status-selector-row">
                    {PC_STATUSES.map((st) => {
                      const key = getStatusKey(st);
                      return (
                        <button
                          key={st}
                          type="button"
                          className={`status-choice-btn ${selectedPc.estado === st ? `selected-${key}` : ''}`}
                          onClick={() => handleQuickStatusChange(selectedPc.id, st)}
                        >
                          {st}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '0.4rem' }}>
                  <div className="qr-frame" style={{ padding: '0.4rem' }}>
                    <QrCodeImage value={buildPcQrPayload(selectedLab, selectedPc)} size={98} alt={`QR ${selectedPc.etiqueta}`} />
                  </div>
                  <button
                    type="button"
                    className="btn btn-outline"
                    style={{ fontSize: '0.72rem', padding: '0.25rem 0.55rem' }}
                    onClick={() => downloadQrPng(buildPcQrPayload(selectedLab, selectedPc), selectedPc.qrNumero)}
                  >
                    <Download size={12} /> Descargar QR
                  </button>
                </div>
              </div>

              {!editingPc ? (
                <>
                  <div className="specs-grid">
                    <div className="spec-item">
                      <div className="spec-label"><QrCode size={13} /> Número de QR</div>
                      <div className="spec-value" style={{ fontFamily: 'monospace' }}>{selectedPc.qrNumero}</div>
                    </div>
                    <div className="spec-item">
                      <div className="spec-label"><Monitor size={13} /> Marca / Modelo</div>
                      <div className="spec-value">{selectedPc.marcaModelo}</div>
                    </div>
                    <div className="spec-item">
                      <div className="spec-label"><Cpu size={13} /> Procesador</div>
                      <div className="spec-value">{selectedPc.procesador}</div>
                    </div>
                    <div className="spec-item">
                      <div className="spec-label"><Cpu size={13} /> Memoria RAM</div>
                      <div className="spec-value">{selectedPc.ram}</div>
                    </div>
                    <div className="spec-item">
                      <div className="spec-label"><HardDrive size={13} /> Almacenamiento</div>
                      <div className="spec-value">{selectedPc.almacenamiento}</div>
                    </div>
                    <div className="spec-item">
                      <div className="spec-label"><Monitor size={13} /> Sistema Operativo</div>
                      <div className="spec-value">{selectedPc.sistemaOperativo}</div>
                    </div>
                    <div className="spec-item">
                      <div className="spec-label"><Wifi size={13} /> Dirección IP</div>
                      <div className="spec-value">{selectedPc.ip}</div>
                    </div>
                    <div className="spec-item">
                      <div className="spec-label"><ShieldCheck size={13} /> Antivirus</div>
                      <div className="spec-value">{selectedPc.antivirus}</div>
                    </div>
                    <div className="spec-item">
                      <div className="spec-label"><Calendar size={13} /> Último Mantenimiento</div>
                      <div className="spec-value">{selectedPc.ultimoMantenimiento}</div>
                    </div>
                  </div>

                  <div className="spec-item">
                    <div className="spec-label"><FileText size={13} /> Observaciones</div>
                    <div className="spec-value" style={{ fontWeight: 400, fontSize: '0.84rem' }}>
                      {selectedPc.observaciones || 'Sin observaciones.'}
                    </div>
                  </div>

                  <div className="modal-footer-actions" style={{ justifyContent: 'space-between' }}>
                    <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
                      <button
                        type="button"
                        className="btn btn-outline"
                        style={{ color: 'var(--sp-status-alta)' }}
                        onClick={() => {
                          const params = new URLSearchParams({
                            aula: selectedLab.codigo,
                            pc: `${selectedPc.etiqueta} (${selectedPc.qrNumero})`,
                          });
                          setSelectedPcId(null);
                          navigate(`/soporte/tickets?${params.toString()}`);
                        }}
                      >
                        <AlertTriangle size={14} /> Abrir Ticket
                      </button>
                      {esSuperusuario && (
                        <button
                          type="button"
                          className="btn btn-outline"
                          style={{ color: 'var(--sp-status-alta)' }}
                          onClick={() => handleDeletePc(selectedPc.id, selectedPc.etiqueta)}
                        >
                          <Trash2 size={14} /> Eliminar
                        </button>
                      )}
                    </div>

                    <div style={{ display: 'flex', gap: '0.5rem' }}>
                      <button
                        type="button"
                        className="btn btn-outline"
                        onClick={() => {
                          setPcDraft({ ...selectedPc });
                          setEditingPc(true);
                        }}
                      >
                        <Edit3 size={14} /> Editar
                      </button>
                      <button type="button" className="btn btn-primary" onClick={() => setSelectedPcId(null)}>
                        Cerrar
                      </button>
                    </div>
                  </div>
                </>
              ) : (
                <form onSubmit={handleSavePcEdit}>
                  <div className="modal-form-grid">
                    <div className="form-group">
                      <label className="form-label">Etiqueta *</label>
                      <input className="form-input" required value={pcDraft.etiqueta} onChange={(e) => setPcDraft({ ...pcDraft, etiqueta: e.target.value })} />
                    </div>
                    <div className="form-group">
                      <label className="form-label">Número de QR *</label>
                      <input className="form-input" required value={pcDraft.qrNumero} onChange={(e) => setPcDraft({ ...pcDraft, qrNumero: e.target.value })} />
                    </div>
                    <div className="form-group">
                      <label className="form-label">Marca / Modelo</label>
                      <input className="form-input" value={pcDraft.marcaModelo} onChange={(e) => setPcDraft({ ...pcDraft, marcaModelo: e.target.value })} />
                    </div>
                    <div className="form-group">
                      <label className="form-label">Procesador</label>
                      <input className="form-input" value={pcDraft.procesador} onChange={(e) => setPcDraft({ ...pcDraft, procesador: e.target.value })} />
                    </div>
                    <div className="form-group">
                      <label className="form-label">RAM</label>
                      <input className="form-input" value={pcDraft.ram} onChange={(e) => setPcDraft({ ...pcDraft, ram: e.target.value })} />
                    </div>
                    <div className="form-group">
                      <label className="form-label">Almacenamiento</label>
                      <input className="form-input" value={pcDraft.almacenamiento} onChange={(e) => setPcDraft({ ...pcDraft, almacenamiento: e.target.value })} />
                    </div>
                    <div className="form-group">
                      <label className="form-label">Sistema Operativo</label>
                      <input className="form-input" value={pcDraft.sistemaOperativo} onChange={(e) => setPcDraft({ ...pcDraft, sistemaOperativo: e.target.value })} />
                    </div>
                    <div className="form-group">
                      <label className="form-label">IP</label>
                      <input className="form-input" value={pcDraft.ip} onChange={(e) => setPcDraft({ ...pcDraft, ip: e.target.value })} />
                    </div>
                    <div className="form-group">
                      <label className="form-label">Antivirus</label>
                      <input className="form-input" value={pcDraft.antivirus} onChange={(e) => setPcDraft({ ...pcDraft, antivirus: e.target.value })} />
                    </div>
                  </div>
                  <div className="form-group">
                    <label className="form-label">Observaciones</label>
                    <textarea className="form-input" rows={2} value={pcDraft.observaciones} onChange={(e) => setPcDraft({ ...pcDraft, observaciones: e.target.value })} />
                  </div>
                  <div className="modal-footer-actions">
                    <button type="button" className="btn btn-outline" onClick={() => setEditingPc(false)}>Cancelar</button>
                    <button type="submit" className="btn btn-primary"><Save size={14} /> Guardar</button>
                  </div>
                </form>
              )}
            </div>
          </div>
        )}

        {/* MODAL: FICHA QR LABORATORIO */}
        {showLabQrModal && (
          <div className="modal-overlay" onClick={() => setShowLabQrModal(false)}>
            <div className="card lab-modal-content" onClick={(e) => e.stopPropagation()}>
              <div className="lab-modal-header">
                <div>
                  <h3 style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', margin: 0 }}>
                    <QrCode size={18} style={{ color: 'var(--sp-utj-green)' }} />
                    {selectedLab.nombre} ({selectedLab.codigo})
                  </h3>
                </div>
                <button type="button" className="lab-modal-close" onClick={() => setShowLabQrModal(false)}>
                  <X size={20} />
                </button>
              </div>
              <div className="pc-detail-top">
                <div>
                  <div style={{ fontSize: '0.73rem', fontWeight: 600, color: 'var(--sp-text-secondary)', textTransform: 'uppercase' }}>
                    Estado General
                  </div>
                  <div style={{ margin: '0.35rem 0 0.6rem' }}>
                    <span className={`mini-pill ${stats.estadoGeneral === 'Operativo' ? 'operativa' : stats.estadoGeneral === 'En mantenimiento' ? 'mantenimiento' : 'falla'}`}>
                      ● {stats.estadoGeneral}
                    </span>
                  </div>
                  <div className="lab-card-counts" style={{ borderTop: 'none', paddingTop: 0 }}>
                    <span className="mini-pill operativa">{stats.operativas} Operativas</span>
                    <span className="mini-pill mantenimiento">{stats.mantenimiento} Mant.</span>
                    <span className="mini-pill falla">{stats.falla} Falla</span>
                    {stats.fuera > 0 && <span className="mini-pill fuera">{stats.fuera} Fuera</span>}
                  </div>
                </div>
                <div className="qr-frame">
                  <QrCodeImage value={labQrPayload} size={120} alt={`QR ${selectedLab.codigo}`} />
                </div>
              </div>
              <div className="specs-grid">
                <div className="spec-item">
                  <div className="spec-label"><MapPin size={13} /> Ubicación</div>
                  <div className="spec-value">{selectedLab.ubicacion}</div>
                </div>
                <div className="spec-item">
                  <div className="spec-label"><User size={13} /> Responsable</div>
                  <div className="spec-value">{selectedLab.responsable}</div>
                </div>
                <div className="spec-item">
                  <div className="spec-label"><Monitor size={13} /> Distribución</div>
                  <div className="spec-value">{stats.total} PCs ({selectedLab.filas}×{selectedLab.columnas})</div>
                </div>
                <div className="spec-item">
                  <div className="spec-label"><Cpu size={13} /> Equipo Base</div>
                  <div className="spec-value">{samplePc ? samplePc.marcaModelo : 'Sin equipos'}</div>
                </div>
              </div>
              <div className="spec-item">
                <div className="spec-label"><FileText size={13} /> Descripción</div>
                <div className="spec-value" style={{ fontWeight: 400 }}>{selectedLab.descripcion}</div>
              </div>
              <div className="modal-footer-actions">
                <button type="button" className="btn btn-outline" onClick={() => downloadQrPng(labQrPayload, `QR-${selectedLab.codigo}`)}>
                  <Download size={15} /> Descargar QR
                </button>
                <button type="button" className="btn btn-primary" onClick={() => setShowLabQrModal(false)}>Cerrar</button>
              </div>
            </div>
          </div>
        )}

        {/* MODAL: AÑADIR PC INDIVIDUAL */}
        {showAddPcModal && (
          <div className="modal-overlay" onClick={() => setShowAddPcModal(false)}>
            <div className="card lab-modal-content" onClick={(e) => e.stopPropagation()}>
              <div className="lab-modal-header">
                <h3 style={{ margin: 0, display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                  <Monitor size={18} style={{ color: 'var(--sp-primary)' }} /> Añadir PC a {selectedLab.nombre}
                </h3>
                <button type="button" className="lab-modal-close" onClick={() => setShowAddPcModal(false)}>
                  <X size={20} />
                </button>
              </div>
              <form onSubmit={handleAddSinglePc}>
                <div className="modal-form-grid">
                  <div className="form-group">
                    <label className="form-label">Etiqueta *</label>
                    <input className="form-input" required value={newPcForm.etiqueta} onChange={(e) => setNewPcForm({ ...newPcForm, etiqueta: e.target.value })} />
                  </div>
                  <div className="form-group">
                    <label className="form-label">Número de QR *</label>
                    <input className="form-input" required value={newPcForm.qrNumero} onChange={(e) => setNewPcForm({ ...newPcForm, qrNumero: e.target.value })} />
                  </div>
                  <div className="form-group">
                    <label className="form-label">Estado *</label>
                    <select className="form-input" value={newPcForm.estado} onChange={(e) => setNewPcForm({ ...newPcForm, estado: e.target.value })}>
                      {PC_STATUSES.map((st) => <option key={st} value={st}>{st}</option>)}
                    </select>
                  </div>
                  <div className="form-group">
                    <label className="form-label">Marca / Modelo</label>
                    <input className="form-input" value={newPcForm.marcaModelo} onChange={(e) => setNewPcForm({ ...newPcForm, marcaModelo: e.target.value })} />
                  </div>
                  <div className="form-group">
                    <label className="form-label">Procesador</label>
                    <input className="form-input" value={newPcForm.procesador} onChange={(e) => setNewPcForm({ ...newPcForm, procesador: e.target.value })} />
                  </div>
                  <div className="form-group">
                    <label className="form-label">RAM</label>
                    <input className="form-input" value={newPcForm.ram} onChange={(e) => setNewPcForm({ ...newPcForm, ram: e.target.value })} />
                  </div>
                  <div className="form-group">
                    <label className="form-label">Almacenamiento</label>
                    <input className="form-input" value={newPcForm.almacenamiento} onChange={(e) => setNewPcForm({ ...newPcForm, almacenamiento: e.target.value })} />
                  </div>
                  <div className="form-group">
                    <label className="form-label">IP (Opcional)</label>
                    <input className="form-input" value={newPcForm.ip} onChange={(e) => setNewPcForm({ ...newPcForm, ip: e.target.value })} />
                  </div>
                </div>
                <div className="form-group">
                  <label className="form-label">Observaciones</label>
                  <textarea className="form-input" rows={2} value={newPcForm.observaciones} onChange={(e) => setNewPcForm({ ...newPcForm, observaciones: e.target.value })} />
                </div>
                <div className="modal-footer-actions">
                  <button type="button" className="btn btn-outline" onClick={() => setShowAddPcModal(false)}>Cancelar</button>
                  <button type="submit" className="btn btn-primary"><Plus size={15} /> Añadir PC</button>
                </div>
              </form>
            </div>
          </div>
        )}
      </div>
    );
  }

  // ── VISTA GRID DE LABORATORIOS ──
  return (
    <div className="laboratorios-container">
      <div className="labs-header">
        <div className="labs-header-info">
          <h2>
            <Monitor size={20} style={{ color: 'var(--sp-primary)' }} /> Laboratorios de Cómputo
          </h2>
          <p>
            Inventario de PCs y códigos QR cruzados en tiempo real con el horario de clases para detectar ventanas libres.
          </p>
        </div>

        <div className="labs-header-actions">
          <div className="search-bar" style={{ maxWidth: '250px' }}>
            <Search size={15} className="search-icon" />
            <input
              type="text"
              className="form-input"
              placeholder="Buscar laboratorio..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
            />
          </div>
          <button type="button" className="btn btn-primary" onClick={() => setShowAddLabModal(true)}>
            <Plus size={16} /> Añadir Laboratorio
          </button>
        </div>
      </div>

      <div className="labs-summary-bar">
        <div className="labs-stat-card">
          <div>
            <div className="labs-stat-label">Laboratorios</div>
            <div className="labs-stat-value">{labs.length}</div>
          </div>
          <Building2 size={22} style={{ color: 'var(--sp-primary)' }} />
        </div>
        <div className="labs-stat-card">
          <div>
            <div className="labs-stat-label">Total PCs</div>
            <div className="labs-stat-value">{totalPcsGlobal}</div>
          </div>
          <Monitor size={22} style={{ color: 'var(--mc-blue)' }} />
        </div>
        <div className="labs-stat-card">
          <div>
            <div className="labs-stat-label">Operativas</div>
            <div className="labs-stat-value" style={{ color: 'var(--sp-status-concluido)' }}>{totalOperativasGlobal}</div>
          </div>
          <span className="labs-stat-dot" style={{ background: 'var(--sp-status-concluido)' }} />
        </div>
        <div className="labs-stat-card">
          <div>
            <div className="labs-stat-label">Con Falla / Fuera</div>
            <div className="labs-stat-value" style={{ color: totalIncidenciasGlobal > 0 ? 'var(--sp-status-alta)' : 'var(--sp-text-primary)' }}>
              {totalIncidenciasGlobal}
            </div>
          </div>
          <span className="labs-stat-dot" style={{ background: 'var(--sp-status-alta)' }} />
        </div>
      </div>

      <div className="labs-level-tabs" role="tablist" aria-label="Filtrar laboratorios por nivel">
        {NIVELES_EDIFICIO.map((niv) => (
          <button
            key={niv.id}
            type="button"
            role="tab"
            aria-selected={nivelActivo === niv.id}
            className={`labs-level-tab ${nivelActivo === niv.id ? 'active' : ''}`}
            onClick={() => setNivelActivo(niv.id)}
          >
            <span>{niv.label}</span>
            <span className="labs-level-tab__count">{conteosNivel[niv.id] || 0}</span>
          </button>
        ))}
      </div>

      {filteredLabs.length === 0 ? (
        <div className="card rec-empty">
          <Building2 size={34} style={{ color: 'var(--mc-primary)' }} />
          <h3>Sin laboratorios en {nivelActivo}</h3>
          <p>No se encontraron laboratorios registrados en este nivel con el filtro actual.</p>
        </div>
      ) : (
        <div className="labs-grid">
        {filteredLabs.map((lab) => {
          const stats = getLabStats(lab);
          const total = stats.total || 1;
          const estadoHorario = getEstadoSalonEnHorarios(
            lab.codigo || lab.nombre,
            horariosDinamicos,
            simulacion
          );

          return (
            <button
              key={lab.id}
              type="button"
              className="lab-card"
              onClick={() => setSelectedLabId(lab.id)}
            >
              <div className="lab-card-top">
                <div className="lab-card-icon"><Monitor size={20} style={{ color: 'var(--sp-primary)' }} /></div>
                <span className="lab-card-code">{lab.codigo}</span>
              </div>

              <div>
                <h3 className="lab-card-title">{lab.nombre}</h3>
                <div className="lab-card-specialty">{lab.especialidad}</div>
              </div>

              {estadoHorario && (
                <div className="lab-horarios-box">
                  <span className={`horarios-live-pill ${estadoHorario.ocupadoAhora ? 'ocupado' : 'libre'}`}>
                    <span className="horarios-live-dot" />
                    {estadoHorario.resumenCorto}
                  </span>
                  <span className="lab-horarios-sub">{estadoHorario.detalleVentana}</span>
                </div>
              )}

              <div className="lab-card-meta">
                <div className="lab-card-meta-row">
                  <MapPin size={13} /> <span>{lab.ubicacion}</span>
                </div>
                <div className="lab-card-meta-row">
                  <User size={13} /> <span>Resp.: {lab.responsable}</span>
                </div>
              </div>

              <div className="lab-health-bar">
                <div className="lab-health-seg-ok" style={{ width: `${(stats.operativas / total) * 100}%` }} />
                <div className="lab-health-seg-maint" style={{ width: `${(stats.mantenimiento / total) * 100}%` }} />
                <div className="lab-health-seg-fail" style={{ width: `${(stats.falla / total) * 100}%` }} />
                <div className="lab-health-seg-off" style={{ width: `${(stats.fuera / total) * 100}%` }} />
              </div>

              <div className="lab-card-counts">
                <span className="mini-pill operativa"><Check size={11} /> {stats.operativas}</span>
                {stats.mantenimiento > 0 && <span className="mini-pill mantenimiento"><Wrench size={11} /> {stats.mantenimiento}</span>}
                {stats.falla > 0 && <span className="mini-pill falla"><AlertTriangle size={11} /> {stats.falla}</span>}
                {stats.fuera > 0 && <span className="mini-pill fuera"><X size={11} /> {stats.fuera}</span>}
              </div>

              <div className="lab-card-footer">
                <span>{stats.total} equipos</span>
                <span>Ver mapa y QR →</span>
              </div>
            </button>
          );
        })}
        </div>
      )}

      {/* MODAL: AÑADIR LABORATORIO */}
      {showAddLabModal && (
        <div className="modal-overlay" onClick={() => setShowAddLabModal(false)}>
          <div className="card lab-modal-content" onClick={(e) => e.stopPropagation()}>
            <div className="lab-modal-header">
              <div>
                <h3 style={{ margin: 0, display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                  <Monitor size={18} style={{ color: 'var(--sp-primary)' }} /> Añadir Nuevo Laboratorio
                </h3>
                <p style={{ fontSize: '0.82rem', color: 'var(--sp-text-secondary)', margin: '0.2rem 0 0' }}>
                  Usa el mismo código que en Horarios (ej. LAB-109, LAB-503, LAB-M09) para sincronizar ventanas libres automáticamente.
                </p>
              </div>
              <button type="button" className="lab-modal-close" onClick={() => setShowAddLabModal(false)}>
                <X size={20} />
              </button>
            </div>

            <form onSubmit={handleCreateLab}>
              <div className="modal-form-grid">
                <div className="form-group">
                  <label className="form-label">Nombre del Laboratorio *</label>
                  <input className="form-input" placeholder="Ej. Laboratorio 506" required value={labForm.nombre} onChange={(e) => setLabForm({ ...labForm, nombre: e.target.value })} />
                </div>
                <div className="form-group">
                  <label className="form-label">Código / Identificador *</label>
                  <input className="form-input" placeholder="Ej. LAB-506" required value={labForm.codigo} onChange={(e) => setLabForm({ ...labForm, codigo: e.target.value })} />
                </div>
                <div className="form-group">
                  <label className="form-label">Prefijo QR (PCs)</label>
                  <input className="form-input" placeholder="Ej. QR-506" value={labForm.qrPrefix} onChange={(e) => setLabForm({ ...labForm, qrPrefix: e.target.value })} />
                </div>
                <div className="form-group">
                  <label className="form-label">Especialidad</label>
                  <input className="form-input" placeholder="Ej. Desarrollo Web" value={labForm.especialidad} onChange={(e) => setLabForm({ ...labForm, especialidad: e.target.value })} />
                </div>
                <div className="form-group">
                  <label className="form-label">Ubicación *</label>
                  <input className="form-input" placeholder="Ej. Edificio C · Piso 5" required value={labForm.ubicacion} onChange={(e) => setLabForm({ ...labForm, ubicacion: e.target.value })} />
                </div>
                <div className="form-group">
                  <label className="form-label">Responsable</label>
                  <input className="form-input" placeholder="Ej. Miguel Garcia" value={labForm.responsable} onChange={(e) => setLabForm({ ...labForm, responsable: e.target.value })} />
                </div>
                <div className="form-group">
                  <label className="form-label">Filas *</label>
                  <input type="number" min="1" max="8" className="form-input" required value={labForm.filas} onChange={(e) => setLabForm({ ...labForm, filas: e.target.value })} />
                </div>
                <div className="form-group">
                  <label className="form-label">Columnas *</label>
                  <input type="number" min="1" max="8" className="form-input" required value={labForm.columnas} onChange={(e) => setLabForm({ ...labForm, columnas: e.target.value })} />
                </div>
                <div className="form-group">
                  <label className="form-label">Marca / Modelo base</label>
                  <input className="form-input" value={labForm.marcaModelo} onChange={(e) => setLabForm({ ...labForm, marcaModelo: e.target.value })} />
                </div>
                <div className="form-group">
                  <label className="form-label">Procesador base</label>
                  <input className="form-input" value={labForm.procesador} onChange={(e) => setLabForm({ ...labForm, procesador: e.target.value })} />
                </div>
                <div className="form-group">
                  <label className="form-label">RAM base</label>
                  <input className="form-input" value={labForm.ram} onChange={(e) => setLabForm({ ...labForm, ram: e.target.value })} />
                </div>
                <div className="form-group">
                  <label className="form-label">Almacenamiento base</label>
                  <input className="form-input" value={labForm.almacenamiento} onChange={(e) => setLabForm({ ...labForm, almacenamiento: e.target.value })} />
                </div>
              </div>
              <div className="form-group">
                <label className="form-label">Descripción</label>
                <textarea className="form-input" rows={2} value={labForm.descripcion} onChange={(e) => setLabForm({ ...labForm, descripcion: e.target.value })} />
              </div>
              <div className="modal-footer-actions">
                <button type="button" className="btn btn-outline" onClick={() => setShowAddLabModal(false)}>Cancelar</button>
                <button type="submit" className="btn btn-primary">Crear Laboratorio ({(Number(labForm.filas) || 0) * (Number(labForm.columnas) || 0)} PCs)</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
