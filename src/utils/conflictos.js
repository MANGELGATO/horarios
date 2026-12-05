import { getBloqueById } from '../data/horarios'

const LABS_OFICIALES = ['503', '506', 'M14', 'M13', 'M12', 'M11', 'M02', 'M05', '102', '106', '109']

function esLab(salon = '') {
  const s = salon.toUpperCase()
  return s.includes('LABORATORIO') || s.includes('LAB') || LABS_OFICIALES.some((l) => s.includes(l))
}

function getHoraTexto(bloque, turno) {
  const b = getBloqueById(Number(bloque), turno)
  return b ? `${b.inicio}–${b.fin}` : `Bloque ${bloque}`
}

export function detectarConflictos(clases = []) {
  const conflictos = []
  if (!Array.isArray(clases) || clases.length === 0) return conflictos

  const todosSalones = [...new Set(clases.map((c) => c.salon).filter(Boolean))].sort()

  // Mapa rápido de salones ocupados por dia|bloque|turno para sugerir espacios libres
  const ocupadosPorSlot = {}
  clases.forEach((c) => {
    if (!c.salon || !c.dia || !c.bloque) return
    const slotKey = `${c.dia}|${c.bloque}|${c.turno}`
    if (!ocupadosPorSlot[slotKey]) ocupadosPorSlot[slotKey] = new Set()
    ocupadosPorSlot[slotKey].add(c.salon)
  })

  const getSalonesLibres = (dia, bloque, turno, salonReferencia = '') => {
    const slotKey = `${dia}|${bloque}|${turno}`
    const ocupados = ocupadosPorSlot[slotKey] || new Set()
    const libres = todosSalones.filter((s) => !ocupados.has(s))
    const prefiereLab = esLab(salonReferencia)
    // Priorizar el mismo tipo de espacio (Lab con Lab, Aula con Aula)
    return libres.sort((a, b) => {
      const aMatch = esLab(a) === prefiereLab ? 0 : 1
      const bMatch = esLab(b) === prefiereLab ? 0 : 1
      if (aMatch !== bMatch) return aMatch - bMatch
      return a.localeCompare(b)
    })
  }

  // Conflicto tipo A: mismo salón, mismo día, mismo bloque, mismo turno
  // Si el profesor y materia son iguales, es grupo combinado (no es conflicto)
  const salonBloque = {}
  clases.forEach((c, i) => {
    if (!c.salon || !c.dia || !c.bloque) return
    const key = `${c.salon}|${c.dia}|${c.bloque}|${c.turno}`
    if (!salonBloque[key]) salonBloque[key] = []
    salonBloque[key].push({ idx: i, ...c })
  })

  Object.entries(salonBloque).forEach(([key, grupo]) => {
    if (grupo.length > 1) {
      const materiasUnicas = [...new Set(grupo.map((c) => c.materia))]
      const profesoresUnicos = [...new Set(grupo.map((c) => c.profesor))]
      if (!(materiasUnicas.length === 1 && profesoresUnicos.length === 1)) {
        const ref = grupo[0]
        const horaTexto = getHoraTexto(ref.bloque, ref.turno)
        conflictos.push({
          id: `salon-${key}`,
          tipo: 'salon_ocupado',
          gravedad: 'alta',
          dia: ref.dia,
          bloque: Number(ref.bloque),
          turno: ref.turno,
          horaTexto,
          recurso: ref.salon,
          mensaje: `El salón ${ref.salon} tiene ${grupo.length} clases distintas asignadas el ${ref.dia} de ${horaTexto} (${ref.turno}).`,
          salonesLibresSugeridos: getSalonesLibres(ref.dia, ref.bloque, ref.turno, ref.salon).slice(0, 6),
          clases: grupo.map((c) => ({
            materia: c.materia,
            profesor: c.profesor,
            grupo: c.grupo,
            carrera: c.carrera,
            salon: c.salon,
            turno: c.turno,
            proyector: c.proyector || '',
          })),
        })
      }
    }
  })

  // Conflicto tipo B: mismo grupo-carrera, mismo día, mismo bloque, distinto salón
  const grupoBloque = {}
  clases.forEach((c, i) => {
    if (!c.grupo || !c.carrera || !c.dia || !c.bloque) return
    const key = `${c.carrera}|${c.grupo}|${c.dia}|${c.bloque}|${c.turno}`
    if (!grupoBloque[key]) grupoBloque[key] = []
    grupoBloque[key].push({ idx: i, ...c })
  })

  Object.entries(grupoBloque).forEach(([key, grupo]) => {
    const salonesUnicos = [...new Set(grupo.map((c) => c.salon))]
    if (salonesUnicos.length > 1) {
      const ref = grupo[0]
      const horaTexto = getHoraTexto(ref.bloque, ref.turno)
      conflictos.push({
        id: `grupo-${key}`,
        tipo: 'grupo_duplicado',
        gravedad: 'alta',
        dia: ref.dia,
        bloque: Number(ref.bloque),
        turno: ref.turno,
        horaTexto,
        recurso: `${ref.carrera} ${ref.grupo}`,
        mensaje: `El grupo ${ref.carrera} ${ref.grupo} tiene ${grupo.length} clases en salones diferentes el ${ref.dia} de ${horaTexto} (${ref.turno}).`,
        salonesLibresSugeridos: [],
        clases: grupo.map((c) => ({
          materia: c.materia,
          profesor: c.profesor,
          grupo: c.grupo,
          carrera: c.carrera,
          salon: c.salon,
          turno: c.turno,
          proyector: c.proyector || '',
        })),
      })
    }
  })

  // Conflicto tipo C: mismo profesor, mismo día, mismo bloque, distinto salón y distinta materia
  const profesorBloque = {}
  clases.forEach((c, i) => {
    if (!c.profesor || !c.dia || !c.bloque) return
    const key = `${c.profesor}|${c.dia}|${c.bloque}|${c.turno}`
    if (!profesorBloque[key]) profesorBloque[key] = []
    profesorBloque[key].push({ idx: i, ...c })
  })

  Object.entries(profesorBloque).forEach(([key, grupo]) => {
    const materiasUnicas = [...new Set(grupo.map((c) => c.materia))]
    const salonesUnicos = [...new Set(grupo.map((c) => c.salon))]
    if (salonesUnicos.length > 1 && materiasUnicas.length > 1) {
      const ref = grupo[0]
      const horaTexto = getHoraTexto(ref.bloque, ref.turno)
      conflictos.push({
        id: `prof-${key}`,
        tipo: 'profesor_duplicado',
        gravedad: 'media',
        dia: ref.dia,
        bloque: Number(ref.bloque),
        turno: ref.turno,
        horaTexto,
        recurso: ref.profesor,
        mensaje: `${ref.profesor} tiene ${grupo.length} clases de materias distintas al mismo tiempo el ${ref.dia} de ${horaTexto} (${ref.turno}).`,
        salonesLibresSugeridos: [],
        clases: grupo.map((c) => ({
          materia: c.materia,
          profesor: c.profesor,
          salon: c.salon,
          grupo: c.grupo,
          carrera: c.carrera,
          turno: c.turno,
          proyector: c.proyector || '',
        })),
      })
    }
  })

  // Conflicto tipo D: mismo proyector específico asignado a 2 salones distintos en el mismo bloque
  const proyectorBloque = {}
  clases.forEach((c, i) => {
    const proy = (c.proyector || '').split('|')[0].trim()
    if (!proy || /^req:/i.test(proy) || !c.salon || !c.dia || !c.bloque) return
    const key = `${proy.toLowerCase()}|${c.dia}|${c.bloque}|${c.turno}`
    if (!proyectorBloque[key]) proyectorBloque[key] = []
    proyectorBloque[key].push({ idx: i, proyectorBase: proy, ...c })
  })

  Object.entries(proyectorBloque).forEach(([key, grupo]) => {
    const salonesUnicos = [...new Set(grupo.map((c) => c.salon))]
    if (salonesUnicos.length > 1) {
      const ref = grupo[0]
      const horaTexto = getHoraTexto(ref.bloque, ref.turno)
      conflictos.push({
        id: `proy-${key}`,
        tipo: 'proyector_duplicado',
        gravedad: 'media',
        dia: ref.dia,
        bloque: Number(ref.bloque),
        turno: ref.turno,
        horaTexto,
        recurso: ref.proyectorBase,
        mensaje: `El equipo "${ref.proyectorBase}" está asignado simultáneamente en ${salonesUnicos.join(' y ')} el ${ref.dia} de ${horaTexto} (${ref.turno}).`,
        salonesLibresSugeridos: [],
        clases: grupo.map((c) => ({
          materia: c.materia,
          profesor: c.profesor,
          salon: c.salon,
          grupo: c.grupo,
          carrera: c.carrera,
          turno: c.turno,
          proyector: c.proyector || '',
        })),
      })
    }
  })

  const ordenGravedad = { alta: 0, media: 1 }
  return conflictos.sort((a, b) => {
    const g = (ordenGravedad[a.gravedad] ?? 2) - (ordenGravedad[b.gravedad] ?? 2)
    if (g !== 0) return g
    return (a.dia || '').localeCompare(b.dia || '') || a.bloque - b.bloque
  })
}
