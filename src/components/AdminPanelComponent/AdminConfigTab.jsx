import { useState, useEffect, useCallback } from 'react';
import { collection, getDocs } from 'firebase/firestore';
import { db } from '../../firebase';
import { DEFAULT_SYSTEM_CONFIG, saveSystemConfig } from '../../services/configService';
import { seedColeccionesSoporteVacias } from '../../modules/soporte/services/soporteFirestore';
import { descargarJSON, descargarCSV, fechaHoyArchivo } from './exportUtils';

const CATEGORIAS_SOPORTE = ['Hardware', 'Software', 'Redes', 'General', 'Mantenimiento'];

const COLECCIONES_SALUD = [
  { key: 'usuarios', label: 'Usuarios' },
  { key: 'horarios', label: 'Horarios (Normal)' },
  { key: 'horarios_mixto', label: 'Horarios (Mixta)' },
  { key: 'prestamos_proyectores', label: 'Préstamos' },
  { key: 'bitacora_lab', label: 'Bitácora Lab' },
  { key: 'soporte_tareas', label: 'Soporte · Tareas' },
  { key: 'soporte_tickets', label: 'Soporte · Tickets' },
  { key: 'soporte_laboratorios', label: 'Soporte · Labs PC' },
  { key: 'soporte_mantenimiento', label: 'Soporte · Mant.' },
  { key: 'soporte_quejas', label: 'Soporte · Quejas' },
];

export default function AdminConfigTab({
  usuario,
  systemConfig,
  usuarios = [],
  horariosDinamicos = [],
  mostrarMensaje,
}) {
  const [editedDraft, setEditedDraft] = useState(null);
  const [nuevoTecnico, setNuevoTecnico] = useState('');
  const [guardando, setGuardando] = useState(false);

  const [conteos, setConteos] = useState({});
  const [cargandoSalud, setCargandoSalud] = useState(false);
  const [exportandoBackup, setExportandoBackup] = useState(false);
  const [sembrandoSoporte, setSembrandoSoporte] = useState(false);

  const baseConfig = {
    ...DEFAULT_SYSTEM_CONFIG,
    ...(systemConfig || {}),
  };
  const draft = editedDraft ?? baseConfig;
  const updateDraft = (updater) => {
    setEditedDraft((prev) => {
      const current = prev ?? baseConfig;
      return typeof updater === 'function' ? updater(current) : updater;
    });
  };

  const leerConteosFirestore = useCallback(async () => {
    const result = {};
    await Promise.all(
      COLECCIONES_SALUD.map(async (col) => {
        try {
          const snap = await getDocs(collection(db, col.key));
          result[col.key] = snap.size;
        } catch {
          result[col.key] = '—';
        }
      })
    );
    return result;
  }, []);

  const cargarSaludSistema = useCallback(async () => {
    setCargandoSalud(true);
    const result = await leerConteosFirestore();
    setConteos(result);
    setCargandoSalud(false);
  }, [leerConteosFirestore]);

  useEffect(() => {
    let activo = true;
    leerConteosFirestore().then((result) => {
      if (activo) setConteos(result);
    });
    return () => {
      activo = false;
    };
  }, [leerConteosFirestore]);

  const handleGuardarConfig = async (e) => {
    e.preventDefault();
    setGuardando(true);
    try {
      await saveSystemConfig(
        {
          nombreSistema: draft.nombreSistema.trim() || DEFAULT_SYSTEM_CONFIG.nombreSistema,
          ciclo: draft.ciclo.trim() || DEFAULT_SYSTEM_CONFIG.ciclo,
          avisoActivo: Boolean(draft.avisoActivo),
          avisoTexto: draft.avisoTexto.trim(),
          avisoTipo: draft.avisoTipo || 'info',
          equipoSoporte: draft.equipoSoporte,
          soporteAutoAsignacion: draft.soporteAutoAsignacion,
        },
        usuario?.email || ''
      );
      setEditedDraft(null);
      mostrarMensaje('Configuración global guardada y aplicada en vivo');
    } catch (err) {
      console.error('[AdminConfig] Error al guardar:', err);
      mostrarMensaje('Error al guardar configuración en Firestore');
    } finally {
      setGuardando(false);
    }
  };

  const agregarTecnico = () => {
    const nombre = nuevoTecnico.trim();
    if (!nombre) return;
    if (draft.equipoSoporte.some((t) => t.toLowerCase() === nombre.toLowerCase())) {
      setNuevoTecnico('');
      return;
    }
    updateDraft((prev) => ({
      ...prev,
      equipoSoporte: [...prev.equipoSoporte, nombre],
    }));
    setNuevoTecnico('');
  };

  const eliminarTecnico = (nombre) => {
    updateDraft((prev) => ({
      ...prev,
      equipoSoporte: prev.equipoSoporte.filter((t) => t !== nombre),
    }));
  };

  const handleRespaldoCompleto = async () => {
    setExportandoBackup(true);
    try {
      const backup = {
        generadoEn: new Date().toISOString(),
        generadoPor: usuario?.email || '',
        config: draft,
        colecciones: {},
      };
      for (const col of COLECCIONES_SALUD) {
        try {
          const snap = await getDocs(collection(db, col.key));
          backup.colecciones[col.key] = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
        } catch {
          backup.colecciones[col.key] = [];
        }
      }
      descargarJSON(backup, `respaldo-integral-utjccd-${fechaHoyArchivo()}.json`);
      mostrarMensaje('Respaldo completo JSON descargado');
    } catch (err) {
      console.error('[AdminConfig] Error al exportar respaldo:', err);
      mostrarMensaje('No se pudo generar el respaldo completo');
    } finally {
      setExportandoBackup(false);
    }
  };

  const handleExportarUsuariosCSV = () => {
    descargarCSV(
      usuarios,
      [
        { label: 'Nombre', get: (u) => u.nombre || '' },
        { label: 'Correo', get: (u) => u.email || '' },
        { label: 'Rol', get: (u) => u.rol || '' },
        { label: 'Estado', get: (u) => (u.activo ? 'Activo' : 'Inactivo') },
        { label: 'Carrera', get: (u) => u.preferencias?.carrera || '' },
        { label: 'Grupo', get: (u) => u.preferencias?.grupo || '' },
        { label: 'Turno', get: (u) => u.preferencias?.turno || '' },
        { label: 'Docente Asociado', get: (u) => u.preferencias?.profesorLabel || '' },
      ],
      `usuarios-utjccd-${fechaHoyArchivo()}.csv`
    );
    mostrarMensaje(`Exportados ${usuarios.length} usuarios a CSV`);
  };

  const handleExportarHorariosJSON = () => {
    descargarJSON(horariosDinamicos, `horarios-utjccd-${fechaHoyArchivo()}.json`);
    mostrarMensaje(`Exportadas ${horariosDinamicos.length} clases a JSON`);
  };

  const handleSembrarSoporte = async () => {
    setSembrandoSoporte(true);
    try {
      const res = await seedColeccionesSoporteVacias();
      const total = Object.values(res).reduce((a, b) => a + b, 0);
      if (total > 0) {
        mostrarMensaje(`Se inicializaron ${total} registros base en colecciones de Soporte`);
        cargarSaludSistema();
      } else {
        mostrarMensaje('Todas las colecciones de Soporte ya contienen datos');
      }
    } catch (err) {
      console.error('[AdminConfig] Error al sembrar soporte:', err);
      mostrarMensaje('Error al inicializar datos base de Soporte (verifica reglas Firestore)');
    } finally {
      setSembrandoSoporte(false);
    }
  };

  return (
    <div className="admin-config-view">
      <div className="admin-header">
        <div className="admin-header-top">
          <div>
            <h2 className="admin-title">Configuración del Sistema Integral</h2>
            <p className="admin-subtitle">
              Ajustes globales sincronizados en tiempo real (Firestore <code>config/sistema</code>), equipo de soporte y respaldos.
            </p>
          </div>
        </div>
      </div>

      <form onSubmit={handleGuardarConfig} className="admin-config-grid">
        {/* Card 1: Identidad y Ciclo */}
        <section className="admin-config-card">
          <h3 className="admin-config-card__title">Identidad y Ciclo Escolar</h3>
          <p className="admin-config-card__desc">
            Actualiza el nombre visible en la barra superior y el cuatrimestre activo sin tocar código.
          </p>

          <div className="admin-config-fields">
            <div className="admin-config-field">
              <label htmlFor="cfg-nombre">Nombre del sistema</label>
              <input
                id="cfg-nombre"
                type="text"
                className="admin-select"
                value={draft.nombreSistema}
                onChange={(e) => updateDraft({ ...draft, nombreSistema: e.target.value })}
                placeholder="Sistema Integral UTJ-CCD"
              />
            </div>

            <div className="admin-config-field">
              <label htmlFor="cfg-ciclo">Ciclo / Cuatrimestre activo</label>
              <input
                id="cfg-ciclo"
                type="text"
                className="admin-select"
                value={draft.ciclo}
                onChange={(e) => updateDraft({ ...draft, ciclo: e.target.value })}
                placeholder="Ciclo 2026C"
              />
            </div>
          </div>
        </section>

        {/* Card 2: Aviso Global */}
        <section className="admin-config-card">
          <div className="admin-config-card__head-row">
            <div>
              <h3 className="admin-config-card__title">Aviso Global (Banner)</h3>
              <p className="admin-config-card__desc">
                Muestra un aviso visible en la parte superior para toda la comunidad.
              </p>
            </div>
            <label className="admin-switch">
              <input
                type="checkbox"
                checked={Boolean(draft.avisoActivo)}
                onChange={(e) => updateDraft({ ...draft, avisoActivo: e.target.checked })}
              />
              <span className="admin-switch__slider" />
            </label>
          </div>

          <div className="admin-config-fields">
            <div className="admin-config-field">
              <label htmlFor="cfg-aviso-tipo">Tipo de aviso</label>
              <select
                id="cfg-aviso-tipo"
                className="admin-select"
                value={draft.avisoTipo}
                onChange={(e) => updateDraft({ ...draft, avisoTipo: e.target.value })}
              >
                <option value="info">Informativo (Cian)</option>
                <option value="warning">Alerta / Mantenimiento (Amarillo)</option>
                <option value="success">Confirmación / Novedad (Verde)</option>
              </select>
            </div>

            <div className="admin-config-field">
              <label htmlFor="cfg-aviso-texto">Mensaje del banner</label>
              <input
                id="cfg-aviso-texto"
                type="text"
                className="admin-select"
                value={draft.avisoTexto}
                onChange={(e) => updateDraft({ ...draft, avisoTexto: e.target.value })}
                placeholder="Ej. Mantenimiento preventivo en Lab 109 este viernes de 13:00 a 15:00"
              />
            </div>

            {draft.avisoActivo && draft.avisoTexto.trim() && (
              <div className={`system-banner system-banner--${draft.avisoTipo}`} style={{ borderRadius: '10px' }}>
                <span>{draft.avisoTexto}</span>
              </div>
            )}
          </div>
        </section>

        {/* Card 3: Equipo de Soporte y Auto-asignación */}
        <section className="admin-config-card admin-config-card--wide">
          <h3 className="admin-config-card__title">Equipo de Soporte y Auto-asignación de Tickets</h3>
          <p className="admin-config-card__desc">
            Define los integrantes del área de soporte técnico y quién atiende automáticamente cada categoría en el tablero Kanban.
          </p>

          <div className="admin-team-add">
            <input
              type="text"
              className="admin-select"
              placeholder="Agregar integrante (ej. Ana Torres)..."
              value={nuevoTecnico}
              onChange={(e) => setNuevoTecnico(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  agregarTecnico();
                }
              }}
            />
            <button type="button" className="admin-btn-reset-global" onClick={agregarTecnico}>
              + Añadir técnico
            </button>
          </div>

          <div className="admin-team-chips">
            {draft.equipoSoporte.map((nombre) => (
              <span key={nombre} className="admin-team-chip">
                {nombre}
                <button
                  type="button"
                  onClick={() => eliminarTecnico(nombre)}
                  title={`Quitar a ${nombre}`}
                  aria-label={`Quitar a ${nombre}`}
                >
                  ×
                </button>
              </span>
            ))}
          </div>

          <div className="admin-autoassign-grid">
            {CATEGORIAS_SOPORTE.map((cat) => (
              <div key={cat} className="admin-config-field">
                <label>{cat}</label>
                <select
                  className="admin-select"
                  value={draft.soporteAutoAsignacion?.[cat] || ''}
                  onChange={(e) =>
                    updateDraft((prev) => ({
                      ...prev,
                      soporteAutoAsignacion: {
                        ...prev.soporteAutoAsignacion,
                        [cat]: e.target.value,
                      },
                    }))
                  }
                >
                  <option value="">-- Sin asignar --</option>
                  {draft.equipoSoporte.map((nombre) => (
                    <option key={nombre} value={nombre}>
                      {nombre}
                    </option>
                  ))}
                </select>
              </div>
            ))}
          </div>

          <div className="admin-config-save-row">
            <button type="submit" className="admin-btn-crear" disabled={guardando}>
              {guardando ? 'Guardando cambios...' : 'Guardar Configuración Global'}
            </button>
          </div>
        </section>
      </form>

      {/* Card 4: Salud de Colecciones y Respaldos */}
      <section className="admin-config-card" style={{ marginTop: 'var(--space-4)' }}>
        <div className="admin-config-card__head-row">
          <div>
            <h3 className="admin-config-card__title">Salud de Firestore y Respaldos</h3>
            <p className="admin-config-card__desc">
              Conteo de registros por colección y exportación de respaldo en 1 clic antes de cambios masivos.
            </p>
          </div>
          <button
            type="button"
            className="admin-btn-reset-global"
            onClick={cargarSaludSistema}
            disabled={cargandoSalud}
          >
            {cargandoSalud ? 'Actualizando...' : 'Actualizar conteos'}
          </button>
        </div>

        <div className="admin-health-grid">
          {COLECCIONES_SALUD.map((col) => (
            <div key={col.key} className="admin-health-item">
              <span className="admin-health-label">{col.label}</span>
              <strong className="admin-health-count">{conteos[col.key] ?? '…'}</strong>
            </div>
          ))}
        </div>

        <div className="admin-backup-actions">
          <button
            type="button"
            className="admin-btn-crear"
            onClick={handleRespaldoCompleto}
            disabled={exportandoBackup}
          >
            {exportandoBackup ? 'Generando respaldo...' : 'Descargar Respaldo Completo (.json)'}
          </button>
          <button type="button" className="admin-btn-reset-global" onClick={handleExportarUsuariosCSV}>
            Exportar Usuarios (.csv)
          </button>
          <button type="button" className="admin-btn-reset-global" onClick={handleExportarHorariosJSON}>
            Exportar Horarios (.json)
          </button>
          <button
            type="button"
            className="admin-btn-reset-global"
            onClick={handleSembrarSoporte}
            disabled={sembrandoSoporte}
            title="Si las colecciones de soporte están vacías, carga los datos iniciales de laboratorios, tareas y tickets"
          >
            {sembrandoSoporte ? 'Inicializando...' : 'Inicializar datos base Soporte'}
          </button>
        </div>
      </section>
    </div>
  );
}
