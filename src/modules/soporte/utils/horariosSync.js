import { BLOQUES, BLOQUES_VESPERTINO, getBloqueById, aMinutos } from '../../../data/horarios';

/**
 * Normaliza códigos de salón/laboratorio para cruzar Horarios con Soporte.
 * Ejemplos: "LAB-109", "Lab 109", "Laboratorio 109", "109" -> "109"
 *           "LAB-PB07", "Aula PB07", "PB-07" -> "PB07"
 */
export function normalizarSalonKey(raw) {
  if (!raw) return '';
  return String(raw)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toUpperCase()
    .replace(/\b(LABORATORIO|LAB|AULA|SALON|TALLER)\b/g, '')
    .replace(/[^A-Z0-9]/g, '')
    .trim();
}

function getDiaYHora(simulacion) {
  if (simulacion?.activo) {
    return {
      dia: simulacion.dia,
      hora: simulacion.hora,
      minActual: aMinutos(simulacion.hora),
    };
  }
  const ahora = new Date();
  const diasSemana = ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado'];
  const hora = ahora.toTimeString().slice(0, 5);
  return {
    dia: diasSemana[ahora.getDay()],
    hora,
    minActual: aMinutos(hora),
  };
}

/**
 * Devuelve todos los bloques académicos del día ordenados cronológicamente.
 */
function getTodosLosBloquesOrdenados() {
  return [
    ...BLOQUES.map((b) => ({ ...b, turno: 'Matutino', minInicio: aMinutos(b.inicio), minFin: aMinutos(b.fin) })),
    ...BLOQUES_VESPERTINO.map((b) => ({ ...b, turno: 'Vespertino', minInicio: aMinutos(b.inicio), minFin: aMinutos(b.fin) })),
  ];
}

/**
 * Combina bloques libres contiguos en ventanas legibles (ej. 09:10–11:40).
 */
function agruparVentanas(bloquesLibres) {
  if (bloquesLibres.length === 0) return [];
  const ventanas = [];
  let actual = { inicio: bloquesLibres[0].inicio, fin: bloquesLibres[0].fin, minInicio: bloquesLibres[0].minInicio, minFin: bloquesLibres[0].minFin };

  for (let i = 1; i < bloquesLibres.length; i++) {
    const b = bloquesLibres[i];
    // Si hay <= 30 min de separación (ej. receso o bloque seguido), unir como ventana continua
    if (b.minInicio - actual.minFin <= 30) {
      actual.fin = b.fin;
      actual.minFin = b.minFin;
    } else {
      ventanas.push(actual);
      actual = { inicio: b.inicio, fin: b.fin, minInicio: b.minInicio, minFin: b.minFin };
    }
  }
  ventanas.push(actual);
  return ventanas;
}

/**
 * Calcula estado en vivo y ventanas libres de mantenimiento para un salón/laboratorio.
 */
export function getEstadoSalonEnHorarios(aulaStr, horariosDinamicos = [], simulacion = null) {
  const key = normalizarSalonKey(aulaStr);
  if (!key || !Array.isArray(horariosDinamicos) || horariosDinamicos.length === 0) {
    return null;
  }

  const clasesSalon = horariosDinamicos.filter((h) => normalizarSalonKey(h.salon) === key);
  if (clasesSalon.length === 0) {
    return null;
  }

  const { dia, hora, minActual } = getDiaYHora(simulacion);
  const esFinDeSemana = dia === 'Sábado' || dia === 'Domingo';

  if (esFinDeSemana) {
    return {
      encontrado: true,
      salonNombre: clasesSalon[0].salon,
      ocupadoAhora: false,
      claseActual: null,
      proximaClase: null,
      ventanasLibresHoy: [],
      proximaVentanaLibre: null,
      resumenCorto: 'Libre (fin de semana)',
      detalleVentana: 'Sin clases programadas hoy',
    };
  }

  const clasesHoy = clasesSalon
    .filter((h) => h.dia === dia)
    .map((h) => {
      const bloque = getBloqueById(h.bloque, h.turno);
      if (!bloque) return null;
      return {
        ...h,
        inicio: bloque.inicio,
        fin: bloque.fin,
        minInicio: aMinutos(bloque.inicio),
        minFin: aMinutos(bloque.fin),
      };
    })
    .filter(Boolean)
    .sort((a, b) => a.minInicio - b.minInicio);

  const claseActual = clasesHoy.find((c) => hora >= c.inicio && hora < c.fin) || null;
  const ocupadoAhora = Boolean(claseActual);

  // Calcular hasta cuándo dura el bloque continuo actual si está ocupado
  let finBloqueOcupado = claseActual ? claseActual.fin : null;
  if (claseActual) {
    let minFin = claseActual.minFin;
    for (const c of clasesHoy) {
      if (c.minInicio >= claseActual.minInicio && c.minInicio <= minFin + 5) {
        if (c.minFin > minFin) {
          minFin = c.minFin;
          finBloqueOcupado = c.fin;
        }
      }
    }
  }

  const proximaClase = clasesHoy.find((c) => c.minInicio > minActual) || null;

  // Bloques libres restantes hoy
  const todosBloques = getTodosLosBloquesOrdenados();
  const bloquesOcupadosSet = new Set(clasesHoy.map((c) => `${c.turno}-${c.bloque}`));
  const bloquesLibresRestantes = todosBloques.filter(
    (b) => b.minFin > minActual && !bloquesOcupadosSet.has(`${b.turno}-${b.id}`)
  );

  const ventanasLibresHoy = agruparVentanas(bloquesLibresRestantes);
  const proximaVentanaLibre = ventanasLibresHoy[0] || null;

  let resumenCorto;
  let detalleVentana;

  if (ocupadoAhora) {
    resumenCorto = `En clase hasta ${finBloqueOcupado}`;
    detalleVentana = proximaVentanaLibre
      ? `Próx. libre: ${proximaVentanaLibre.inicio}–${proximaVentanaLibre.fin}`
      : 'Ocupado resto de bloques hoy';
  } else if (proximaClase) {
    resumenCorto = `Libre hasta ${proximaClase.inicio}`;
    detalleVentana = `Próx. clase: ${proximaClase.materia} (${proximaClase.inicio})`;
  } else {
    resumenCorto = 'Libre resto del día';
    detalleVentana = clasesHoy.length > 0 ? `${clasesHoy.length} bloques hoy (ya concluidos)` : 'Sin clases programadas hoy';
  }

  return {
    encontrado: true,
    salonNombre: clasesSalon[0].salon,
    ocupadoAhora,
    claseActual,
    finBloqueOcupado,
    proximaClase,
    clasesHoy,
    ventanasLibresHoy,
    proximaVentanaLibre,
    resumenCorto,
    detalleVentana,
  };
}

export function getListaSalonesHorarios(horariosDinamicos = []) {
  const set = new Set();
  horariosDinamicos.forEach((h) => {
    if (h.salon && h.salon.trim()) set.add(h.salon.trim());
  });
  return Array.from(set).sort((a, b) => a.localeCompare(b));
}
