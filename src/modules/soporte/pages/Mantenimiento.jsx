import { useState } from 'react';
import { Send, AlertTriangle, Clock, CheckCircle, Trash2 } from 'lucide-react';
import { useSoporte } from '../SoporteContext';
import { getEstadoSalonEnHorarios } from '../utils/horariosSync';
import { toast } from '../components/Toast';
import { appConfirm } from '../../../utils/dialog';

export default function Mantenimiento() {
  const {
    usuario,
    esSuperusuario,
    mantenimiento,
    horariosDinamicos,
    simulacion,
    salonesHorarios,
    crearMantenimiento,
    actualizarMantenimiento,
    eliminarMantenimiento,
  } = useSoporte();

  const [showForm, setShowForm] = useState(false);
  const [saving, setSaving] = useState(false);
  const [formData, setFormData] = useState({
    equipo: '',
    reporte: '',
    observaciones: '',
  });

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      await crearMantenimiento({
        fecha: new Date().toLocaleDateString('es-MX'),
        reporte: formData.reporte.trim(),
        aula: formData.equipo.trim(),
        reporta: usuario?.nombre || usuario?.email || 'Soporte',
        estatus: 'Enviado a Mantenimiento',
        fechaAtencion: 'Pendiente',
        observaciones: formData.observaciones.trim() || 'En espera de revisión',
      });
      setFormData({ equipo: '', reporte: '', observaciones: '' });
      setShowForm(false);
      toast('Reporte enviado a Mantenimiento Institucional', 'success');
    } catch {
      toast('Error al guardar el reporte', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleMarcarAtendido = async (item) => {
    try {
      const nuevoEstatus = item.estatus === 'Atendido' ? 'Enviado a Mantenimiento' : 'Atendido';
      await actualizarMantenimiento(item.id, {
        estatus: nuevoEstatus,
        fechaAtencion: nuevoEstatus === 'Atendido' ? new Date().toLocaleDateString('es-MX') : 'Pendiente',
      });
      toast(`Reporte marcado como "${nuevoEstatus}"`, 'success');
    } catch {
      toast('No se pudo actualizar el reporte', 'error');
    }
  };

  const handleDelete = async (item) => {
    const ok = await appConfirm({
      title: 'Eliminar reporte de mantenimiento',
      message: `¿Eliminar el reporte "${item.reporte}"?`,
      confirmText: 'Sí, eliminar',
      variant: 'danger',
    });
    if (!ok) return;
    try {
      await eliminarMantenimiento(item.id);
      toast('Reporte eliminado', 'info');
    } catch {
      toast('Error al eliminar', 'error');
    }
  };

  return (
    <div className="asignaciones-container">
      <datalist id="soporte-mant-salones">
        <option value="Oficina Admin" />
        {salonesHorarios.map((s) => (
          <option key={s} value={s} />
        ))}
      </datalist>

      <div className="page-actions">
        <div>
          <h2 className="page-header">Reportes a Mantenimiento Institucional</h2>
          <p style={{ margin: '0.2rem 0 0', fontSize: '0.84rem', color: 'var(--sp-text-secondary)' }}>
            Infraestructura (climas, luz, plomería, mobiliario) con disponibilidad en vivo del aula.
          </p>
        </div>

        <div className="action-buttons">
          <button
            type="button"
            className={`btn ${showForm ? 'btn-outline' : 'btn-danger'}`}
            onClick={() => setShowForm((prev) => !prev)}
          >
            {showForm ? 'Cancelar' : <><AlertTriangle size={16} /> Levantar Reporte de Falla</>}
          </button>
        </div>
      </div>

      {showForm && (
        <div className="card" style={{ borderLeft: '4px solid var(--sp-status-alta)' }}>
          <h3 style={{ margin: '0 0 0.4rem', fontSize: '1.05rem' }}>Nuevo Reporte de Falla de Infraestructura</h3>
          <p style={{ fontSize: '0.84rem', color: 'var(--sp-text-secondary)', margin: '0 0 1rem' }}>
            Reporta incidencias de aire acondicionado, electricidad, plomería o mobiliario para seguimiento con mantenimiento.
          </p>

          <form onSubmit={handleSubmit}>
            <div className="form-row-2">
              <div className="form-group">
                <label className="form-label">Aula / Laboratorio / Espacio *</label>
                <input
                  type="text"
                  list="soporte-mant-salones"
                  className="form-input"
                  placeholder="Ej. M09, 503, Baños PB07..."
                  required
                  value={formData.equipo}
                  onChange={(e) => setFormData({ ...formData, equipo: e.target.value })}
                />
              </div>
              <div className="form-group">
                <label className="form-label">Título del Problema *</label>
                <input
                  type="text"
                  className="form-input"
                  placeholder="Ej. Falla de aire acondicionado"
                  required
                  value={formData.reporte}
                  onChange={(e) => setFormData({ ...formData, reporte: e.target.value })}
                />
              </div>
            </div>

            <div className="form-group">
              <label className="form-label">Detalles Adicionales</label>
              <textarea
                className="form-input"
                rows="3"
                placeholder="Describe el problema para que el técnico llegue preparado..."
                value={formData.observaciones}
                onChange={(e) => setFormData({ ...formData, observaciones: e.target.value })}
              />
            </div>

            <button type="submit" className="btn btn-danger" disabled={saving}>
              <Send size={16} />
              {saving ? 'Enviando...' : 'Enviar Reporte a Mantenimiento'}
            </button>
          </form>
        </div>
      )}

      <div className="card" style={{ padding: 0, overflow: 'hidden' }}>
        <div className="table-container" style={{ border: 'none', borderRadius: 0 }}>
          <table>
            <thead>
              <tr>
                <th>Fecha</th>
                <th>Espacio / Horario</th>
                <th>Falla Reportada</th>
                <th>Observaciones</th>
                <th>Reportó</th>
                <th>Estatus</th>
                <th>Atención</th>
                <th>Acciones</th>
              </tr>
            </thead>
            <tbody>
              {mantenimiento.map((m) => {
                const estadoHorario = getEstadoSalonEnHorarios(m.aula, horariosDinamicos, simulacion);
                const esAtendido = m.estatus === 'Atendido' || m.estatus === 'Concluido';
                return (
                  <tr key={m.id}>
                    <td>{m.fecha}</td>
                    <td>
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '0.25rem' }}>
                        <span className="font-medium" style={{ color: 'var(--sp-status-alta)' }}>
                          {m.aula}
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
                    <td className="font-medium">{m.reporte}</td>
                    <td className="desc-cell" title={m.observaciones}>{m.observaciones}</td>
                    <td>{m.reporta}</td>
                    <td>
                      <span className={`badge ${esAtendido ? 'badge-concluido' : 'badge-media'}`}>
                        {m.estatus}
                      </span>
                    </td>
                    <td>{m.fechaAtencion}</td>
                    <td>
                      <div style={{ display: 'flex', gap: '0.35rem' }}>
                        <button
                          type="button"
                          className="btn btn-outline"
                          style={{ padding: '0.35rem', color: 'var(--sp-status-concluido)' }}
                          onClick={() => handleMarcarAtendido(m)}
                          title={esAtendido ? 'Reabrir reporte' : 'Marcar como atendido'}
                        >
                          <CheckCircle size={15} />
                        </button>
                        {esSuperusuario && (
                          <button
                            type="button"
                            className="btn btn-outline"
                            style={{ padding: '0.35rem', color: 'var(--sp-status-alta)' }}
                            onClick={() => handleDelete(m)}
                            title="Eliminar reporte"
                          >
                            <Trash2 size={15} />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
              {mantenimiento.length === 0 && (
                <tr>
                  <td colSpan="8" style={{ textAlign: 'center', padding: '2rem', color: 'var(--sp-text-secondary)' }}>
                    No hay reportes de mantenimiento registrados.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
