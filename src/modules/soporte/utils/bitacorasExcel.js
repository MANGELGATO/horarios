import * as XLSX from 'xlsx';
import { getBloqueById, consolidarClases, aMinutos } from '../../../data/horarios';
import { normalizarSalonKey } from './horariosSync';

export const LABS_OFICIALES = [
  '106',
  '109',
  '503',
  '506',
  'M02',
  'M05',
  'M11',
  'M12',
  'M13',
  'M14',
  'PB07',
];

const DIAS_SEMANA_ES = ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado'];

export function getHoyYmd() {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function getMesActualPrefix() {
  return getHoyYmd().slice(0, 7);
}

export function getDiaSemanaDeYmd(ymd) {
  if (!ymd) return 'Lunes';
  const [y, m, d] = ymd.split('-').map(Number);
  if (!y || !m || !d) return 'Lunes';
  return DIAS_SEMANA_ES[new Date(y, m - 1, d).getDay()];
}

export function formatFechaDisplay(ymd) {
  if (!ymd) return '';
  const [y, m, d] = ymd.split('-');
  if (!y || !m || !d) return ymd;
  return `${d}/${m}/${y}`;
}

export function extraerCodigoLab(salon = '') {
  const key = normalizarSalonKey(salon);
  if (LABS_OFICIALES.includes(key)) return key;
  return key || String(salon || '').trim();
}

export function esSalonLaboratorio(salon = '') {
  const key = normalizarSalonKey(salon);
  return LABS_OFICIALES.includes(key);
}

export function calcularMinutosClase(horaInicio = '', horaFin = '') {
  if (!horaInicio || !horaFin || !horaInicio.includes(':') || !horaFin.includes(':')) return 0;
  const diff = aMinutos(horaFin) - aMinutos(horaInicio);
  return diff > 0 ? diff : 0;
}

export function minutosAHorasFormato(totalMinutos = 0) {
  const mins = Math.max(0, Math.round(Number(totalMinutos) || 0));
  const hh = Math.floor(mins / 60);
  const mm = mins % 60;
  return `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}:00`;
}

export function segundosAHorasFormato(totalSegundos = 0) {
  const secs = Math.max(0, Math.round(Number(totalSegundos) || 0));
  const hh = Math.floor(secs / 3600);
  const mm = Math.floor((secs % 3600) / 60);
  const ss = secs % 60;
  return `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}:${String(ss).padStart(2, '0')}`;
}

function slugSeguro(str = '') {
  return String(str)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9]+/g, '_')
    .replace(/^_|_$/g, '')
    .toLowerCase()
    .slice(0, 32);
}

/**
 * Genera automáticamente las filas tipo Excel para una fecha dada a partir del horario
 * de laboratorios (fusionando bloques consecutivos de la misma clase) y las combina
 * con los datos ya capturados en Firestore (`bitacorasGuardadas`).
 */
export function generarFilasBitacoraDelDia(
  fechaYmd,
  horariosDinamicos = [],
  bitacorasGuardadas = []
) {
  const diaNombre = getDiaSemanaDeYmd(fechaYmd);
  const guardadasDia = (bitacorasGuardadas || []).filter(
    (b) => b.fecha === fechaYmd && esSalonLaboratorio(b.aula)
  );
  const guardadasMap = new Map(guardadasDia.map((b) => [b.id, b]));

  // 1. Filtrar estrictamente horarios de los laboratorios oficiales del día
  const clasesDia = (horariosDinamicos || []).filter(
    (h) => h.dia === diaNombre && esSalonLaboratorio(h.salon)
  );

  // 2. Consolidar carreras/grupos compartidos en mismo bloque+salón+docente
  const consolidadas = consolidarClases(clasesDia, true).sort((a, b) => {
    const labA = extraerCodigoLab(a.salon);
    const labB = extraerCodigoLab(b.salon);
    if (labA !== labB) return labA.localeCompare(labB);
    if (a.turno !== b.turno) return a.turno === 'Matutino' ? -1 : 1;
    return (Number(a.bloque) || 0) - (Number(b.bloque) || 0);
  });

  // 3. Fusionar bloques consecutivos de la misma sesión
  const sesiones = [];
  consolidadas.forEach((c) => {
    const bInfo = getBloqueById(Number(c.bloque), c.turno);
    const inicio = bInfo?.inicio || '';
    const fin = bInfo?.fin || '';
    const aulaCodigo = extraerCodigoLab(c.salon);
    const prev = sesiones[sesiones.length - 1];

    const esContinua =
      prev &&
      prev.aula === aulaCodigo &&
      prev.turno === c.turno &&
      prev.responsable === c.profesor &&
      prev.actividad === c.materia &&
      prev.carrera === c.carrera &&
      prev.grupo === c.grupo &&
      prev._bloqueFin + 1 === Number(c.bloque);

    if (esContinua) {
      prev._bloqueFin = Number(c.bloque);
      if (fin) prev.horaFin = fin;
    } else {
      sesiones.push({
        _bloqueInicio: Number(c.bloque) || 1,
        _bloqueFin: Number(c.bloque) || 1,
        fecha: fechaYmd,
        responsable: c.profesor || '',
        carrera: c.carrera || '',
        grupo: c.grupo || '',
        turno: c.turno || 'Matutino',
        actividad: c.materia || '',
        horaInicio: inicio,
        horaFin: fin,
        aula: aulaCodigo,
        salonOriginal: c.salon || aulaCodigo,
      });
    }
  });

  const idsGenerados = new Set();

  const filasAuto = sesiones.map((s) => {
    const docId = `bit_${fechaYmd}_${slugSeguro(s.aula)}_${slugSeguro(s.turno)}_${s._bloqueInicio}_${slugSeguro(s.grupo || s.responsable)}`;
    idsGenerados.add(docId);
    const saved = guardadasMap.get(docId);

    if (saved) {
      return {
        ...saved,
        id: docId,
        guardado: true,
        origen: saved.origen || 'horario',
      };
    }

    return {
      id: docId,
      fecha: s.fecha,
      responsable: s.responsable,
      carrera: s.carrera,
      grupo: s.grupo,
      turno: s.turno,
      totalUsuarios: '',
      actividad: s.actividad,
      horaInicio: s.horaInicio,
      horaFin: s.horaFin,
      aula: s.aula,
      observaciones: '',
      estadoClase: 'pendiente', // 'pendiente' | 'impartida' | 'no_impartida'
      origen: 'horario',
      guardado: false,
    };
  });

  // 4. Agregar filas manuales o previamente guardadas para esa fecha que no estén en el horario automático
  const filasExtra = guardadasDia
    .filter((b) => !idsGenerados.has(b.id))
    .map((b) => ({
      ...b,
      guardado: true,
      origen: b.origen || 'manual',
    }));

  return [...filasAuto, ...filasExtra].sort((a, b) => {
    if ((a.horaInicio || '') !== (b.horaInicio || '')) {
      return (a.horaInicio || '').localeCompare(b.horaInicio || '');
    }
    return (a.aula || '').localeCompare(b.aula || '');
  });
}

/**
 * Calcula las estadísticas completas de bitácoras (Carrera, Grupo, Laboratorio, Materia,
 * Personal Responsable, Total de alumnos, Total de Horas y Tiempo promedio por alumno).
 */
export function calcularEstadisticasBitacoras(registros = []) {
  const validados = registros.filter(
    (r) => r.estadoClase === 'impartida' || (r.estadoClase !== 'no_impartida' && Number(r.totalUsuarios) > 0)
  );
  const noImpartidas = registros.filter((r) => r.estadoClase === 'no_impartida').length;
  const pendientes = registros.filter((r) => r.estadoClase === 'pendiente' && !(Number(r.totalUsuarios) > 0)).length;

  const acumular = (mapa, claveRaw, usuarios, minutos) => {
    const clave = String(claveRaw || 'Sin especificar').trim() || 'Sin especificar';
    if (!mapa[clave]) {
      mapa[clave] = { nombre: clave, usuarios: 0, clases: 0, minutos: 0 };
    }
    mapa[clave].usuarios += usuarios;
    mapa[clave].clases += 1;
    mapa[clave].minutos += minutos;
  };

  const mapCarrera = {};
  const mapGrupo = {};
  const mapLab = {};
  const mapMateria = {};
  const mapResponsable = {};

  // Inicializar siempre los 11 laboratorios oficiales para mantener consistencia con el Excel
  LABS_OFICIALES.forEach((lab) => {
    mapLab[lab] = { nombre: lab, usuarios: 0, clases: 0, minutos: 0 };
  });

  let totalAlumnos = 0;
  let totalMinutos = 0;

  validados.forEach((r) => {
    const usuarios = Math.max(0, Number(r.totalUsuarios) || 0);
    const minutos = calcularMinutosClase(r.horaInicio, r.horaFin);
    totalAlumnos += usuarios;
    totalMinutos += minutos;

    acumular(mapCarrera, r.carrera, usuarios, minutos);
    acumular(mapGrupo, r.grupo, usuarios, minutos);
    acumular(mapLab, extraerCodigoLab(r.aula), usuarios, minutos);
    acumular(mapMateria, r.actividad, usuarios, minutos);
    acumular(mapResponsable, r.responsable, usuarios, minutos);
  });

  const toSortedList = (mapObj, sortByNombre = false) =>
    Object.values(mapObj).sort((a, b) =>
      sortByNombre
        ? a.nombre.localeCompare(b.nombre, 'es')
        : b.usuarios - a.usuarios || a.nombre.localeCompare(b.nombre, 'es')
    );

  const promedioSegundos = totalAlumnos > 0 ? Math.round((totalMinutos * 60) / totalAlumnos) : 0;

  return {
    registrosValidados: validados,
    totalAlumnos,
    totalMinutos,
    totalHorasTexto: minutosAHorasFormato(totalMinutos),
    tiempoPromedioPorAlumno: segundosAHorasFormato(promedioSegundos),
    clasesImpartidas: validados.length,
    clasesNoImpartidas: noImpartidas,
    clasesPendientes: pendientes,
    porCarrera: toSortedList(mapCarrera),
    porGrupo: toSortedList(mapGrupo, true),
    porLaboratorio: toSortedList(mapLab, true),
    porMateria: toSortedList(mapMateria),
    porResponsable: toSortedList(mapResponsable),
  };
}

/**
 * Exporta un archivo Excel (.xlsx) real con 2 hojas:
 * - Hoja 1 "Captura": mismo formato de columnas del Excel oficial + Tiempo clase + Total Hora + resumen inferior.
 * - Hoja 2 "Estadisticas": las 5 tablas resumen (Carrera, Grupo, Laboratorio, Materia, Personal Responsable).
 */
export function exportarBitacorasExcel(registros = [], estadisticas, sufijoArchivo = '') {
  const wb = XLSX.utils.book_new();
  const rowsValidados = estadisticas.registrosValidados || registros;

  // ── HOJA 1: CAPTURA ──
  const capturaData = [
    [
      'Fecha',
      'Personal Responsable',
      'Carrera',
      'Grupo',
      'Turno',
      'Total de usuarios',
      'Actividad o materia',
      'Hora inicio',
      'Hora Fin',
      'Aula',
      'Observaciones',
      '',
      'Tiempo clase',
      'Total Hora',
    ],
  ];

  let acumuladoMinutos = 0;
  rowsValidados.forEach((r) => {
    const mins = calcularMinutosClase(r.horaInicio, r.horaFin);
    acumuladoMinutos += mins;
    capturaData.push([
      formatFechaDisplay(r.fecha),
      r.responsable || '',
      r.carrera || '',
      r.grupo || '',
      r.turno || '',
      Number(r.totalUsuarios) || 0,
      r.actividad || '',
      r.horaInicio || '',
      r.horaFin || '',
      extraerCodigoLab(r.aula),
      r.observaciones || '',
      '',
      minutosAHorasFormato(mins),
      minutosAHorasFormato(acumuladoMinutos),
    ]);
  });

  // Fila de totales + resumen inferior exacto al Excel de referencia
  capturaData.push([]);
  capturaData.push([
    'TOTALES',
    '',
    '',
    '',
    '',
    estadisticas.totalAlumnos,
    '',
    '',
    '',
    '',
    '',
    '',
    estadisticas.totalHorasTexto,
    estadisticas.totalHorasTexto,
  ]);
  capturaData.push([]);
  capturaData.push(['Total de alumnos', '', 'Total de Horas', '', 'Tiempo promedio por alumno']);
  capturaData.push([
    estadisticas.totalAlumnos,
    '',
    estadisticas.totalHorasTexto,
    '',
    estadisticas.tiempoPromedioPorAlumno,
  ]);

  const wsCaptura = XLSX.utils.aoa_to_sheet(capturaData);
  wsCaptura['!cols'] = [
    { wch: 12 }, // Fecha
    { wch: 30 }, // Personal Responsable
    { wch: 12 }, // Carrera
    { wch: 10 }, // Grupo
    { wch: 12 }, // Turno
    { wch: 17 }, // Total de usuarios
    { wch: 36 }, // Actividad o materia
    { wch: 11 }, // Hora inicio
    { wch: 11 }, // Hora Fin
    { wch: 10 }, // Aula
    { wch: 28 }, // Observaciones
    { wch: 3 },  // separador
    { wch: 13 }, // Tiempo clase
    { wch: 13 }, // Total Hora
  ];
  XLSX.utils.book_append_sheet(wb, wsCaptura, 'Captura');

  // ── HOJA 2: ESTADÍSTICAS ──
  const statsData = [];
  const pushTabla = (tituloCol, lista) => {
    statsData.push([tituloCol, 'Usuarios', 'Clases', 'Horas']);
    let sumaU = 0;
    let sumaC = 0;
    let sumaM = 0;
    lista.forEach((item) => {
      sumaU += item.usuarios;
      sumaC += item.clases;
      sumaM += item.minutos;
      statsData.push([item.nombre, item.usuarios, item.clases, minutosAHorasFormato(item.minutos)]);
    });
    statsData.push(['Total de usuarios', sumaU, sumaC, minutosAHorasFormato(sumaM)]);
    statsData.push([]);
  };

  pushTabla('Carrera', estadisticas.porCarrera);
  pushTabla('Grupo', estadisticas.porGrupo);
  pushTabla('Laboratorio', estadisticas.porLaboratorio);
  pushTabla('Materia', estadisticas.porMateria);
  pushTabla('Personal Responsable', estadisticas.porResponsable);

  const wsStats = XLSX.utils.aoa_to_sheet(statsData);
  wsStats['!cols'] = [{ wch: 42 }, { wch: 12 }, { wch: 10 }, { wch: 13 }];
  XLSX.utils.book_append_sheet(wb, wsStats, 'Estadisticas');

  const tag = sufijoArchivo || getHoyYmd();
  XLSX.writeFile(wb, `bitacoras-laboratorios-utjccd-${tag}.xlsx`);
}
