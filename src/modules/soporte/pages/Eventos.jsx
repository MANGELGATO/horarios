import { useMemo, useState } from 'react';
import {
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Clock,
  Edit3,
  Laptop,
  MapPin,
  Plus,
  Trash2,
  User,
  X,
} from 'lucide-react';
import { useSoporte } from '../SoporteContext';
import { toast } from '../components/Toast';
import { appConfirm } from '../../../utils/dialog';

const MESES = [
  'Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio',
  'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre',
];

const DIAS_CORTO = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'];

const CATEGORIAS_EVENTO = [
  { value: 'Académico', color: 'blue' },
  { value: 'Institucional', color: 'purple' },
  { value: 'Mantenimiento', color: 'yellow' },
  { value: 'Visita / Auditoría', color: 'pink' },
  { value: 'Préstamo Especial', color: 'green' },
  { value: 'Otro', color: 'default' },
];

const ESTADOS_EVENTO = ['Programado', 'En curso', 'Realizado', 'Cancelado'];

function pad2(n) {
  return String(n).padStart(2, '0');
}

function toYmd(year, monthIdx, day) {
  return `${year}-${pad2(monthIdx + 1)}-${pad2(day)}`;
}

function getHoyYmd() {
  const d = new Date();
  return toYmd(d.getFullYear(), d.getMonth(), d.getDate());
}

function getCategoriaColor(cat) {
  return CATEGORIAS_EVENTO.find((c) => c.value === cat)?.color || 'default';
}

function formatFechaCorta(ymd) {
  if (!ymd) return { dia: '--', mes: '' };
  const [, m, d] = ymd.split('-').map(Number);
  return {
    dia: pad2(d || 1),
    mes: (MESES[(m || 1) - 1] || '').slice(0, 3).toUpperCase(),
  };
}

const emptyForm = (fechaDefault) => ({
  titulo: '',
  fecha: fechaDefault || getHoyYmd(),
  horaInicio: '09:00',
  horaFin: '11:00',
  ubicacion: '',
  categoria: 'Institucional',
  responsable: '',
  equipoRequerido: '',
  estado: 'Programado',
  notas: '',
});

export default function Eventos() {
  const {
    eventos,
    salonesHorarios,
    equipoSoporte,
    crearEvento,
    actualizarEvento,
    eliminarEvento,
  } = useSoporte();

  const hoy = new Date();
  const hoyYmd = getHoyYmd();

  const [mesVista, setMesVista] = useState({ year: hoy.getFullYear(), month: hoy.getMonth() });
  const [diaSeleccionado, setDiaSeleccionado] = useState(''); // '' = todo el mes
  const [showForm, setShowForm] = useState(false);
  const [editandoId, setEditandoId] = useState(null);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState(() => emptyForm(hoyYmd));

  const prefijoMes = `${mesVista.year}-${pad2(mesVista.month + 1)}`;

  const eventosDelMes = useMemo(
    () =>
      eventos
        .filter((ev) => (ev.fecha || '').startsWith(prefijoMes))
        .sort((a, b) => (a.fecha || '').localeCompare(b.fecha || '') || (a.horaInicio || '').localeCompare(b.horaInicio || '')),
    [eventos, prefijoMes]
  );

  const eventosPorDia = useMemo(() => {
    const map = {};
    eventosDelMes.forEach((ev) => {
      if (!ev.fecha) return;
      if (!map[ev.fecha]) map[ev.fecha] = [];
      map[ev.fecha].push(ev);
    });
    return map;
  }, [eventosDelMes]);

  const eventosVisibles = useMemo(() => {
    if (!diaSeleccionado) return eventosDelMes;
    return eventosDelMes.filter((ev) => ev.fecha === diaSeleccionado);
  }, [eventosDelMes, diaSeleccionado]);

  // Construcción de celdas del calendario (Lunes a Domingo)
  const celdasCalendario = useMemo(() => {
    const primerDia = new Date(mesVista.year, mesVista.month, 1);
    const totalDias = new Date(mesVista.year, mesVista.month + 1, 0).getDate();
    // getDay(): 0=Dom, 1=Lun... -> convertimos a 0=Lun..6=Dom
    const offsetInicio = (primerDia.getDay() + 6) % 7;

    const celdas = [];
    for (let i = 0; i < offsetInicio; i++) {
      celdas.push({ empty: true, key: `empty-start-${i}` });
    }
    for (let d = 1; d <= totalDias; d++) {
      const ymd = toYmd(mesVista.year, mesVista.month, d);
      celdas.push({
        empty: false,
        key: ymd,
        day: d,
        ymd,
        esHoy: ymd === hoyYmd,
        items: eventosPorDia[ymd] || [],
      });
    }
    return celdas;
  }, [mesVista, hoyYmd, eventosPorDia]);

  const cambiarMes = (delta) => {
    setDiaSeleccionado('');
    setMesVista((prev) => {
      const nextDate = new Date(prev.year, prev.month + delta, 1);
      return { year: nextDate.getFullYear(), month: nextDate.getMonth() };
    });
  };

  const irAHoy = () => {
    const now = new Date();
    setMesVista({ year: now.getFullYear(), month: now.getMonth() });
    setDiaSeleccionado('');
  };

  const abrirNuevo = (fechaPreset) => {
    setEditandoId(null);
    setForm(emptyForm(fechaPreset || diaSeleccionado || hoyYmd));
    setShowForm(true);
  };

  const abrirEditar = (ev) => {
    setEditandoId(ev.id);
    setForm({
      titulo: ev.titulo || '',
      fecha: ev.fecha || hoyYmd,
      horaInicio: ev.horaInicio || '09:00',
      horaFin: ev.horaFin || '11:00',
      ubicacion: ev.ubicacion || '',
      categoria: ev.categoria || 'Institucional',
      responsable: ev.responsable || '',
      equipoRequerido: ev.equipoRequerido || '',
      estado: ev.estado || 'Programado',
      notas: ev.notas || '',
    });
    setShowForm(true);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!form.titulo.trim() || !form.fecha) return;
    setSaving(true);
    try {
      const payload = {
        titulo: form.titulo.trim(),
        fecha: form.fecha,
        horaInicio: form.horaInicio,
        horaFin: form.horaFin,
        ubicacion: form.ubicacion.trim(),
        categoria: form.categoria,
        responsable: form.responsable,
        equipoRequerido: form.equipoRequerido.trim(),
        estado: form.estado,
        notas: form.notas.trim(),
      };

      if (editandoId) {
        await actualizarEvento(editandoId, payload);
        toast('Evento actualizado', 'success');
      } else {
        await crearEvento(payload);
        toast('Evento registrado en el calendario mensual', 'success');
      }

      // Si el evento se guardó en otro mes, mover la vista a ese mes
      const [y, m] = payload.fecha.split('-').map(Number);
      if (y && m) {
        setMesVista({ year: y, month: m - 1 });
      }

      setShowForm(false);
      setEditandoId(null);
      setForm(emptyForm(hoyYmd));
    } catch {
      toast('No se pudo guardar el evento', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleEliminar = async (ev) => {
    const ok = await appConfirm({
      title: 'Eliminar evento',
      message: `¿Eliminar el evento "${ev.titulo}" del calendario mensual?`,
      confirmText: 'Sí, eliminar',
      variant: 'danger',
    });
    if (!ok) return;
    try {
      await eliminarEvento(ev.id);
      toast('Evento eliminado', 'info');
    } catch {
      toast('Error al eliminar evento', 'error');
    }
  };

  const handleCambiarEstado = async (ev, nuevoEstado) => {
    try {
      await actualizarEvento(ev.id, { estado: nuevoEstado });
      toast(`Evento marcado como "${nuevoEstado}"`, 'success');
    } catch {
      toast('No se pudo actualizar el estado', 'error');
    }
  };

  return (
    <div className="eventos-container">
      <datalist id="soporte-eventos-salones">
        <option value="Auditorio / Explanada" />
        <option value="Oficina Admin" />
        {salonesHorarios.map((s) => (
          <option key={s} value={s} />
        ))}
      </datalist>

      {/* ── ENCABEZADO ── */}
      <div className="page-actions">
        <div>
          <h2 className="page-header">Eventos del Mes</h2>
          <p style={{ margin: '0.2rem 0 0', color: 'var(--sp-text-secondary)', fontSize: '0.84rem' }}>
            Agenda mensual de eventos institucionales, montajes, visitas y requerimientos de soporte técnico.
          </p>
        </div>

        <div className="action-buttons">
          <button
            type="button"
            className="btn btn-outline"
            onClick={irAHoy}
          >
            Hoy
          </button>
          <button
            type="button"
            className={`btn ${showForm ? 'btn-outline' : 'btn-primary'}`}
            onClick={() => (showForm ? setShowForm(false) : abrirNuevo())}
          >
            {showForm ? <X size={16} /> : <Plus size={16} />}
            {showForm ? 'Cancelar' : 'Nuevo Evento'}
          </button>
        </div>
      </div>

      {/* ── FORMULARIO CREAR / EDITAR EVENTO ── */}
      {showForm && (
        <div className="card">
          <h3 style={{ margin: '0 0 1rem', fontSize: '1.05rem', display: 'inline-flex', alignItems: 'center', gap: '0.5rem' }}>
            <CalendarDays size={18} style={{ color: 'var(--mc-primary)' }} />
            {editandoId ? 'Editar Evento' : 'Registrar Nuevo Evento del Mes'}
          </h3>

          <form onSubmit={handleSubmit}>
            <div className="form-grid">
              <div className="form-group">
                <label className="form-label">Nombre del evento *</label>
                <input
                  type="text"
                  className="form-input"
                  placeholder="Ej. Conferencia de Ciberseguridad, Examen CENEVAL..."
                  required
                  value={form.titulo}
                  onChange={(e) => setForm({ ...form, titulo: e.target.value })}
                />
              </div>

              <div className="form-group">
                <label className="form-label">Fecha *</label>
                <input
                  type="date"
                  className="form-input"
                  required
                  value={form.fecha}
                  onChange={(e) => setForm({ ...form, fecha: e.target.value })}
                />
              </div>

              <div className="form-group">
                <label className="form-label">Hora inicio</label>
                <input
                  type="time"
                  className="form-input"
                  value={form.horaInicio}
                  onChange={(e) => setForm({ ...form, horaInicio: e.target.value })}
                />
              </div>

              <div className="form-group">
                <label className="form-label">Hora fin</label>
                <input
                  type="time"
                  className="form-input"
                  value={form.horaFin}
                  onChange={(e) => setForm({ ...form, horaFin: e.target.value })}
                />
              </div>

              <div className="form-group">
                <label className="form-label">Categoría</label>
                <select
                  className="form-input"
                  value={form.categoria}
                  onChange={(e) => setForm({ ...form, categoria: e.target.value })}
                >
                  {CATEGORIAS_EVENTO.map((c) => (
                    <option key={c.value} value={c.value}>{c.value}</option>
                  ))}
                </select>
              </div>

              <div className="form-group">
                <label className="form-label">Aula / Espacio</label>
                <input
                  type="text"
                  list="soporte-eventos-salones"
                  className="form-input"
                  placeholder="Ej. Auditorio, M02, 506, Explanada..."
                  value={form.ubicacion}
                  onChange={(e) => setForm({ ...form, ubicacion: e.target.value })}
                />
              </div>

              <div className="form-group">
                <label className="form-label">Responsable de soporte</label>
                <select
                  className="form-input"
                  value={form.responsable}
                  onChange={(e) => setForm({ ...form, responsable: e.target.value })}
                >
                  <option value="">Todo el equipo (General)</option>
                  {equipoSoporte.map((name) => (
                    <option key={name} value={name}>{name}</option>
                  ))}
                </select>
              </div>

              <div className="form-group">
                <label className="form-label">Estado</label>
                <select
                  className="form-input"
                  value={form.estado}
                  onChange={(e) => setForm({ ...form, estado: e.target.value })}
                >
                  {ESTADOS_EVENTO.map((est) => (
                    <option key={est} value={est}>{est}</option>
                  ))}
                </select>
              </div>
            </div>

            <div className="form-group">
              <label className="form-label">Equipo requerido (Opcional)</label>
              <input
                type="text"
                className="form-input"
                placeholder="Ej. Proyector, 2 micrófonos inalámbricos, bocina, cable HDMI 10m..."
                value={form.equipoRequerido}
                onChange={(e) => setForm({ ...form, equipoRequerido: e.target.value })}
              />
            </div>

            <div className="form-group">
              <label className="form-label">Notas / Detalles</label>
              <textarea
                className="form-input"
                rows="2"
                placeholder="Detalles de montaje, horario de pruebas o contacto..."
                value={form.notas}
                onChange={(e) => setForm({ ...form, notas: e.target.value })}
              />
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.6rem' }}>
              <button type="button" className="btn btn-outline" onClick={() => setShowForm(false)}>
                Cancelar
              </button>
              <button type="submit" className="btn btn-primary" disabled={saving}>
                {saving ? 'Guardando...' : editandoId ? 'Guardar Cambios' : 'Guardar Evento'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* ── CALENDARIO MENSUAL + LISTA ── */}
      <div className="eventos-layout">
        <div className="card eventos-cal-card">
          <div className="eventos-cal-nav">
            <button type="button" className="btn btn-outline" onClick={() => cambiarMes(-1)} aria-label="Mes anterior">
              <ChevronLeft size={16} />
            </button>
            <div className="eventos-cal-title">
              <h3>{MESES[mesVista.month]} {mesVista.year}</h3>
              <span>{eventosDelMes.length} evento{eventosDelMes.length !== 1 ? 's' : ''} en el mes</span>
            </div>
            <button type="button" className="btn btn-outline" onClick={() => cambiarMes(1)} aria-label="Mes siguiente">
              <ChevronRight size={16} />
            </button>
          </div>

          <div className="eventos-cal-weekdays">
            {DIAS_CORTO.map((d) => (
              <span key={d}>{d}</span>
            ))}
          </div>

          <div className="eventos-cal-grid">
            {celdasCalendario.map((cell) => {
              if (cell.empty) {
                return <div key={cell.key} className="eventos-cal-cell eventos-cal-cell--empty" />;
              }
              const seleccionado = diaSeleccionado === cell.ymd;
              return (
                <button
                  key={cell.key}
                  type="button"
                  className={`eventos-cal-cell ${cell.esHoy ? 'eventos-cal-cell--hoy' : ''} ${seleccionado ? 'eventos-cal-cell--selected' : ''} ${cell.items.length > 0 ? 'eventos-cal-cell--has-events' : ''}`}
                  onClick={() => setDiaSeleccionado(seleccionado ? '' : cell.ymd)}
                >
                  <span className="eventos-cal-day">{cell.day}</span>
                  {cell.items.length > 0 && (
                    <div className="eventos-cal-dots">
                      {cell.items.slice(0, 3).map((ev) => (
                        <span
                          key={ev.id}
                          className={`eventos-dot eventos-dot--${getCategoriaColor(ev.categoria)}`}
                          title={ev.titulo}
                        />
                      ))}
                      {cell.items.length > 3 && (
                        <span className="eventos-dot-more">+{cell.items.length - 3}</span>
                      )}
                    </div>
                  )}
                </button>
              );
            })}
          </div>
        </div>

        {/* Lista de eventos del mes o día seleccionado */}
        <div className="eventos-list-col">
          <div className="eventos-list-header">
            <h3>
              {diaSeleccionado
                ? `Eventos del ${diaSeleccionado}`
                : `Agenda de ${MESES[mesVista.month]}`}
            </h3>
            {diaSeleccionado && (
              <div style={{ display: 'flex', gap: '0.45rem' }}>
                <button
                  type="button"
                  className="btn btn-outline"
                  style={{ padding: '0.3rem 0.65rem', fontSize: '0.76rem' }}
                  onClick={() => abrirNuevo(diaSeleccionado)}
                >
                  <Plus size={13} /> Agregar este día
                </button>
                <button
                  type="button"
                  className="btn btn-outline"
                  style={{ padding: '0.3rem 0.65rem', fontSize: '0.76rem' }}
                  onClick={() => setDiaSeleccionado('')}
                >
                  Ver todo el mes
                </button>
              </div>
            )}
          </div>

          {eventosVisibles.length === 0 ? (
            <div className="card eventos-empty">
              <CalendarDays size={26} />
              <p>
                {diaSeleccionado
                  ? `No hay eventos anotados para el ${diaSeleccionado}.`
                  : `Aún no hay eventos registrados en ${MESES[mesVista.month]} ${mesVista.year}.`}
              </p>
              <button type="button" className="btn btn-primary" onClick={() => abrirNuevo(diaSeleccionado || undefined)}>
                <Plus size={15} /> Anotar evento
              </button>
            </div>
          ) : (
            <div className="eventos-cards">
              {eventosVisibles.map((ev) => {
                const { dia, mes } = formatFechaCorta(ev.fecha);
                const catColor = getCategoriaColor(ev.categoria);

                return (
                  <article key={ev.id} className={`eventos-item eventos-item--${catColor}`}>
                    <div className="eventos-item__date">
                      <strong>{dia}</strong>
                      <span>{mes}</span>
                    </div>

                    <div className="eventos-item__body">
                      <div className="eventos-item__top">
                        <span className={`eventos-cat-pill eventos-cat-pill--${catColor}`}>
                          {ev.categoria || 'Evento'}
                        </span>
                        <select
                          className="eventos-status-select"
                          value={ev.estado || 'Programado'}
                          onChange={(e) => handleCambiarEstado(ev, e.target.value)}
                          aria-label="Estado del evento"
                        >
                          {ESTADOS_EVENTO.map((est) => (
                            <option key={est} value={est}>{est}</option>
                          ))}
                        </select>
                      </div>

                      <h4 className="eventos-item__title">{ev.titulo}</h4>

                      <div className="eventos-item__meta">
                        {(ev.horaInicio || ev.horaFin) && (
                          <span>
                            <Clock size={12} />
                            {ev.horaInicio}{ev.horaFin ? ` – ${ev.horaFin}` : ''}
                          </span>
                        )}
                        {ev.ubicacion && (
                          <span>
                            <MapPin size={12} />
                            {ev.ubicacion}
                          </span>
                        )}
                        <span>
                          <User size={12} />
                          {ev.responsable || 'Todo el equipo (General)'}
                        </span>
                      </div>

                      {ev.equipoRequerido && (
                        <div className="eventos-item__equip">
                          <Laptop size={12} />
                          <span><strong>Equipo:</strong> {ev.equipoRequerido}</span>
                        </div>
                      )}

                      {ev.notas && <p className="eventos-item__notes">{ev.notas}</p>}

                      <div className="eventos-item__actions">
                        <button
                          type="button"
                          className="btn btn-outline"
                          style={{ padding: '0.28rem 0.6rem', fontSize: '0.75rem' }}
                          onClick={() => abrirEditar(ev)}
                        >
                          <Edit3 size={13} /> Editar
                        </button>
                        <button
                          type="button"
                          className="btn btn-outline"
                          style={{ padding: '0.28rem 0.6rem', fontSize: '0.75rem', color: '#EF4444' }}
                          onClick={() => handleEliminar(ev)}
                        >
                          <Trash2 size={13} /> Eliminar
                        </button>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
