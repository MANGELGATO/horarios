import { useState } from 'react';
import { Plus, Send, CheckCircle, X } from 'lucide-react';
import { useSoporte } from '../SoporteContext';
import { toast } from '../components/Toast';

export default function Quejas() {
  const { quejas, salonesHorarios, crearQueja, actualizarQueja } = useSoporte();
  const [showForm, setShowForm] = useState(false);
  const [saving, setSaving] = useState(false);
  const [formData, setFormData] = useState({
    queja: '',
    lugar: '',
    reporta: '',
    observaciones: '',
  });

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      await crearQueja({
        fecha: new Date().toLocaleDateString('es-MX'),
        queja: formData.queja.trim(),
        lugar: formData.lugar.trim(),
        reporta: formData.reporta.trim() || 'Anónimo',
        fechaRevision: 'Pendiente',
        concluyo: 'No',
        observaciones: formData.observaciones.trim() || 'Recién registrado',
      });
      setFormData({ queja: '', lugar: '', reporta: '', observaciones: '' });
      setShowForm(false);
      toast('Queja o sugerencia registrada', 'success');
    } catch {
      toast('Error al registrar la queja', 'error');
    } finally {
      setSaving(false);
    }
  };

  const toggleConcluido = async (q) => {
    const concluido = q.concluyo === 'Sí';
    try {
      await actualizarQueja(q.id, {
        concluyo: concluido ? 'No' : 'Sí',
        fechaRevision: concluido ? 'Pendiente' : new Date().toLocaleDateString('es-MX'),
      });
      toast(concluido ? 'Reabierto en proceso' : 'Marcado como concluido', 'success');
    } catch {
      toast('No se pudo actualizar el estatus', 'error');
    }
  };

  return (
    <div className="asignaciones-container">
      <datalist id="soporte-quejas-salones">
        <option value="Baños PB07" />
        <option value="Oficina Admin" />
        {salonesHorarios.map((s) => (
          <option key={s} value={s} />
        ))}
      </datalist>

      <div className="page-actions">
        <div>
          <h2 className="page-header">Buzón de Quejas y Sugerencias</h2>
          <p style={{ margin: '0.2rem 0 0', fontSize: '0.84rem', color: 'var(--sp-text-secondary)' }}>
            Seguimiento interno de quejas, incidencias de espacios y sugerencias de mejora.
          </p>
        </div>

        <div className="action-buttons">
          <button
            type="button"
            className={`btn ${showForm ? 'btn-outline' : 'btn-primary'}`}
            onClick={() => setShowForm((prev) => !prev)}
          >
            {showForm ? <X size={16} /> : <Plus size={16} />}
            {showForm ? 'Cancelar' : 'Nueva Queja / Sugerencia'}
          </button>
        </div>
      </div>

      {showForm && (
        <div className="card" style={{ borderLeft: '4px solid var(--sp-utj-green)' }}>
          <h3 style={{ margin: '0 0 1rem', fontSize: '1.05rem' }}>Registrar Queja o Sugerencia</h3>
          <form onSubmit={handleSubmit}>
            <div className="form-row-2">
              <div className="form-group">
                <label className="form-label">Lugar / Espacio *</label>
                <input
                  type="text"
                  list="soporte-quejas-salones"
                  className="form-input"
                  placeholder="Ej. Baños PB07, Lab 109..."
                  required
                  value={formData.lugar}
                  onChange={(e) => setFormData({ ...formData, lugar: e.target.value })}
                />
              </div>
              <div className="form-group">
                <label className="form-label">Quien reporta (Opcional)</label>
                <input
                  type="text"
                  className="form-input"
                  placeholder="Nombre o dejar en blanco para anónimo"
                  value={formData.reporta}
                  onChange={(e) => setFormData({ ...formData, reporta: e.target.value })}
                />
              </div>
            </div>

            <div className="form-group">
              <label className="form-label">Descripción de la Queja o Sugerencia *</label>
              <textarea
                className="form-input"
                rows="3"
                placeholder="Describe a detalle la situación..."
                required
                value={formData.queja}
                onChange={(e) => setFormData({ ...formData, queja: e.target.value })}
              />
            </div>

            <div className="form-group">
              <label className="form-label">Observaciones / Acciones tomadas</label>
              <input
                type="text"
                className="form-input"
                placeholder="Ej. Se notificó a intendencia..."
                value={formData.observaciones}
                onChange={(e) => setFormData({ ...formData, observaciones: e.target.value })}
              />
            </div>

            <button type="submit" className="btn btn-primary" disabled={saving}>
              <Send size={16} />
              {saving ? 'Enviando...' : 'Enviar Registro'}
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
                <th>Queja / Sugerencia</th>
                <th>Lugar</th>
                <th>Reporta</th>
                <th>Revisión</th>
                <th>Estatus</th>
                <th>Acciones</th>
              </tr>
            </thead>
            <tbody>
              {quejas.map((q) => (
                <tr key={q.id}>
                  <td>{q.fecha}</td>
                  <td className="font-medium" title={q.observaciones}>{q.queja}</td>
                  <td>{q.lugar}</td>
                  <td>{q.reporta}</td>
                  <td>{q.fechaRevision}</td>
                  <td>
                    <span className={q.concluyo === 'Sí' ? 'badge badge-concluido' : 'badge badge-pendiente'}>
                      {q.concluyo === 'Sí' ? 'Concluido' : 'En proceso'}
                    </span>
                  </td>
                  <td>
                    <button
                      type="button"
                      className="btn btn-outline"
                      style={{ padding: '0.35rem', color: 'var(--sp-status-concluido)' }}
                      onClick={() => toggleConcluido(q)}
                      title={q.concluyo === 'Sí' ? 'Marcar en proceso' : 'Marcar como concluido'}
                    >
                      <CheckCircle size={15} />
                    </button>
                  </td>
                </tr>
              ))}
              {quejas.length === 0 && (
                <tr>
                  <td colSpan="7" style={{ textAlign: 'center', padding: '2rem', color: 'var(--sp-text-secondary)' }}>
                    No hay quejas registradas.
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
